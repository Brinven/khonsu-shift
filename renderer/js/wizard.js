(() => {
  const CATEGORY_LABELS = {
    firstResponder: 'Fire / EMS',
    healthcare: 'Healthcare / Nursing',
    selfScheduled: 'Self-Scheduled',
    other: 'Other',
  };
  const CATEGORY_ORDER = ['firstResponder', 'healthcare', 'selfScheduled', 'other'];

  const state = {
    step: 1,
    templates: [],
    selectedTemplate: null,
    selectedPattern: null,
    selectedPlatoon: null,
    selectedShiftType: null,
    anchorDate: null,
    balances: { vac_hours: 0, sick_hours: 0, comp_hours: 0, debit_days: 0 },
    expandedGroups: new Set(), // group keys currently expanded in step 1
    onDone: null,
    container: null,
  };

  async function mount(container, { onDone }) {
    state.container = container;
    state.onDone = onDone;
    Object.assign(state, {
      step: 1,
      selectedTemplate: null,
      selectedPattern: null,
      selectedPlatoon: null,
      selectedShiftType: null,
      anchorDate: null,
      balances: { vac_hours: 0, sick_hours: 0, comp_hours: 0, debit_days: 0 },
      expandedGroups: new Set(),
    });

    state.templates = await window.khonsu.api.getTemplates();
    renderShell();
    renderStep();
  }

  function renderShell() {
    state.container.innerHTML = `
      <div class="wizard-shell">
        <div class="wizard-header">
          <h1>Khonsu</h1>
          <div class="tagline">A shift calendar that understands how you actually work.</div>
        </div>
        <div class="wizard-steps" id="wiz-steps"></div>
        <div class="wizard-card" id="wiz-card"></div>
      </div>
    `;
  }

  // --- Dynamic step planner: which steps apply for the selected template? ---

  function activeSteps() {
    const pattern = state.selectedPattern;
    const steps = ['template'];
    if (pattern && pattern.patternType === 'platoon' && (pattern.platoons || []).length > 1) {
      steps.push('platoon');
    }
    if (pattern && Array.isArray(pattern.shiftOptions) && pattern.shiftOptions.length > 1) {
      steps.push('shiftType');
    }
    if (pattern && pattern.patternType !== 'manual') {
      steps.push('anchor');
    }
    steps.push('balances');
    steps.push('done');
    return steps;
  }

  function currentStepName() {
    return activeSteps()[state.step - 1];
  }

  function goTo(stepName) {
    const steps = activeSteps();
    const idx = steps.indexOf(stepName);
    if (idx === -1) return;
    state.step = idx + 1;
    renderStep();
  }

  function goNext() {
    state.step += 1;
    renderStep();
  }

  function goBack() {
    state.step = Math.max(1, state.step - 1);
    renderStep();
  }

  function renderStepsIndicator() {
    const container = document.getElementById('wiz-steps');
    const steps = activeSteps();
    container.innerHTML = steps.map((_, i) => {
      const n = i + 1;
      const cls = n === state.step ? 'active' : (n < state.step ? 'done' : '');
      return `<div class="dot ${cls}"></div>`;
    }).join('');
  }

  function renderStep() {
    renderStepsIndicator();
    const card = document.getElementById('wiz-card');
    const name = currentStepName();
    switch (name) {
      case 'template': return renderTemplateStep(card);
      case 'platoon': return renderPlatoonStep(card);
      case 'shiftType': return renderShiftTypeStep(card);
      case 'anchor': return renderAnchorStep(card);
      case 'balances': return renderBalancesStep(card);
      case 'done': return renderDoneStep(card);
      default: return renderTemplateStep(card);
    }
  }

  // --- Step: template picker (category grouped) ---

  function renderTemplateStep(card) {
    const byCategory = { firstResponder: [], healthcare: [], selfScheduled: [], other: [] };
    for (const t of state.templates) {
      let cat = 'other';
      try {
        const p = JSON.parse(t.pattern_json);
        cat = p.category || 'firstResponder';
      } catch { cat = 'firstResponder'; }
      if (!byCategory[cat]) byCategory[cat] = [];
      byCategory[cat].push(t);
    }

    const customTemplates = state.templates.filter((t) => !t.is_builtin);

    // Build group data: [{ key, label, entries }, ...]
    const groups = [];
    for (const cat of CATEGORY_ORDER) {
      const entries = byCategory[cat].filter((t) => t.is_builtin);
      if (!entries.length) continue;
      groups.push({ key: cat, label: CATEGORY_LABELS[cat], entries });
    }
    if (customTemplates.length) {
      groups.push({ key: 'custom', label: 'Your custom templates', entries: customTemplates });
    }

    const groupsHtml = groups.map((g) => {
      const expanded = state.expandedGroups.has(g.key);
      return `
        <div class="wizard-group ${expanded ? 'expanded' : 'collapsed'}" data-group="${g.key}">
          <button type="button" class="wizard-group-header" aria-expanded="${expanded}">
            <span class="chevron">${expanded ? '▾' : '▸'}</span>
            <span class="group-title">${escapeHtml(g.label)}</span>
            <span class="group-count">${g.entries.length}</span>
          </button>
          <div class="wizard-group-body">
            ${g.entries.map((t) => choiceHtml(t)).join('')}
          </div>
        </div>
      `;
    }).join('');

    card.innerHTML = `
      <h2>Pick your work pattern</h2>
      <p class="hint">Tap a category to see the templates in it. Pick the closest match — you can always re-run setup later.</p>
      <div class="wizard-choice-list">${groupsHtml}</div>
      <div class="wizard-actions">
        <div></div>
        <button class="primary" id="wiz-next" disabled>Next</button>
      </div>
    `;

    // Header click = toggle expand/collapse
    card.querySelectorAll('.wizard-group-header').forEach((header) => {
      header.addEventListener('click', () => {
        const groupEl = header.closest('.wizard-group');
        const key = groupEl.dataset.group;
        if (state.expandedGroups.has(key)) {
          state.expandedGroups.delete(key);
          groupEl.classList.remove('expanded');
          groupEl.classList.add('collapsed');
          header.setAttribute('aria-expanded', 'false');
          const chev = header.querySelector('.chevron');
          if (chev) chev.textContent = '▸';
        } else {
          state.expandedGroups.add(key);
          groupEl.classList.remove('collapsed');
          groupEl.classList.add('expanded');
          header.setAttribute('aria-expanded', 'true');
          const chev = header.querySelector('.chevron');
          if (chev) chev.textContent = '▾';
        }
      });
    });

    card.querySelectorAll('.wizard-choice').forEach((btn) => {
      btn.addEventListener('click', () => {
        card.querySelectorAll('.wizard-choice').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        const id = parseInt(btn.dataset.id, 10);
        state.selectedTemplate = state.templates.find((t) => t.id === id);
        state.selectedPattern = JSON.parse(state.selectedTemplate.pattern_json);
        // Reset downstream state when template changes
        state.selectedPlatoon = null;
        state.selectedShiftType = state.selectedPattern.shiftType || null;
        state.anchorDate = null;
        card.querySelector('#wiz-next').disabled = false;
      });
    });

    card.querySelector('#wiz-next').addEventListener('click', () => {
      if (!state.selectedTemplate) return;
      // Auto-select single platoon if only one
      if (state.selectedPattern.patternType === 'platoon'
          && (state.selectedPattern.platoons || []).length === 1) {
        state.selectedPlatoon = state.selectedPattern.platoons[0];
      }
      goNext();
    });
  }

  function choiceHtml(t) {
    let pattern;
    try { pattern = JSON.parse(t.pattern_json); } catch { pattern = {}; }
    const cycle = pattern.cycleLengthDays ? `${pattern.cycleLengthDays}-day cycle` : '';
    const hours = pattern.shiftDurationHours ? `${pattern.shiftDurationHours}h shifts` : '';
    const descBits = [t.department, cycle, hours].filter(Boolean);
    const desc = descBits.join(' · ') || (t.is_builtin ? 'Built-in preset' : 'Custom');
    return `
      <button class="wizard-choice" type="button" data-id="${t.id}">
        <span class="c-title">${escapeHtml(t.name)}</span>
        <span class="c-desc">${escapeHtml(desc)}${t.is_builtin ? '' : ' · custom'}</span>
      </button>
    `;
  }

  // --- Step: platoon picker ---

  function renderPlatoonStep(card) {
    const pattern = state.selectedPattern;
    const platoons = pattern.platoons || [];
    card.innerHTML = `
      <h2>Pick your platoon</h2>
      <p class="hint">${escapeHtml(pattern.name)} rotates among ${platoons.length} platoons. Pick yours — this determines which days of the cycle are <strong>your</strong> work days.</p>
      <div class="platoon-grid">
        ${platoons.map((p) => `<button type="button" data-platoon="${escapeAttr(p)}">${escapeHtml(p.toUpperCase())}</button>`).join('')}
      </div>
      <div class="wizard-actions">
        <button id="wiz-back">Back</button>
        <button class="primary" id="wiz-next" ${state.selectedPlatoon ? '' : 'disabled'}>Next</button>
      </div>
    `;

    // Pre-select if already chosen
    if (state.selectedPlatoon) {
      const btn = card.querySelector(`[data-platoon="${state.selectedPlatoon}"]`);
      if (btn) btn.classList.add('selected');
    }

    card.querySelectorAll('.platoon-grid button').forEach((btn) => {
      btn.addEventListener('click', () => {
        card.querySelectorAll('.platoon-grid button').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        state.selectedPlatoon = btn.dataset.platoon;
        card.querySelector('#wiz-next').disabled = false;
      });
    });
    card.querySelector('#wiz-back').addEventListener('click', goBack);
    card.querySelector('#wiz-next').addEventListener('click', () => {
      if (!state.selectedPlatoon) return;
      goNext();
    });
  }

  // --- Step: day/night shift type picker ---

  function renderShiftTypeStep(card) {
    const pattern = state.selectedPattern;
    const options = pattern.shiftOptions || [];
    const defaultStarts = {
      day: (pattern.dayShiftStart || '07:00'),
      night: (pattern.nightShiftStart || '19:00'),
    };
    card.innerHTML = `
      <h2>Day or night shift?</h2>
      <p class="hint">Pick the shift type you typically work. This sets your default start time; you can still change individual days from the calendar.</p>
      <div class="shift-type-grid">
        ${options.includes('day') ? `
          <button type="button" class="shift-type-choice" data-type="day">
            <div class="glyph">☀</div>
            <div class="c-title">Day shift</div>
            <div class="c-desc">${defaultStarts.day} start</div>
          </button>` : ''}
        ${options.includes('night') ? `
          <button type="button" class="shift-type-choice" data-type="night">
            <div class="glyph">☾</div>
            <div class="c-title">Night shift</div>
            <div class="c-desc">${defaultStarts.night} start</div>
          </button>` : ''}
      </div>
      <div class="wizard-actions">
        <button id="wiz-back">Back</button>
        <button class="primary" id="wiz-next" ${state.selectedShiftType ? '' : 'disabled'}>Next</button>
      </div>
    `;

    if (state.selectedShiftType) {
      const btn = card.querySelector(`.shift-type-choice[data-type="${state.selectedShiftType}"]`);
      if (btn) btn.classList.add('selected');
    }

    card.querySelectorAll('.shift-type-choice').forEach((btn) => {
      btn.addEventListener('click', () => {
        card.querySelectorAll('.shift-type-choice').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        state.selectedShiftType = btn.dataset.type;
        card.querySelector('#wiz-next').disabled = false;
      });
    });
    card.querySelector('#wiz-back').addEventListener('click', goBack);
    card.querySelector('#wiz-next').addEventListener('click', () => {
      if (!state.selectedShiftType) return;
      goNext();
    });
  }

  // --- Step: anchor date ---

  function renderAnchorStep(card) {
    const pattern = state.selectedPattern;
    const needsPersonalAnchor = !pattern.anchorDate;
    const hint = needsPersonalAnchor
      ? 'Pick the first date YOU are scheduled to work. Khonsu calculates the rest of the cycle from there.'
      : `Template has a default anchor (${pattern.anchorDate}). You can override it by picking a known work day.`;

    const today = window.khonsu.formatDateISO(new Date());

    card.innerHTML = `
      <h2>Anchor date</h2>
      <p class="hint">${hint}</p>
      <label for="anchor-picker">Your first known work day</label>
      <input type="date" id="anchor-picker" value="${state.anchorDate || today}" />
      <div class="muted small" style="margin-top: var(--space-2);">
        Tip: check your station's posted schedule, a recent pay stub, or your unit's calendar for a confirmed work date.
      </div>
      <div class="wizard-actions">
        <button id="wiz-back">Back</button>
        <button class="primary" id="wiz-next">Next</button>
      </div>
    `;

    const input = card.querySelector('#anchor-picker');
    state.anchorDate = state.anchorDate || today;
    input.addEventListener('change', (e) => { state.anchorDate = e.target.value; });
    card.querySelector('#wiz-back').addEventListener('click', goBack);
    card.querySelector('#wiz-next').addEventListener('click', () => {
      if (!state.anchorDate) {
        window.khonsu.toast('Pick an anchor date', 'warn');
        return;
      }
      goNext();
    });
  }

  // --- Step: balances (leaveTypes-aware) ---

  function renderBalancesStep(card) {
    const pattern = state.selectedPattern;
    const leaveTypes = pattern.leaveTypes || ['vacation', 'sick', 'comp', 'debit'];
    const usesPto = leaveTypes.includes('pto');
    const usesVac = leaveTypes.includes('vacation');
    const usesSick = leaveTypes.includes('sick');
    const usesComp = leaveTypes.includes('comp');
    const usesDebit = leaveTypes.includes('debit');

    const fields = [];
    if (usesPto) fields.push({ id: 'bal-pto', label: 'PTO hours', step: '0.5', value: state.balances.vac_hours });
    if (usesVac) fields.push({ id: 'bal-vac', label: 'Vacation hours', step: '0.5', value: state.balances.vac_hours });
    if (usesSick) fields.push({ id: 'bal-sick', label: 'Sick hours', step: '0.5', value: state.balances.sick_hours });
    if (usesComp) fields.push({ id: 'bal-comp', label: 'Comp hours', step: '0.5', value: state.balances.comp_hours });
    if (usesDebit) fields.push({ id: 'bal-debit', label: 'Debit days', step: '1', value: state.balances.debit_days });

    card.innerHTML = `
      <h2>Current leave balances <span class="muted small">(optional)</span></h2>
      <p class="hint">Enter what you have on the books today. Skip any you don't track. You can edit these anytime.</p>
      <div class="leave-grid">
        ${fields.map((f) => `
          <div>
            <label for="${f.id}">${f.label}</label>
            <input id="${f.id}" type="number" step="${f.step}" value="${f.value}" />
          </div>
        `).join('')}
      </div>
      <div class="wizard-actions">
        <button id="wiz-back">Back</button>
        <button class="primary" id="wiz-next">Next</button>
      </div>
    `;
    card.querySelector('#wiz-back').addEventListener('click', goBack);
    card.querySelector('#wiz-next').addEventListener('click', () => {
      // PTO maps to vac_hours for storage simplicity
      const ptoEl = card.querySelector('#bal-pto');
      const vacEl = card.querySelector('#bal-vac');
      state.balances.vac_hours = parseFloat((ptoEl || vacEl || {}).value) || 0;
      state.balances.sick_hours = parseFloat((card.querySelector('#bal-sick') || {}).value) || 0;
      state.balances.comp_hours = parseFloat((card.querySelector('#bal-comp') || {}).value) || 0;
      state.balances.debit_days = parseInt((card.querySelector('#bal-debit') || {}).value, 10) || 0;
      goNext();
    });
  }

  // --- Step: done ---

  function renderDoneStep(card) {
    const pattern = state.selectedPattern;
    const manual = pattern.patternType === 'manual';
    const shiftStart = shiftStartFor(pattern, state.selectedShiftType);
    const summary = [];
    if (state.selectedPlatoon) summary.push(`Platoon ${state.selectedPlatoon.toUpperCase()}`);
    if (state.selectedShiftType) summary.push(`${state.selectedShiftType === 'night' ? 'Night' : 'Day'} shift`);
    if (!manual) summary.push(`Anchor ${state.anchorDate}`);
    summary.push(`${shiftStart} for ${pattern.shiftDurationHours}h`);

    card.innerHTML = `
      <div class="done-screen">
        <div class="check-circle">✓</div>
        <h2>You're set.</h2>
        <p class="muted">
          <strong>${escapeHtml(state.selectedTemplate.name)}</strong>
          <br/>
          ${escapeHtml(summary.join(' · '))}
          ${manual ? '<br/><br/><span class="small">Calendar starts blank — tap any day to add a shift.</span>' : ''}
        </p>
      </div>
      <div class="wizard-actions">
        <button id="wiz-back">Back</button>
        <button class="primary" id="wiz-finish">Open calendar</button>
      </div>
    `;
    card.querySelector('#wiz-back').addEventListener('click', goBack);
    card.querySelector('#wiz-finish').addEventListener('click', finish);
  }

  function shiftStartFor(pattern, shiftType) {
    if (shiftType === 'night' && pattern.nightShiftStart) return pattern.nightShiftStart;
    if (shiftType === 'day' && pattern.dayShiftStart) return pattern.dayShiftStart;
    if (shiftType === 'night' && !pattern.shiftType) return '19:00';
    if (shiftType === 'day' && !pattern.shiftType) return '07:00';
    return pattern.shiftStart || '07:00';
  }

  async function finish() {
    const pattern = state.selectedPattern;
    const shiftStart = shiftStartFor(pattern, state.selectedShiftType);
    const result = await window.khonsu.api.saveProfile({
      template_id: state.selectedTemplate.id,
      platoon: state.selectedPlatoon,
      shift_start: shiftStart,
      shift_duration_hours: pattern.shiftDurationHours || 24,
      personal_anchor_date: state.anchorDate,
      shift_type: state.selectedShiftType || pattern.shiftType || null,
      vac_hours: state.balances.vac_hours,
      sick_hours: state.balances.sick_hours,
      comp_hours: state.balances.comp_hours,
      debit_days: state.balances.debit_days,
      setup_complete: true,
    });
    if (result.error) {
      window.khonsu.toast(`Failed: ${result.error}`, 'error');
      return;
    }
    if (state.onDone) state.onDone();
  }

  function escapeHtml(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  }
  function escapeAttr(s) {
    return escapeHtml(s);
  }

  window.KhonsuWizard = { mount };
})();
