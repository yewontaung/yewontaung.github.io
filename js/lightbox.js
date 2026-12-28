(() => {
  let dialog, backdrop, stage, track, thumbsWrap, counterEl, titleEl, captionEl;
  let saveBtn, zoomBtn, prevBtn, nextBtn, topBar, bottomBar;
  let items = [];
  let current = 0;
  let scale = 1;
  let anims = [];
  let wheelLock = 0;
  let lastTap = 0;
  let lastPointerType = 'mouse';
  let suppressClickUntil = 0;
  let blockGhostClickUntil = 0;
  let blockSwipeUntilRelease = false;
  let tapCandidate = null;

  const pointers = new Map();
  let pinch = null;
  let drag = { active: false, moved: false, id: null, sx: 0, sy: 0, dx: 0, lastX: 0, lastT: 0, vx: 0 };
  let pan = { x: 0, y: 0, sx: 0, sy: 0, active: false, moved: false, id: null };

  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isZoomed = () => scale > 1.02;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  document.addEventListener('click', (e) => {
    if (performance.now() < blockGhostClickUntil) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  function clearAnims() {
    anims.forEach((a) => a.cancel());
    anims = [];
  }

  function stageWidth() {
    return stage?.clientWidth || window.innerWidth;
  }

  function stageHeight() {
    return stage?.clientHeight || window.innerHeight;
  }

  function activeImg() {
    return track?.children[current]?.querySelector('img');
  }

  function setTrackPos(xPx, { instant = false } = {}) {
    if (!track) return;
    if (instant || reducedMotion()) {
      track.classList.add('is-instant');
      track.style.transform = `translate3d(${xPx}px, 0, 0)`;
      void track.offsetWidth;
      track.classList.remove('is-instant');
    } else {
      track.style.transform = `translate3d(${xPx}px, 0, 0)`;
    }
  }

  function clampPan(nx, ny, targetScale = scale) {
    const img = activeImg();
    if (!img || targetScale <= 1.02) return { x: 0, y: 0 };
    const maxX = Math.max(0, (img.offsetWidth * targetScale - stageWidth()) / 2);
    const maxY = Math.max(0, (img.offsetHeight * targetScale - stageHeight()) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny))
    };
  }

  function updateZoomUI() {
    const zoomedNow = isZoomed();
    dialog?.classList.toggle('is-zoomed', zoomedNow);
    if (zoomBtn) {
      zoomBtn.innerHTML = zoomedNow
        ? `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6"/></svg>`
        : `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/></svg>`;
    }
  }

  function applyZoomTransform() {
    const img = activeImg();
    if (!img) return;
    img.style.transform = Math.abs(scale - 1) > 0.001 || pan.x || pan.y
      ? `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`
      : '';
  }

  function resetZoom() {
    scale = 1;
    pinch = null;
    pan = { x: 0, y: 0, sx: 0, sy: 0, active: false, moved: false, id: null };
    dialog?.classList.remove('is-zoomed', 'is-panning');
    track?.querySelectorAll('img').forEach((img) => { img.style.transform = ''; });
    updateZoomUI();
  }

  function toggleZoomAt(clientX, clientY) {
    if (isZoomed()) {
      resetZoom();
      return;
    }
    const targetScale = 2;
    const rect = stage.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const ox = (clientX ?? cx) - cx;
    const oy = (clientY ?? cy) - cy;
    const clamped = clampPan(-ox * (targetScale - 1), -oy * (targetScale - 1), targetScale);
    scale = targetScale;
    pan.x = clamped.x;
    pan.y = clamped.y;
    updateZoomUI();
    applyZoomTransform();
  }

  function startPinch() {
    const [p1, p2] = [...pointers.values()];
    if (!p1 || !p2) return;

    tapCandidate = null;
    drag.active = false;
    drag.moved = false;
    track.classList.remove('is-dragging');
    setTrackPos(-current * stageWidth());

    pan.active = false;
    pan.moved = false;
    suppressClickUntil = performance.now() + 250;

    pinch = {
      startDist: Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y)),
      startScale: scale,
      startPanX: pan.x,
      startPanY: pan.y,
      startMidX: (p1.x + p2.x) / 2,
      startMidY: (p1.y + p2.y) / 2
    };
    dialog.classList.add('is-panning');
  }

  function ensureDialog() {
    if (dialog) return;
    dialog = document.createElement('dialog');
    dialog.className = 'lb-dialog';
    dialog.setAttribute('aria-label', 'Image preview');
    dialog.innerHTML = `
      <div class="lb-backdrop" aria-hidden="true"></div>
      <div class="lb-shell">
        <div class="lb-stage">
          <div class="lb-track" data-lb-track></div>
        </div>

        <header class="lb-top">
          <div class="lb-meta-pill" data-glass data-glass-animate data-glass-depth="28" data-glass-bezel="28">
            <span class="lb-counter" data-lb-counter>1 / 1</span>
            <span class="lb-title" data-lb-title></span>
          </div>

          <div class="lb-actions">
            <button type="button" class="lb-glass-btn" data-glass data-glass-animate data-glass-shape="circle" data-glass-depth="28" data-glass-bezel="28" data-lb-zoom aria-label="Zoom image">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5M11 8v6M8 11h6" />
              </svg>
            </button>

            <button type="button" class="lb-glass-btn" data-glass data-glass-animate data-glass-shape="circle" data-glass-depth="28" data-glass-bezel="28" data-lb-save aria-label="Save image">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 4v11m0 0-4-4m4 4 4-4" />
                <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
              </svg>
            </button>

            <button type="button" class="lb-glass-btn" data-glass data-glass-animate data-glass-shape="circle" data-glass-depth="28" data-glass-bezel="28" data-lb-close aria-label="Close preview">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </header>

        <button type="button" class="lb-glass-btn lb-nav lb-nav--prev" data-glass data-glass-animate data-glass-shape="circle" data-glass-depth="28" data-glass-bezel="28" data-lb-step="-1" aria-label="Previous image">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
        </button>

        <button type="button" class="lb-glass-btn lb-nav lb-nav--next" data-glass data-glass-animate data-glass-shape="circle" data-glass-depth="28" data-glass-bezel="28" data-lb-step="1" aria-label="Next image">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
        </button>

        <footer class="lb-bottom">
          <p class="lb-caption" data-lb-caption hidden></p>
          <div class="lb-thumbs" data-glass data-glass-animate data-glass-shape="custom" data-glass-corner="1.5" data-glass-depth="28" data-glass-bezel="28" data-lb-thumbs hidden></div>
        </footer>
      </div>
    `;
    document.body.append(dialog);

    backdrop = dialog.querySelector('.lb-backdrop');
    stage = dialog.querySelector('.lb-stage');
    track = dialog.querySelector('[data-lb-track]');
    thumbsWrap = dialog.querySelector('[data-lb-thumbs]');
    counterEl = dialog.querySelector('[data-lb-counter]');
    titleEl = dialog.querySelector('[data-lb-title]');
    captionEl = dialog.querySelector('[data-lb-caption]');
    saveBtn = dialog.querySelector('[data-lb-save]');
    zoomBtn = dialog.querySelector('[data-lb-zoom]');
    prevBtn = dialog.querySelector('[data-lb-step="-1"]');
    nextBtn = dialog.querySelector('[data-lb-step="1"]');
    topBar = dialog.querySelector('.lb-top');
    bottomBar = dialog.querySelector('.lb-bottom');

    dialog.addEventListener('click', (e) => {
      if (performance.now() < suppressClickUntil) return;

      if (e.target.closest('[data-lb-close]')) return close();
      if (e.target.closest('[data-lb-zoom]')) return toggleZoomAt();
      if (e.target.closest('[data-lb-save]')) return saveCurrent();

      const stepBtn = e.target.closest('[data-lb-step]');
      if (stepBtn) return goTo(current + Number(stepBtn.dataset.lbStep));

      const gotoBtn = e.target.closest('[data-lb-goto]');
      if (gotoBtn) return goTo(Number(gotoBtn.dataset.lbGoto));

      const img = e.target.closest('.lb-slide img');
      if (img) {
        if (lastPointerType === 'touch') {
          const now = performance.now();
          if (now - lastTap < 280) {
            lastTap = 0;
            toggleZoomAt(e.clientX, e.clientY);
          } else {
            lastTap = now;
          }
        } else {
          toggleZoomAt(e.clientX, e.clientY);
        }
        return;
      }

      if (e.target.closest('.lb-slide') || e.target === dialog || e.target === stage || e.target === track) {
        if (isZoomed()) resetZoom();
        else close();
      }
    });

    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      close();
    });

    track.addEventListener('load', () => {
      if (dialog.open) window.Glass?.refresh();
    }, true);

    track.addEventListener('transitionend', (e) => {
      if (e.target === track && e.propertyName === 'transform' && dialog.open) {
        window.Glass?.refresh();
      }
    });

    dialog.addEventListener('pointerdown', (e) => {
      if (e.button && e.button !== 0) return;
      lastPointerType = e.pointerType || 'mouse';

      if (e.isPrimary) {
        pointers.clear();
        pinch = null;
        blockSwipeUntilRelease = false;
        tapCandidate = { id: e.pointerId, x: e.clientX, y: e.clientY, target: e.target };
      } else {
        tapCandidate = null;
      }

      // Button / UI bar taps shouldn't start stage dragging
      if (e.target.closest('.lb-top, .lb-nav, .lb-bottom')) return;

      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pointers.size === 2) {
        startPinch();
        return;
      }

      if (pointers.size > 2 || blockSwipeUntilRelease) return;

      if (isZoomed()) {
        pan.active = true;
        pan.moved = false;
        pan.id = e.pointerId;
        pan.sx = e.clientX - pan.x;
        pan.sy = e.clientY - pan.y;
        dialog.classList.add('is-panning');
        return;
      }

      if (items.length <= 1) return;
      drag = {
        active: true,
        moved: false,
        id: e.pointerId,
        sx: e.clientX,
        sy: e.clientY,
        dx: 0,
        lastX: e.clientX,
        lastT: performance.now(),
        vx: 0
      };
    });

    addEventListener('pointermove', (e) => {
      if (!dialog?.open) return;

      if (tapCandidate && e.pointerId === tapCandidate.id) {
        if (Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y) >= 8) {
          tapCandidate = null;
        }
      }

      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      // Two-finger pinch-to-zoom
      if (pointers.size === 2 && pinch) {
        const [p1, p2] = [...pointers.values()];
        const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;

        const nextScale = Math.max(0.85, Math.min(4, pinch.startScale * (dist / pinch.startDist)));
        const rect = stage.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;

        if (nextScale > 1.02) {
          const rawX = (midX - cx) - ((pinch.startMidX - cx - pinch.startPanX) / pinch.startScale) * nextScale;
          const rawY = (midY - cy) - ((pinch.startMidY - cy - pinch.startPanY) / pinch.startScale) * nextScale;
          const clamped = clampPan(rawX, rawY, nextScale);
          pan.x = clamped.x;
          pan.y = clamped.y;
        } else {
          pan.x = (midX - pinch.startMidX) * 0.25;
          pan.y = (midY - pinch.startMidY) * 0.25;
        }

        scale = nextScale;
        updateZoomUI();
        applyZoomTransform();
        return;
      }

      // Single-finger pan while zoomed
      if (pan.active && e.pointerId === pan.id) {
        const nx = e.clientX - pan.sx;
        const ny = e.clientY - pan.sy;
        if (Math.hypot(nx - pan.x, ny - pan.y) > 4) pan.moved = true;
        const clamped = clampPan(nx, ny);
        pan.x = clamped.x;
        pan.y = clamped.y;
        applyZoomTransform();
        return;
      }

      // Single-finger horizontal swipe
      if (!drag.active || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.sx;
      const dy = e.clientY - drag.sy;

      if (!drag.moved) {
        if (Math.hypot(dx, dy) < 6) return;
        drag.moved = true;
        tapCandidate = null;
        track.classList.add('is-dragging');
      }

      const now = performance.now();
      const dt = now - drag.lastT;
      if (dt > 0) drag.vx = (e.clientX - drag.lastX) / dt;
      drag.lastX = e.clientX;
      drag.lastT = now;

      let offset = dx;
      if ((current === 0 && dx > 0) || (current === items.length - 1 && dx < 0)) {
        offset = dx * 0.28;
      }
      drag.dx = offset;
      track.style.transform = `translate3d(${-current * stageWidth() + offset}px, 0, 0)`;
    });

    const endGesture = (e) => {
      if (!dialog?.open) return;

      const tap = tapCandidate && e.pointerId === tapCandidate.id ? tapCandidate : null;
      if (tap) tapCandidate = null;

      const hadPointer = pointers.delete(e.pointerId);

      if (hadPointer && pinch && pointers.size < 2) {
        pinch = null;
        dialog.classList.remove('is-panning');
        suppressClickUntil = performance.now() + 120;

        if (scale <= 1.05) {
          resetZoom();
          blockSwipeUntilRelease = pointers.size > 0;
        } else {
          const clamped = clampPan(pan.x, pan.y);
          pan.x = clamped.x;
          pan.y = clamped.y;
          updateZoomUI();
          applyZoomTransform();

          if (pointers.size === 1) {
            const [remId, rem] = [...pointers.entries()][0];
            pan.active = true;
            pan.moved = true;
            pan.id = remId;
            pan.sx = rem.x - pan.x;
            pan.sy = rem.y - pan.y;
          }
        }
        return;
      }

      if (pointers.size === 0) {
        blockSwipeUntilRelease = false;
      }

      if (pan.active && e.pointerId === pan.id) {
        const didPan = pan.moved;
        pan.active = false;
        pan.moved = false;
        dialog.classList.remove('is-panning');
        if (didPan) {
          suppressClickUntil = performance.now() + 120;
          return;
        }
      }

      if (drag.active && e.pointerId === drag.id) {
        const didMove = drag.moved;
        const dx = drag.dx;
        const vx = drag.vx;

        drag.active = false;
        drag.moved = false;
        track.classList.remove('is-dragging');

        if (didMove) {
          suppressClickUntil = performance.now() + 120;
          const width = stageWidth();
          const threshold = Math.min(90, width * 0.18);
          let next = current;
          if (dx < -threshold || vx < -0.35) next = Math.min(items.length - 1, current + 1);
          else if (dx > threshold || vx > 0.35) next = Math.max(0, current - 1);

          goTo(next, { wrap: false });
          return;
        }
      }

      // Immediate close on tap (independent of browser synthetic click timing after swipe)
      if (e.type === 'pointerup' && tap) {
        const t = tap.target;
        if (t.closest('[data-lb-close]')) {
          suppressClickUntil = performance.now() + 350;
          blockGhostClickUntil = performance.now() + 350;
          close();
          return;
        }

        if (
          !t.closest('.lb-top, .lb-nav, .lb-bottom, .lb-slide img') &&
          (t.closest('.lb-slide') || t === dialog || t === stage || t === track)
        ) {
          suppressClickUntil = performance.now() + 350;
          if (isZoomed()) {
            resetZoom();
          } else {
            blockGhostClickUntil = performance.now() + 350;
            close();
          }
        }
      }
    };

    addEventListener('pointerup', endGesture);
    addEventListener('pointercancel', endGesture);

    // Trackpad two-finger horizontal swipe
    track.addEventListener('wheel', (e) => {
      if (isZoomed() || items.length <= 1) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 18) {
        e.preventDefault();
        const now = performance.now();
        if (now - wheelLock < 360) return;
        wheelLock = now;
        goTo(current + (e.deltaX > 0 ? 1 : -1), { wrap: false });
      }
    }, { passive: false });

    addEventListener('resize', () => {
      if (!dialog?.open) return;
      setTrackPos(-current * stageWidth(), { instant: true });
      if (isZoomed()) {
        const clamped = clampPan(pan.x, pan.y);
        pan.x = clamped.x;
        pan.y = clamped.y;
        applyZoomTransform();
      }
    });

    dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(current - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); goTo(current + 1); }
      else if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); toggleZoomAt(); }
    });

    dialog.addEventListener('close', () => {
      pointers.clear();
      pinch = null;
      tapCandidate = null;
      drag.active = false;
      drag.moved = false;
      suppressClickUntil = 0;
      blockSwipeUntilRelease = false;
      track?.classList.remove('is-dragging');
      resetZoom();
    });
  }

  function syncUI(idx, instant = false) {
    current = Math.max(0, Math.min(items.length - 1, idx));
    counterEl.textContent = `${current + 1} / ${items.length}`;

    const cap = items[current]?.caption;
    if (cap) {
      captionEl.textContent = cap;
      captionEl.hidden = false;
    } else {
      captionEl.hidden = true;
    }

    const thumbs = [...thumbsWrap.querySelectorAll('[data-lb-goto]')];
    thumbs.forEach((btn, i) => btn.classList.toggle('is-active', i === current));
    thumbs[current]?.scrollIntoView({
      behavior: instant || reducedMotion() ? 'instant' : 'smooth',
      inline: 'nearest',
      block: 'nearest'
    });
  }

  function goTo(idx, { wrap = true, instant = false } = {}) {
    resetZoom();
    const next = wrap
      ? (idx + items.length) % items.length
      : Math.max(0, Math.min(items.length - 1, idx));

    syncUI(next, instant);
    setTrackPos(-next * stageWidth(), { instant });
    if (instant || reducedMotion()) window.Glass?.refresh();
  }

  async function saveCurrent() {
    const item = items[current];
    if (!item) return;
    const ext = item.src.split('.').pop()?.split('?')[0] || 'png';
    const filename = `${(titleEl.textContent || 'image').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${current + 1}.${ext}`;

    try {
      const res = await fetch(item.src);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      const a = document.createElement('a');
      a.href = item.src;
      a.download = filename;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  }

  function open(list, startIndex, title) {
    ensureDialog();
    clearAnims();

    items = list;
    current = Math.max(0, Math.min(list.length - 1, startIndex));
    titleEl.textContent = title || '';
    dialog.dataset.tone = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

    track.innerHTML = list.map((it, i) => `
      <div class="lb-slide">
        <img src="${esc(it.src)}" alt="${esc(title)} photo ${i + 1}">
      </div>
    `).join('');

    const multi = list.length > 1;
    prevBtn.hidden = !multi;
    nextBtn.hidden = !multi;
    thumbsWrap.hidden = !multi;

    if (multi) {
      thumbsWrap.innerHTML = list.map((it, i) => `
        <button type="button" class="lb-thumb${i === current ? ' is-active' : ''}" data-lb-goto="${i}" aria-label="View photo ${i + 1}">
          <img src="${esc(it.src)}" alt="">
        </button>
      `).join('');
    } else {
      thumbsWrap.innerHTML = '';
    }

    if (!dialog.open) dialog.showModal();
    setTrackPos(-current * stageWidth(), { instant: true });
    syncUI(current, true);

    if (reducedMotion()) {
      window.Glass?.refresh();
      return;
    }

    const ease = 'cubic-bezier(.32, .72, 0, 1)';
    const uiNodes = [topBar, bottomBar, prevBtn, nextBtn].filter((el) => el && !el.hidden);

    anims = [
      backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }),
      stage.animate(
        [{ opacity: 0, transform: 'scale(.95)' }, { opacity: 1, transform: 'scale(1)' }],
        { duration: 260, easing: ease }
      ),
      ...uiNodes.map((el) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }))
    ];

    anims[1].onfinish = () => {
      anims = [];
      window.Glass?.refresh();
    };
  }

  function close() {
    if (!dialog?.open) return;
    clearAnims();
    resetZoom();

    if (reducedMotion()) {
      dialog.close();
      return;
    }

    const ease = 'cubic-bezier(.32, .72, 0, 1)';
    const uiNodes = [topBar, bottomBar, prevBtn, nextBtn].filter((el) => el && !el.hidden);

    const closeStage = stage.animate(
      [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(.96)' }],
      { duration: 190, easing: ease, fill: 'forwards' }
    );

    anims = [
      backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 190, easing: 'ease-in', fill: 'forwards' }),
      closeStage,
      ...uiNodes.map((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-in', fill: 'forwards' }))
    ];

    closeStage.onfinish = () => {
      clearAnims();
      dialog.close();
    };
  }

  document.addEventListener('click', (e) => {
    const slide = e.target.closest('[data-gallery] :is(.gallery-slide, .modal-slide)');
    if (!slide) return;
    const gallery = slide.closest('[data-gallery]');
    const slides = [...gallery.querySelectorAll('.gallery-slide, .modal-slide')];
    const startIndex = slides.indexOf(slide);
    const title =
      gallery.dataset.galleryTitle ||
      gallery.closest('.award-item')?.querySelector('h3')?.textContent ||
      gallery.closest('.timeline-node')?.querySelector('h3')?.textContent ||
      gallery.closest('.timeline-reader')?.querySelector('h2')?.textContent ||
      gallery.closest('.post-wrap')?.querySelector('.post-head h1')?.textContent ||
      'Gallery';

    const list = slides.map((img) => ({
      src: img.getAttribute('src'),
      caption: img.dataset.caption || ''
    }));

    open(list, startIndex, title);
  });
})();