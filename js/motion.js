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
