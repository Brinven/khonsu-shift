(() => {
  const api = window.electronAPI;
  if (!api) {
    console.error('electronAPI bridge missing. Preload did not run.');
    return;
  }
  window.khonsu = {
    api,
    toast(message, variant = 'info') {
      const root = document.getElementById('toast-root');
      if (!root) return;
      const el = document.createElement('div');
      el.className = `toast ${variant === 'info' ? '' : variant}`.trim();
      el.textContent = message;
      root.appendChild(el);
      setTimeout(() => {
        el.style.transition = 'opacity .18s ease';
        el.style.opacity = '0';
        setTimeout(() => el.remove(), 200);
      }, 3200);
    },
    openModal(renderFn) {
      const root = document.getElementById('modal-root');
      if (!root) return null;
      root.innerHTML = '';
      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      const modal = document.createElement('div');
      modal.className = 'modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      backdrop.appendChild(modal);
      root.appendChild(backdrop);
      root.setAttribute('aria-hidden', 'false');

      const close = () => {
        root.innerHTML = '';
        root.setAttribute('aria-hidden', 'true');
      };

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) close();
      });
      document.addEventListener('keydown', function onEsc(e) {
        if (e.key === 'Escape') {
          close();
          document.removeEventListener('keydown', onEsc);
        }
      });

      renderFn(modal, close);
      return close;
    },
    formatDateISO(d) {
      if (typeof d === 'string') return d.slice(0, 10);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    },
    formatMonthLabel(year, month) {
      const names = ['January','February','March','April','May','June','July','August','September','October','November','December'];
      return `${names[month - 1]} ${year}`;
    },
    STATUS_LABELS: {
      work: 'Work',
      off: 'Off',
      kelly: 'Kelly',
      vacation: 'Vacation',
      sick: 'Sick',
      comp: 'Comp',
      debit: 'Debit',
      unknown: 'Unknown',
    },
  };
})();
