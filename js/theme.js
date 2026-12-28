// Theme: apply saved or system theme, then wire the toggle
(() => {
  const root = document.documentElement;
  let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  try { theme = localStorage.getItem('theme') || theme; } catch {}
  root.dataset.theme = theme;

  const applyTheme = (next) => {
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch {}
  };

  let transitionId = 0;

  // On mobile, the view transition's coordinates can start above the visible page
  // (behind the address bar). This invisible 1px marker at the viewport's top-left
  // lets us measure that gap.
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:fixed;top:0;left:0;width:1px;height:1px;pointer-events:none;view-transition-name:theme-probe';

  document.addEventListener('click', e => {
    const btn = e.target.closest('.theme-toggle');
    if (!btn) return;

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
    // Place the circle; (dx, dy) is the gap between viewport and transition coordinates
    const place = (dx, dy, width, height) => {
      const cx = x + dx;
      const cy = y + dy;
      const endRadius = Math.hypot(
        Math.max(cx, width - cx),
        Math.max(cy, height - cy)
      );
      root.style.setProperty('--theme-x', `${cx}px`);
      root.style.setProperty('--theme-y', `${cy}px`);
      root.style.setProperty('--theme-end', `${endRadius}px`);
    };

    place(0, 0, innerWidth, innerHeight);
    document.body.append(probe);
    root.dataset.themeSwitching = '';
    root.dataset.themeDir = next === 'light' ? 'to-light' : 'to-dark';

    const transition = document.startViewTransition(() => applyTheme(next));

    // ready rejects if the browser skips the transition; the theme still applies
    transition.ready.then(() => {
      if (id !== transitionId) return;
      delete root.dataset.themeSwitching;

      const marker = getComputedStyle(root, '::view-transition-group(theme-probe)').transform;
      const full = getComputedStyle(root, '::view-transition-group(root)');
      const { m41, m42 } = new DOMMatrix(marker === 'none' ? undefined : marker);
      place(
        m41,
        m42,
        parseFloat(full.width) || innerWidth,
        parseFloat(full.height) || innerHeight
      );
    }).catch(() => {
      if (id === transitionId) delete root.dataset.themeSwitching;
    });

    transition.finished.finally(() => {
      if (id !== transitionId) return;
      probe.remove();
      delete root.dataset.themeDir;
      delete root.dataset.themeSwitching;
    });
  });
})();

(() => {
  const syncGlass = () => {
    if (!window.Glass) return;
    const dark = document.documentElement.dataset.theme === 'dark';
    Glass.set({ tint: '#ffffff', opacity: 0.1, blur: 2 });
  };

  addEventListener('DOMContentLoaded', syncGlass);
  new MutationObserver(syncGlass).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme']
  });
})();