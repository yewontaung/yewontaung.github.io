(() => {
  const navPill = document.querySelector(".nav-pill");
  const nav = navPill?.querySelector(".nav-links");
  const pill = nav?.querySelector(".nav-indicator");
  if (!navPill || !nav || !pill) return;

  const brand = navPill.querySelector('.brand[href^="#"]');
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const allItems = brand ? [brand, ...links] : [...links];

  const pairs = allItems
    .map((item) => ({ item, section: document.querySelector(item.getAttribute("href")) }))
    .filter((entry) => entry.section);

  const DRAG_THRESHOLD = 8; // px before treating pointer movement as a horizontal drag
  const lerp = (a, b, t) => a + (b - a) * t;

  const DURATION = 360; // ms; a touch longer than the .34s CSS resize
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let shown = { left: 0, width: 0 }; // where the indicator is right now
  let anim = null;
  let frame = 0;
  let atBottom = false;
  const mobile = window.matchMedia("(max-width: 640px)");
  let dragX = 0;
  let dragFrame = 0;
  let settleTimer = 0;

  let currentItem = null;
  let previewItem = null;
  let scrollTimer = 0;
  let lockUntil = 0;

  let isPressed = false;
  let isDragging = false;
  let suppressClickUntil = 0;
  let activePointerId = null;
  let startX = 0;
  let startY = 0;

  // Coordinates are relative to .nav-links (where .nav-indicator lives)
  function getItemBox(item) {
    const navRect = nav.getBoundingClientRect();
    const rect = item.getBoundingClientRect();
    // Compensate if glass.js temporarily scales .nav-pill
    const scale = navRect.width / (nav.offsetWidth || navRect.width) || 1;
    return {
      left: (rect.left - navRect.left) / scale,
      width: rect.width / scale,
    };
  }

  // The only place that writes the indicator. It can never leave the pill's content.
  function paint({ left, width }) {
    const min = brand ? Math.min(0, getItemBox(brand).left) : 0;
    const max = nav.offsetWidth;
    width = Math.min(width, max - min);
    left = Math.max(min, Math.min(left, max - width));
    shown = { left, width };
    pill.style.width = `${width}px`;
    pill.style.translate = `${left}px 0`;
    pill.style.opacity = "1";
  }

  // Each frame, aim at where the active tab is *now*, since it is still resizing
  function tick(now) {
    frame = 0;
    if (isDragging || !currentItem) return;
    const box = getItemBox(currentItem);
    const t = anim ? Math.min(1, Math.max(0, (now - anim.start) / DURATION)) : 1;
    if (t < 1) {
      const e = 1 - Math.pow(1 - t, 4);
      paint({
        left: lerp(anim.from.left, box.left, e),
        width: lerp(anim.from.width, box.width, e),
      });
      frame = requestAnimationFrame(tick);
    } else {
      anim = null;
      paint(box);
    }
  }

  function stopGlide() {
    cancelAnimationFrame(frame);
    frame = 0;
    anim = null;
  }

  // Animate from the current position to the active tab
  function glide() {
    stopGlide();
    if (!currentItem) {
      pill.style.opacity = "0";
      return;
    }
    // First placement (or reduced motion): no travel
    if (pill.style.opacity !== "1" || reducedMotion.matches) {
      paint(getItemBox(currentItem));
      return;
    }
    anim = { from: shown, start: performance.now() };
    frame = requestAnimationFrame(tick);
  }

  // Re-sync after layout changes, without disturbing a running animation
  function sync() {
    if (!frame && !isDragging && currentItem) paint(getItemBox(currentItem));
  }

  // Give CSS each label's true width, so it expands at an even speed
  function measureLabels() {
    for (const link of links) {
      const width = link.querySelector(".nav-label")?.scrollWidth;
      if (width) link.style.setProperty("--label-w", `${width + 1}px`);
    }
  }

  function setActive(item) {
    if (item === currentItem) return;
    currentItem?.classList.remove("active");
    currentItem = item;
    currentItem?.classList.add("active");

    glide();
  }

  function findActiveItem() {
    if (!pairs.length) return brand || null;

    // Lock bottom-most link (#contact) when scrolled to the bottom
    // Wider exit than entry, so a mobile URL bar showing/hiding can't flip the last two tabs
    const fromBottom = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
    atBottom = fromBottom <= (atBottom ? 90 : 24);
    if (atBottom) {
      return pairs[pairs.length - 1].item;
    }

    const triggerY = 160;
    const firstSectionEntry = pairs.find((entry) => entry.item !== brand);

    // In Hero (above first content section) -> profile / brand item is active
    if (firstSectionEntry && firstSectionEntry.section.getBoundingClientRect().top > triggerY + 80) {
      return brand || null;
    }

    let matched = brand || pairs[0].item;
    for (const { item, section } of pairs) {
      if (section.getBoundingClientRect().top <= triggerY) {
        matched = item;
      }
    }
    return matched;
  }

  function getClosestItem(relX, boxes) {
    let best = allItems[0];
    let bestDist = Infinity;
    for (let i = 0; i < allItems.length; i++) {
      const center = boxes[i].left + boxes[i].width / 2;
      const dist = Math.abs(relX - center);
      if (dist < bestDist) {
        bestDist = dist;
        best = allItems[i];
      }
    }
    return best;
  }

  function updateDrag(clientX) {
    if (!allItems.length) return;

    const rect = nav.getBoundingClientRect();
    // Compensate if glass.js data-glass-animate temporarily scales .nav-pill
    const scaleX = rect.width / (nav.offsetWidth || rect.width) || 1;
    const relX = (clientX - rect.left) / scaleX;

    const boxes = allItems.map(getItemBox);
    const centers = boxes.map((b) => b.left + b.width / 2);
    const first = boxes[0];
    const last = boxes[boxes.length - 1];

    let left;
    let width;

    if (relX <= centers[0]) {
      const over = (relX - centers[0]) * 0.16;
      left = first.left + Math.max(-6, over);
      width = first.width;
    } else if (relX >= centers[centers.length - 1]) {
      const over = (relX - centers[centers.length - 1]) * 0.16;
      left = last.left + Math.min(6, over);
      width = last.width;
    } else {
      let i = 0;
      while (i < centers.length - 2 && relX > centers[i + 1]) i++;
      const t = (relX - centers[i]) / (centers[i + 1] - centers[i]);
      left = lerp(boxes[i].left, boxes[i + 1].left, t);
      width = lerp(boxes[i].width, boxes[i + 1].width, t);
    }

    paint({ left, width });

    previewItem = getClosestItem(relX, boxes);
    for (const item of allItems) {
      item.classList.toggle("is-preview", item === previewItem && item !== currentItem);
    }
  }

  // Tabs keep resizing for a moment after the drag starts, even if the finger is still
  function followDrag() {
    if (!isDragging) return;
    updateDrag(dragX);
    dragFrame = requestAnimationFrame(followDrag);
  }

  // Hold the pill's length while its tabs are icons, so its ends don't move under the finger
  function lockWidth() {
    clearTimeout(settleTimer);
    const width = nav.getBoundingClientRect().width;
    nav.classList.remove("is-settling");
    if (mobile.matches) nav.style.width = `${width}px`;
  }

  // After release, ease from the held length to the length the chosen tab needs
  function releaseWidth(item) {
    if (!nav.style.width) return;
    const gap = parseFloat(getComputedStyle(nav).columnGap) || 0;
    const tabs = [...links];
    // Collapsed tabs are all the same size, so any inactive one is the reference
    const icon = (tabs.find((a) => a !== currentItem) || tabs[0]).offsetWidth;
    let target = icon * tabs.length + gap * (tabs.length - 1);
    const label = item !== brand && item?.querySelector(".nav-label");
    if (label) {
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      target += Math.max(0, label.scrollWidth + 1 + 1.4 * rem - icon);
    }
    nav.classList.add("is-settling");
    nav.style.width = `${target}px`;
    settleTimer = setTimeout(() => {
      nav.classList.remove("is-settling");
      nav.style.width = "";
    }, DURATION);
  }

  function clearPreview() {
    for (const item of allItems) item.classList.remove("is-preview");
  }

  function endDrag(commit) {
    if (!isPressed) return;
    isPressed = false;

    if (activePointerId !== null && navPill.hasPointerCapture?.(activePointerId)) {
      navPill.releasePointerCapture(activePointerId);
    }
    activePointerId = null;

    if (!isDragging) return;
    isDragging = false;
    cancelAnimationFrame(dragFrame);
    navPill.classList.remove("is-dragging");
    clearPreview();

    suppressClickUntil = performance.now() + 300;

    const target = previewItem;
    previewItem = null;
    releaseWidth(commit && target ? target : currentItem);

    if (commit && target) {
      lockUntil = performance.now() + 700;
      clearTimeout(scrollTimer);

      if (target === currentItem) {
        glide();
      } else {
        setActive(target);
      }

      const href = target.getAttribute("href");
      const section = href ? document.querySelector(href) : null;
      if (section) {
        section.scrollIntoView({ behavior: "smooth" });
        history.replaceState(null, "", href);
      }
    } else {
      glide();
    }
  }

  // Prevent browser native link/image drag ghost on desktop
  navPill.addEventListener("dragstart", (e) => e.preventDefault());

  navPill.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (!allItems.length) return;
    isPressed = true;
    isDragging = false;
    activePointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    previewItem = currentItem;
  });

  navPill.addEventListener("pointermove", (e) => {
    if (!isPressed || e.pointerId !== activePointerId) return;

    if (!isDragging) {
      const dx = Math.abs(e.clientX - startX);
      const dy = Math.abs(e.clientY - startY);
      if (dx < DRAG_THRESHOLD || dx <= dy) return;
      isDragging = true;
      stopGlide();
      lockWidth();
      navPill.classList.add("is-dragging");
      navPill.setPointerCapture?.(e.pointerId);
      dragX = e.clientX;
      followDrag();
    }

    dragX = e.clientX;
    updateDrag(dragX);
  });

  navPill.addEventListener("pointerup", (e) => {
    if (e.pointerId === activePointerId) endDrag(true);
  });

  navPill.addEventListener("pointercancel", (e) => {
    if (e.pointerId === activePointerId) endDrag(false);
  });

  // Normal tap / click: update immediately and skip intermediate scroll-spy ticks during smooth scroll
  allItems.forEach((item) => {
    item.addEventListener("click", (e) => {
      if (performance.now() < suppressClickUntil) {
        e.preventDefault();
        return;
      }
      lockUntil = performance.now() + 700;
      clearTimeout(scrollTimer);
      setActive(item);
    });
  });

  // Scroll: wait ~90ms for scroll momentum to settle before switching active tab
  window.addEventListener(
    "scroll",
    () => {
      if (isDragging || performance.now() < lockUntil) return;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        setActive(findActiveItem());
      }, 90);
    },
    { passive: true }
  );

  // Keep indicator synced while mobile active labels smoothly expand/collapse
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(sync);
    [nav, ...allItems].forEach((el) => ro.observe(el, { box: "border-box" }));
  }

  const remeasure = () => {
    measureLabels();
    sync();
  };
  window.addEventListener("resize", remeasure, { passive: true });
  document.fonts?.ready.then(remeasure);

  measureLabels();
  setActive(findActiveItem());
})();