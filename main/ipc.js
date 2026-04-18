const { ipcMain, dialog, app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const db = require('./db');
const { getMonthStatuses, getShiftStatus } = require('./engine/shiftEngine');
const { generateIcal } = require('./engine/icalExport');
const { generatePdf } = require('./engine/pdfExport');

function loadProfileAndPattern() {
  const d = db.get();
  const profile = d.prepare('SELECT * FROM user_profile ORDER BY id DESC LIMIT 1').get();
  if (!profile || !profile.template_id) return { profile: null, pattern: null };
  const template = d.prepare('SELECT * FROM templates WHERE id = ?').get(profile.template_id);
  if (!template) return { profile, pattern: null };
  const pattern = JSON.parse(template.pattern_json);
  if (profile.personal_anchor_date) {
    pattern.anchorDate = profile.personal_anchor_date;
  }
  return { profile, pattern, template };
}

function registerHandlers() {
  ipcMain.handle('app:getVersion', () => app.getVersion());

  ipcMain.handle('shift:getStatus', (_, date) => {
    const { profile, pattern } = loadProfileAndPattern();
    if (!profile || !pattern) return { status: 'unknown', reason: 'no_profile' };
    const override = db.get().prepare('SELECT * FROM day_overrides WHERE date = ?').get(date);
    if (override) {
      return { date, status: override.status, note: override.note, override: true };
    }
    return { date, ...getShiftStatus(date, profile, pattern) };
  });

  ipcMain.handle('shift:getMonth', (_, year, month) => {
    const { profile, pattern } = loadProfileAndPattern();
    if (!profile || !pattern) return { error: 'no_profile' };
    const statuses = getMonthStatuses(year, month, profile, pattern);
    const monthStr = String(month).padStart(2, '0');
    const overrides = db.get().prepare(
      "SELECT * FROM day_overrides WHERE date LIKE ?"
    ).all(`${year}-${monthStr}%`);
    for (const override of overrides) {
      const day = statuses.find((d) => d.date === override.date);
      if (day) {
        day.originalStatus = day.status;
        day.status = override.status;
        day.note = override.note;
        day.hoursUsed = override.hours_used;
        day.override = true;
      }
    }
    return { statuses };
  });

  ipcMain.handle('day:saveOverride', (_, data) => {
    const d = db.get();
    const stmt = d.prepare(`
      INSERT INTO day_overrides (date, status, hours_used, note)
      VALUES (@date, @status, @hours_used, @note)
      ON CONFLICT(date) DO UPDATE SET
        status = excluded.status,
        hours_used = excluded.hours_used,
        note = excluded.note
    `);
    stmt.run({
      date: data.date,
      status: data.status || 'note',
      hours_used: data.hours_used || 0,
      note: data.note || null,
    });
    return { ok: true };
  });

  ipcMain.handle('day:clearOverride', (_, date) => {
    db.get().prepare('DELETE FROM day_overrides WHERE date = ?').run(date);
    return { ok: true };
  });

  ipcMain.handle('leave:getBalances', () => {
    const profile = db.get().prepare('SELECT * FROM user_profile ORDER BY id DESC LIMIT 1').get();
    if (!profile) return null;
    return {
      vac_hours: profile.vac_hours,
      sick_hours: profile.sick_hours,
      comp_hours: profile.comp_hours,
      debit_days: profile.debit_days,
    };
  });

  ipcMain.handle('leave:adjust', (_, { type, delta, note }) => {
    const d = db.get();
    const profile = d.prepare('SELECT * FROM user_profile ORDER BY id DESC LIMIT 1').get();
    if (!profile) return { error: 'no_profile' };
    const columnMap = {
      vacation: 'vac_hours',
      sick: 'sick_hours',
      comp: 'comp_hours',
      debit: 'debit_days',
    };
    const col = columnMap[type];
    if (!col) return { error: 'invalid_type' };
    const newVal = (profile[col] || 0) + delta;
    d.prepare(`UPDATE user_profile SET ${col} = ?, updated_at = datetime('now') WHERE id = ?`)
      .run(newVal, profile.id);
    d.prepare(
      'INSERT INTO leave_log (date, leave_type, hours, balance_after, note) VALUES (?, ?, ?, ?, ?)'
    ).run(new Date().toISOString().slice(0, 10), type, delta, newVal, note || 'manual adjustment');
    return { ok: true, newBalance: newVal };
  });

  ipcMain.handle('leave:getLog', () => {
    return db.get().prepare('SELECT * FROM leave_log ORDER BY created_at DESC LIMIT 500').all();
  });

  ipcMain.handle('leave:markDay', (_, { date, leaveType, hours, note }) => {
    const d = db.get();
    const profile = d.prepare('SELECT * FROM user_profile ORDER BY id DESC LIMIT 1').get();
    if (!profile) return { error: 'no_profile' };
    const columnMap = {
      vacation: 'vac_hours',
      sick: 'sick_hours',
      comp: 'comp_hours',
      debit: 'debit_days',
    };
    const col = columnMap[leaveType];
    if (!col) return { error: 'invalid_type' };
    const unit = leaveType === 'debit' ? 1 : hours;
    const newVal = (profile[col] || 0) - unit;
    const wouldGoNegative = newVal < 0;

    const txn = d.transaction(() => {
      d.prepare(`
        INSERT INTO day_overrides (date, status, hours_used, note)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(date) DO UPDATE SET
          status = excluded.status,
          hours_used = excluded.hours_used,
          note = excluded.note
      `).run(date, leaveType, hours || 0, note || null);
      d.prepare(`UPDATE user_profile SET ${col} = ?, updated_at = datetime('now') WHERE id = ?`)
        .run(newVal, profile.id);
      d.prepare(
        'INSERT INTO leave_log (date, leave_type, hours, balance_after, note) VALUES (?, ?, ?, ?, ?)'
      ).run(date, leaveType, -unit, newVal, note || `Marked ${date} as ${leaveType}`);
    });
    txn();
    return { ok: true, newBalance: newVal, wouldGoNegative };
  });

  ipcMain.handle('export:ical', async (_, options = {}) => {
    const { profile, pattern, template } = loadProfileAndPattern();
    if (!profile || !pattern) return { error: 'no_profile' };
    const currentYear = new Date().getUTCFullYear();
    const startYear = options.startYear || currentYear;
    const endYear = options.endYear || startYear;
    const timed = options.timed !== false;

    const overrides = db.get().prepare('SELECT * FROM day_overrides').all();
    const overrideMap = new Map(overrides.map((o) => [o.date, o]));

    const parent = BrowserWindow.getFocusedWindow();
    const result = await dialog.showSaveDialog(parent || undefined, {
      title: 'Export iCal',
      defaultPath: `khonsu-${startYear}${endYear !== startYear ? `-${endYear}` : ''}.ics`,
      filters: [{ name: 'iCalendar', extensions: ['ics'] }],
    });
    if (result.canceled || !result.filePath) return { canceled: true };

    const buffer = generateIcal({
      startYear,
      endYear,
      timed,
      profile,
      pattern,
      templateName: template ? template.name : 'Shift',
      overrideMap,
    });
    fs.writeFileSync(result.filePath, buffer);
    return { ok: true, path: result.filePath };
  });

  ipcMain.handle('export:pdf', async (_, options = {}) => {
    const { profile, pattern, template } = loadProfileAndPattern();
    if (!profile || !pattern) return { error: 'no_profile' };
    const now = new Date();
    const year = options.year || now.getUTCFullYear();
    const month = options.month || now.getUTCMonth() + 1;

    const parent = BrowserWindow.getFocusedWindow();
    const saveResult = await dialog.showSaveDialog(parent || undefined, {
      title: 'Export PDF',
      defaultPath: `khonsu-${year}-${String(month).padStart(2, '0')}.pdf`,
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (saveResult.canceled || !saveResult.filePath) return { canceled: true };

    const statuses = getMonthStatuses(year, month, profile, pattern);
    const monthStr = String(month).padStart(2, '0');
    const overrides = db.get().prepare(
      "SELECT * FROM day_overrides WHERE date LIKE ?"
    ).all(`${year}-${monthStr}%`);
    for (const override of overrides) {
      const day = statuses.find((d) => d.date === override.date);
      if (day) {
        day.status = override.status;
        day.note = override.note;
        day.override = true;
      }
    }

    await generatePdf({
      filePath: saveResult.filePath,
      year,
      month,
      statuses,
      profile,
      pattern,
      templateName: template ? template.name : 'Shift',
    });
    return { ok: true, path: saveResult.filePath };
  });

  ipcMain.handle('settings:get', () => {
    const rows = db.get().prepare('SELECT key, value FROM app_settings').all();
    const out = {};
    for (const r of rows) {
      try {
        out[r.key] = JSON.parse(r.value);
      } catch {
        out[r.key] = r.value;
      }
    }
    return out;
  });

  ipcMain.handle('settings:save', (_, data) => {
    const stmt = db.get().prepare(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    );
    for (const [key, value] of Object.entries(data)) {
      stmt.run(key, JSON.stringify(value));
    }
    return { ok: true };
  });

  ipcMain.handle('templates:list', () => {
    return db.get().prepare('SELECT id, name, department, pattern_json, is_builtin FROM templates ORDER BY is_builtin DESC, name').all();
  });

  ipcMain.handle('templates:import', async () => {
    const parent = BrowserWindow.getFocusedWindow();
    const res = await dialog.showOpenDialog(parent || undefined, {
      title: 'Import template',
      filters: [{ name: 'Khonsu templates', extensions: ['json', 'khonsu-template'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return { canceled: true };
    const raw = fs.readFileSync(res.filePaths[0], 'utf8');
    const parsed = JSON.parse(raw);
    db.get().prepare(
      'INSERT INTO templates (name, department, pattern_json, is_builtin) VALUES (?, ?, ?, 0)'
    ).run(parsed.name, parsed.department || null, raw);
    return { ok: true };
  });

  ipcMain.handle('templates:export', async (_, id) => {
    const row = db.get().prepare('SELECT * FROM templates WHERE id = ?').get(id);
    if (!row) return { error: 'not_found' };
    const parent = BrowserWindow.getFocusedWindow();
    const res = await dialog.showSaveDialog(parent || undefined, {
      title: 'Export template',
      defaultPath: `${row.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.khonsu-template`,
      filters: [{ name: 'Khonsu templates', extensions: ['khonsu-template', 'json'] }],
    });
    if (res.canceled || !res.filePath) return { canceled: true };
    fs.writeFileSync(res.filePath, row.pattern_json);
    return { ok: true };
  });

  ipcMain.handle('templates:delete', (_, id) => {
    const row = db.get().prepare('SELECT is_builtin FROM templates WHERE id = ?').get(id);
    if (!row) return { error: 'not_found' };
    if (row.is_builtin) return { error: 'cannot_delete_builtin' };
    db.get().prepare('DELETE FROM templates WHERE id = ?').run(id);
    return { ok: true };
  });

  ipcMain.handle('templates:get', (_, id) => {
    const row = db.get().prepare('SELECT id, name, department, pattern_json, is_builtin FROM templates WHERE id = ?').get(id);
    if (!row) return { error: 'not_found' };
    return row;
  });

  ipcMain.handle('templates:save', (_, payload) => {
    // payload: { id?, pattern }
    // Rules:
    //   - If id is given AND row is_builtin === 0, UPDATE in place.
    //   - Otherwise INSERT as new custom (is_builtin=0), regardless of whether id was given.
    const pattern = payload && payload.pattern;
    if (!pattern || typeof pattern !== 'object') {
      return { error: 'invalid_pattern' };
    }
    if (!pattern.name || typeof pattern.name !== 'string' || !pattern.name.trim()) {
      return { error: 'name_required' };
    }
    const json = JSON.stringify(pattern);
    const d = db.get();

    if (payload.id) {
      const existing = d.prepare('SELECT is_builtin FROM templates WHERE id = ?').get(payload.id);
      if (existing && existing.is_builtin === 0) {
        d.prepare('UPDATE templates SET name = ?, department = ?, pattern_json = ? WHERE id = ?')
          .run(pattern.name.trim(), pattern.department || null, json, payload.id);
        return { ok: true, id: payload.id, action: 'updated' };
      }
      // Built-in or missing: fall through to insert
    }

    const info = d.prepare(
      'INSERT INTO templates (name, department, pattern_json, is_builtin) VALUES (?, ?, ?, 0)'
    ).run(pattern.name.trim(), pattern.department || null, json);
    return { ok: true, id: info.lastInsertRowid, action: 'created' };
  });

  ipcMain.handle('profile:get', () => {
    return db.get().prepare('SELECT * FROM user_profile ORDER BY id DESC LIMIT 1').get() || null;
  });

  ipcMain.handle('profile:save', (_, data) => {
    const d = db.get();
    const existing = d.prepare('SELECT id FROM user_profile ORDER BY id DESC LIMIT 1').get();
    if (existing) {
      d.prepare(`
        UPDATE user_profile SET
          template_id = @template_id,
          platoon = @platoon,
          shift_start = @shift_start,
          shift_duration_hours = @shift_duration_hours,
          personal_anchor_date = @personal_anchor_date,
          shift_type = @shift_type,
          vac_hours = @vac_hours,
          sick_hours = @sick_hours,
          comp_hours = @comp_hours,
          debit_days = @debit_days,
          setup_complete = @setup_complete,
          updated_at = datetime('now')
        WHERE id = @id
      `).run({
        id: existing.id,
        template_id: data.template_id,
        platoon: data.platoon || null,
        shift_start: data.shift_start || '06:30',
        shift_duration_hours: data.shift_duration_hours || 24,
        personal_anchor_date: data.personal_anchor_date || null,
        shift_type: data.shift_type || null,
        vac_hours: data.vac_hours || 0,
        sick_hours: data.sick_hours || 0,
        comp_hours: data.comp_hours || 0,
        debit_days: data.debit_days || 0,
        setup_complete: data.setup_complete ? 1 : 0,
      });
      return { ok: true, id: existing.id };
    }
    const info = d.prepare(`
      INSERT INTO user_profile (
        template_id, platoon, shift_start, shift_duration_hours, personal_anchor_date,
        shift_type, vac_hours, sick_hours, comp_hours, debit_days, setup_complete
      ) VALUES (
        @template_id, @platoon, @shift_start, @shift_duration_hours, @personal_anchor_date,
        @shift_type, @vac_hours, @sick_hours, @comp_hours, @debit_days, @setup_complete
      )
    `).run({
      template_id: data.template_id,
      platoon: data.platoon || null,
      shift_start: data.shift_start || '06:30',
      shift_duration_hours: data.shift_duration_hours || 24,
      personal_anchor_date: data.personal_anchor_date || null,
      shift_type: data.shift_type || null,
      vac_hours: data.vac_hours || 0,
      sick_hours: data.sick_hours || 0,
      comp_hours: data.comp_hours || 0,
      debit_days: data.debit_days || 0,
      setup_complete: data.setup_complete ? 1 : 0,
    });
    return { ok: true, id: info.lastInsertRowid };
  });

  ipcMain.handle('profile:reset', () => {
    const d = db.get();
    d.exec('DELETE FROM user_profile; DELETE FROM day_overrides; DELETE FROM leave_log;');
    return { ok: true };
  });
}

module.exports = { registerHandlers };
