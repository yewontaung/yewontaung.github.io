// Navbar menu: inject links from JSON above the default theme toggle, sync states
(() => {
  const menu = document.getElementById('site-menu');
  const button = document.querySelector('.menu-button');
  if (!menu || !button) return;

  const themeRow = menu.querySelector('.theme-toggle');
  const root = document.documentElement;
  const NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    blog: '<path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" />',
    cvMaker: '<path d="M14 3H6v18h12V7l-4-4ZM12 11v6M9 14h6" />',
    cv: '<path d="M14 3H6v18h12V7l-4-4ZM9 12h6M9 16h6" />',
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6"/><path d="M10 14 21 3"/>'
  };

  function makeIcon(icon) {
    if (!icon) return null;
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = icon.trim().startsWith('<') ? icon : (ICONS[icon] || '');
    return svg;
  }

  function isCurrentPage(href) {
    try {
      const target = new URL(href, location.href);
      const norm = p => p.replace(/\/index\.html$/, '/');
      return target.origin === location.origin && norm(target.pathname) === norm(location.pathname);
    } catch {
      return false;
    }
  }

  // Pre-warm glass.js after menu items are ready so the first toggle never flashes square
  function warmGlass() {
    if (!window.Glass || menu.matches(':popover-open')) return;
    menu.style.transition = 'none';
    menu.style.display = 'block';
    menu.style.visibility = 'hidden';
    menu.style.pointerEvents = 'none';
    window.Glass.apply(menu);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      menu.style.display = '';
      menu.style.visibility = '';
      menu.style.pointerEvents = '';
      menu.offsetWidth;
      menu.style.transition = '';
    }));
  }

  function renderLinks(items) {
    const anchor = themeRow?.previousElementSibling?.classList.contains('menu-sep')
      ? themeRow.previousElementSibling
      : themeRow;

    // Remove any existing items before the default separator / theme toggle
    while (menu.firstChild && menu.firstChild !== anchor) {
      menu.firstChild.remove();
    }

    const frag = document.createDocumentFragment();
    for (const item of items) {
      if (item.type === 'sep') {
        const sep = document.createElement('div');
        sep.className = 'menu-sep';
        sep.setAttribute('role', 'separator');
        frag.appendChild(sep);
        continue;
      }

      const link = document.createElement('a');
      link.className = 'menu-item';
      link.href = item.href || '#';
      if (item.external) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      } else if (isCurrentPage(link.href)) {
        link.setAttribute('aria-current', 'page');
      }

      const icon = makeIcon(item.icon);
      if (icon) link.appendChild(icon);
      link.appendChild(document.createTextNode(item.label || ''));
      frag.appendChild(link);
    }

    menu.insertBefore(frag, anchor || null);

    if (document.readyState === 'complete') warmGlass();
    else addEventListener('load', warmGlass, { once: true });
  }

  menu.addEventListener('beforetoggle', e => {
    if (e.newState !== 'open') return;
    const r = button.getBoundingClientRect();
    menu.style.setProperty('--menu-top', `${r.bottom + 10}px`);
    menu.style.setProperty('--menu-right', `${root.clientWidth - r.right}px`);
  });
  menu.addEventListener('toggle', e => button.setAttribute('aria-expanded', e.newState === 'open'));

  if (themeRow) {
    let dark = root.dataset.theme === 'dark';
    themeRow.setAttribute('aria-checked', dark);
    new MutationObserver(() => {
      const next = root.dataset.theme === 'dark';
      if (next === dark) return;
      dark = next;
      themeRow.setAttribute('aria-checked', dark);
    }).observe(root, { attributeFilter: ['data-theme'] });

    // Drag the knob: it follows the finger, and the half it is released on wins
    const sw = themeRow.querySelector('.theme-switch');
    const knob = sw.querySelector('i');
    const TRAVEL = 18;   // px, same as the CSS translate
    let drag = null, swallowClick = false;

    sw.addEventListener('pointerdown', e => {
      if (e.button !== 0 || !e.isPrimary) return;
      const from = themeRow.getAttribute('aria-checked') === 'true' ? TRAVEL : 0;
      drag = { id: e.pointerId, x: e.clientX, from, at: from, moved: false };
      sw.setPointerCapture(e.pointerId);
    });
    sw.addEventListener('pointermove', e => {
      if (e.pointerId !== drag?.id) return;
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 3) return;   // still a tap
      drag.moved = true;
      drag.at = Math.min(TRAVEL, Math.max(0, drag.from + dx));
      sw.classList.add('is-dragging');
      knob.style.translate = `${drag.at}px`;
    });
    const drop = e => {
      if (e.pointerId !== drag?.id) return;
      const { moved, from, at } = drag;
      drag = null;
      if (!moved) return;                            // a tap: the normal click handles it
      sw.classList.remove('is-dragging');
      if (e.type === 'pointerup' && (at > TRAVEL / 2) !== (from > 0)) themeRow.click();
      knob.offsetWidth;                              // apply the transition before letting go
      knob.style.translate = '';
      swallowClick = true;                           // ignore the click that ends a drag
      setTimeout(() => swallowClick = false);
    };
    sw.addEventListener('pointerup', drop);
    sw.addEventListener('pointercancel', drop);
    themeRow.addEventListener('click', e => { if (swallowClick) e.stopPropagation(); });
  }

  addEventListener('resize', () => menu.matches(':popover-open') && menu.hidePopover());
  addEventListener('pagehide', () => menu.matches(':popover-open') && menu.hidePopover());

  const src = menu.dataset.menuSrc || 'assets/menu.json';
  fetch(src)
    .then(res => {
      if (!res.ok) throw new Error(`Failed to load ${src}`);
      return res.json();
    })
    .then(renderLinks)
    .catch(() => {
      // If JSON fails to load, still warm the menu with its fallback/default items
      if (document.readyState === 'complete') warmGlass();
      else addEventListener('load', warmGlass, { once: true });
    });
})();