/* Cross-document direction tagging for @view-transition (index <-> projects) */
(() => {
  const isProjects = (url) => /\/projects(?:\.html)?$/i.test(new URL(url, location.href).pathname);

  const direction = (fromUrl, toUrl) => {
    if (!fromUrl || !toUrl) return '';
    const fromP = isProjects(fromUrl);
    const toP = isProjects(toUrl);
    if (!fromP && toP) return 'push';
    if (fromP && !toP) return 'pop';
    return '';
  };

  addEventListener('pageswap', (e) => {
    if (!e.viewTransition) return;
    const dir = direction(e.activation?.from?.url || location.href, e.activation?.entry?.url);
    if (dir) document.documentElement.dataset.vt = dir;
  });

  addEventListener('pagereveal', (e) => {
    if (!e.viewTransition) return;
    const act = window.navigation?.activation;
    const dir = act
      ? direction(act.from?.url, act.entry?.url)
      : direction(document.referrer, location.href);
    if (dir) document.documentElement.dataset.vt = dir;
    e.viewTransition.finished.finally(() => {
      delete document.documentElement.dataset.vt;
    });
  });
})();