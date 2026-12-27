// Theme: apply saved or system theme, then wire the toggle
(() => {
  const root = document.documentElement;
  let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  try { theme = localStorage.getItem('theme') || theme; } catch {}
  root.dataset.theme = theme;

  document.addEventListener('click', e => {
    if (!e.target.closest('.theme-toggle')) return;
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch {}
  });
})();

(() => {
  const syncGlass = () => {
    if (!window.Glass) return;
    const dark = document.documentElement.dataset.theme === 'dark';
    Glass.set(
      dark
        ? { tint: null, opacity: 0 }
        : { tint: '#ffffff', opacity: 0.20 }
    );
  };

  addEventListener('DOMContentLoaded', syncGlass);
  new MutationObserver(syncGlass).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme']
  });
})();