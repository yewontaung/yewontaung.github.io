(() => {
  const grid = document.getElementById('project-grid');
  const dotsWrap = document.getElementById('project-dots');
  const moreWrap = document.getElementById('projects-more');
  const moreLink = document.getElementById('projects-more-link');
  if (!grid) return;

  const MAX_HOME = 3;

  const esc = (str = '') =>
    String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));

  const arrowUpRight = `
    <svg class="project-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M7 17 17 7M7 7h10v10" />
    </svg>`;

  const arrowRight = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12h14m-6-6 6 6-6 6" />
    </svg>`;

  const repoIcon = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <line x1="6" y1="3" x2="6" y2="15" />
      <circle cx="18" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M18 9a9 9 0 0 1-9 9" />
    </svg>`;

  const getRepos = (p) => {
    if (Array.isArray(p.repos) && p.repos.length) return p.repos;
    if (p.code) return [{ label: 'Source', url: p.code }];
    return [];
  };

  const getThumb = (p) => {
    if (p.image) return p.image;
    if (p.video) {
      const poster = window.getVideoPoster?.(p.video, '');
      if (poster) return poster;
      if (typeof p.video === 'object' && p.video?.poster) return p.video.poster;
    }
    return '';
  };

  const renderFallback = (p) => {
    const stack = (p.tags || []).slice(0, 3).join(' · ');
    const hasVideo = Boolean(typeof p.video === 'string' ? p.video : p.video?.url);
    const hint = hasVideo ? 'Watch video demo' : 'View case study';

    return `
      <div class="project-media project-media--fallback">
        <div class="fallback-top">
          <span>${esc(p.category || 'Project')}</span>
          <span>${esc(p.year || '')}</span>
        </div>
        <div class="fallback-center">
          <div class="fallback-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="m8 9-3 3 3 3m8-6 3 3-3 3m-5 2 2-10" />
            </svg>
          </div>
          ${stack ? `<span class="fallback-stack">${esc(stack)}</span>` : ''}
          <span class="fallback-hint">${hint}${arrowRight}</span>
        </div>
      </div>`;
  };

  const renderCard = (p, index) => {
    const detailUrl = `projects.html?id=${encodeURIComponent(p.id)}`;
    const thumb = getThumb(p);
    const media = thumb
      ? `<div class="project-media"><img src="${esc(thumb)}" alt="${esc(p.title)}" loading="lazy"></div>`
      : renderFallback(p);

    const repos = getRepos(p);
    const meta = [p.category, p.year].filter(Boolean).map(esc).join(' · ');
    const tags = (p.tags || []).slice(0, 4).map((t) => `<li>${esc(t)}</li>`).join('');
    const repoBadge = repos.length > 1
      ? `<span class="repo-count">${repoIcon}${repos.length} repos</span>`
      : '';

    return `
      <a class="project-card${index === 0 ? ' project-card--featured' : ''}" href="${detailUrl}">
        ${media}
        <div class="project-body">
          <div class="project-top">
            <span class="project-num">${meta}</span>
            ${arrowUpRight}
          </div>
          <h3>${esc(p.title)}</h3>
          <p>${esc(p.description)}</p>
          <div class="project-foot">
            <ul class="chips">${tags}</ul>
            ${repoBadge}
          </div>
        </div>
      </a>`;
  };

  const wireDots = (count) => {
    if (!dotsWrap || count <= 1) return;
    dotsWrap.innerHTML = Array.from({ length: count }, (_, i) =>
      `<button type="button" class="proj-dot${i === 0 ? ' is-active' : ''}" aria-label="Project ${i + 1}"></button>`
    ).join('');

    const cards = [...grid.querySelectorAll('.project-card')];
    const dots = [...dotsWrap.querySelectorAll('.proj-dot')];
    let active = 0;
    let raf = 0;

    const syncDots = () => {
      raf = 0;
      const center = grid.scrollLeft + grid.clientWidth / 2;
      let best = 0;
      let minDist = Infinity;

      for (let i = 0; i < cards.length; i++) {
        const cardCenter = cards[i].offsetLeft + cards[i].offsetWidth / 2;
        const dist = Math.abs(cardCenter - center);
        if (dist < minDist) {
          minDist = dist;
          best = i;
        }
      }

      if (best !== active) {
        dots[active]?.classList.remove('is-active');
        dots[best]?.classList.add('is-active');
        active = best;
      }
    };

    const scheduleSync = () => {
      if (!raf) raf = requestAnimationFrame(syncDots);
    };

    grid.addEventListener('scroll', scheduleSync, { passive: true });
    addEventListener('resize', scheduleSync, { passive: true });

    dots.forEach((dot, i) => {
      dot.addEventListener('click', () => {
        cards[i]?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      });
    });

    syncDots();
  };

  fetch('data/projects.json')
    .then((res) => {
      if (!res.ok) throw new Error('Failed to load projects');
      return res.json();
    })
    .then((projects) => {
      const visible = projects.slice(0, MAX_HOME);
      grid.innerHTML = visible.map(renderCard).join('');
      wireDots(visible.length);

      if (moreWrap && moreLink && projects.length > 0) {
        moreWrap.hidden = false;
        moreWrap.classList.remove('waiting');
        const label = projects.length > MAX_HOME
          ? `View all ${projects.length} projects`
          : 'Browse project archive';
        moreLink.innerHTML = `<span>${label}</span>${arrowRight}`;
      }
    })
    .catch(() => {
      grid.innerHTML = '';
    });
})();