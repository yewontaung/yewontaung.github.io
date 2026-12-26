(() => {
  const nav = document.querySelector(".nav-links");
  const pill = nav?.querySelector(".nav-indicator");
  if (!nav || !pill) return;

  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const pairs = links
    .map((link) => ({ link, section: document.querySelector(link.getAttribute("href")) }))
    .filter((item) => item.section);

  let currentLink = null;
  let scrollTimer = 0;
  let lockUntil = 0;

  function moveIndicator(link) {
    if (!link) {
      pill.style.opacity = "0";
      return;
    }
    pill.style.width = `${link.offsetWidth}px`;
    pill.style.translate = `${link.offsetLeft}px 0`;
    pill.style.opacity = "1";
  }

  function setActive(link) {
    if (link === currentLink) return;
    currentLink?.classList.remove("active");
    currentLink = link;
    currentLink?.classList.add("active");

    // Measure after DOM class toggle so active label width is exact
    requestAnimationFrame(() => moveIndicator(currentLink));
  }

  function findActiveLink() {
    if (!pairs.length) return null;

    // Lock bottom-most link (#contact) when scrolled to the bottom
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24) {
      return pairs[pairs.length - 1].link;
    }

    // In Hero (above first section) -> no active section tab
    const triggerY = 160;
    if (pairs[0].section.getBoundingClientRect().top > triggerY + 80) {
      return null;
    }

    let matched = pairs[0].link;
    for (const { link, section } of pairs) {
      if (section.getBoundingClientRect().top <= triggerY) {
        matched = link;
      }
    }
    return matched;
  }

  // Click: update immediately and skip intermediate scroll-spy ticks during smooth scroll
  links.forEach((link) => {
    link.addEventListener("click", () => {
      lockUntil = performance.now() + 700;
      clearTimeout(scrollTimer);
      setActive(link);
    });
  });

  // Back-to-top avatar click: clear active tab immediately
  document.querySelector('.brand[href="#hero"]')?.addEventListener("click", () => {
    lockUntil = performance.now() + 700;
    clearTimeout(scrollTimer);
    setActive(null);
  });

  // Scroll: wait ~90ms for scroll momentum to settle before switching active tab
  window.addEventListener(
    "scroll",
    () => {
      if (performance.now() < lockUntil) return;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        setActive(findActiveLink());
      }, 90);
    },
    { passive: true }
  );

  window.addEventListener("resize", () => moveIndicator(currentLink), { passive: true });
  document.fonts?.ready.then(() => moveIndicator(currentLink));

  setActive(findActiveLink());
})();