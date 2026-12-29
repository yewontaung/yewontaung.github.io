// Theme: apply saved or system theme, then wire the toggle
(() => {

  const root = document.documentElement;
  let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  try { theme = localStorage.getItem('theme') || theme; } catch { }
  root.dataset.theme = theme;

  const applyTheme = (next) => {
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch { }
  };

  let transitionId = 0;

  // On mobile, the view transition's coordinates can start above the visible page
  // (behind the address bar). Measure that gap only on touch devices.
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:fixed;top:0;left:0;width:1px;height:1px;pointer-events:none;view-transition-name:theme-probe';

  // The clicked glass gets its own layer, showing the LIVE element, so its jelly keeps moving.
  const liveStyle = document.createElement('style');
  liveStyle.textContent = `
::view-transition-group(theme-btn){animation:none}
::view-transition-old(theme-btn){display:none}
::view-transition-new(theme-btn){animation:none;opacity:1;mix-blend-mode:normal}
/* refraction smears into a box on its own layer: switch it off for that moment */
[data-theme-live]{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}`;
  document.head.append(liveStyle);
  let liveEl = null;

  document.addEventListener('click', e => {
    const btn = e.target.closest('.theme-toggle');
    if (!btn) return;

    const glass = btn.closest('.theme-glass') || btn;

    const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!document.startViewTransition || reduced) {
      applyTheme(next);
      return;
    }

    const id = ++transitionId;
    const rect = btn.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const startRadius = Math.max(rect.width, rect.height) / 2;
    const feather = 48; // keep equal to --feather in base.css
    const needsProbe = matchMedia('(pointer: coarse)').matches;

    if (needsProbe) document.body.append(probe);
    root.dataset.themeSwitching = '';
    root.dataset.themeDir = next === 'light' ? 'to-light' : 'to-dark';

    if (liveEl) { liveEl.style.viewTransitionName = ''; delete liveEl.dataset.themeLive; }   // names must be unique
    liveEl = glass;
    glass.style.viewTransitionName = 'theme-btn';
    glass.dataset.themeLive = '';

    const transition = document.startViewTransition(() => applyTheme(next));

    // Runs before the first animated frame: measure, place, then animate,
    // so the circle never starts at one point and jumps to another.
    transition.ready.then(() => {
      if (id !== transitionId) return;

      let dx = 0, dy = 0, width = innerWidth, height = innerHeight;
      if (needsProbe) {
        const marker = getComputedStyle(root, '::view-transition-group(theme-probe)').transform;
        const full = getComputedStyle(root, '::view-transition-group(root)');
        const matrix = new DOMMatrix(marker === 'none' ? undefined : marker);
        dx = matrix.m41;
        dy = matrix.m42;
        width = parseFloat(full.width) || width;
        height = parseFloat(full.height) || height;
      }

      const cx = x + dx;
      const cy = y + dy;
      const endRadius = Math.hypot(Math.max(cx, width - cx), Math.max(cy, height - cy));
      root.style.setProperty('--theme-x', `${cx}px`);
      root.style.setProperty('--theme-y', `${cy}px`);

      // to light: the OLD dark page shrinks into the button
      // to dark: the NEW dark page grows out of the button
      const toLight = next === 'light';
      const small = toLight ? `${-feather}px` : `${startRadius - feather / 2}px`;
      const big = `${endRadius}px`;

      root.animate(
        { '--theme-r': toLight ? [big, small] : [small, big] },
        {
          duration: 700,
          easing: 'cubic-bezier(.45, .05, .55, .95)',
          fill: 'both',
          pseudoElement: toLight ? '::view-transition-old(root)' : '::view-transition-new(root)'
        }
      );

      delete root.dataset.themeSwitching;

    }).catch(() => {
      if (id === transitionId) delete root.dataset.themeSwitching;
    });

    transition.finished.finally(() => {
      if (id !== transitionId) return;
      probe.remove();
      glass.style.viewTransitionName = '';
      delete glass.dataset.themeLive;
      delete root.dataset.themeDir;
      delete root.dataset.themeSwitching;
      window.Glass?.refresh(); // page is visible to hit-testing again
    });
  });
})();

(() => {
  const applyGlassDefaults = () => {
    window.Glass?.set({ tint: '#ffffff', opacity: 0.1, blur: 2 });
  };

  addEventListener('DOMContentLoaded', applyGlassDefaults);
})();