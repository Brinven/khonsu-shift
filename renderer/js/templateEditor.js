(() => {
  const CATEGORIES = [
    { value: 'firstResponder', label: 'Fire / EMS' },
    { value: 'healthcare', label: 'Healthcare / Nursing' },
    { value: 'selfScheduled', label: 'Self-Scheduled' },
    { value: 'other', label: 'Other' },
  ];

  const LEAVE_TYPES = [
    { key: 'vacation', label: 'Vacation' },
    { key: 'pto', label: 'PTO' },
    { key: 'sick', label: 'Sick' },
    { key: 'comp', label: 'Comp' },
    { key: 'debit', label: 'Debit' },
  ];

  const STATUS_COLORS = { work: 'work', off: 'off', kelly: 'kelly' };

  const state = {
    mode: 'create', // 'create' | 'edit' | 'fork'
    editingId: null, // DB id when mode === 'edit'
    tab: 'basic',
    armedStatus: null,
    pattern: null, // live pattern object
    container: null,
    onBack: null,
    onSaved: null,
    openPopoverIdx: null,
    previewDebounce: null,
  };

  async function mount(container, opts) {
    state.container = container;
    state.onBack = opts.onBack;
    state.onSaved = opts.onSaved;
    state.tab = 'basic';
    state.armedStatus = null;
    state.openPopoverIdx = null;

    if (opts.templateId) {
      const row = await window.khonsu.api.getTemplate(opts.templateId);
      if (row && !row.error) {
        const parsed = safeParse(row.pattern_json) || {};
        if (row.is_builtin && opts.fork) {
          // Editing a copy of a built-in: clone + append " (copy)" to name.
          state.mode = 'fork';
          state.editingId = null;
          state.pattern = { ...parsed, name: `${parsed.name || row.name} (copy)` };
        } else if (row.is_builtin) {
          // Safety: viewing/editing a built-in should always fork.
          state.mode = 'fork';
          state.editingId = null;
          state.pattern = { ...parsed, name: `${parsed.name || row.name} (copy)` };
        } else {
          state.mode = 'edit';
          state.editingId = row.id;
          state.pattern = parsed;
        }
      } else {
        state.mode = 'create';
        state.editingId = null;
        state.pattern = blankPattern();
      }
    } else {
      state.mode = 'create';
      state.editingId = null;
      state.pattern = blankPattern();
    }

    // Normalize essential fields that may be missing
    ensurePatternDefaults(state.pattern);

    document.body.setAttribute('data-editor-mode', state.tab);
    renderShell();
    renderCurrentTab();
  }

  function blankPattern() {
    return {
      name: '',
      department: '',
      shortName: '',
      category: 'firstResponder',
      patternType: 'platoon',
      platoons: [],
      platoonOffsets: {},
      anchorDate: null,
      shiftStart: '07:00',
      shiftType: 'day',
      shiftDurationHours: 12,
      cycleLengthDays: 7,
      days: [],
      leaveTypes: ['vacation', 'sick', 'comp'],
      holidays: [],
      notes: '',
    };
  }

  function ensurePatternDefaults(p) {
    if (!p.cycleLengthDays || p.cycleLengthDays < 1) p.cycleLengthDays = 7;
    if (!Array.isArray(p.days)) p.days = [];
    if (!Array.isArray(p.platoons)) p.platoons = [];
    if (!p.platoonOffsets || typeof p.platoonOffsets !== 'object') p.platoonOffsets = {};
    if (!Array.isArray(p.leaveTypes)) p.leaveTypes = ['vacation', 'sick', 'comp'];
    if (!Array.isArray(p.holidays)) p.holidays = [];
    if (!p.shiftStart) p.shiftStart = '07:00';
    if (!p.shiftDurationHours) p.shiftDurationHours = 12;
    if (!p.category) p.category = 'firstResponder';
    if (!p.patternType) p.patternType = 'platoon';

    // Normalize days array to match cycleLengthDays
    const existing = new Map(p.days.map((d) => [d.day, d]));
    const newDays = [];
    for (let i = 0; i < p.cycleLengthDays; i++) {
      if (existing.has(i)) newDays.push(existing.get(i));
      else newDays.push({ day: i, status: 'off' });
    }
    p.days = newDays;
  }

  function renderShell() {
    const titleText = state.mode === 'edit' ? 'Edit template'
      : state.mode === 'fork' ? 'Edit a copy'
      : 'Create template';
    const subText = state.mode === 'edit'
      ? `Editing "${state.pattern.name}"`
      : state.mode === 'fork'
      ? 'Saving will create a NEW custom template. The original stays intact.'
      : 'Design a work rotation — Khonsu handles the math.';

    state.container.innerHTML = `
      <div class="editor-shell">
        <div class="editor-topbar">
          <button id="ed-back">‹ Back</button>
          <div>
            <div class="title">${escapeHtml(titleText)}</div>
            <div class="sub">${escapeHtml(subText)}</div>
          </div>
          <div class="actions">
            <button id="ed-discard">Discard</button>
            <button class="primary" id="ed-save">Save template</button>
          </div>
        </div>

        <div class="editor-tabs" role="tablist">
          <button class="editor-tab" role="tab" data-tab="basic">Basic</button>
          <button class="editor-tab" role="tab" data-tab="advanced">Advanced</button>
        </div>

        <div id="ed-body"></div>
      </div>
    `;
    state.container.querySelector('#ed-back').addEventListener('click', () => {
      if (state.onBack) state.onBack();
    });
    state.container.querySelector('#ed-discard').addEventListener('click', () => {
      if (confirm('Discard all changes?')) {
        if (state.onBack) state.onBack();
      }
    });
    state.container.querySelector('#ed-save').addEventListener('click', doSave);
    state.container.querySelectorAll('.editor-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.tab = btn.dataset.tab;
        document.body.setAttribute('data-editor-mode', state.tab);
        updateTabStyles();
        renderCurrentTab();
      });
    });
    updateTabStyles();
  }

  function updateTabStyles() {
    state.container.querySelectorAll('.editor-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === state.tab);
    });
  }

  function renderCurrentTab() {
    const body = state.container.querySelector('#ed-body');
    body.innerHTML = '';
    body.appendChild(buildBasicSection());
    if (state.tab === 'advanced') {
      body.appendChild(buildAdvancedSection());
    }
    body.appendChild(buildCycleSection());
    if (state.tab === 'advanced') {
      body.appendChild(buildHolidaysSection());
      body.appendChild(buildNotesSection());
    }
    body.appendChild(buildPreviewSection());
    schedulePreviewRender();
  }

  // ---------- Basic section ----------

  function buildBasicSection() {
    const sec = document.createElement('div');
    sec.className = 'editor-section';
    sec.innerHTML = `
      <h3>Template info</h3>
      <div class="form-grid">
        <div class="full">
          <label for="ed-name">Name</label>
          <input id="ed-name" type="text" placeholder="e.g., KCFD — 24/48 Platoon B" value="${escapeAttr(state.pattern.name || '')}" />
          <div class="field-error" id="err-name">Name is required.</div>
        </div>
        <div>
          <label for="ed-department">Department (optional)</label>
          <input id="ed-department" type="text" placeholder="e.g., Kansas City Fire" value="${escapeAttr(state.pattern.department || '')}" />
        </div>
        <div>
          <label for="ed-shortname">Short label (optional)</label>
          <input id="ed-shortname" type="text" placeholder="e.g., KCFD" value="${escapeAttr(state.pattern.shortName || '')}" />
        </div>
        <div>
          <label for="ed-category">Category</label>
          <select id="ed-category">
            ${CATEGORIES.map((c) => `<option value="${c.value}" ${c.value === state.pattern.category ? 'selected' : ''}>${c.label}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="ed-cycle-length">Cycle length (days)</label>
          <input id="ed-cycle-length" type="number" min="1" max="60" value="${state.pattern.cycleLengthDays}" />
          <div class="field-error" id="err-cycle">Cycle must be between 1 and 60 days.</div>
        </div>
        <div>
          <label for="ed-shift-start">Shift start time</label>
          <input id="ed-shift-start" type="time" value="${escapeAttr(state.pattern.shiftStart)}" />
        </div>
        <div>
          <label for="ed-shift-duration">Shift duration (hours)</label>
          <input id="ed-shift-duration" type="number" min="0.5" max="168" step="0.5" value="${state.pattern.shiftDurationHours}" />
          <div class="field-error" id="err-duration">Duration must be between 0.5 and 168 hours (one week).</div>
          <div class="muted small" style="margin-top: 4px;">Most shifts are 8, 12, or 24 hours. Extended on-call shifts (e.g., weekend coverage Fri 5 PM → Mon 7 AM = 62 hours) are allowed.</div>
        </div>
        <div>
          <label for="ed-shift-type">Default shift type</label>
          <select id="ed-shift-type">
            <option value="day" ${state.pattern.shiftType === 'day' ? 'selected' : ''}>☀ Day</option>
            <option value="night" ${state.pattern.shiftType === 'night' ? 'selected' : ''}>☾ Night</option>
          </select>
        </div>
      </div>
    `;

    sec.querySelector('#ed-name').addEventListener('input', (e) => {
      state.pattern.name = e.target.value;
      setError('err-name', false);
    });
    sec.querySelector('#ed-department').addEventListener('input', (e) => {
      state.pattern.department = e.target.value || null;
    });
    sec.querySelector('#ed-shortname').addEventListener('input', (e) => {
      state.pattern.shortName = e.target.value;
    });
    sec.querySelector('#ed-category').addEventListener('change', (e) => {
      state.pattern.category = e.target.value;
    });
    sec.querySelector('#ed-cycle-length').addEventListener('change', (e) => {
      handleCycleLengthChange(parseInt(e.target.value, 10));
    });
    sec.querySelector('#ed-shift-start').addEventListener('change', (e) => {
      state.pattern.shiftStart = e.target.value;
      schedulePreviewRender();
    });
    sec.querySelector('#ed-shift-duration').addEventListener('change', (e) => {
      const v = parseFloat(e.target.value);
      state.pattern.shiftDurationHours = isNaN(v) ? 12 : v;
      schedulePreviewRender();
    });
    sec.querySelector('#ed-shift-type').addEventListener('change', (e) => {
      state.pattern.shiftType = e.target.value;
      schedulePreviewRender();
    });

    return sec;
  }

  // ---------- Advanced section ----------

  function buildAdvancedSection() {
    const sec = document.createElement('div');
    sec.className = 'editor-section';
    const p = state.pattern;
    const opts = p.shiftOptions || [];
    sec.innerHTML = `
      <h3>Advanced shift options</h3>
      <p class="muted small" style="margin: 0;">Power-user fields. Most templates don't need these.</p>
      <div class="form-grid">
        <div>
          <label for="ed-pattern-type">Pattern type</label>
          <select id="ed-pattern-type">
            <option value="platoon" ${p.patternType === 'platoon' ? 'selected' : ''}>Platoon / fixed cycle</option>
            <option value="manual" ${p.patternType === 'manual' ? 'selected' : ''}>Manual / self-scheduled</option>
          </select>
          <div class="muted small" style="margin-top: 4px;">Manual = blank calendar, tap days to add shifts. Cycle days are ignored.</div>
        </div>
        <div>
          <label>Shift options (wizard picker)</label>
          <div class="inline-row">
            <label class="leave-check"><input type="checkbox" id="ed-opt-day" ${opts.includes('day') ? 'checked' : ''}/> Day</label>
            <label class="leave-check"><input type="checkbox" id="ed-opt-night" ${opts.includes('night') ? 'checked' : ''}/> Night</label>
          </div>
          <div class="muted small" style="margin-top: 4px;">Check both to let users pick day or night during wizard setup.</div>
        </div>
        <div>
          <label for="ed-day-start">Day shift start (for wizard picker)</label>
          <input id="ed-day-start" type="time" value="${escapeAttr(p.dayShiftStart || '07:00')}" />
        </div>
        <div>
          <label for="ed-night-start">Night shift start (for wizard picker)</label>
          <input id="ed-night-start" type="time" value="${escapeAttr(p.nightShiftStart || '19:00')}" />
        </div>
      </div>
    `;
    sec.querySelector('#ed-pattern-type').addEventListener('change', (e) => {
      p.patternType = e.target.value;
      schedulePreviewRender();
    });
    sec.querySelector('#ed-opt-day').addEventListener('change', (e) => {
      updateShiftOption('day', e.target.checked);
    });
    sec.querySelector('#ed-opt-night').addEventListener('change', (e) => {
      updateShiftOption('night', e.target.checked);
    });
    sec.querySelector('#ed-day-start').addEventListener('change', (e) => {
      p.dayShiftStart = e.target.value;
    });
    sec.querySelector('#ed-night-start').addEventListener('change', (e) => {
      p.nightShiftStart = e.target.value;
    });
    return sec;
  }

  function updateShiftOption(opt, checked) {
    const p = state.pattern;
    const set = new Set(p.shiftOptions || []);
    if (checked) set.add(opt); else set.delete(opt);
    p.shiftOptions = set.size ? Array.from(set) : undefined;
    if (!p.shiftOptions) delete p.shiftOptions;
  }

  // ---------- Cycle section (palette + grid + platoons + leave types) ----------

  function buildCycleSection() {
    const sec = document.createElement('div');
    sec.className = 'editor-section';
    sec.innerHTML = `
      <h3>Cycle days</h3>
      <p class="muted small" style="margin: 0;">Drag a status block onto a day, or tap a block to arm it then tap days to paint.</p>
      <div class="palette-and-grid">
        <div class="status-palette">
          <div class="palette-label">Palette</div>
          <button type="button" class="palette-block work" draggable="true" data-status="work">
            <span class="swatch"></span><span>Work</span>
          </button>
          <button type="button" class="palette-block off" draggable="true" data-status="off">
            <span class="swatch"></span><span>Off</span>
          </button>
          <button type="button" class="palette-block kelly" draggable="true" data-status="kelly">
            <span class="swatch"></span><span>Kelly</span>
          </button>
          <div class="palette-help">Mouse: drag onto a day. Touch: tap to arm, then tap days. Tap armed block again to disarm.</div>
        </div>
        <div class="cycle-grid" id="ed-cycle-grid"></div>
      </div>

      <h3 style="margin-top: var(--space-3);">Platoons (optional)</h3>
      <p class="muted small" style="margin: 0;">Leave empty for a single schedule. Add platoons if multiple groups rotate offset from each other.</p>
      <div class="platoon-row" id="ed-platoons"></div>

      <h3 style="margin-top: var(--space-3);">Leave types</h3>
      <p class="muted small" style="margin: 0;">Which balances show up in the tracker for users on this template.</p>
      <div class="leave-checks" id="ed-leave-types"></div>
    `;
    renderPalette(sec);
    renderCycleGrid(sec);
    renderPlatoons(sec);
    renderLeaveTypes(sec);
    return sec;
  }

  function renderPalette(root) {
    root.querySelectorAll('.palette-block').forEach((btn) => {
      const status = btn.dataset.status;

      // Drag
      btn.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/status', status);
        e.dataTransfer.effectAllowed = 'copy';
      });

      // Tap-to-arm
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        if (state.armedStatus === status) {
          state.armedStatus = null;
        } else {
          state.armedStatus = status;
        }
        root.querySelectorAll('.palette-block').forEach((b) => {
          b.classList.toggle('armed', b.dataset.status === state.armedStatus);
        });
      });
    });
  }

  function renderCycleGrid(root) {
    const grid = root.querySelector('#ed-cycle-grid');
    grid.innerHTML = '';
    for (let i = 0; i < state.pattern.cycleLengthDays; i++) {
      const def = state.pattern.days.find((d) => d.day === i) || { day: i, status: 'off' };
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `cycle-day status-${def.status}`;
      cell.dataset.idx = String(i);
      const hasOverride = def.shiftStart || def.shiftType || def.shiftDurationHours;
      cell.innerHTML = `
        <div class="day-idx">${i}</div>
        <div class="day-status">${def.status.toUpperCase()}</div>
        ${hasOverride ? '<div class="override-indicator">⚙</div>' : ''}
        <button type="button" class="gear" aria-label="Per-day overrides" tabindex="-1">⚙</button>
      `;

      // Click: if armed, paint
      cell.addEventListener('click', (e) => {
        if (e.target.classList.contains('gear')) return;
        if (state.armedStatus) {
          setDayStatus(i, state.armedStatus);
        }
      });

      // Drag-drop targets
      cell.addEventListener('dragover', (e) => {
        e.preventDefault();
        cell.classList.add('drop-target');
      });
      cell.addEventListener('dragleave', () => {
        cell.classList.remove('drop-target');
      });
      cell.addEventListener('drop', (e) => {
        e.preventDefault();
        cell.classList.remove('drop-target');
        const status = e.dataTransfer.getData('text/status');
        if (status && STATUS_COLORS[status]) {
          setDayStatus(i, status);
        }
      });

      const gearBtn = cell.querySelector('.gear');
      gearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openOverridePopover(i, cell);
      });

      grid.appendChild(cell);
    }
  }

  function setDayStatus(idx, status) {
    const d = state.pattern.days.find((x) => x.day === idx);
    if (d) {
      d.status = status;
    } else {
      state.pattern.days.push({ day: idx, status });
    }
    // Re-render just the affected cell for snappiness
    const cell = state.container.querySelector(`.cycle-day[data-idx="${idx}"]`);
    if (cell) {
      cell.className = `cycle-day status-${status}`;
      const statusEl = cell.querySelector('.day-status');
      if (statusEl) statusEl.textContent = status.toUpperCase();
    }
    schedulePreviewRender();
  }

  function renderPlatoons(root) {
    const host = root.querySelector('#ed-platoons');
    host.innerHTML = '';
    (state.pattern.platoons || []).forEach((name, idx) => {
      const offset = state.pattern.platoonOffsets[name] != null ? state.pattern.platoonOffsets[name] : idx;
      const pill = document.createElement('span');
      pill.className = 'platoon-pill';
      pill.innerHTML = `
        <input type="text" value="${escapeAttr(name)}" data-role="name" aria-label="Platoon name" />
        <span class="muted small">+</span>
        <input type="number" class="offset-input" value="${offset}" min="0" data-role="offset" aria-label="Offset days" />
        <button type="button" class="remove" aria-label="Remove platoon">×</button>
      `;
      const nameEl = pill.querySelector('[data-role="name"]');
      const offsetEl = pill.querySelector('[data-role="offset"]');
      nameEl.addEventListener('change', () => {
        const newName = nameEl.value.trim();
        if (!newName) { nameEl.value = name; return; }
        const oldOffset = state.pattern.platoonOffsets[name];
        delete state.pattern.platoonOffsets[name];
        state.pattern.platoons[idx] = newName;
        state.pattern.platoonOffsets[newName] = oldOffset;
        renderPlatoons(root);
        schedulePreviewRender();
      });
      offsetEl.addEventListener('change', () => {
        const v = parseInt(offsetEl.value, 10);
        if (!Number.isFinite(v)) return;
        state.pattern.platoonOffsets[name] = Math.max(0, Math.min(v, state.pattern.cycleLengthDays - 1));
        offsetEl.value = state.pattern.platoonOffsets[name];
        schedulePreviewRender();
      });
      pill.querySelector('.remove').addEventListener('click', () => {
        state.pattern.platoons.splice(idx, 1);
        delete state.pattern.platoonOffsets[name];
        renderPlatoons(root);
        schedulePreviewRender();
      });
      host.appendChild(pill);
    });
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'platoon-add';
    addBtn.textContent = '+ Add platoon';
    addBtn.addEventListener('click', () => {
      const existingNames = new Set(state.pattern.platoons);
      // Pick next alphabetical letter not already used
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      let newName = '';
      for (const letter of letters) {
        if (!existingNames.has(letter)) { newName = letter; break; }
      }
      if (!newName) newName = `P${state.pattern.platoons.length + 1}`;
      state.pattern.platoons.push(newName);
      state.pattern.platoonOffsets[newName] = state.pattern.platoons.length - 1;
      renderPlatoons(root);
      schedulePreviewRender();
    });
    host.appendChild(addBtn);
  }

  function renderLeaveTypes(root) {
    const host = root.querySelector('#ed-leave-types');
    host.innerHTML = '';
    const current = new Set(state.pattern.leaveTypes || []);
    for (const lt of LEAVE_TYPES) {
      const label = document.createElement('label');
      label.className = 'leave-check';
      label.innerHTML = `
        <input type="checkbox" ${current.has(lt.key) ? 'checked' : ''} data-lt="${lt.key}"/>
        <span>${lt.label}</span>
      `;
      label.querySelector('input').addEventListener('change', (e) => {
        if (e.target.checked) current.add(lt.key);
        else current.delete(lt.key);
        state.pattern.leaveTypes = Array.from(current);
      });
      host.appendChild(label);
    }
  }

  // ---------- Holidays section ----------

  function buildHolidaysSection() {
    const sec = document.createElement('div');
    sec.className = 'editor-section';
    sec.innerHTML = `
      <h3>Holidays (MM-DD, optional)</h3>
      <p class="muted small" style="margin: 0;">Work shifts on these dates auto-accrue 1 debit day. Only applies if the Debit leave type is enabled.</p>
      <div class="holidays-list" id="ed-holidays"></div>
      <div class="inline-row">
        <button type="button" id="ed-add-holiday">+ Add holiday</button>
      </div>
    `;
    renderHolidays(sec);
    sec.querySelector('#ed-add-holiday').addEventListener('click', () => {
      state.pattern.holidays.push('01-01');
      renderHolidays(sec);
    });
    return sec;
  }

  function renderHolidays(root) {
    const host = root.querySelector('#ed-holidays');
    host.innerHTML = '';
    state.pattern.holidays.forEach((h, idx) => {
      const row = document.createElement('div');
      row.className = 'holiday-row';
      row.innerHTML = `
        <input type="text" placeholder="MM-DD" value="${escapeAttr(h)}" maxlength="5" pattern="[0-9]{2}-[0-9]{2}" />
        <button type="button" class="danger">Remove</button>
      `;
      row.querySelector('input').addEventListener('change', (e) => {
        state.pattern.holidays[idx] = e.target.value;
      });
      row.querySelector('button').addEventListener('click', () => {
        state.pattern.holidays.splice(idx, 1);
        renderHolidays(root);
      });
      host.appendChild(row);
    });
  }

  // ---------- Notes section ----------

  function buildNotesSection() {
    const sec = document.createElement('div');
    sec.className = 'editor-section';
    sec.innerHTML = `
      <h3>Notes (optional)</h3>
      <textarea id="ed-notes" placeholder="Describe this rotation for yourself or future contributors…">${escapeHtml(state.pattern.notes || '')}</textarea>
    `;
    sec.querySelector('#ed-notes').addEventListener('input', (e) => {
      state.pattern.notes = e.target.value;
    });
    return sec;
  }

  // ---------- Preview ----------

  function buildPreviewSection() {
    const sec = document.createElement('div');
    sec.className = 'editor-section';
    sec.innerHTML = `
      <h3>Live preview — next 14 days</h3>
      <p class="muted small" style="margin: 0;">Uses ${state.pattern.platoons[0] ? `the first platoon ("${escapeHtml(state.pattern.platoons[0])}")` : 'a single schedule'}, anchored at today. Refreshes as you edit.</p>
      <div class="editor-preview" id="ed-preview"></div>
    `;
    return sec;
  }

  function schedulePreviewRender() {
    if (state.previewDebounce) clearTimeout(state.previewDebounce);
    state.previewDebounce = setTimeout(renderPreview, 90);
  }

  function renderPreview() {
    const host = state.container.querySelector('#ed-preview');
    if (!host) return;
    host.innerHTML = '';
    const today = new Date();
    const startIso = `${today.getFullYear()}-${pad2(today.getMonth() + 1)}-${pad2(today.getDate())}`;
    // Manual pattern preview is always off — show that explicitly.
    if (state.pattern.patternType === 'manual') {
      for (let i = 0; i < 14; i++) {
        const c = document.createElement('div');
        c.className = 'preview-cell off';
        c.textContent = `${i}`;
        host.appendChild(c);
      }
      return;
    }

    // Use the same engine the app uses. Patch up a profile stub.
    const previewPattern = { ...state.pattern, anchorDate: startIso };
    const profile = {
      platoon: state.pattern.platoons[0] || null,
      personal_anchor_date: startIso,
      shift_type: state.pattern.shiftType || null,
    };
    for (let i = 0; i < 14; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() + i);
      const dateIso = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      const status = previewStatus(dateIso, profile, previewPattern);
      const c = document.createElement('div');
      c.className = `preview-cell ${status}`;
      c.textContent = `${d.getDate()}`;
      host.appendChild(c);
    }
  }

  // Mini re-implementation of engine for preview — avoids round-trip cost and
  // keeps preview responsive. Matches shiftEngine.js semantics.
  function previewStatus(dateIso, profile, pattern) {
    if (!pattern) return 'off';
    if (pattern.patternType === 'manual') return 'off';
    const anchor = pattern.anchorDate;
    if (!anchor) return 'off';
    const cycleLen = pattern.cycleLengthDays;
    if (!cycleLen || cycleLen <= 0) return 'off';
    const a = parseIsoUtc(anchor);
    const b = parseIsoUtc(dateIso);
    if (!a || !b) return 'off';
    let offset = Math.round((b - a) / 86400000);
    const platoonOffset = (profile.platoon && pattern.platoonOffsets[profile.platoon] != null)
      ? pattern.platoonOffsets[profile.platoon] : 0;
    let adjusted = offset - platoonOffset;
    if (adjusted < 0) {
      const bump = Math.ceil(Math.abs(adjusted) / cycleLen);
      adjusted += bump * cycleLen;
    }
    const cyclePos = adjusted % cycleLen;
    const dayDef = (pattern.days || []).find((d) => d.day === cyclePos);
    return (dayDef && dayDef.status) || 'off';
  }

  function parseIsoUtc(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
    if (!m) return null;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  // ---------- Cycle length change ----------

  function handleCycleLengthChange(newLen) {
    const p = state.pattern;
    if (!Number.isFinite(newLen) || newLen < 1 || newLen > 60) {
      setError('err-cycle', true);
      return;
    }
    setError('err-cycle', false);
    const oldLen = p.cycleLengthDays;

    if (newLen < oldLen) {
      // Check if any day being dropped has a non-off status or per-day override
      const losing = p.days.filter((d) => d.day >= newLen);
      const meaningful = losing.some((d) => d.status !== 'off' || d.shiftStart || d.shiftType || d.shiftDurationHours);
      if (meaningful) {
        if (!confirm(`Reducing cycle length will remove days ${newLen} through ${oldLen - 1}. Their status and any overrides will be lost. Continue?`)) {
          const field = state.container.querySelector('#ed-cycle-length');
          if (field) field.value = oldLen;
          return;
        }
      }
      // Clamp platoon offsets
      for (const name of Object.keys(p.platoonOffsets)) {
        if (p.platoonOffsets[name] >= newLen) {
          p.platoonOffsets[name] = newLen - 1;
        }
      }
    }

    p.cycleLengthDays = newLen;
    ensurePatternDefaults(p);
    // Re-render only cycle grid & platoons & preview
    renderCurrentTab();
  }

  // ---------- Per-day override popover (Advanced) ----------

  function openOverridePopover(idx, anchorCell) {
    closeOverridePopover();
    const day = state.pattern.days.find((d) => d.day === idx);
    if (!day) return;

    const pop = document.createElement('div');
    pop.className = 'override-popover';
    pop.innerHTML = `
      <label for="pop-start">Override start time</label>
      <input id="pop-start" type="time" value="${escapeAttr(day.shiftStart || '')}" />

      <label for="pop-type">Shift type</label>
      <select id="pop-type">
        <option value="">Inherit default</option>
        <option value="day" ${day.shiftType === 'day' ? 'selected' : ''}>☀ Day</option>
        <option value="night" ${day.shiftType === 'night' ? 'selected' : ''}>☾ Night</option>
      </select>

      <label for="pop-duration">Duration (hours)</label>
      <input id="pop-duration" type="number" min="0.5" max="168" step="0.5" value="${day.shiftDurationHours || ''}" placeholder="(inherit)" />

      <div class="popover-actions">
        <button type="button" id="pop-clear">Clear all overrides</button>
        <button type="button" class="primary" id="pop-done">Done</button>
      </div>
    `;
    anchorCell.style.position = 'relative';
    anchorCell.appendChild(pop);
    state.openPopoverIdx = idx;

    pop.addEventListener('click', (e) => e.stopPropagation());

    const close = () => closeOverridePopover();
    document.addEventListener('click', close, { once: true });

    pop.querySelector('#pop-start').addEventListener('change', (e) => {
      day.shiftStart = e.target.value || undefined;
      if (!day.shiftStart) delete day.shiftStart;
      updateCellOverrideIndicator(idx);
    });
    pop.querySelector('#pop-type').addEventListener('change', (e) => {
      day.shiftType = e.target.value || undefined;
      if (!day.shiftType) delete day.shiftType;
      updateCellOverrideIndicator(idx);
    });
    pop.querySelector('#pop-duration').addEventListener('change', (e) => {
      const v = parseFloat(e.target.value);
      if (Number.isFinite(v) && v > 0 && v <= 168) {
        day.shiftDurationHours = v;
      } else {
        delete day.shiftDurationHours;
      }
      updateCellOverrideIndicator(idx);
    });
    pop.querySelector('#pop-clear').addEventListener('click', (e) => {
      e.stopPropagation();
      delete day.shiftStart;
      delete day.shiftType;
      delete day.shiftDurationHours;
      updateCellOverrideIndicator(idx);
      closeOverridePopover();
    });
    pop.querySelector('#pop-done').addEventListener('click', (e) => {
      e.stopPropagation();
      closeOverridePopover();
    });
  }

  function closeOverridePopover() {
    const existing = state.container.querySelector('.override-popover');
    if (existing) existing.remove();
    state.openPopoverIdx = null;
  }

  function updateCellOverrideIndicator(idx) {
    const cell = state.container.querySelector(`.cycle-day[data-idx="${idx}"]`);
    if (!cell) return;
    const day = state.pattern.days.find((d) => d.day === idx);
    const has = day && (day.shiftStart || day.shiftType || day.shiftDurationHours);
    let indicator = cell.querySelector('.override-indicator');
    if (has && !indicator) {
      indicator = document.createElement('div');
      indicator.className = 'override-indicator';
      indicator.textContent = '⚙';
      cell.appendChild(indicator);
    } else if (!has && indicator) {
      indicator.remove();
    }
    schedulePreviewRender();
  }

  // ---------- Save ----------

  async function doSave() {
    if (!validateBeforeSave()) return;

    // Strip empty optional fields to keep JSON clean
    const p = { ...state.pattern };
    if (!p.department) delete p.department;
    if (!p.shortName) delete p.shortName;
    if (!p.notes) delete p.notes;
    if (!p.holidays || p.holidays.length === 0) delete p.holidays;
    if (!p.platoons || p.platoons.length === 0) {
      delete p.platoons;
      delete p.platoonOffsets;
    }
    if (!p.shiftOptions) delete p.shiftOptions;
    if (!p.dayShiftStart) delete p.dayShiftStart;
    if (!p.nightShiftStart) delete p.nightShiftStart;

    const payload = {
      id: state.mode === 'edit' ? state.editingId : null,
      pattern: p,
    };
    const result = await window.khonsu.api.saveTemplate(payload);
    if (result.error) {
      window.khonsu.toast(`Save failed: ${result.error}`, 'error');
      return;
    }
    window.khonsu.toast(result.action === 'updated' ? 'Template updated' : 'Template created', 'info');
    if (state.onSaved) state.onSaved();
  }

  function validateBeforeSave() {
    let ok = true;
    const p = state.pattern;
    if (!p.name || !p.name.trim()) {
      setError('err-name', true);
      ok = false;
    }
    if (!Number.isFinite(p.cycleLengthDays) || p.cycleLengthDays < 1 || p.cycleLengthDays > 60) {
      setError('err-cycle', true);
      ok = false;
    }
    if (!Number.isFinite(p.shiftDurationHours) || p.shiftDurationHours <= 0 || p.shiftDurationHours > 168) {
      setError('err-duration', true);
      ok = false;
    }
    if (!/^\d{2}:\d{2}$/.test(p.shiftStart || '')) {
      window.khonsu.toast('Shift start must be HH:MM format', 'warn');
      ok = false;
    }
    if (p.patternType !== 'manual') {
      const hasWork = (p.days || []).some((d) => d.status === 'work');
      if (!hasWork) {
        window.khonsu.toast('At least one cycle day must be marked Work', 'warn');
        ok = false;
      }
    }
    // Platoon uniqueness + offset range
    if (p.platoons && p.platoons.length) {
      if (new Set(p.platoons).size !== p.platoons.length) {
        window.khonsu.toast('Platoon names must be unique', 'warn');
        ok = false;
      }
      for (const [name, off] of Object.entries(p.platoonOffsets || {})) {
        if (!Number.isFinite(off) || off < 0 || off >= p.cycleLengthDays) {
          window.khonsu.toast(`Platoon "${name}" has an out-of-range offset`, 'warn');
          ok = false;
          break;
        }
      }
    }
    return ok;
  }

  function setError(id, on) {
    const el = state.container.querySelector('#' + id);
    if (el) el.classList.toggle('show', !!on);
  }

  function escapeHtml(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  }
  function escapeAttr(s) { return escapeHtml(s); }
  function safeParse(s) { try { return JSON.parse(s); } catch { return null; } }

  window.KhonsuTemplateEditor = { mount };
})();
