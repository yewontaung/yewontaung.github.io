/* glass.js — refractive glass for any element. No dependencies.
   HTML:  <div data-glass data-glass-depth="30">…</div>
   JS:    const g = Glass.apply(el, {tint:'#000'}); g.set({blur:2}); g.destroy();
          Glass.set({...})  changes the defaults for all glass
          Glass.refresh()   call after changing border-radius in your own CSS */
(() => {
  const defaults = {
    rim: 0.4,        // rim line width, px
    depth: 36,       // glass thickness: how strongly it bends, px
    bezel: 32,       // width of the curved refracting edge, px
    spectrum: 0.15,  // colour fringing, 0–1 (0 = cheapest)
    blur: 0.5,       // px
    tint: null,      // null = follows the theme (CSS vars --lg-tint / --lg-op)
    opacity: 0,      // tint opacity, 0–1 (0 = no tint). null = let CSS vars decide
    saturate: 1.25,  // backdrop saturation behind the glass, 1 = off
    brightness: null, // dims the backdrop keeping its hue (<1 darker). null = theme decides
    edge: 0.6,       // rim lit by the backdrop itself, 0–1 (0 = off)
    edgeWidth: 2,    // px, width of that rim
    edgeSat: 1.8,    // how vivid the rim colours are, 1 = as is
    edgeGain: 1.8,   // rim brightness multiplier (multiplies the backdrop, so no grey lift)
    ink: 0.15,       // fixed white/black hairline, 0–1 (0 = none)
    adaptive: true,  // switch text/icons black or white to match what's underneath
    shape: 'pill',   // pill | circle | squircle | rounded | square | custom
    radius: null,    // px; overrides the shape's corner radius
    corner: null     // superellipse k; overrides the shape's curve
  };
  // radius: CSS value (or a function of the box size); corner: superellipse k
  const shapes = {
    pill:     { radius: '999px', corner: 1.15 },
    circle:   { radius: '50%',   corner: 1 },
    squircle: { radius: (w, h) => Math.min(w, h) * 0.3 + 'px', corner: 2 },
    rounded:  { radius: '22px',  corner: 1 },
    square:   { radius: '0px',   corner: 1 },
    custom:   { radius: null,    corner: 1 }   // keeps your CSS border-radius
  };
  // Touch devices get a lighter filter and fewer tone checks. Set to false to disable.
  const lite = matchMedia('(pointer: coarse)').matches;
  const NS = 'http://www.w3.org/2000/svg';
  // Only Chromium renders SVG filters inside backdrop-filter.
  const refracts = !!window.chrome && CSS.supports('backdrop-filter', 'url(#a)');
  const hasCorner = CSS.supports('corner-shape', 'superellipse(2)');
  const items = new Map(), cache = new Map(), dirty = new Set();
  let svg, uid = 0, frame = 0;

  const style = document.createElement('style');
  style.textContent = `:where(.lg){position:relative}
.lg{background-color:color-mix(in srgb,var(--lg-tint,#fff) var(--lg-op,0%),transparent)!important;
box-shadow:
 inset 0 calc(var(--lg-rim) + var(--lg-trim,0px)) .5px calc(var(--lg-trim,0px) * -1) rgb(255 255 255/calc(.95 * var(--lg-line,.25))),
 inset 0 calc((var(--lg-rim) + var(--lg-trim,0px)) * -1) .5px calc(var(--lg-trim,0px) * -1) rgb(255 255 255/calc(.85 * var(--lg-line,.25))),
 inset var(--lg-rim) 0 .5px rgb(0 0 0/calc(.55 * var(--lg-line,.25))),
 inset calc(var(--lg-rim) * -1) 0 .5px rgb(0 0 0/calc(.55 * var(--lg-line,.25))),
 inset 0 calc(var(--lg-rim) * 5) calc(var(--lg-rim) * 10) rgb(255 255 255/calc(.72 * var(--lg-glow,1) * var(--lg-line,.25))),
 inset 0 calc(var(--lg-rim) * -5) calc(var(--lg-rim) * 10) rgb(255 255 255/calc(.56 * var(--lg-glow,1) * var(--lg-line,.25))),
 var(--lg-shadow,0 4px 14px rgb(0 0 0/.12))!important}`;
  style.textContent += `
.lg[data-glass-over]{transition:color .2s}
.lg[data-glass-over=light]{color:var(--lg-ink,#101014)!important}
.lg[data-glass-over=dark]{color:var(--lg-paper,#fff)!important}
.lg[data-glass-over] :not([data-glass-keep],[data-glass-keep] *,.active,.active *){color:inherit!important}
.lg[data-glass-over=light] img[data-glass-icon]{filter:brightness(0)}
.lg[data-glass-over=dark] img[data-glass-icon]{filter:brightness(0) invert(1)}`;
  // dark mode: the black sides vanish, so stop the white wrapping so far round.
  // bigger --lg-trim = shorter white arcs (0px = same as light mode)
  const trim = '--lg-trim:1px;--lg-tint:#fff;--lg-op:0%;--lg-bright:.9;--lg-glow:.3;--lg-shadow:0 4px 14px rgb(0 0 0/.3)';
  style.textContent += `
[data-theme=dark],.dark{${trim}}
@media (prefers-color-scheme:dark){:root:not([data-theme=light],.light){${trim}}}`;
  // Look follows what is actually BEHIND the glass (adaptive tone), not the site's theme switch.
  style.textContent += `
.lg[data-glass-over=dark]{--lg-op:0%;--lg-bright:.9;--lg-glow:.3;--lg-trim:1px;--lg-shadow:0 4px 14px rgb(0 0 0/.3)}
.lg[data-glass-over=light]{--lg-op:0%;--lg-bright:.97;--lg-glow:1;--lg-trim:0px;--lg-shadow:0 4px 14px rgb(0 0 0/.12)}`;
  document.head.append(style);

  // ---- adaptive tone ----
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const colours = new Map();
  let toneFrame = 0;
  let sampler; const blocked = new WeakSet();   // separate canvas: it can get tainted

  function parse(css) {   // any CSS colour -> brightness and alpha
    let c = colours.get(css);
    if (!c) {
      probe.clearRect(0, 0, 1, 1);
      probe.fillStyle = css;
      probe.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
      c = { luma: (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, alpha: a / 255 };
      if (colours.size > 200) colours.clear();
      colours.set(css, c);
    }
    return c;
  }

  // Brightness of the image pixel at a screen point, following object-fit and object-position.
  function imageLuma(img, x, y) {
    const r = img.getBoundingClientRect(), css = getComputedStyle(img);
    const nw = img.naturalWidth, nh = img.naturalHeight, fit = css.objectFit;
    if (!r.width || !r.height) return null;
    let dw = r.width, dh = r.height;                      // drawn size ('fill')
    if (fit !== 'fill') {
      const contain = Math.min(r.width / nw, r.height / nh);
      const k = fit === 'cover' ? Math.max(r.width / nw, r.height / nh)
        : fit === 'contain' ? contain : fit === 'none' ? 1 : Math.min(1, contain);
      dw = nw * k; dh = nh * k;
    }
    const [px, py = '50%'] = css.objectPosition.split(' ');
    const offset = (v, free) => v.endsWith('%') ? free * parseFloat(v) / 100 : parseFloat(v) || 0;
    const sx = (x - r.left - offset(px, r.width - dw)) / dw * nw;
    const sy = (y - r.top - offset(py, r.height - dh)) / dh * nh;
    if (sx < 0 || sy < 0 || sx >= nw || sy >= nh) return null;   // empty area around the picture
    try {
      sampler ||= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      sampler.clearRect(0, 0, 1, 1);
      sampler.drawImage(img, sx, sy, 1, 1, 0, 0, 1, 1);
      const [R, G, B, A] = sampler.getImageData(0, 0, 1, 1).data;
      return A > 128 ? (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255 : null;
    } catch {                                            // cross-origin: skip it from now on
      blocked.add(img);
      sampler = null;
      return null;
    }
  }

  function gradientLuma(bg) {   // average brightness of a CSS gradient's colour stops
    if (!bg || !bg.includes('gradient')) return null;
    const stops = bg.match(/rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-f]{3,8}\b/gi);
    const ls = (stops || []).map(parse).filter(c => c.alpha > 0.5);
    return ls.length ? ls.reduce((a, c) => a + c.luma, 0) / ls.length : null;
  }

  function lumaAt(node, x, y) {
    let below = false;
    for (const e of document.elementsFromPoint(x, y)) {
      if (node.contains(e)) { below = true; continue; }
      if (!below) continue;                    // skip anything covering the glass
      if (e.dataset.tone) return e.dataset.tone === 'dark' ? 0 : 1;
      if (e.tagName === 'IMG' && e.complete && e.naturalWidth && !blocked.has(e)) {
        const l = imageLuma(e, x, y);
        if (l !== null) return l;
      }
      const cs = getComputedStyle(e);
      const gl = gradientLuma(cs.backgroundImage);
      if (gl !== null) return gl;
      const c = parse(cs.backgroundColor);
      if (c.alpha > 0.5) return c.luma;
    }
    return below ? 1 : null;
  }

  function updateTones() {
    toneFrame = 0;
    lastTone = performance.now();
    items.forEach((item, node) => {
      if (!item.adaptive) return;
      const b = node.getBoundingClientRect();
      if (!b.width || b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth) return;
      const found = [[.5, .5], [.25, .5], [.75, .5], [.5, .3], [.5, .7]]
        .map(([px, py]) => lumaAt(node, b.left + b.width * px, b.top + b.height * py))
        .filter(v => v !== null);
      if (!found.length) return;
      const avg = found.reduce((a, v) => a + v, 0) / found.length;
      // two thresholds stop flicker on mid-tones
      const dark = node.dataset.glassOver === 'dark' ? avg < 0.6 : avg < 0.42;
      const tone = dark ? 'dark' : 'light';
      if (node.dataset.glassOver !== tone) node.dataset.glassOver = tone;
    });
  }
  let lastTone = 0, toneTimer = 0;
  function checkTones() {
    if (toneFrame || toneTimer) return;
    const wait = lite ? 150 - (performance.now() - lastTone) : 0;
    if (wait > 0) toneTimer = setTimeout(() => { toneTimer = 0; checkTones(); }, wait);
    else toneFrame = requestAnimationFrame(updateTones);
  }
  const passive = { capture: true, passive: true };
  ['scroll', 'resize', 'click', 'pointerup', 'transitionend', 'animationend']
    .forEach(type => addEventListener(type, checkTones, passive));
  addEventListener('pointermove', e => e.buttons && checkTones(), passive);

  const el = (name, attrs, parent) => {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    parent.append(n);
    return n;
  };

  // Displacement map: one quadrant is calculated, then mirrored to the other three.
  function makeMap(w, h, r, n, bezel, depth, edge, ew) {
    const res = Math.min(1, Math.sqrt(180000 / (w * h)));
    const cw = Math.max(2, Math.round(w * res)), ch = Math.max(2, Math.round(h * res));
    const canvas = document.createElement('canvas');
    canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(cw, ch), d = img.data;
    const b = Math.max(1, Math.min(bezel, w / 2, h / 2));
    // Rim mask: R = lit (specular) weight, G = shade weight. The filter paints the
    // backdrop's own colours through it, so the rim picks up the nearby background.
    const rimOn = edge > 0 && ew > 0;
    let rimCanvas, rimCtx, rimImg, rd;
    if (rimOn) {
      rimCanvas = document.createElement('canvas');
      rimCanvas.width = cw; rimCanvas.height = ch;
      rimCtx = rimCanvas.getContext('2d');
      rimImg = rimCtx.createImageData(cw, ch); rd = rimImg.data;
    }

    // Snell's law (n = 1.5) over a convex squircle edge profile.
    const lut = new Float32Array(128);
    let max = 0.001;
    for (let i = 0; i < 128; i++) {
      const t = (i + 0.5) / 128, u = 1 - t;
      const height = Math.pow(1 - u ** 4, 0.25);
      const slope = (u ** 3 / height ** 3) * (depth / b);
      const a1 = Math.atan(slope), a2 = Math.asin(Math.sin(a1) / 1.5);
      lut[i] = depth * (0.6 + 0.4 * height) * Math.tan(a1 - a2);
      max = Math.max(max, lut[i]);
    }

    const hw = w / 2, hh = h / 2;
    for (let y = 0; y < Math.ceil(ch / 2); y++) {
      for (let x = 0; x < Math.ceil(cw / 2); x++) {
        const px = hw - (x + 0.5) / res, py = hh - (y + 0.5) / res; // from centre
        const qx = px - (hw - r), qy = py - (hh - r);
        let dist, nx = 0, ny = 0;
        if (qx > 0 && qy > 0) {            // corner
          const len = Math.pow(qx ** n + qy ** n, 1 / n);
          dist = r - len;
          nx = qx ** (n - 1); ny = qy ** (n - 1);
          const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        } else if (hw - px < hh - py) { dist = hw - px; nx = 1; }
        else { dist = hh - py; ny = 1; }

        const m = dist >= 0 && dist < b ? lut[(dist / b * 128) | 0] / max : 0;
        // Top-left quadrant: outward normal is (-nx,-ny), so inward is (+nx,+ny).
        const dx = nx * m * 127, dy = ny * m * 127;
        const ring = rimOn && dist >= 0 && dist < ew ? edge * Math.pow(1 - dist / ew, 1.5) : 0;
        for (const [X, Y, sx, sy] of [[x, y, 1, 1], [cw - 1 - x, y, -1, 1],
                                      [x, ch - 1 - y, 1, -1], [cw - 1 - x, ch - 1 - y, -1, -1]]) {
          const i = (Y * cw + X) * 4;
          d[i] = 128 + sx * dx; d[i + 1] = 128 + sy * dy; d[i + 2] = 128; d[i + 3] = 255;
          if (rimOn) {
            // light from the top-left: lit where the edge faces it or the opposite way
            const a = Math.abs((sx * nx + sy * ny) * 0.7071);
            rd[i] = 255 * ring * Math.max(0, (a - 0.4) / 0.6);
            rd[i + 1] = 255 * ring * 0.7 * Math.max(0, (0.55 - a) / 0.55);
            rd[i + 2] = 0; rd[i + 3] = 255;
          }
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    let rimUrl = null;
    if (rimOn) { rimCtx.putImageData(rimImg, 0, 0); rimUrl = rimCanvas.toDataURL(); }
    return { url: canvas.toDataURL(), rimUrl, scale: max * 2 };
  }

  // Recently used maps are kept, so returning to a size costs no calculation.
  const maps = new Map(), MAP_LIMIT = 32;
  function cachedMap(...args) {          // w, h, r, n, bezel, depth, edge, edgeWidth
    const key = args.join();
    const map = maps.get(key) || makeMap(...args);
    maps.delete(key);                    // re-insert: newest goes last
    maps.set(key, map);
    if (maps.size > MAP_LIMIT) maps.delete(maps.keys().next().value);
    return map;
  }

  // Identical glass (same size and optics) shares one filter.
  function getFilter(key, w, h, r, o) {
    let f = cache.get(key);
    if (f) { f.users++; return f; }
    if (!svg) {
      svg = el('svg', { width: 0, height: 0, 'aria-hidden': true }, document.body);
      svg.style.position = 'absolute';
    }
    const id = 'lg-' + ++uid;
    const map = cachedMap(w, h, r, 2 ** o.corner, o.bezel, o.depth, o.edge, o.edgeWidth);
    const node = el('filter', { id, x: 0, y: 0, width: w, height: h,
      filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }, svg);
    el('feImage', { href: map.url, x: 0, y: 0, width: w, height: h,
      preserveAspectRatio: 'none', result: 'map' }, node);
    el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: o.blur, result: 'src' }, node);
    const bend = (scale, result) => el('feDisplacementMap', { in: 'src', in2: 'map', scale,
      xChannelSelector: 'R', yChannelSelector: 'G', result }, node);
    if (o.spectrum > 0) {
      [[1, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0'],
       [0, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0'],
       [-1, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0']].forEach(([dir, rgb], i) => {
        bend(map.scale * (1 + dir * o.spectrum * 0.3), 'd' + i);
        el('feColorMatrix', { in: 'd' + i, values: rgb + '  0 0 0 1 0', result: 'c' + i }, node);
      });
      const add = { operator: 'arithmetic', k2: 1, k3: 1 };
      el('feComposite', { ...add, in: 'c0', in2: 'c1', result: 'rg' }, node);
      el('feComposite', { ...add, in: 'rg', in2: 'c2', result: 'bent' }, node);
    } else bend(map.scale, 'bent');
    if (map.rimUrl) {   // rim = the bent backdrop, brightened/deepened and made vivid
      el('feImage', { href: map.rimUrl, x: 0, y: 0, width: w, height: h,
        preserveAspectRatio: 'none', result: 'rimMask' }, node);
      el('feColorMatrix', { in: 'rimMask', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0', result: 'litA' }, node);
      el('feColorMatrix', { in: 'rimMask', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 1 0 0 0', result: 'shadeA' }, node);
      el('feColorMatrix', { in: 'bent', type: 'saturate', values: o.edgeSat, result: 'vivid' }, node);
      const g = o.edgeGain;
      el('feColorMatrix', { in: 'vivid', values: `${g} 0 0 0 0  0 ${g} 0 0 0  0 0 ${g} 0 0  0 0 0 1 0`, result: 'bright' }, node);
      el('feColorMatrix', { in: 'vivid', values: '.7 0 0 0 0  0 .7 0 0 0  0 0 .7 0 0  0 0 0 1 0', result: 'deep' }, node);
      el('feComposite', { in: 'bright', in2: 'litA', operator: 'in', result: 'lit' }, node);
      el('feComposite', { in: 'deep', in2: 'shadeA', operator: 'in', result: 'shade' }, node);
      const merge = el('feMerge', {}, node);
      ['bent', 'shade', 'lit'].forEach(n => el('feMergeNode', { in: n }, merge));
    }
    f = { id, node, users: 1 };
    cache.set(key, f);
    return f;
  }

  function release(key) {
    const f = cache.get(key);
    if (f && --f.users === 0) { f.node.remove(); cache.delete(key); }
  }

  function options(node, own) {
    const o = { ...defaults };
    for (const k in defaults) {
      const v = node.dataset['glass' + k[0].toUpperCase() + k.slice(1)];
      if (v !== undefined) o[k] = k === 'tint' || k === 'shape' ? v : k === 'adaptive' ? v !== 'false' : +v;
    }
    return Object.assign(o, own);
  }

  function render(node) {
    const item = items.get(node);
    if (!item) return;
    const o = options(node, item.own), s = node.style;
    if (lite) o.spectrum = 0;   // 1 displacement pass instead of 3
    item.adaptive = o.adaptive;
    if (!o.adaptive) delete node.dataset.glassOver;
    checkTones();
    s.setProperty('--lg-rim', o.rim + 'px');
    const put = (p, v) => v == null ? s.removeProperty(p) : s.setProperty(p, v);
    put('--lg-tint', o.tint);                                   // null = theme decides (CSS)
    put('--lg-op', o.opacity == null ? null : o.opacity * 100 + '%');
    s.setProperty('--lg-line', o.ink);   // hairline strength (--lg-ink stays the text colour)
    s.setProperty('--lg-sat', o.saturate);
    put('--lg-bright', o.brightness);   // null = theme decides (CSS)
    const shape = shapes[o.shape] || shapes.pill;
    o.corner = o.corner ?? shape.corner;
    if (hasCorner) s.setProperty('corner-shape', `superellipse(${o.corner})`);
    else o.corner = 1;
    s.aspectRatio = o.shape === 'circle' ? '1' : '';   // needs width OR height

    const w = node.offsetWidth, h = node.offsetHeight;
    if (!w || !h) return;
    s.borderRadius = item.radius;   // restores your own value for 'custom'
    const radius = o.radius != null ? o.radius + 'px'
      : typeof shape.radius === 'function' ? shape.radius(w, h) : shape.radius;
    if (radius !== null) s.borderRadius = radius;
    if (!refracts) {
      const v = `blur(${Math.max(o.blur, 6)}px) saturate(${Math.max(o.saturate, 1.2)}) brightness(var(--lg-bright,1))`;
      s.backdropFilter = s.webkitBackdropFilter = v;
      return;
    }
    const raw = getComputedStyle(node).borderTopLeftRadius;
    let r = parseFloat(raw) || 0;
    if (raw.includes('%')) r = r / 100 * Math.min(w, h);
    r = Math.min(r, w / 2, h / 2);
    const key = [w, h, r, o.corner, o.bezel, o.depth, o.blur, o.spectrum, o.edge, o.edgeWidth, o.edgeSat, o.edgeGain].join();
    const sat = ' saturate(var(--lg-sat,1)) brightness(var(--lg-bright,1))';   // vars: theme changes apply live
    if (key === item.key) { s.backdropFilter = `url(#${item.fid})${sat}`; return; }   // tint, ink, saturate cost nothing

    const optics = [o.corner, o.bezel, o.depth, o.blur, o.spectrum, o.edge, o.edgeWidth, o.edgeSat, o.edgeGain].join();
    const size = w + 'x' + h, now = performance.now();
    const animating = item.optics === optics && item.size !== size && now - item.sized < 100;
    if (item.size !== size) item.sized = now;
    item.size = size; item.optics = optics;
    const old = cache.get(item.key);
    if (animating && old && old.users === 1) {
      for (const n of [old.node, old.node.firstChild]) {
        n.setAttribute('width', w); n.setAttribute('height', h);
      }
      cache.delete(item.key);
      item.key = 'stretched-' + old.id;   // forces a rebuild later
      cache.set(item.key, old);
      clearTimeout(item.timer);
      item.timer = setTimeout(() => queue(node), 130);
      return;
    }
    const f = getFilter(key, w, h, r, o);
    if (item.key) release(item.key);
    item.key = key;
    item.fid = f.id;
    s.backdropFilter = `url(#${f.id})${sat}`;
  }

  // Batch all work into one animation frame.
  function queue(node) {
    dirty.add(node);
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      dirty.forEach(render);
      dirty.clear();
    });
  }

  const ro = new ResizeObserver(list => list.forEach(e => queue(e.target)));

  function apply(node, own = {}) {
    let item = items.get(node);
    if (!item) {
      items.set(node, item = { own: {}, key: '', sized: 0, radius: node.style.borderRadius });
      node.classList.add('lg');
      ro.observe(node, { box: 'border-box' });
    }
    Object.assign(item.own, own);
    queue(node);
    return {
      set: next => apply(node, next),
      destroy: () => destroy(node)
    };
  }

  function destroy(node) {
    const item = items.get(node);
    if (!item) return;
    clearTimeout(item.timer);
    ro.unobserve(node);
    if (item.key) release(item.key);
    items.delete(node);
    dirty.delete(node);
    node.classList.remove('lg');
    delete node.dataset.glassOver;
    node.style.backdropFilter = node.style.webkitBackdropFilter = '';
    node.style.borderRadius = item.radius;
    node.style.aspectRatio = '';
    node.style.removeProperty('corner-shape');
  }

  const refresh = () => { items.forEach((_, node) => queue(node)); checkTones(); };
  window.Glass = {
    apply, refresh, defaults, refracts, version: 'tintless-3',
    set(next) { Object.assign(defaults, next); refresh(); }
  };

  // Picks up glass added, removed or edited after the page has loaded.
  const watched = ['data-glass', ...Object.keys(defaults).map(k => 'data-glass-' + k)];
  const mo = new MutationObserver(list => {
    for (const m of list) {
      const t = m.target;
      if (m.type === 'childList') {
        m.addedNodes.forEach(n => {
          if (n.nodeType !== 1) return;
          if (n.matches('[data-glass]')) apply(n);
          n.querySelectorAll('[data-glass]').forEach(c => apply(c));
        });
        if (m.removedNodes.length) items.forEach((_, node) => {
          if (!node.isConnected && node.hasAttribute('data-glass')) destroy(node);
        });
      } else if (watched.includes(m.attributeName)) {
        if (m.attributeName !== 'data-glass') { if (items.has(t)) queue(t); }
        else if (t.hasAttribute('data-glass')) apply(t);
        else destroy(t);
      }
    }
    checkTones();
  });
  const init = () => {
    document.querySelectorAll('[data-glass]').forEach(n => apply(n));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    mo.observe(document.body, { childList: true, subtree: true,
      attributes: true, attributeFilter: [...watched, 'class', 'data-tone'] });
    checkTones();
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', init) : init();
})();