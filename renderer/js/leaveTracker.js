(() => {
  async function render(container) {
    if (!container) return;
    const [balances, profile, templates] = await Promise.all([
      window.khonsu.api.getLeaveBalances(),
      window.khonsu.api.getProfile(),
      window.khonsu.api.getTemplates(),
    ]);
    if (!balances) {
      container.innerHTML = '';
      return;
    }

    // Resolve the template's declared leave types (fallback: full fire/EMS set)
    let leaveTypes = ['vacation', 'sick', 'comp', 'debit'];
    if (profile && profile.template_id) {
      const tpl = (templates || []).find((t) => t.id === profile.template_id);
      if (tpl) {
        try {
          const parsed = JSON.parse(tpl.pattern_json);
          if (Array.isArray(parsed.leaveTypes)) leaveTypes = parsed.leaveTypes;
        } catch {}
      }
    }

    const allPills = [
      { key: 'pto', label: 'PTO', value: balances.vac_hours, unit: 'h', cls: 'vac', type: 'vacation', showFor: ['pto'] },
      { key: 'vac', label: 'Vacation', value: balances.vac_hours, unit: 'h', cls: 'vac', type: 'vacation', showFor: ['vacation'] },
      { key: 'sick', label: 'Sick', value: balances.sick_hours, unit: 'h', cls: 'sick', type: 'sick', showFor: ['sick'] },
      { key: 'comp', label: 'Comp', value: balances.comp_hours, unit: 'h', cls: 'comp', type: 'comp', showFor: ['comp'] },
      { key: 'debit', label: 'Debit', value: balances.debit_days, unit: 'd', cls: 'debit', type: 'debit', showFor: ['debit'] },
    ];
    const pills = allPills.filter((p) => p.showFor.some((t) => leaveTypes.includes(t)));

    container.innerHTML = pills.map((p) => `
      <button class="balance-pill ${p.cls} ${p.value < 0 ? 'low' : ''}" data-type="${p.type}" title="Click to adjust">
        <span class="label">${p.label}</span>
        <span class="value">${formatValue(p.value)} ${p.unit}</span>
      </button>
    `).join('') + `
      <div class="spacer"></div>
      <button id="view-leave-log">Leave log</button>
    `;

    container.querySelectorAll('.balance-pill').forEach((pill) => {
      pill.addEventListener('click', () => openAdjustModal(pill.dataset.type, container));
    });
    const logBtn = container.querySelector('#view-leave-log');
    if (logBtn) logBtn.addEventListener('click', openLeaveLog);
  }

  function formatValue(v) {
    if (v == null) return '0';
    const n = Number(v);
    if (Number.isInteger(n)) return String(n);
    return n.toFixed(1);
  }

  function openAdjustModal(type, container) {
    window.khonsu.openModal((modal, close) => {
      const isDebit = type === 'debit';
      const unit = isDebit ? 'days' : 'hours';
      const label = { vacation: 'Vacation', sick: 'Sick', comp: 'Comp', debit: 'Debit' }[type];
      modal.innerHTML = `
        <h2>Adjust ${label} balance</h2>
        <p class="muted">Enter a positive or negative value (in ${unit}). Recorded in the leave log.</p>
        <label>Adjustment (${unit})</label>
        <input id="adj-delta" type="number" step="${isDebit ? '1' : '0.5'}" value="0" />
        <label style="margin-top: var(--space-3);">Note (optional)</label>
        <input id="adj-note" type="text" placeholder="e.g., Annual refresh" />
        <div class="modal-actions">
          <button id="cancel-btn">Cancel</button>
          <button class="primary" id="save-btn">Apply</button>
        </div>
      `;
      modal.querySelector('#adj-delta').focus();
      modal.querySelector('#cancel-btn').addEventListener('click', close);
      modal.querySelector('#save-btn').addEventListener('click', async () => {
        const delta = parseFloat(modal.querySelector('#adj-delta').value);
        const note = modal.querySelector('#adj-note').value.trim();
        if (!Number.isFinite(delta) || delta === 0) {
          window.khonsu.toast('Enter a non-zero number', 'warn');
          return;
        }
        const res = await window.khonsu.api.adjustLeave({ type, delta, note });
        if (res.error) {
          window.khonsu.toast(`Error: ${res.error}`, 'error');
          return;
        }
        window.khonsu.toast(`New balance: ${res.newBalance}`, 'info');
        close();
        await render(container);
      });
    });
  }

  async function openLeaveLog() {
    const log = await window.khonsu.api.getLeaveLog();
    window.khonsu.openModal((modal, close) => {
      modal.innerHTML = `
        <h2>Leave log</h2>
        <p class="muted small">Most recent 500 entries</p>
        ${log.length === 0 ? '<p class="muted">No entries yet.</p>' : `
          <div style="max-height: 50vh; overflow: auto; border: 1px solid var(--border); border-radius: var(--radius-md);">
            <table style="width:100%; border-collapse: collapse; font-size: 13px;">
              <thead style="position: sticky; top: 0; background: var(--bg-subtle);">
                <tr>
                  <th style="text-align:left; padding: 8px;">Date</th>
                  <th style="text-align:left; padding: 8px;">Type</th>
                  <th style="text-align:right; padding: 8px;">Δ</th>
                  <th style="text-align:right; padding: 8px;">Balance</th>
                  <th style="text-align:left; padding: 8px;">Note</th>
                </tr>
              </thead>
              <tbody>
                ${log.map((row) => `
                  <tr style="border-top: 1px solid var(--border);">
                    <td style="padding: 6px 8px; font-family: var(--font-mono);">${row.date}</td>
                    <td style="padding: 6px 8px;">${row.leave_type}</td>
                    <td style="padding: 6px 8px; text-align:right; font-family: var(--font-mono);">${row.hours}</td>
                    <td style="padding: 6px 8px; text-align:right; font-family: var(--font-mono);">${row.balance_after}</td>
                    <td style="padding: 6px 8px; color: var(--text-secondary);">${(row.note || '').replace(/</g, '&lt;')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
        <div class="modal-actions">
          <button class="primary" id="close-btn">Close</button>
        </div>
      `;
      modal.querySelector('#close-btn').addEventListener('click', close);
    });
  }

  window.KhonsuLeaveTracker = { render };
})();
