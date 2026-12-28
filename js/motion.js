// Fade sections in on scroll
(() => {
  const observer = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    if (!isIntersecting) return;
    target.classList.remove('waiting');
    observer.unobserve(target);
  }), { threshold: .05 });

  document.querySelectorAll('.reveal').forEach(node => {
    node.classList.add('waiting');
    observer.observe(node);
  });
})();


// Subtle rim-light drift matching .bg-decor::before
(() => {
  if (!window.Glass || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // let raf = 0, lastDeg = null, start = performance.now();

  // function tick(now) {
  //   raf = 0;
  //   if (document.hidden) return;

  //   const t = (now - start) * 0.001;
  //   const deg = -Math.cos(t * (Math.PI / 9)) * 24;
  //   if (lastDeg === null || Math.abs(deg - lastDeg) >= 0.25) {
  //     lastDeg = deg;
  //     Glass.light(deg);
  //   }
  //   raf = requestAnimationFrame(tick);
  // }

  // document.addEventListener('visibilitychange', () => {
  //   if (!document.hidden && !raf) {
  //     start = performance.now();
  //     raf = requestAnimationFrame(tick);
  //   }
  // });

  // raf = requestAnimationFrame(tick);
})();