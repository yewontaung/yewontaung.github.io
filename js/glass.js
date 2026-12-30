/* glass.js — glass for any element. No dependencies.
   HTML:  <div data-glass>…</div>                       backdrop blur only (default, cheap)
          <div data-glass data-glass-refractive>…</div>  SVG displacement map (Chromium)
   JS:    const g = Glass.apply(el, {tint:'#000'}); g.set({blur:2}); g.destroy();
          Glass.set({...})  changes the defaults for all glass
          Glass.light(45)   turn the light (degrees, clockwise from the top)
          Glass.refresh()   call after changing border-radius in your own CSS */
(() => {
  const defaults = {
    refractive: true, // true = bend the backdrop with an SVG map, false = backdrop blur only
    rim: 0.4,        // rim line width, px
    depth: 30,       // glass thickness: how strongly it bends, px
    bezel: 22,       // width of the curved refracting edge, px
    spectrum: 0.15,  // colour fringing, 0–1 (0 = cheapest)
    blur: 2,         // px
    tint: null,      // null = follows the theme (CSS vars --lg-tint / --lg-op)
    opacity: 0,      // tint opacity, 0–1 (0 = no tint). null = let CSS vars decide
    saturate: 1.25,  // backdrop saturation behind the glass, 1 = off
    brightness: null, // dims the backdrop keeping its hue (<1 darker). null = theme decides
    edge: 1,         // rim lit by the backdrop itself, 0–1 (0 = off)
    edgeWidth: 3,    // px, width of that rim (small = colour only on the outer edge)
    edgeSat: 1.8,    // how vivid the rim colours are, 1 = as is
    edgeGain: 2,     // rim brightness multiplier (multiplies the backdrop, so no grey lift)
    ring: 0.2,       // faint ring where the refracting edge ends (lens thickness), 0–1
    ink: 0.8,        // white rim strength, 0–1 (1 = the original)
    dark: 1,         // black side rim strength, 0–1 (1 = the original)
    spread: 8,       // px, how far the white glow spreads inward from the top and bottom edges
    glow: 1,         // brightness of that white glow (2 = twice as strong)
    darkArc: 74,     // degrees the black rim wraps from the middle of each side (60 = the old length)
    squish: 0.5,       // strength of the press/tap jelly (needs animate), 0 = off
    spring: 0.5,       // bounciness, 0 = no overshoot, 1 = full wobble
    pull: 1,         // how far dragging moves the glass itself; 0 = your own code moves it
    animate: false,  // water-drop press and drag: data-glass-animate on the element
    adaptive: true,  // switch text/icons black or white to match what's underneath
    shape: 'pill',   // pill | apple (Apple continuous) | classic (same as pill) | circle | squircle | rounded | square | custom
    radius: null,    // px; overrides the shape's corner radius
    corner: null,    // superellipse k; overrides the shape's curve
    stretch: 0.25,   // apple only: how much earlier the curve starts (0.08 is closest to Apple)
    full: 0.12       // apple only: how full the curve is (0.053 is closest to Apple)
  };
  // radius: CSS value (or a function of the box size); corner: superellipse k
  const shapes = {
    pill: { radius: '999px', corner: 1.15 },
    apple: { radius: '999px', corner: 1.15, apple: true },  // corner 1.15 is only used with a radius override
    circle: { radius: '50%', corner: 1 },
    squircle: { radius: (w, h) => Math.min(w, h) * 0.3 + 'px', corner: 2 },
    rounded: { radius: '22px', corner: 1 },
    square: { radius: '0px', corner: 1 },
    custom: { radius: null, corner: 1 }   // keeps your CSS border-radius
  };
  // Capsule based on Apple's continuous curve, deliberately pushed a bit further.
  // r = half the short side. Along the long side the corner is up to 1.25r, superellipse k up to 1.12 (defaults)
  // (the closest fit to Apple's curve is 1.08r and 1.053);
  // both ease back to a true semicircle as the shape gets close to square.
  function capsule(w, h, stretch, full) {
    const r = Math.min(w, h) / 2;
    const u = Math.min(1, (Math.max(w, h) / 2 / r - 1) / 0.528665);
    const long = r * (1 + stretch * u);
    return { rx: w >= h ? long : r, ry: w >= h ? r : long, k: 1 + full * u };
  }
  // Touch devices get a lighter filter and fewer tone checks. Set to false to disable.
  const lite = matchMedia('(pointer: coarse)').matches;
  const NS = 'http://www.w3.org/2000/svg';
  // Only Chromium renders SVG filters inside backdrop-filter.
  const refracts = !!window.chrome && CSS.supports('backdrop-filter', 'url(#a)');
  const hasCorner = CSS.supports('corner-shape', 'superellipse(2)');
  const items = new Map(), cache = new Map(), dirty = new Set();
  let svg, uid = 0, frame = 0;
  // Light direction in degrees, clockwise from the top. One light for all glass.
  let lightDeg = 0;
  const lightVec = () => { const a = lightDeg * Math.PI / 180; return [Math.sin(a), Math.cos(a)]; };
  // Alpha row that turns the rim mask into (normal . light)^2
  const litValues = () => {
    const [x, c] = lightVec(), y = -c;
    return `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${x * x - x * y} ${y * y - x * y} ${2 * x * y} 0 0`;
  };
  function paintLight(node) {
    const [x, c] = lightVec();
    node.style.setProperty('--lg-sin', x.toFixed(4));
    node.style.setProperty('--lg-cos', c.toFixed(4));
  }

  // ---- light: throttled, visible glass only, paused while things move ----
  const LIGHT_STEP = 3;    // degrees: smaller changes are ignored (lower = smoother)
  const LIGHT_GAP = 100;   // ms between updates (lower = smoother)
  let lightTimer = 0, lightLast = 0, lightScroll = -1e9;

  function light(deg) {
    lightDeg = deg;
    scheduleLight();
  }
  function scheduleLight(delay) {
    lightTimer ||= setTimeout(applyLight, delay ?? Math.max(0, LIGHT_GAP - (performance.now() - lightLast)));
  }
  function applyLight() {
    lightTimer = 0;
    const now = performance.now();
    const busy = now - lightScroll < 150 || document.querySelector(
      '.lb-dialog[open].is-moving, .lb-dialog[open].is-panning, .lb-dialog[open] .is-dragging');
    if (busy) return scheduleLight(150);   // try again once it's still
    lightLast = now;

    const modal = document.querySelector('dialog[open]');
    const due = [];
    items.forEach((item, node) => {        // read everything first, write afterwards
      if (item.deg !== undefined && Math.abs(((lightDeg - item.deg + 540) % 360) - 180) < LIGHT_STEP) return;
      if (modal && !modal.contains(node)) return;
      const b = node.getBoundingClientRect();
      if (!b.width || b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth) return;
      due.push([node, item]);
    });
    const filters = new Set();
    due.forEach(([node, item]) => {
      item.deg = lightDeg;
      paintLight(node);
      const f = cache.get(item.key);
      if (f?.lit) filters.add(f.lit);
    });
    if (filters.size) {
      const values = litValues();
      filters.forEach(lit => lit.setAttribute('values', values));
    }
  }
  // catch up glass that was skipped, after scrolling or closing a dialog
  addEventListener('scroll', () => { lightScroll = performance.now(); scheduleLight(150); }, { capture: true, passive: true });
  addEventListener('close', () => scheduleLight(), true);

  const style = document.createElement('style');
  style.textContent = `:where(.lg){position:relative}
.lg{background-color:color-mix(in srgb,var(--lg-tint,#fff) var(--lg-op,0%),transparent)!important;
box-shadow:
 inset calc(var(--lg-cos,1) * var(--lg-drim,.4px) * (1 + var(--lg-k,1)) * 1) calc(var(--lg-sin,0) * var(--lg-drim,.4px) * (1 + var(--lg-k,1)) * 1) .2px calc(var(--lg-drim,.4px) * var(--lg-k,1) * -1) rgb(0 0 0/calc(.55 * var(--lg-dark,1))),
 inset calc(var(--lg-cos,1) * var(--lg-drim,.4px) * (1 + var(--lg-k,1)) * -1) calc(var(--lg-sin,0) * var(--lg-drim,.4px) * (1 + var(--lg-k,1)) * -1) .2px calc(var(--lg-drim,.4px) * var(--lg-k,1) * -1) rgb(0 0 0/calc(.55 * var(--lg-dark,1))),
 inset calc(var(--lg-sin,0) * (var(--lg-rim) + var(--lg-trim,0px)) * -1) calc(var(--lg-cos,1) * (var(--lg-rim) + var(--lg-trim,0px)) * 1) .5px calc(var(--lg-trim,0px) * -1) rgb(255 255 255/calc(.95 * var(--lg-line,1))),
 inset calc(var(--lg-sin,0) * (var(--lg-rim) + var(--lg-trim,0px)) * 1) calc(var(--lg-cos,1) * (var(--lg-rim) + var(--lg-trim,0px)) * -1) .5px calc(var(--lg-trim,0px) * -1) rgb(255 255 255/calc(.85 * var(--lg-line,1))),
 inset calc(var(--lg-sin,0) * var(--lg-spread,4px) * -0.5) calc(var(--lg-cos,1) * var(--lg-spread,4px) * 0.5) var(--lg-spread,4px) rgb(255 255 255/calc(.18 * var(--lg-line,1) * var(--lg-glow,1) * var(--lg-boost,1))),
 inset calc(var(--lg-sin,0) * var(--lg-spread,4px) * 0.5) calc(var(--lg-cos,1) * var(--lg-spread,4px) * -0.5) var(--lg-spread,4px) rgb(255 255 255/calc(.14 * var(--lg-line,1) * var(--lg-glow,1) * var(--lg-boost,1))),
 inset 0 0 0 100vmax rgb(255 255 255/calc(var(--lg-press,0) * .1)),
 var(--lg-shadow,0 4px 14px rgb(0 0 0/.12))!important}`;
  style.textContent += `
::highlight(lg-paper){color:var(--lg-paper,#fff)}
::highlight(lg-ink){color:var(--lg-ink,#101014)}
.lg.lg[data-glass-over] [data-glass-part=paper]{color:var(--lg-paper,#fff)!important}
.lg.lg[data-glass-over] [data-glass-part=ink]{color:var(--lg-ink,#101014)!important}
.lg.lg[data-glass-over] img[data-glass-part=paper]{filter:brightness(0) invert(1)}
.lg.lg[data-glass-over] img[data-glass-part=ink]{filter:brightness(0)}`;
  style.textContent += `
.lg[data-glass-over]{transition:color .2s}
.lg[data-glass-over] img[data-glass-icon]{transition:filter .2s}
.lg[data-glass-over=light]{color:var(--lg-ink,#101014)!important}
.lg[data-glass-over=dark]{color:var(--lg-paper,#fff)!important}
.lg[data-glass-over] :not([data-glass-keep],[data-glass-keep] *,.active,.active *){color:inherit!important}
.lg[data-glass-over=light] img[data-glass-icon]{filter:brightness(0)}
.lg[data-glass-over=dark] img[data-glass-icon]{filter:brightness(0) invert(1)}`;
  // dark mode: the black sides vanish, so stop the white wrapping so far round.
  // bigger --lg-trim = shorter white arcs (0px = same as light mode)
  const trim = '--lg-trim:.35px;--lg-tint:#fff;--lg-op:0%;--lg-bright:.9;--lg-glow:.3;--lg-shadow:0 4px 14px rgb(0 0 0/.3)';
  style.textContent += `
[data-theme=dark],.dark{${trim}}
@media (prefers-color-scheme:dark){:root:not([data-theme=light],.light){${trim}}}`;
  // Look follows what is actually BEHIND the glass (adaptive tone), not the site's theme switch.
  style.textContent += `
.lg[data-glass-over=dark]{--lg-op:0%;--lg-bright:.9;--lg-glow:.3;--lg-trim:.35px;--lg-shadow:0 4px 14px rgb(0 0 0/.3)}
.lg[data-glass-over=light]{--lg-op:0%;--lg-bright:.97;--lg-glow:1;--lg-trim:0px;--lg-shadow:0 4px 14px rgb(0 0 0/.12)}`;
  document.head.append(style);

  // ---- adaptive tone ----
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const colours = new Map();
  let toneFrame = 0;
  const thumbs = new WeakMap(), THUMB = 128;    // img -> small pixel copy, read once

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

  function thumb(img) {
    const src = img.currentSrc || img.src;
    let t = thumbs.get(img);
    if (t?.src !== src) {
      t = { src, data: null };                     // stays null if cross-origin
      const c = document.createElement('canvas');  // own canvas: it can get tainted
      c.width = c.height = THUMB;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      try {
        ctx.drawImage(img, 0, 0, THUMB, THUMB);
        t.data = ctx.getImageData(0, 0, THUMB, THUMB).data;
      } catch {}
      thumbs.set(img, t);
    }
    return t.data;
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
    const d = thumb(img);
    if (!d) return null;
    const i = ((sy / nh * THUMB | 0) * THUMB + (sx / nw * THUMB | 0)) * 4;
    return d[i + 3] > 128 ? (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255 : null;
  }

  function gradientLuma(bg) {   // average brightness of a CSS gradient's colour stops
    if (!bg || !bg.includes('gradient')) return null;
    const stops = bg.match(/rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9a-f]{3,8}\b/gi);
    const ls = (stops || []).map(parse).filter(c => c.alpha > 0.5);
    return ls.length ? ls.reduce((a, c) => a + c.luma, 0) / ls.length : null;
  }

  // Backgrounds are read once per pass: many sample points land on the same elements.
  function bgLayer(e, memo) {   // { l: brightness, a: alpha } or null
    let v = memo.get(e);
    if (v === undefined) {
      const cs = getComputedStyle(e);
      const g = gradientLuma(cs.backgroundImage);
      if (g !== null) v = { l: g, a: 1 };
      else {
        const c = parse(cs.backgroundColor);
        v = c.alpha > 0.02 ? { l: c.luma, a: c.alpha } : null;
      }
      memo.set(e, v);
    }
    return v;
  }

  function pageLuma(memo) {     // what shows where nothing else paints
    for (const e of [document.body, document.documentElement]) {
      const v = bgLayer(e, memo);
      if (v && v.a > 0.5) return v.l;
    }
    const scheme = getComputedStyle(document.documentElement).colorScheme;
    const dark = scheme.includes('dark') &&
      (!scheme.includes('light') || matchMedia('(prefers-color-scheme: dark)').matches);
    return dark ? 0 : 1;
  }

  // Walks down the stack behind the glass, blending translucent layers until opaque.
  function lumaAt(node, x, y, memo) {
    let below = false, sum = 0, left = 1;
    for (const e of document.elementsFromPoint(x, y)) {
      if (node.contains(e)) { below = true; continue; }
      if (!below) continue;                    // skip anything covering the glass
      if (e.dataset.tone) return sum + left * (e.dataset.tone === 'dark' ? 0 : 1);
      if (e.tagName === 'IMG' && e.complete && e.naturalWidth) {
        const l = imageLuma(e, x, y);
        if (l !== null) return sum + left * l;
      }
      const bg = bgLayer(e, memo);
      if (!bg) continue;
      sum += left * bg.a * bg.l;
      left *= 1 - bg.a;
      if (left < 0.05) return sum / (1 - left);
    }
    return below ? sum + left * pageLuma(memo) : null;
  }

  // ---- per-letter contrast ----
  // One colour per element can't cope with something like a dark line crossing a light
  // backdrop, so letters and icons that sit on the opposite shade are recoloured one by one.
  // Text is painted with the CSS Custom Highlight API, so your DOM is not changed.
  const marks = window.Highlight && CSS.highlights
    ? { paper: new Highlight(), ink: new Highlight() } : null;
  if (marks) for (const k in marks) CSS.highlights.set('lg-' + k, marks[k]);
  const SKIP = '[data-glass-keep],.active,input,textarea,select';
  let partTimer = 0;

  function clearParts(node, item) {
    item.ranges?.forEach(([k, range]) => marks[k].delete(range));
    item.ranges = [];
    node.querySelectorAll('[data-glass-part]').forEach(e => delete e.dataset.glassPart);
  }

  // Which colour this box needs, or null if the element's own colour already suits it.
  function partColour(node, r, tone, memo) {
    const found = (r.width < 24 ? [.5] : [.25, .5, .75])   // one sample is enough for a letter
      .map(p => lumaAt(node, r.left + r.width * p, r.top + r.height / 2, memo))
      .filter(v => v !== null);
    if (!found.length) return null;
    const under = found.reduce((a, v) => a + v, 0) / found.length < 0.45 ? 'dark' : 'light';
    return under === tone ? null : under === 'dark' ? 'paper' : 'ink';
  }

  function updateParts() {
    partTimer = 0;
    if (document.documentElement.dataset.themeDir) return;
    const openModal = document.querySelector('dialog[open]');
    const memo = new Map();
    items.forEach((item, node) => {
      clearParts(node, item);
      const tone = node.dataset.glassOver;
      if (!item.adaptive || !tone || item.blur >= 10) return;   // heavy blur evens the backdrop out
      if (openModal && !openModal.contains(node)) return;
      const box = node.getBoundingClientRect();
      if (!box.width || box.bottom < 0 || box.top > innerHeight || box.right < 0 || box.left > innerWidth) return;
      node.querySelectorAll('svg,img[data-glass-icon]').forEach(icon => {
        if (icon.closest(SKIP)) return;
        const k = partColour(node, icon.getBoundingClientRect(), tone, memo);
        if (k) icon.dataset.glassPart = k;
      });
      if (!marks) return;
      const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      let text, budget = 80;                                    // letters per element
      while (budget > 0 && (text = walk.nextNode())) {
        if (text.parentElement.closest(SKIP)) continue;
        for (let i = 0; i < text.length && budget > 0; i++) {
          if (!text.data[i].trim()) continue;
          const range = new Range();
          range.setStart(text, i); range.setEnd(text, i + 1);
          const r = range.getBoundingClientRect();
          if (!r.width) continue;
          budget--;
          const k = partColour(node, r, tone, memo);
          if (k) { marks[k].add(range); item.ranges.push([k, range]); }
        }
      }
    });
  }

  function updateTones() {
    toneFrame = 0;
    lastTone = performance.now();
    if (document.documentElement.dataset.themeDir) return;   // theme.js calls refresh() afterwards
    const openModal = document.querySelector('dialog[open]');
    let anyAdaptive = false;
    const memo = new Map(), changes = [];
    items.forEach((item, node) => {
      if (!item.adaptive) return;
      if (openModal && !openModal.contains(node)) return;
      anyAdaptive = true;
      const b = node.getBoundingClientRect();
      if (!b.width || b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth) return;
      const found = [[.5, .5], [.25, .5], [.75, .5], [.5, .3], [.5, .7]]
        .map(([px, py]) => lumaAt(node, b.left + b.width * px, b.top + b.height * py, memo))
        .filter(v => v !== null);
      if (!found.length) return;
      const avg = found.reduce((a, v) => a + v, 0) / found.length;
      // two thresholds stop flicker on mid-tones
      const dark = node.dataset.glassOver === 'dark' ? avg < 0.6 : avg < 0.42;
      const tone = dark ? 'dark' : 'light';
      if (node.dataset.glassOver !== tone) changes.push([node, tone]);
    });
    // write after all reading, so the page isn't restyled between one element and the next
    changes.forEach(([node, tone]) => { node.dataset.glassOver = tone; });
    // letter-by-letter work is the costly part: wait until scrolling pauses
    if (anyAdaptive) {
      clearTimeout(partTimer);
      partTimer = setTimeout(updateParts, 180);
    }
  }

  let lastTone = 0, toneTimer = 0;
  function checkTones() {
    if (toneFrame || toneTimer) return;
    const wait = (lite ? 150 : 90) - (performance.now() - lastTone);
    if (wait > 0) toneTimer = setTimeout(() => { toneTimer = 0; checkTones(); }, wait);
    else toneFrame = requestAnimationFrame(updateTones);
  }
  const passive = { capture: true, passive: true };
  ['scroll', 'resize', 'click', 'pointerup', 'transitionend', 'animationend']
    .forEach(type => addEventListener(type, checkTones, passive));

  const el = (name, attrs, parent) => {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    parent.append(n);
    return n;
  };

  // Displacement map: one quadrant is calculated, then mirrored to the other three.
  function makeMap(w, h, r, n, bezel, depth, edge, ew, ringStr, ry = r) {   // r = horizontal radius
    const res = Math.min(1, Math.sqrt(180000 / (w * h)));
    const cw = Math.max(2, Math.round(w * res)), ch = Math.max(2, Math.round(h * res));
    const canvas = document.createElement('canvas');
    canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(cw, ch), d = img.data;
    const b = Math.max(1, Math.min(bezel, w / 2, h / 2));
    // Rim mask: the rim weight split by surface direction, so the light can turn later. The filter paints the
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
    // no ring when the bezel reaches the middle: it would draw a line straight across
    const room = Math.min(1, Math.max(0, (Math.min(hw, hh) - b - 2) / 6));
    for (let y = 0; y < Math.ceil(ch / 2); y++) {
      for (let x = 0; x < Math.ceil(cw / 2); x++) {
        const px = hw - (x + 0.5) / res, py = hh - (y + 0.5) / res; // from centre
        const qx = px - (hw - r), qy = py - (hh - ry);
        let dist, nx = 0, ny = 0;
        if (qx > 0 && qy > 0 && r !== ry) {   // corner with unequal radii (Apple pill)
          const ax = qx / r, ay = qy / ry, len = Math.pow(ax ** n + ay ** n, 1 / n);
          nx = ax ** (n - 1) / r; ny = ay ** (n - 1) / ry;
          const l = Math.hypot(nx, ny) || 1;
          dist = (1 - len) * len ** (n - 1) / l; nx /= l; ny /= l;
        } else if (qx > 0 && qy > 0) {     // corner
          const len = Math.pow(qx ** n + qy ** n, 1 / n);
          dist = r - len;
          nx = qx ** (n - 1); ny = qy ** (n - 1);
          const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        } else if (hw - px < hh - py) { dist = hw - px; nx = 1; }
        else { dist = hh - py; ny = 1; }

        const m = dist >= 0 && dist < b ? lut[(dist / b * 128) | 0] / max : 0;
        // Top-left quadrant: outward normal is (-nx,-ny), so inward is (+nx,+ny).
        const dx = nx * m * 127, dy = ny * m * 127;
        const ring = rimOn && dist >= 0 && dist < ew ? edge * Math.pow(1 - dist / ew, 2.2) : 0;
        const inner = rimOn ? ringStr * room * Math.max(0, 1 - Math.abs(dist - b) / 1.5) : 0;   // where the bezel ends
        for (let q = 0; q < 4; q++) {   // nx, ny are already unit length
          const sx = q & 1 ? -1 : 1, sy = q & 2 ? -1 : 1;
          const X = q & 1 ? cw - 1 - x : x, Y = q & 2 ? ch - 1 - y : y;
          const i = (Y * cw + X) * 4;
          d[i] = 128 + sx * dx; d[i + 1] = 128 + sy * dy; d[i + 2] = 255 * inner; d[i + 3] = 255;   // B: inner ring (unused by the bend)
          if (rimOn) {
            const diag = sx * nx + sy * ny;
            rd[i] = 255 * ring * nx * nx;
            rd[i + 1] = 255 * ring * ny * ny;
            rd[i + 2] = 255 * ring * diag * diag / 2;
            rd[i + 3] = 255;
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
  function getFilter(key, w, h, r, ry, o) {
    let f = cache.get(key);
    if (f) { f.users++; return f; }
    if (!svg) {
      svg = el('svg', { width: 0, height: 0, 'aria-hidden': true }, document.body);
      svg.style.position = 'absolute';
    }
    const id = 'lg-' + ++uid;
    const map = cachedMap(w, h, r, 2 ** o.corner, o.bezel, o.depth, o.edge, o.edgeWidth, o.ring, ry);
    const node = el('filter', {
      id, x: 0, y: 0, width: w, height: h,
      filterUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB'
    }, svg);
    el('feImage', {
      href: map.url, x: 0, y: 0, width: w, height: h,
      preserveAspectRatio: 'none', result: 'map'
    }, node);
    el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: o.blur, result: 'src' }, node);
    const bend = (scale, result) => el('feDisplacementMap', {
      in: 'src', in2: 'map', scale,
      xChannelSelector: 'R', yChannelSelector: 'G', result
    }, node);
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
    let litNode = null;
    if (map.rimUrl) {   // rim = the bent backdrop, brightened/deepened and made vivid
      el('feImage', {
        href: map.rimUrl, x: 0, y: 0, width: w, height: h,
        preserveAspectRatio: 'none', result: 'rimMask'
      }, node);
      litNode = el('feColorMatrix', { in: 'rimMask', values: litValues(), result: 'litA' }, node);
      el('feColorMatrix', { in: 'bent', type: 'saturate', values: o.edgeSat, result: 'vivid' }, node);
      const g = o.edgeGain;
      el('feColorMatrix', { in: 'vivid', values: `${g} 0 0 0 0  0 ${g} 0 0 0  0 0 ${g} 0 0  0 0 0 1 0`, result: 'bright' }, node);
      el('feComposite', { in: 'bright', in2: 'litA', operator: 'in', result: 'lit' }, node);
      el('feColorMatrix', { in: 'map', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0', result: 'ringA' }, node);
      el('feComposite', { in: 'bright', in2: 'ringA', operator: 'in', result: 'ringLit' }, node);
      const merge = el('feMerge', {}, node);
      ['bent', 'lit', 'ringLit'].forEach(n => el('feMergeNode', { in: n }, merge));
    }
    f = { id, node, users: 1, lit: litNode };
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
      if (v !== undefined) o[k] = k === 'tint' || k === 'shape' ? v : typeof defaults[k] === 'boolean' ? v !== 'false' : +v;
    }
    return Object.assign(o, own);
  }

  function render(node) {
    const item = items.get(node);
    if (!item) return;
    const o = options(node, item.own), s = node.style;
    if (lite) o.spectrum = 0;   // 1 displacement pass instead of 3
    item.adaptive = o.adaptive;
    item.animate = o.animate;
    item.squish = o.squish;
    item.spring = Math.min(1, Math.max(0, o.spring));
    item.pull = o.pull;
    // let a finger drag the glass instead of scrolling the page (scrollers keep scrolling)
    const scrolls = node.scrollWidth > node.clientWidth + 1;
    s.touchAction = o.animate && !scrolls ? (node.offsetHeight > 120 ? 'pan-y' : 'none') : '';
    item.blur = o.blur;
    if (!o.adaptive) delete node.dataset.glassOver;
    paintLight(node);
    s.setProperty('--lg-rim', o.rim + 'px');
    // the black rim needs about 0.8 device px to show on 1x desktop screens
    s.setProperty('--lg-drim', (o.rim && Math.max(o.rim, 0.8 / devicePixelRatio)) + 'px');
    const put = (p, v) => v == null ? s.removeProperty(p) : s.setProperty(p, v);
    put('--lg-tint', o.tint);                                   // null = theme decides (CSS)
    put('--lg-op', o.opacity == null ? null : o.opacity * 100 + '%');
    s.setProperty('--lg-dark', o.dark);
    s.setProperty('--lg-spread', o.spread + 'px');
    s.setProperty('--lg-boost', o.glow);
    const arc = Math.cos(Math.min(85, Math.max(30, o.darkArc)) * Math.PI / 180);
    s.setProperty('--lg-k', (arc / (1 - arc)).toFixed(3));
    s.setProperty('--lg-line', o.ink);   // hairline strength (--lg-ink stays the text colour)
    s.setProperty('--lg-sat', o.saturate);
    put('--lg-bright', o.brightness);   // null = theme decides (CSS)
    const shape = shapes[o.shape] || shapes.pill;
    // Needs corner-shape; an explicit radius or corner of your own wins.
    const apple = shape.apple && hasCorner && o.radius == null && o.corner == null;
    o.corner = o.corner ?? shape.corner;
    if (!hasCorner) o.corner = 1;
    s.aspectRatio = o.shape === 'circle' ? '1' : '';   // needs width OR height

    const w = node.offsetWidth, h = node.offsetHeight;
    if (!w || !h) return;
    const cap = apple ? capsule(w, h, o.stretch, o.full) : null;
    if (cap) o.corner = cap.k;
    if (hasCorner) s.setProperty('corner-shape', `superellipse(${o.corner})`);
    s.borderRadius = item.radius;   // restores your own value for 'custom'
    const radius = o.radius != null ? o.radius + 'px'
      : typeof shape.radius === 'function' ? shape.radius(w, h) : shape.radius;
    if (cap) s.borderRadius = `${cap.rx}px / ${cap.ry}px`;
    else if (radius !== null) s.borderRadius = radius;
    const sat = ' saturate(var(--lg-sat,1)) brightness(var(--lg-bright,1))';   // vars: theme changes apply live
    if (!o.refractive || !refracts) {
      dropFilter(item);   // free the SVG filter if this glass was refractive before
      // refraction asked for but unsupported: frost a bit more so it still reads as glass
      const v = `blur(${o.refractive ? Math.max(o.blur, 6) : o.blur}px)${sat}`;
      s.backdropFilter = s.webkitBackdropFilter = v;
      return;
    }
    s.webkitBackdropFilter = '';
    const raw = getComputedStyle(node).borderTopLeftRadius;
    let r = parseFloat(raw) || 0;
    if (raw.includes('%')) r = r / 100 * Math.min(w, h);
    r = Math.min(r, w / 2, h / 2);
    let ry = r;
    if (cap) { r = cap.rx; ry = cap.ry; }
    const key = [w, h, r, ry, o.corner, o.bezel, o.depth, o.blur, o.spectrum, o.edge, o.edgeWidth, o.edgeSat, o.edgeGain, o.ring].join();
    if (key === item.key) { s.backdropFilter = `url(#${item.fid})${sat}`; return; }   // tint, ink, saturate cost nothing

    const optics = [o.corner, o.bezel, o.depth, o.blur, o.spectrum, o.edge, o.edgeWidth, o.edgeSat, o.edgeGain, o.ring].join();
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
    const f = getFilter(key, w, h, r, ry, o);
    if (item.key) release(item.key);
    item.key = key;
    item.fid = f.id;
    s.backdropFilter = `url(#${f.id})${sat}`;
  }

  function dropFilter(item) {
    clearTimeout(item.timer);
    if (item.key) release(item.key);
    item.key = item.fid = item.optics = '';
  }

  // Batch all work into one animation frame.
  function queue(node) {
    dirty.add(node);
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      dirty.forEach(render);
      dirty.clear();
      checkTones();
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
    rest(node);
    node.style.touchAction = '';
    clearParts(node, item);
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

  // ---- water-drop motion (only glass with animate: true) ----
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const drops = new Map();   // node -> spring state: x, y, scaleX, scaleY
  let dropFrame = 0, dropTime = 0, held = null;

  function findDrop(target) {
    let node = target.closest?.('.lg');
    while (node && !items.get(node)?.animate) node = node.parentElement?.closest('.lg');
    return node;
  }

  function dropFor(node) {
    let d = drops.get(node);
    if (!d) {
      // keep any CSS translate of your own (e.g. translate: 0 -50% for centring)
      const [bx = '0px', by = '0px'] = getComputedStyle(node).translate.replace('none', '').split(/ (?![^(]*\))/).filter(Boolean);
      d = { bx, by, p: [0, 0, 1, 1], v: [0, 0, 0, 0], to: [0, 0, 1, 1], sx: 1, z: 1 };
      drops.set(node, d);
    }
    if (!dropFrame) { dropTime = performance.now(); dropFrame = requestAnimationFrame(tick); }
    return d;
  }

  function rest(node) {
    if (!drops.delete(node)) return;
    node.style.translate = node.style.scale = '';
    node.style.removeProperty('--lg-press');
    if (held?.node === node) held = null;
  }

  function tick(now) {
    const dt = Math.max(0, Math.min((now - dropTime) / 1000, 0.1));
    const steps = Math.max(1, Math.ceil(dt / 0.016)), h = dt / steps;
    dropTime = now;
    let busy = false;
    drops.forEach((d, node) => {
      if (d.release && now >= d.until) {   // a quick tap still gets its full swell first
        d.release = false;
        d.to = [0, 0, 1, 1];
        wobble(d, 3.6 * d.z * (items.get(node)?.spring ?? 1));
      }
      const item = items.get(node), spring = item?.spring ?? 1;
      let moving = d.release;
      if (d.follow) {   // pull 0: stretch by pointer speed, relaxing when it stops
        const fade = Math.exp(-dt / 0.08);
        d.vx *= fade; d.vy *= fade;
        const q = item?.squish ?? 1;
        const ax = Math.tanh(Math.abs(d.vx) / 900), ay = Math.tanh(Math.abs(d.vy) / 900);
        const g = 1 + (d.follow - 1) * q;
        d.to = [0, 0, g + (0.18 * ax - 0.09 * ay) * q, g + (0.18 * ay - 0.09 * ax) * q];
        if (ax > 0.01 || ay > 0.01) moving = true;
        else d.vx = d.vy = 0;
      }
      for (let i = 0; i < 4; i++) {   // under-damped spring = the liquid wobble
        const k = d.jelly ? JELLY_K[i] : 380, c = d.jelly ? JELLY_C[i] : 17;
        const root = Math.sqrt(k), base = c / (2 * root);
        const damp = 2 * (1 - (1 - base) * spring) * root;   // spring 0 = critically damped
        for (let n = 0; n < steps; n++) {
          d.v[i] += (k * (d.to[i] - d.p[i]) - damp * d.v[i]) * h;
          d.p[i] += d.v[i] * h;
        }
        const eps = i < 2 ? 0.1 : 0.002;
        if (Math.abs(d.v[i]) > eps * 10 || Math.abs(d.to[i] - d.p[i]) > eps) moving = true;
      }
      const holding = held?.node === node;
      if (!node.isConnected || (!moving && !holding)) return rest(node);
      if (moving) busy = true;
      else { d.p = d.to.slice(); d.v.fill(0); }   // settled under a still finger: draw once, then sleep
      node.style.translate = `calc(${d.bx} + ${d.p[0]}px) calc(${d.by} + ${d.p[1]}px)`;
      node.style.scale = `${d.p[2]} ${d.p[3]}`;
      const press = d.sx > 1 ? Math.min(1, Math.max(0, (d.p[2] - 1) / (d.sx - 1))) : 0;
      const p = press.toFixed(2);
      if (p !== d.press) node.style.setProperty('--lg-press', d.press = p);   // avoids shadow repaints
    });
    dropFrame = busy ? requestAnimationFrame(tick) : 0;
  }

  const wobble = (d, kick = 2.4) => { d.v[2] += kick; d.v[3] -= kick; };
  // tap jelly: x and y run at different speeds, so it blubs instead of just zooming
  const JELLY_K = [380, 380, 430, 300], JELLY_C = [17, 17, 13, 11];
  const grow = node => Math.max(node.offsetWidth, node.offsetHeight) > 120 ? 1.03 : 1.1;

  addEventListener('pointerdown', e => {
    if (calm.matches || e.button > 0 || !e.isPrimary) return;
    if (e.target.closest?.('input,textarea,select,[role=slider]')) return;
    const node = findDrop(e.target);
    if (!node) return;
    const d = dropFor(node), q = items.get(node).squish;
    const w = node.offsetWidth, h = node.offsetHeight;
    d.sx = 1 + Math.min(0.18, 20 / w) * q;
    d.z = Math.min(1, Math.max(0.3, 200 / Math.max(w, h))) * q;   // big cards wobble less
    d.jelly = true;
    d.release = false;
    d.follow = 0;
    d.until = performance.now() + 130;
    d.to = [0, 0, d.sx, 1 + Math.min(0.18, 9 / h) * q];
    wobble(d, 1.4 * d.z * items.get(node).spring);   // instant squash on contact
    held = { node, id: e.pointerId, x: e.clientX, y: e.clientY, drag: false, grow: grow(node) };
  }, passive);

  addEventListener('pointermove', e => {
    if (!held || e.pointerId !== held.id) return;
    // ignore finger jitter, so a tap stays a tap
    if (!held.drag && Math.hypot(e.clientX - held.x, e.clientY - held.y) < 6) return;
    held.drag = true;
    const d = dropFor(held.node), limit = 14;
    const { squish: q, pull } = items.get(held.node);
    d.jelly = false;   // drag keeps the original spring
    d.release = false;
    if (!pull) {
      const t = e.timeStamp, last = held.last || { x: held.x, y: held.y, t: t - 16 };
      const s = Math.max(8, t - last.t) / 1000;
      d.follow = held.grow;
      d.vx = (e.clientX - last.x) / s;
      d.vy = (e.clientY - last.y) / s;
      held.last = { x: e.clientX, y: e.clientY, t };
      return;
    }
    d.follow = 0;
    const g = 1 + (held.grow - 1) * q;
    const x = limit * Math.tanh((e.clientX - held.x) / 60);   // rubber band
    const y = limit * Math.tanh((e.clientY - held.y) / 60);
    const ax = Math.abs(x) / limit, ay = Math.abs(y) / limit;
    d.to = [x * pull, y * pull, g + (0.18 * ax - 0.09 * ay) * q, g + (0.18 * ay - 0.09 * ax) * q];
  }, passive);

  const letGo = e => {
    if (!held || e.pointerId !== held.id) return;
    const d = dropFor(held.node);
    d.follow = 0;
    if (held.drag) { d.to = [0, 0, 1, 1]; wobble(d, 2.4 * items.get(held.node).squish * items.get(held.node).spring); }
    else d.release = true;
    held = null;
  };
  addEventListener('pointerup', letGo, passive);
  addEventListener('pointercancel', letGo, passive);
  addEventListener('blur', () => held && letGo({ pointerId: held.id }));   // tab switch mid-press

  addEventListener('click', e => {   // keyboard activation has no pointer
    if (e.detail !== 0 || calm.matches) return;
    const node = findDrop(e.target);
    if (node) { const d = dropFor(node); d.jelly = true; const it = items.get(node); wobble(d, 3 * it.squish * it.spring); }
  }, passive);

  const refresh = () => { items.forEach((_, node) => queue(node)); checkTones(); };
  window.Glass = {
    apply, refresh, light, defaults, refracts, version: 'rim-orig-16',
    set(next) { Object.assign(defaults, next); refresh(); }
  };

  // Picks up glass added, removed or edited after the page has loaded.
  const watched = ['data-glass', ...Object.keys(defaults).map(k =>
    'data-glass-' + k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()))];
  const mo = new MutationObserver(list => {
    let touched = false;
    for (const m of list) {
      const t = m.target;
      if (m.type === 'childList') {
        m.addedNodes.forEach(n => {
          if (n.nodeType !== 1) return;
          if (n.matches('[data-glass]')) { apply(n); touched = true; }
          const kids = n.querySelectorAll('[data-glass]');
          if (kids.length) { kids.forEach(c => apply(c)); touched = true; }
        });
        if (m.removedNodes.length) items.forEach((_, node) => {
          if (!node.isConnected && node.hasAttribute('data-glass')) { destroy(node); touched = true; }
        });
      } else if (watched.includes(m.attributeName)) {
        touched = true;
        if (m.attributeName !== 'data-glass') { if (items.has(t)) queue(t); }
        else if (t.hasAttribute('data-glass')) apply(t);
        else destroy(t);
      } else if (t === document.documentElement || m.attributeName === 'data-tone' || t.closest?.('.lg')) {
        touched = true;
      }
    }
    if (touched) checkTones();
  });
  const init = () => {
    document.querySelectorAll('[data-glass]').forEach(n => apply(n));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    mo.observe(document.body, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: [...watched, 'class', 'data-tone']
    });
    checkTones();
  };
  document.readyState === 'loading' ? addEventListener('DOMContentLoaded', init) : init();
})();