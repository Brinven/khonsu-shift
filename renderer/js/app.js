(() => {
  const { api } = window.khonsu;

  const views = {
    loading: document.getElementById('view-loading'),
    wizard: document.getElementById('view-wizard'),
    calendar: document.getElementById('view-calendar'),
    settings: document.getElementById('view-settings'),
    editor: document.getElementById('view-editor'),
  };

  function show(name) {
    for (const [key, el] of Object.entries(views)) {
      el.hidden = key !== name;
    }
  }

  async function boot() {
    show('loading');
    try {
      const [profile, settings] = await Promise.all([
        api.getProfile(),
        api.getSettings(),
      ]);

      if (settings && settings.theme) {
        document.body.setAttribute('data-theme', settings.theme);
      }

      if (!profile || !profile.setup_complete) {
        await window.KhonsuWizard.mount(views.wizard, { onDone: () => showCalendar() });
        show('wizard');
      } else {
        await showCalendar();
      }

      if (api.onUpdateAvailable) {
        api.onUpdateAvailable((v) => window.khonsu.toast(`Update ${v} available. Settings → Check for Updates.`, 'info'));
      }
      if (api.onUpdateReady) {
        api.onUpdateReady(() => window.khonsu.toast('Update downloaded. Restart to install.', 'info'));
      }
    } catch (err) {
      console.error('[boot] failed:', err);
      views.loading.innerHTML = `<div class="loading">Failed to boot: ${err.message}</div>`;
    }
  }

  async function showCalendar() {
    await window.KhonsuCalendar.mount(views.calendar, {
      onOpenSettings: () => showSettings(),
    });
    show('calendar');
  }

  async function showSettings() {
    await window.KhonsuSettings.mount(views.settings, {
      onBack: () => showCalendar(),
      onRunWizard: async () => {
        await window.KhonsuWizard.mount(views.wizard, { onDone: () => showCalendar() });
        show('wizard');
      },
      onOpenEditor: (opts) => showEditor(opts),
    });
    show('settings');
  }

  async function showEditor(opts = {}) {
    await window.KhonsuTemplateEditor.mount(views.editor, {
      templateId: opts.templateId || null,
      fork: opts.fork || false,
      onBack: () => showSettings(),
      onSaved: () => showSettings(),
    });
    show('editor');
  }

  window.KhonsuApp = { show, showCalendar, showSettings, showEditor };

  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState === 'interactive' || document.readyState === 'complete') {
    boot();
  }
})();
