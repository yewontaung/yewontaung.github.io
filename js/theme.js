// Theme: apply saved or system theme, then wire the toggle.
// Only the switch animates; the page colours change at once.
(() => {
  const root = document.documentElement;
  let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  try { theme = localStorage.getItem('theme') || theme; } catch { }
  root.dataset.theme = theme;

  let wanted = theme, pending = false;

  const apply = () => {
    pending = false;
    root.dataset.themeSwitching = '';   // every colour flips in one frame
    root.dataset.theme = wanted;
    requestAnimationFrame(() => requestAnimationFrame(() => delete root.dataset.themeSwitching));
    try { localStorage.setItem('theme', wanted); } catch { }
  };

  document.addEventListener('click', e => {
    const btn = e.target.closest('.theme-toggle');
    if (!btn) return;
    wanted = (pending ? wanted : root.dataset.theme) === 'dark' ? 'light' : 'dark';
    if (btn.getAttribute('role') === 'switch') btn.setAttribute('aria-checked', wanted === 'dark');
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => setTimeout(apply));   // the knob starts moving first
  });
})();

(() => {
  const applyGlassDefaults = () => {
    window.Glass?.set({ tint: '#ffffff', opacity: 0.1, blur: 2 });
  };

  addEventListener('DOMContentLoaded', applyGlassDefaults);
})();