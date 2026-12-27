(() => {
  const root = document.getElementById('projects-root');
  const navPill = document.getElementById('nav-context-pill');
  const navBack = document.getElementById('nav-context-back');
  const navIcon = document.getElementById('nav-context-icon');
  const navTitle = document.getElementById('nav-context-title');
  if (!root) return;

  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  let allProjects = [];
  let activeCategory = 'All';
  let currentId = new URLSearchParams(location.search).get('id');
  let navIdx = history.state?.idx ?? 0;
  let pillAnim = null;
  let inAnim = null;
  let activeOutWrap = null;
  let swapFrame = 0;

  const esc = (str = '') =>
    String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));

  const arrowUpRight = `
    <svg class="archive-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M7 17 17 7M7 7h10v10" />
    </svg>`;

  const repoIcon = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <line x1="6" y1="3" x2="6" y2="15" />
      <circle cx="18" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M18 9a9 9 0 0 1-9 9" />
    </svg>`;

  const ghIcon = `
    <svg class="repo-gh-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 .5C5.65.5.5 5.65.5 12a11.5 11.5 0 0 0 7.86 10.92c.58.11.79-.25.79-.55v-1.94c-3.2.7-3.87-1.54-3.87-1.54-.52-1.33-1.28-1.68-1.28-1.68-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.18 1.76 1.18 1.03 1.76 2.7 1.25 3.36.96.1-.74.4-1.25.73-1.54-2.55-.29-5.23-1.28-5.23-5.68 0-1.25.45-2.28 1.18-3.08-.12-.29-.51-1.46.11-3.04 0 0 .96-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.08 0 4.41-2.69 5.38-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.55A11.5 11.5 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>`;

  const applyNav = (title, isDetail) => {
    if (navTitle && title !== null) navTitle.textContent = title;
    if (navBack) {
      navBack.hidden = !isDetail;
      navBack.style.display = isDetail ? '' : 'none';
    }
    if (navIcon) {
      navIcon.hidden = isDetail;
      navIcon.style.display = isDetail ? 'none' : '';
    }
    if (navPill) navPill.classList.toggle('is-detail', isDetail);
  };

  if (currentId) applyNav('', true);

  const transitionTo = (dir, { title, isDetail, renderFn }) => {
    cancelAnimationFrame(swapFrame);
    pillAnim?.cancel();
    inAnim?.cancel();
    activeOutWrap?.remove();
    activeOutWrap = null;
    if (navPill) {
      navPill.style.width = '';
      navPill.style.overflow = '';
    }
    root.style.opacity = '';
    root.style.willChange = '';

    if (!dir || reducedMotion() || !root.hasChildNodes()) {
      applyNav(title, isDetail);
      renderFn();
      window.Glass?.refresh();
      return;
    }

    const rect = root.getBoundingClientRect();
    const prevW = navPill ? navPill.getBoundingClientRect().width : 0;

    const outWrap = document.createElement('div');
    outWrap.className = 'vt-out-wrap';
    outWrap.setAttribute('aria-hidden', 'true');

    const outInner = document.createElement('div');
    outInner.className = root.className;
    outInner.style.transform = `translateY(${rect.top}px)`;
    while (root.firstChild) outInner.appendChild(root.firstChild);

    outWrap.appendChild(outInner);
    document.body.appendChild(outWrap);
    activeOutWrap = outWrap;

    applyNav(title, isDetail);
    const nextW = navPill ? navPill.getBoundingClientRect().width : 0;

    if (navPill && Math.abs(prevW - nextW) > 1) {
      navPill.style.width = `${prevW}px`;
      navPill.style.overflow = 'hidden';
    }

    root.style.opacity = '0';
    renderFn();

    outWrap.style.willChange = 'transform, opacity';
    root.style.willChange = 'transform, opacity';

    swapFrame = requestAnimationFrame(() => {
      swapFrame = 0;
      const ease = 'cubic-bezier(.32, .72, 0, 1)';
      const duration = 260;

      if (navPill && Math.abs(prevW - nextW) > 1) {
        navPill.style.width = '';
        pillAnim = navPill.animate(
          [{ width: `${prevW}px` }, { width: `${nextW}px` }],
          { duration: 240, easing: ease }
        );
        pillAnim.onfinish = pillAnim.oncancel = () => {
          navPill.style.overflow = '';
          pillAnim = null;
        };
      }

      const titleShift = dir === 'push' ? 8 : -8;
      navTitle?.animate(
        [
          { opacity: 0, transform: `translateX(${titleShift}px)` },
          { opacity: 1, transform: 'translateX(0)' }
        ],
        { duration: 200, easing: 'ease-out' }
      );

      const outX = dir === 'push' ? -32 : 36;
      const inX = dir === 'push' ? 36 : -32;

      const outAnim = outWrap.animate(
        [
          { opacity: 1, transform: 'translateX(0)' },
          { opacity: 0, transform: `translateX(${outX}px)` }
        ],
        { duration, easing: ease, fill: 'forwards' }
      );
      outAnim.onfinish = outAnim.oncancel = () => {
        outWrap.remove();
        if (activeOutWrap === outWrap) activeOutWrap = null;
      };

      root.style.opacity = '';
      inAnim = root.animate(
        [
          { opacity: 0, transform: `translateX(${inX}px)` },
          { opacity: 1, transform: 'translateX(0)' }
        ],
        { duration, easing: ease }
      );
      inAnim.onfinish = inAnim.oncancel = () => {
        root.style.willChange = '';
        inAnim = null;
      };
    });
  };

  const normalizeRepos = (project) => {
    if (Array.isArray(project.repos) && project.repos.length) return project.repos;
    if (project.code) {
      return [{
        label: 'Source Repository',
        stack: (project.tags || []).slice(0, 3).join(' · '),
        role: '',
        url: project.code
      }];
    }
    return [];
  };

  const renderFallbackMedia = (project) => {
    const stack = (project.tags || []).slice(0, 3).join(' · ');
    return `
      <div class="project-media project-media--fallback">
        <div class="fallback-top">
          <span>${esc(project.category || 'Project')}</span>
          <span>${esc(project.year || '')}</span>
        </div>
        <div class="fallback-center">
          <div class="fallback-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="m8 9-3 3 3 3m8-6 3 3-3 3m-5 2 2-10" />
            </svg>
          </div>
          ${stack ? `<span class="fallback-stack">${esc(stack)}</span>` : ''}
        </div>
      </div>`;
  };

  const renderCard = (project) => {
    const thumb = project.image || (project.video ? window.getVideoPoster?.(project.video, '') : '');
    const media = thumb
      ? `<div class="project-media"><img src="${esc(thumb)}" alt="${esc(project.title)}" loading="lazy"></div>`
      : renderFallbackMedia(project);

    const tags = (project.tags || []).slice(0, 4).map((t) => `<li>${esc(t)}</li>`).join('');
    const repos = normalizeRepos(project);
    const repoCount = repos.length > 1
      ? `<span class="repo-count">${repoIcon}${repos.length} repos</span>`
      : '';

    const meta = [project.category, project.year].filter(Boolean).map(esc).join(' · ');

    return `
      <a class="archive-card" href="projects.html?id=${encodeURIComponent(project.id)}" data-project-id="${esc(project.id)}">
        ${media}
        <div class="archive-body">
          <div class="archive-meta-row">
            <span class="archive-meta">${meta}</span>
            ${arrowUpRight}
          </div>
          <h2>${esc(project.title)}</h2>
          <p>${esc(project.description)}</p>
          <div class="archive-foot">
            <ul class="chips">${tags}</ul>
            ${repoCount}
          </div>
        </div>
      </a>`;
  };

  const paintCards = (grid, category) => {
    const filtered = category === 'All'
      ? allProjects
      : allProjects.filter((p) => p.category === category);
    grid.innerHTML = filtered.map(renderCard).join('');
  };

  const renderList = (projects, restoreScrollY = null) => {
    currentId = null;
    document.title = 'Projects | Ye Wont Aung';

    const categories = ['All', ...new Set(projects.map((p) => p.category).filter(Boolean))];
    if (!categories.includes(activeCategory)) activeCategory = 'All';

    root.innerHTML = `
      <div class="filter-bar" role="tablist" aria-label="Filter projects by category">
        ${categories.map((cat) => `
          <button type="button" class="filter-btn${cat === activeCategory ? ' is-active' : ''}"
            role="tab" aria-selected="${cat === activeCategory}" data-cat="${esc(cat)}">
            ${esc(cat)}
          </button>
        `).join('')}
      </div>
      <div class="archive-grid" id="archive-grid"></div>`;

    const grid = document.getElementById('archive-grid');
    paintCards(grid, activeCategory);

    if (typeof restoreScrollY === 'number') {
      window.scrollTo({ top: restoreScrollY, behavior: 'instant' });
    }

    root.querySelector('.filter-bar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.filter-btn');
      if (!btn || btn.dataset.cat === activeCategory) return;
      activeCategory = btn.dataset.cat;
      root.querySelectorAll('.filter-btn').forEach((b) => {
        const selected = b === btn;
        b.classList.toggle('is-active', selected);
        b.setAttribute('aria-selected', String(selected));
      });
      paintCards(grid, activeCategory);
      if (!reducedMotion()) {
        grid.animate(
          [
            { opacity: 0, transform: 'translateY(6px)' },
            { opacity: 1, transform: 'translateY(0)' }
          ],
          { duration: 180, easing: 'ease-out' }
        );
      }
    });
  };

  const wireStageCarousel = (stage, count) => {
    if (!stage || count <= 1) return;
    const track = stage.querySelector('.modal-track');
    const dots = [...stage.querySelectorAll('.stage-dot')];
    let index = 0;
    let raf = 0;

    const setDot = (next) => {
      if (next === index || next < 0 || next >= count) return;
      dots[index]?.classList.remove('is-active');
      dots[next]?.classList.add('is-active');
      index = next;
    };

    const goTo = (next) => {
      const target = (next + count) % count;
      setDot(target);
      track.scrollTo({ left: track.clientWidth * target, behavior: 'smooth' });
    };

    stage.querySelector('[data-step="-1"]')?.addEventListener('click', () => goTo(index - 1));
    stage.querySelector('[data-step="1"]')?.addEventListener('click', () => goTo(index + 1));
    dots.forEach((dot, i) => dot.addEventListener('click', () => goTo(i)));

    track.addEventListener('scroll', () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!track.clientWidth) return;
        setDot(Math.round(track.scrollLeft / track.clientWidth));
      });
    }, { passive: true });
  };

  const renderContributors = (contributors) => {
    if (!Array.isArray(contributors) || !contributors.length) return '';

    const list = contributors
      .map((entry) => (typeof entry === 'string' ? { name: entry } : entry))
      .filter((c) => c?.name);

    if (!list.length) return '';

    const items = list.map((c) => {
      const initial = c.name.trim().charAt(0).toUpperCase();
      const avatar = c.avatar
        ? `<img src="${esc(c.avatar)}" alt="${esc(c.name)}" loading="lazy">`
        : esc(initial);

      const inner = `
        <span class="contrib-avatar" aria-hidden="true">${avatar}</span>
        <span class="contrib-meta">
          <span class="contrib-name">${esc(c.name)}</span>
          ${c.role ? `<span class="contrib-role">${esc(c.role)}</span>` : ''}
        </span>
        ${c.url ? `<svg class="contrib-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10" /></svg>` : ''}`;

      return c.url
        ? `<a class="contrib-item" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>`
        : `<span class="contrib-item">${inner}</span>`;
    }).join('');

    return `
      <section class="post-section">
        <h2 class="post-section-label">
          ${list.length > 1 ? 'Contributors' : 'Contributor'}
          <span class="post-section-count">${list.length}</span>
        </h2>
        <div class="contrib-list">${items}</div>
      </section>`;
  };

  const renderDetail = (projects, project, scrollTop = true) => {
    currentId = project.id;
    document.title = `${project.title} | Ye Wont Aung`;

    const meta = [project.category, project.year].filter(Boolean).map(esc).join(' · ');
    const stackLine = (project.tags || []).map(esc).join(' · ');
    const demoLinks = window.getDemoLinks?.(project) || '';
    const linksHtml = demoLinks ? `<div class="post-links">${demoLinks}</div>` : '';

    const gallery = Array.isArray(project.images) && project.images.length
      ? project.images.filter(Boolean)
      : (project.image ? [project.image] : []);

    const videoUrl = typeof project.video === 'string' ? project.video : project.video?.url;
    const hasVideo = Boolean(videoUrl && !/^https?:\/\/([\w-]+\.)*(youtube\.com|youtu\.be)\//i.test(videoUrl));
    const hasGallery = gallery.length > 0;

    const tabsHtml = (hasVideo && hasGallery) ? `
      <div class="post-stage-tabs" role="tablist" aria-label="Project media">
        <button type="button" class="stage-tab is-active" role="tab" aria-selected="true" data-media-tab="video">Video Demo</button>
        <button type="button" class="stage-tab" role="tab" aria-selected="false" data-media-tab="gallery">Screenshots (${gallery.length})</button>
      </div>` : '';

    const stageStackHtml = (hasVideo || hasGallery) ? `
      <div class="post-media-stack">
        ${hasVideo ? `<div id="video-stage"></div>` : ''}
        ${hasGallery ? `
          <div class="modal-stage post-stage${hasVideo ? ' is-tab-hidden' : ''}" id="detail-stage" data-gallery data-gallery-title="${esc(project.title)}">
            <div class="modal-track" tabindex="0" aria-label="${esc(project.title)} screenshots">
              ${gallery.map((src, i) => `
                <img class="modal-slide" src="${esc(src)}" alt="${esc(project.title)} screenshot ${i + 1}">
              `).join('')}
            </div>
            ${gallery.length > 1 ? `
              <button type="button" class="stage-nav stage-nav--prev" data-glass data-glass-shape="circle" data-glass-depth="28" data-glass-bezel="28" data-step="-1" aria-label="Previous image">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
              </button>
              <button type="button" class="stage-nav stage-nav--next" data-glass data-glass-shape="circle" data-glass-depth="28" data-glass-bezel="28" data-step="1" aria-label="Next image">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
              </button>
              <div class="stage-dots">
                ${gallery.map((_, i) => `
                  <button type="button" class="stage-dot${i === 0 ? ' is-active' : ''}" aria-label="Slide ${i + 1}"></button>
                `).join('')}
              </div>` : ''}
          </div>` : ''}
      </div>` : '';

    const overviewHtml = (project.overview || []).map((p) => `<p>${esc(p)}</p>`).join('');
    const highlightsHtml = (project.highlights || []).length
      ? `<ul class="post-highlights">${project.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>`
      : '';

    const repos = normalizeRepos(project);
    const reposHtml = repos.length ? `
      <section class="post-section">
        <h2 class="post-section-label">
          ${repos.length > 1 ? 'Repositories' : 'Repository'}
          <span class="post-section-count">${repos.length}</span>
        </h2>
        <div class="repo-grid${repos.length === 1 ? ' repo-grid--single' : ''}">
          ${repos.map((r) => `
            <a class="repo-card" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">
              <div class="repo-card-top">
                <span class="repo-card-id">
                  ${ghIcon}
                  <span class="repo-card-name">${esc(r.label || 'Source Repository')}</span>
                </span>
                <span class="repo-card-right">
                  ${r.stack ? `<span class="repo-card-stack">${esc(r.stack)}</span>` : ''}
                  <svg class="repo-card-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M7 17 17 7M7 7h10v10" />
                  </svg>
                </span>
              </div>
              ${r.role ? `<p class="repo-card-desc">${esc(r.role)}</p>` : ''}
            </a>
          `).join('')}
        </div>
      </section>` : '';

    const contributorsHtml = renderContributors(project.contributors);

    const idx = projects.findIndex((p) => p.id === project.id);
    const prev = idx > 0 ? projects[idx - 1] : null;
    const next = idx < projects.length - 1 ? projects[idx + 1] : null;

    const pagerHtml = (prev || next) ? `
      <nav class="post-pager" aria-label="More projects">
        ${prev ? `
          <a class="pager-link" href="projects.html?id=${encodeURIComponent(prev.id)}" data-pager-dir="pop" data-project-id="${esc(prev.id)}">
            <span class="pager-dir">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m15 18-6-6 6-6" />
              </svg>
              Previous
            </span>
            <span class="pager-title">${esc(prev.title)}</span>
          </a>` : '<span></span>'}
        ${next ? `
          <a class="pager-link pager-link--next" href="projects.html?id=${encodeURIComponent(next.id)}" data-pager-dir="push" data-project-id="${esc(next.id)}">
            <span class="pager-dir">
              Next
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m9 18 6-6-6-6" />
              </svg>
            </span>
            <span class="pager-title">${esc(next.title)}</span>
          </a>` : ''}
      </nav>` : '';

    root.innerHTML = `
      <article class="post-wrap">
        <header class="post-head">
          <span class="post-meta">${meta}</span>
          <h1>${esc(project.title)}</h1>
          <p class="post-lead">${esc(project.description)}</p>
          ${stackLine ? `<p class="post-stack">${stackLine}</p>` : ''}
          ${linksHtml}
        </header>

        ${tabsHtml}
        ${stageStackHtml}

        ${(overviewHtml || highlightsHtml) ? `
          <div class="post-body">
            ${overviewHtml ? `<div class="post-prose">${overviewHtml}</div>` : ''}
            ${highlightsHtml}
          </div>` : ''}

        ${reposHtml}
        ${contributorsHtml}
        ${pagerHtml}
      </article>`;

    if (scrollTop) window.scrollTo({ top: 0, behavior: 'instant' });

    const videoEl = document.getElementById('video-stage');
    const galleryEl = document.getElementById('detail-stage');

    if (hasVideo && videoEl) {
      window.mountGlassVideo?.(videoEl, project.video, gallery[0] || '', project.title);
    }

    wireStageCarousel(galleryEl, gallery.length);
    bindDynamicStageRatio(galleryEl);

    galleryEl?.querySelector('.modal-track')?.addEventListener('load', () => {
      window.Glass?.refresh();
    }, true);
    window.Glass?.refresh();

    if (hasVideo && hasGallery) {
      root.querySelector('.post-stage-tabs')?.addEventListener('click', (e) => {
        const tab = e.target.closest('[data-media-tab]');
        if (!tab) return;
        const mode = tab.dataset.mediaTab;
        root.querySelectorAll('.stage-tab').forEach((t) => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        if (videoEl) {
          videoEl.classList.toggle('is-tab-hidden', mode !== 'video');
          if (mode !== 'video') videoEl.querySelector('video')?.pause();
        }
        if (galleryEl) {
          galleryEl.classList.toggle('is-tab-hidden', mode !== 'gallery');
          if (mode === 'gallery') window.Glass?.refresh();
        }
      });
    }

    if (hasVideo && hasGallery) {
      root.querySelector('.post-stage-tabs')?.addEventListener('click', (e) => {
        const tab = e.target.closest('[data-media-tab]');
        if (!tab) return;
        const mode = tab.dataset.mediaTab;
        root.querySelectorAll('.stage-tab').forEach((t) => {
          const active = t === tab;
          t.classList.toggle('is-active', active);
          t.setAttribute('aria-selected', String(active));
        });
        if (videoEl) {
          videoEl.classList.toggle('is-tab-hidden', mode !== 'video');
          if (mode !== 'video') videoEl.querySelector('video')?.pause();
        }
        if (galleryEl) galleryEl.classList.toggle('is-tab-hidden', mode !== 'gallery');
      });
    }
  };

  const renderNotFound = () => {
    currentId = '__missing__';
    document.title = 'Not Found | Ye Wont Aung';
    root.innerHTML = `
      <div class="empty-state">
        <h1>Project not found</h1>
        <p>That project may have been moved or renamed.</p>
        <a class="btn btn-primary" href="projects.html" data-go-list>All Projects</a>
      </div>`;
  };

  const openDetail = (id, { mode = 'push', dir = 'push', scrollTop = true } = {}) => {
    const project = allProjects.find((p) => p.id === id);
    if (!project) {
      transitionTo(dir, { title: 'Not Found', isDetail: true, renderFn: renderNotFound });
      return;
    }

    if (mode === 'push') {
      history.replaceState(
        {
          ...(history.state || {}),
          view: currentId ? 'detail' : 'list',
          id: currentId,
          category: activeCategory,
          scrollY: window.scrollY,
          idx: navIdx
        },
        ''
      );
      navIdx += 1;
      history.pushState(
        { view: 'detail', id, fromSite: true, idx: navIdx },
        '',
        `projects.html?id=${encodeURIComponent(id)}`
      );
    }

    transitionTo(dir, {
      title: project.title,
      isDetail: true,
      renderFn: () => renderDetail(allProjects, project, scrollTop)
    });
  };

  const openList = ({ push = false, dir = 'pop', scrollY = 0 } = {}) => {
    if (push) {
      navIdx += 1;
      history.pushState(
        { view: 'list', category: activeCategory, scrollY, idx: navIdx },
        '',
        'projects.html'
      );
    }
    transitionTo(dir, {
      title: 'Projects',
      isDetail: false,
      renderFn: () => renderList(allProjects, scrollY)
    });
  };

  root.addEventListener('click', (e) => {
    const card = e.target.closest('a.archive-card[data-project-id]');
    if (card) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      openDetail(card.dataset.projectId, { mode: 'push', dir: 'push' });
      return;
    }

    const pager = e.target.closest('a[data-pager-dir][data-project-id]');
    if (pager) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      openDetail(pager.dataset.projectId, { mode: 'push', dir: pager.dataset.pagerDir });
      return;
    }

    const goList = e.target.closest('a[data-go-list]');
    if (goList) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      openList({ push: true, dir: 'pop', scrollY: 0 });
    }
  });

  navBack?.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (history.state?.fromSite) {
      history.back();
    } else {
      openList({ push: true, dir: 'pop', scrollY: 0 });
    }
  });

  addEventListener('popstate', (e) => {
    if (!allProjects.length) return;
    const nextIdx = typeof e.state?.idx === 'number' ? e.state.idx : 0;
    const dir = nextIdx < navIdx ? 'pop' : 'push';
    navIdx = nextIdx;

    const id = new URLSearchParams(location.search).get('id');
    if (!id) {
      if (e.state?.category) activeCategory = e.state.category;
      const y = typeof e.state?.scrollY === 'number' ? e.state.scrollY : 0;
      openList({ push: false, dir, scrollY: y });
    } else if (id !== currentId) {
      openDetail(id, { mode: 'none', dir, scrollTop: true });
    }
  });

  fetch('data/projects.json')
    .then((res) => {
      if (!res.ok) throw new Error('Failed to load projects');
      return res.json();
    })
    .then((projects) => {
      allProjects = projects;
      const id = new URLSearchParams(location.search).get('id');
      if (!history.state || typeof history.state.idx !== 'number') {
        history.replaceState(
          { view: id ? 'detail' : 'list', id: id || null, category: activeCategory, scrollY: 0, idx: 0 },
          ''
        );
        navIdx = 0;
      } else {
        navIdx = history.state.idx;
      }

      if (!id) {
        applyNav('Projects', false);
        renderList(projects);
        return;
      }

      const project = projects.find((p) => p.id === id);
      if (project) {
        applyNav(project.title, true);
        renderDetail(projects, project, false);
      } else {
        applyNav('Not Found', true);
        renderNotFound();
      }
    })
    .catch(() => {
      root.innerHTML = `
        <div class="empty-state">
          <p>Unable to load projects right now.</p>
        </div>`;
    });
})();

function bindDynamicStageRatio(stage) {
  const track = stage?.querySelector('.modal-track');
  const slides = [...stage?.querySelectorAll('.modal-slide') || []];
  if (!track || !slides.length) return;

  const setRatio = (img) => {
    if (!img?.naturalWidth || !img?.naturalHeight) return;
    const ratio = img.naturalWidth / img.naturalHeight;
    // Clamp between 3:4 (0.75) and ~2.2:1 so extreme images don't break mobile layout
    const clamped = Math.min(2.2, Math.max(0.75, ratio));
    stage.style.setProperty('--stage-ar', clamped.toFixed(4));
  };

  // Set initial ratio from the first slide
  if (slides[0].complete) setRatio(slides[0]);
  else slides[0].addEventListener('load', () => setRatio(slides[0]), { once: true });

  // Update whenever user swipes or clicks arrows/dots to another slide
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const img = entry.target;
        if (img.complete) setRatio(img);
        else img.addEventListener('load', () => setRatio(img), { once: true });
      }
    },
    { root: track, threshold: 0.6 }
  );

  slides.forEach((img) => observer.observe(img));
}