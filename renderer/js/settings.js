(() => {
  async function mount(container, { onBack, onRunWizard, onOpenEditor }) {
    const [settings, profile, templates, version] = await Promise.all([
      window.khonsu.api.getSettings(),
      window.khonsu.api.getProfile(),
      window.khonsu.api.getTemplates(),
      window.khonsu.api.getAppVersion(),
    ]);

    container.innerHTML = `
      <div class="wizard-shell">
        <div class="wizard-header">
          <h1>Settings</h1>
        </div>

        <div class="wizard-card">
          <h2>Appearance</h2>
          <label>Theme</label>
          <select id="set-theme">
            <option value="dark">Dark</option>
            <option value="light">Light</option>
          </select>
          <label style="margin-top: var(--space-3);">First day of week</label>
          <select id="set-fdow">
            <option value="0">Sunday</option>
            <option value="1">Monday</option>
          </select>
          <label style="margin-top: var(--space-3);">Day / night shift appearance</label>
          <select id="set-dnstyle">
            <option value="accent">Subtle accent — top border + sun/moon glyph</option>
            <option value="tint">Distinct tint — warm/cool cell background</option>
            <option value="text">Text only — no visual, just shift times</option>
          </select>
          <div class="muted small" style="margin-top: var(--space-2);">Controls how day shifts and night shifts are visually distinguished on the calendar.</div>
        </div>

        <div class="wizard-card" style="margin-top: var(--space-4);">
          <h2>Profile</h2>
          <p class="muted">
            Current: ${profile ? `Template #${profile.template_id}${profile.platoon ? ` · Platoon ${profile.platoon}` : ''} · Anchor ${profile.personal_anchor_date || '—'}` : 'None'}
          </p>
          <div class="row wrap" style="margin-top: var(--space-3);">
            <button id="set-run-wizard">Re-run setup wizard</button>
            <button class="danger" id="set-reset">Reset profile & data</button>
          </div>
        </div>

        <div class="wizard-card" style="margin-top: var(--space-4);">
          <h2>Templates</h2>
          <p class="muted small">Built-in templates cannot be deleted. You can import community templates (.khonsu-template JSON).</p>
          <div id="tpl-list" style="margin-top: var(--space-2);"></div>
          <div class="row wrap" style="margin-top: var(--space-3);">
            <button class="primary" id="tpl-new">+ Create new template</button>
            <button id="tpl-import">Import template</button>
          </div>
        </div>

        <div class="wizard-card" style="margin-top: var(--space-4);">
          <h2>Updates</h2>
          <p class="muted">Check GitHub Releases for a newer version.</p>
          <div class="row" style="margin-top: var(--space-3);">
            <button id="upd-check">Check for updates</button>
            <button class="primary" id="upd-install" hidden>Install & restart</button>
          </div>
        </div>

        <div class="wizard-card" style="margin-top: var(--space-4);">
          <h2>About</h2>
          <p>Khonsu v${escapeHtml(version || '—')} · Built by Axly's Customs · MIT licensed</p>
          <p><a href="#" id="about-repo">GitHub repo</a></p>
        </div>

        <div class="wizard-actions">
          <button id="set-back">Back to calendar</button>
          <div></div>
        </div>
      </div>
    `;

    const themeEl = container.querySelector('#set-theme');
    themeEl.value = settings.theme || 'dark';
    themeEl.addEventListener('change', async () => {
      const theme = themeEl.value;
      document.body.setAttribute('data-theme', theme);
      await window.khonsu.api.saveSettings({ theme });
    });

    const fdowEl = container.querySelector('#set-fdow');
    fdowEl.value = String(settings.firstDayOfWeek ?? 0);
    fdowEl.addEventListener('change', async () => {
      await window.khonsu.api.saveSettings({ firstDayOfWeek: parseInt(fdowEl.value, 10) });
    });

    const dnStyleEl = container.querySelector('#set-dnstyle');
    dnStyleEl.value = settings.dayNightStyle || 'accent';
    dnStyleEl.addEventListener('change', async () => {
      const mode = dnStyleEl.value;
      document.body.setAttribute('data-shift-style', mode);
      await window.khonsu.api.saveSettings({ dayNightStyle: mode });
    });

    container.querySelector('#set-run-wizard').addEventListener('click', () => onRunWizard());
    container.querySelector('#set-reset').addEventListener('click', async () => {
      if (!confirm('Reset all Khonsu data? This deletes your profile, overrides, and leave log. Templates are preserved.')) return;
      await window.khonsu.api.resetProfile();
      window.khonsu.toast('Reset. Opening wizard…', 'info');
      onRunWizard();
    });

    renderTemplateList(container, templates, { onOpenEditor });
    container.querySelector('#tpl-new').addEventListener('click', () => {
      if (onOpenEditor) onOpenEditor({ templateId: null, fork: false });
    });
    container.querySelector('#tpl-import').addEventListener('click', async () => {
      const res = await window.khonsu.api.importTemplate();
      if (res.canceled) return;
      if (res.error) {
        window.khonsu.toast(`Import failed: ${res.error}`, 'error');
        return;
      }
      window.khonsu.toast('Template imported', 'info');
      const newList = await window.khonsu.api.getTemplates();
      renderTemplateList(container, newList, { onOpenEditor });
    });

    container.querySelector('#upd-check').addEventListener('click', async () => {
      const res = await window.khonsu.api.checkForUpdates();
      if (res.error) {
        window.khonsu.toast(`Update check failed: ${res.error}`, 'error');
      } else if (res.upToDate) {
        window.khonsu.toast('You\'re on the latest version.', 'info');
      } else if (res.downloading) {
        window.khonsu.toast(`Downloading ${res.version}…`, 'info');
      } else {
        window.khonsu.toast('Update check complete', 'info');
      }
    });

    const installBtn = container.querySelector('#upd-install');
    if (window.electronAPI && window.electronAPI.onUpdateReady) {
      window.electronAPI.onUpdateReady(() => installBtn.hidden = false);
    }
    installBtn.addEventListener('click', () => window.khonsu.api.installUpdate());

    container.querySelector('#set-back').addEventListener('click', () => onBack());
    container.querySelector('#about-repo').addEventListener('click', (e) => {
      e.preventDefault();
      window.khonsu.toast('Open https://github.com/Brinven/khonsu-shift in your browser.', 'info');
    });
  }

  function renderTemplateList(container, templates, opts = {}) {
    const host = container.querySelector('#tpl-list');
    host.innerHTML = templates.map((t) => {
      const editLabel = t.is_builtin ? 'Edit a copy' : 'Edit';
      return `
        <div class="row" style="padding: var(--space-2); border: 1px solid var(--border); border-radius: var(--radius-sm); margin-bottom: var(--space-2);">
          <div class="col" style="flex: 1; gap: 2px;">
            <div style="font-weight: 600;">${escapeHtml(t.name)}</div>
            <div class="muted small">${escapeHtml(t.department || 'Generic')}${t.is_builtin ? ' · built-in' : ' · custom'}</div>
          </div>
          <button data-tpl-edit="${t.id}" data-fork="${t.is_builtin ? '1' : '0'}">${editLabel}</button>
          <button data-tpl-export="${t.id}">Export</button>
          ${t.is_builtin ? '' : `<button class="danger" data-tpl-delete="${t.id}">Delete</button>`}
        </div>
      `;
    }).join('');

    host.querySelectorAll('[data-tpl-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.dataset.tplEdit, 10);
        const fork = btn.dataset.fork === '1';
        if (opts.onOpenEditor) opts.onOpenEditor({ templateId: id, fork });
      });
    });
    host.querySelectorAll('[data-tpl-export]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = parseInt(btn.dataset.tplExport, 10);
        const res = await window.khonsu.api.exportTemplate(id);
        if (res.canceled) return;
        if (res.error) window.khonsu.toast(`Export failed: ${res.error}`, 'error');
        else window.khonsu.toast('Template exported', 'info');
      });
    });
    host.querySelectorAll('[data-tpl-delete]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = parseInt(btn.dataset.tplDelete, 10);
        if (!confirm('Delete this template?')) return;
        const res = await window.khonsu.api.deleteTemplate(id);
        if (res.error) window.khonsu.toast(`Delete failed: ${res.error}`, 'error');
        else {
          window.khonsu.toast('Deleted', 'info');
          const refreshed = await window.khonsu.api.getTemplates();
          renderTemplateList(container, refreshed, opts);
        }
      });
    });
  }

  function escapeHtml(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  }

  window.KhonsuSettings = { mount };
})();
