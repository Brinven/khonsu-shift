(() => {
  const state = {
    year: new Date().getUTCFullYear(),
    month: new Date().getUTCMonth() + 1,
    statuses: [],
    profile: null,
    pattern: null,
    template: null,
    settings: {},
    onOpenSettings: null,
  };

  async function mount(container, { onOpenSettings }) {
    state.onOpenSettings = onOpenSettings;
    const today = new Date();
    state.year = today.getFullYear();
    state.month = today.getMonth() + 1;

    container.innerHTML = `
      <div class="calendar-shell">
        <div class="calendar-topbar">
          <div class="title" id="cal-title">—</div>
          <div class="nav">
            <button id="cal-prev" aria-label="Previous month">‹</button>
            <button id="cal-today">Today</button>
            <button id="cal-next" aria-label="Next month">›</button>
          </div>
          <select class="year-picker" id="cal-year" aria-label="Year"></select>
          <div class="toolbar">
            <button id="cal-export-ical" title="Export iCal file">Export iCal</button>
            <button id="cal-export-pdf" title="Export month as PDF">Export PDF</button>
            <button id="cal-settings" title="Settings">Settings</button>
          </div>
        </div>
        <div id="balance-bar" class="balance-bar"></div>
        <div class="calendar-grid-wrap">
          <div class="calendar-weekdays">
            <div class="wd">Sun</div>
            <div class="wd">Mon</div>
            <div class="wd">Tue</div>
            <div class="wd">Wed</div>
            <div class="wd">Thu</div>
            <div class="wd">Fri</div>
            <div class="wd">Sat</div>
          </div>
          <div class="calendar-grid" id="cal-grid"></div>
        </div>
        <div class="legend" id="cal-legend"></div>
      </div>
    `;

    bindHandlers(container);
    renderLegend();
    await render();
  }

  function bindHandlers(root) {
    root.querySelector('#cal-prev').addEventListener('click', () => navigate(-1));
    root.querySelector('#cal-next').addEventListener('click', () => navigate(1));
    root.querySelector('#cal-today').addEventListener('click', async () => {
      const t = new Date();
      state.year = t.getFullYear();
      state.month = t.getMonth() + 1;
      await render();
    });
    root.querySelector('#cal-year').addEventListener('change', async (e) => {
      state.year = parseInt(e.target.value, 10);
      await render();
    });
    root.querySelector('#cal-export-ical').addEventListener('click', exportIcal);
    root.querySelector('#cal-export-pdf').addEventListener('click', exportPdf);
    root.querySelector('#cal-settings').addEventListener('click', () => state.onOpenSettings && state.onOpenSettings());
  }

  async function navigate(delta) {
    let m = state.month + delta;
    let y = state.year;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    state.year = y;
    state.month = m;
    await render();
  }

  function renderLegend() {
    const items = [
      ['Work', 'work'], ['Off', 'off'], ['Kelly', 'kelly'],
      ['Vacation', 'vacation'], ['Sick', 'sick'], ['Comp', 'comp'], ['Debit', 'debit'],
    ];
    const legend = document.getElementById('cal-legend');
    legend.innerHTML = items.map(([label, key]) =>
      `<span class="legend-item"><span class="swatch" style="background: var(--color-${key});"></span>${label}</span>`
    ).join('');
  }

  function renderYearPicker() {
    const sel = document.getElementById('cal-year');
    const current = state.year;
    const options = [];
    for (let y = current - 3; y <= current + 3; y++) {
      options.push(`<option value="${y}" ${y === current ? 'selected' : ''}>${y}</option>`);
    }
    sel.innerHTML = options.join('');
  }

  async function render() {
    document.getElementById('cal-title').textContent = window.khonsu.formatMonthLabel(state.year, state.month);
    renderYearPicker();

    const [profileRow, monthResult, settings, templates] = await Promise.all([
      window.khonsu.api.getProfile(),
      window.khonsu.api.getMonthCalendar(state.year, state.month),
      window.khonsu.api.getSettings(),
      window.khonsu.api.getTemplates(),
    ]);
    state.profile = profileRow;
    state.settings = settings || {};

    // Apply day/night visual style attribute for CSS rules
    const styleMode = state.settings.dayNightStyle || 'accent';
    document.body.setAttribute('data-shift-style', styleMode);

    // Resolve the template / pattern so we know if we're in self-scheduled mode
    state.template = profileRow && profileRow.template_id
      ? (templates || []).find((t) => t.id === profileRow.template_id)
      : null;
    state.pattern = state.template ? safeParse(state.template.pattern_json) : null;

    if (!monthResult || monthResult.error) {
      document.getElementById('cal-grid').innerHTML =
        `<div style="grid-column: 1 / -1; padding: 24px; text-align:center; color: var(--text-muted);">
          Complete setup to see your calendar.
        </div>`;
      return;
    }
    state.statuses = monthResult.statuses || [];

    renderGrid();
    await window.KhonsuLeaveTracker.render(document.getElementById('balance-bar'));
  }

  function safeParse(s) {
    try { return JSON.parse(s); } catch { return null; }
  }

  function isManualMode() {
    return state.pattern && state.pattern.patternType === 'manual';
  }

  function resolvedShiftType(day) {
    // Engine includes shiftType on work days. For manual mode, override with profile default.
    return day.shiftType || (state.profile && state.profile.shift_type) || null;
  }

  function shiftGlyph(shiftType) {
    if (shiftType === 'day') return '☀';
    if (shiftType === 'night') return '☾';
    return '';
  }

  function renderGrid() {
    const grid = document.getElementById('cal-grid');
    grid.innerHTML = '';
    const firstDay = new Date(Date.UTC(state.year, state.month - 1, 1)).getUTCDay();
    const daysTotal = state.statuses.length;
    const todayISO = window.khonsu.formatDateISO(new Date());

    // Leading blanks
    for (let i = 0; i < firstDay; i++) {
      const cell = document.createElement('div');
      cell.className = 'cal-day other-month';
      grid.appendChild(cell);
    }

    for (let i = 0; i < daysTotal; i++) {
      const day = state.statuses[i];
      const cell = document.createElement('button');
      cell.type = 'button';
      const shiftType = resolvedShiftType(day);
      const shiftTypeClass = (day.status === 'work' && shiftType) ? ` shift-${shiftType}` : '';
      cell.className = `cal-day status-${day.status || 'unknown'}${shiftTypeClass}`;
      if (day.date === todayISO) cell.classList.add('today');
      cell.dataset.date = day.date;

      const dayNum = String(i + 1);
      const chipLabel = window.khonsu.STATUS_LABELS[day.status] || day.status || '—';
      const glyph = (day.status === 'work' && shiftType) ? `<span class="shift-glyph">${shiftGlyph(shiftType)}</span>` : '';
      const timeLine = day.status === 'work' && day.shiftStart && day.shiftEnd
        ? `<div class="shift-time">${day.shiftStart} → ${day.shiftEnd}</div>`
        : '';
      const platoonTag = day.status === 'work' && state.profile && state.profile.platoon && !['day','night','rotating','weekend','week'].includes(state.profile.platoon)
        ? ` · ${state.profile.platoon.toUpperCase()}` : '';

      cell.innerHTML = `
        <div class="day-num">
          <span>${dayNum}</span>
          ${day.note ? '<span class="note-indicator" title="Has note"></span>' : ''}
        </div>
        <div class="status-chip">${glyph}${chipLabel}${platoonTag}</div>
        ${timeLine}
      `;

      cell.addEventListener('click', () => openDayDetail(day));
      grid.appendChild(cell);
    }
  }

  function openDayDetail(day) {
    const existingOverride = day.override;
    const shiftType = resolvedShiftType(day);
    const manual = isManualMode();
    const isWorkDay = day.status === 'work';
    const shiftLine = isWorkDay && day.shiftStart && day.shiftEnd
      ? `${day.shiftStart} → ${day.shiftEnd}${shiftType === 'night' || (day.shiftStart > day.shiftEnd) ? ' (next day)' : ''}`
      : '—';

    const leaveTypes = (state.pattern && state.pattern.leaveTypes) || ['vacation', 'sick', 'comp', 'debit'];
    const usesVac = leaveTypes.includes('vacation') || leaveTypes.includes('pto');
    const usesSick = leaveTypes.includes('sick');
    const usesComp = leaveTypes.includes('comp');
    const usesDebit = leaveTypes.includes('debit');
    const vacLabel = leaveTypes.includes('pto') ? 'PTO' : 'Vacation';
    const shiftHours = (state.pattern && state.pattern.shiftDurationHours) || (state.profile && state.profile.shift_duration_hours) || 24;

    window.khonsu.openModal((modal, close) => {
      modal.classList.add('day-detail');
      const friendly = new Date(day.date + 'T12:00:00').toLocaleDateString(undefined, {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      });
      const statusLabel = window.khonsu.STATUS_LABELS[day.status] || day.status;
      const glyph = isWorkDay && shiftType ? shiftGlyph(shiftType) + ' ' : '';

      const workButtonHtml = manual && !isWorkDay
        ? `
          <h3 style="margin-top: var(--space-4);">Add a work shift</h3>
          <div class="leave-buttons" style="grid-template-columns: 1fr 1fr;">
            <button data-work-type="day" class="primary">☀ Day shift</button>
            <button data-work-type="night" class="primary">☾ Night shift</button>
          </div>
          <div class="muted small" style="margin-top: var(--space-2);">
            Uses your template's start time; edit later if it differs.
          </div>
        ` : '';

      modal.innerHTML = `
        <div class="date-heading">${friendly}</div>
        <h2>${glyph}${statusLabel}${existingOverride ? ' (override)' : ''}</h2>
        <div class="status-line">
          <div>
            <div class="muted small">Shift</div>
            <div>${shiftLine}</div>
          </div>
          ${day.hoursUsed ? `<div><div class="muted small">Hours used</div><div>${day.hoursUsed}</div></div>` : ''}
        </div>

        <label for="day-note">Note</label>
        <textarea id="day-note" placeholder="Add a note…">${day.note || ''}</textarea>

        ${workButtonHtml}

        <h3 style="margin-top: var(--space-4);">Mark day as leave</h3>
        <div class="leave-buttons">
          ${usesVac ? `<button data-type="vacation">${vacLabel} (${shiftHours}h)</button>` : ''}
          ${usesSick ? `<button data-type="sick">Sick (${shiftHours}h)</button>` : ''}
          ${usesComp ? `<button data-type="comp">Comp (${shiftHours}h)</button>` : ''}
          ${usesDebit ? `<button data-type="debit">Debit Day (-1)</button>` : ''}
        </div>
        ${existingOverride ? '<button id="clear-override" class="danger" style="margin-top: var(--space-4);">Clear override</button>' : ''}

        <div class="modal-actions">
          <button id="cancel-btn">Cancel</button>
          <button class="primary" id="save-btn">Save note</button>
        </div>
      `;

      // "Mark as work shift" (manual mode only)
      modal.querySelectorAll('[data-work-type]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const pickedType = btn.dataset.workType;
          const payload = {
            date: day.date,
            status: 'work',
            hours_used: shiftHours,
            note: (modal.querySelector('#day-note').value || '').trim() || null,
          };
          await window.khonsu.api.saveOverride(payload);
          window.khonsu.toast(`Added ${pickedType} shift`, 'info');
          close();
          await render();
        });
      });

      const noteEl = modal.querySelector('#day-note');

      modal.querySelector('#cancel-btn').addEventListener('click', close);
      modal.querySelector('#save-btn').addEventListener('click', async () => {
        const note = noteEl.value.trim();
        const payload = {
          date: day.date,
          status: existingOverride ? day.status : (day.originalStatus || day.status) || 'note',
          hours_used: day.hoursUsed || 0,
          note: note || null,
        };
        if (!existingOverride && !note) {
          close();
          return;
        }
        if (!existingOverride) {
          payload.status = 'note';
        }
        await window.khonsu.api.saveOverride(payload);
        window.khonsu.toast('Saved', 'info');
        close();
        await render();
      });

      modal.querySelectorAll('[data-type]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const type = btn.dataset.type;
          const hours = type === 'debit' ? 0 : shiftHours;
          const result = await window.khonsu.api.markDayAsLeave({
            date: day.date,
            leaveType: type,
            hours,
            note: noteEl.value.trim() || null,
          });
          if (result.error) {
            window.khonsu.toast(`Error: ${result.error}`, 'error');
            return;
          }
          if (result.wouldGoNegative) {
            window.khonsu.toast(`Saved. Balance now ${result.newBalance} (negative — verify).`, 'warn');
          } else {
            window.khonsu.toast(`Marked as ${type}. New balance: ${result.newBalance}`, 'info');
          }
          close();
          await render();
        });
      });

      const clearBtn = modal.querySelector('#clear-override');
      if (clearBtn) {
        clearBtn.addEventListener('click', async () => {
          await window.khonsu.api.clearOverride(day.date);
          window.khonsu.toast('Override cleared', 'info');
          close();
          await render();
        });
      }

      noteEl.focus();
    });
  }

  async function exportIcal() {
    const year = state.year;
    const res = await window.khonsu.api.exportIcal({ startYear: year, endYear: year, timed: true });
    if (res.canceled) return;
    if (res.error) window.khonsu.toast(`Export failed: ${res.error}`, 'error');
    else window.khonsu.toast(`iCal saved.`, 'info');
  }

  async function exportPdf() {
    const res = await window.khonsu.api.exportPdf({ year: state.year, month: state.month });
    if (res.canceled) return;
    if (res.error) window.khonsu.toast(`Export failed: ${res.error}`, 'error');
    else window.khonsu.toast(`PDF saved.`, 'info');
  }

  window.KhonsuCalendar = { mount, render };
})();
