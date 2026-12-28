(() => {
  const root = document.getElementById('awards-root');
  if (!root) return;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

  const getYear = (date = '') => {
    const match = String(date).match(/\b(19|20)\d{2}\b/);
    return match ? match[0] : String(date || 'Other');
  };

  function renderRichGallery(images, title) {
    const list = Array.isArray(images) && images.length ? images : ['assets/award-1.svg'];
    const multi = list.length > 1;
    return `
      <div class="rich-gallery" data-gallery>
        <div class="gallery-stage">
          <div class="gallery-track" tabindex="0" aria-label="${esc(title)} gallery">
            ${list.map((src, i) => `
              <img class="gallery-slide" src="${esc(src)}" alt="${esc(title)} photo ${i + 1}" loading="lazy">
            `).join('')}
          </div>
          ${multi ? `
            <span class="gallery-count" data-gallery-count>1 / ${list.length}</span>
            <button type="button" class="stage-nav stage-nav--prev" data-gallery-step="-1" aria-label="Previous photo">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg>
            </button>
            <button type="button" class="stage-nav stage-nav--next" data-gallery-step="1" aria-label="Next photo">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6" /></svg>
            </button>
          ` : ''}
        </div>
        ${multi ? `
          <div class="gallery-thumbs" role="tablist" aria-label="Photo thumbnails">
            ${list.map((src, i) => `
              <button type="button" class="gallery-thumb${i === 0 ? ' is-active' : ''}" data-gallery-goto="${i}" aria-label="View photo ${i + 1}">
                <img src="${esc(src)}" alt="" loading="lazy">
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  function bindGalleries(scope) {
    scope.querySelectorAll('[data-gallery]').forEach((gallery) => {
      const track = gallery.querySelector('.gallery-track');
      const thumbs = [...gallery.querySelectorAll('[data-gallery-goto]')];
      const countEl = gallery.querySelector('[data-gallery-count]');
      if (!track) return;

      let current = 0;
      const total = track.children.length;

      const syncUI = (index) => {
        current = Math.max(0, Math.min(total - 1, index));
        if (countEl) countEl.textContent = `${current + 1} / ${total}`;
        thumbs.forEach((btn, i) => btn.classList.toggle('is-active', i === current));
        thumbs[current]?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
      };

      const goTo = (index) => {
        const next = (index + total) % total;
        track.scrollTo({ left: next * track.clientWidth, behavior: 'smooth' });
        syncUI(next);
      };

      gallery.addEventListener('click', (e) => {
        const stepBtn = e.target.closest('[data-gallery-step]');
        if (stepBtn) return goTo(current + Number(stepBtn.dataset.galleryStep));
        const gotoBtn = e.target.closest('[data-gallery-goto]');
        if (gotoBtn) goTo(Number(gotoBtn.dataset.galleryGoto));
      });

      let raf = 0;
      track.addEventListener('scroll', () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          if (!track.clientWidth) return;
          const idx = Math.round(track.scrollLeft / track.clientWidth);
          if (idx !== current) syncUI(idx);
        });
      }, { passive: true });
    });
  }

  fetch('data/awards.json')
    .then((r) => r.json())
    .then((items) => {
      const categories = ['All', ...new Set(items.map((i) => i.category).filter(Boolean))];
      let activeCat = 'All';
      const initialHash = location.hash.slice(1);
      let activeId = items.some((i) => i.id === initialHash) ? initialHash : items[0]?.id;
      const openMobileIds = new Set(initialHash && items.some((i) => i.id === initialHash) ? [initialHash] : []);

      function renderReader(item) {
        if (!item) return '';
        const images = Array.isArray(item.images) && item.images.length ? item.images : ['assets/award-1.svg'];
        const story = Array.isArray(item.story) ? item.story : [item.description];
        const tags = Array.isArray(item.highlights) ? item.highlights : [];

        return `
          <div class="reader-meta">${esc(item.date)} · ${esc(item.category || 'Milestone')} · ${esc(item.issuer)}</div>
          <h2>${esc(item.title)}</h2>
          ${renderRichGallery(images, item.title)}
          <div class="reader-prose">
            ${story.map((p) => `<p>${esc(p)}</p>`).join('')}
          </div>
          <div class="reader-foot">
            <ul class="chips">${tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
            ${item.link ? `
              <a class="proof-link" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">
                <span>View Proof</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M7 17 17 7M7 7h10v10" />
                </svg>
              </a>
            ` : ''}
          </div>
        `;
      }

      function render() {
        const filtered = activeCat === 'All' ? items : items.filter((i) => i.category === activeCat);
        if (!filtered.some((i) => i.id === activeId)) activeId = filtered[0]?.id;

        const years = [...new Set(filtered.map((i) => getYear(i.date)))];
        const activeItem = filtered.find((i) => i.id === activeId) || filtered[0];

        root.innerHTML = `
          <header class="section-head">
            <span class="section-index">02</span>
            <div>
              <h1>Awards Timeline</h1>
              <p class="section-sub">Competitions, open-source publications, and engineering milestones.</p>
            </div>
          </header>

          <div class="filter-bar" role="tablist" aria-label="Filter awards">
            ${categories.map((cat) => `
              <button type="button" class="filter-btn${cat === activeCat ? ' is-active' : ''}" data-cat="${esc(cat)}">${esc(cat)}</button>
            `).join('')}
          </div>

          <div class="timeline-split">
            <div class="timeline-rail">
              ${years.map((year) => {
                const yearItems = filtered.filter((i) => getYear(i.date) === year);
                return `
                  <section class="timeline-year-group" aria-label="Year ${esc(year)}">
                    <span class="timeline-year" data-glass data-glass-animate="true" data-glass-depth="28" data-glass-blur="1" data-glass-bezel="24">
                      <span class="timeline-year-text">${esc(year)}</span>
                    </span>
                    <div class="timeline-nodes">
                      ${yearItems.map((item) => {
                        const isActive = item.id === activeItem?.id;
                        const isOpen = openMobileIds.has(item.id);
                        const images = Array.isArray(item.images) && item.images.length ? item.images : ['assets/award-1.svg'];
                        const story = Array.isArray(item.story) ? item.story : [item.description];
                        const tags = Array.isArray(item.highlights) ? item.highlights : [];
                        const nodeMeta = [item.date !== year ? item.date : '', item.category || 'Milestone']
                          .filter(Boolean)
                          .map(esc)
                          .join(' · ');
                        return `
                          <article class="timeline-node${isActive ? ' is-active' : ''}${isOpen ? ' is-open' : ''}" id="${esc(item.id)}" data-node-id="${esc(item.id)}">
                            <button type="button" class="timeline-trigger" aria-expanded="${isOpen}">
                              <div class="timeline-mini-thumb">
                                <img src="${esc(images[0])}" alt="" loading="lazy">
                                <span class="timeline-photo-pill">${images.length}</span>
                              </div>
                              <div class="timeline-node-body">
                                <span class="timeline-node-meta">${nodeMeta}</span>
                                <h3>${esc(item.title)}</h3>
                                <span class="timeline-node-issuer">${esc(item.issuer)}</span>
                              </div>
                            </button>

                            <div class="timeline-mobile-drawer">
                              <div class="timeline-mobile-inner">
                                <div class="timeline-mobile-content">
                                  ${renderRichGallery(images, item.title)}
                                  <div class="reader-prose">${story.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
                                  <ul class="chips">${tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
                                  ${item.link ? `
                                    <div>
                                      <a class="proof-link" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">
                                        <span>View Proof</span>
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                                          <path d="M7 17 17 7M7 7h10v10" />
                                        </svg>
                                      </a>
                                    </div>
                                  ` : ''}
                                </div>
                              </div>
                            </div>
                          </article>
                        `;
          }).join('')}
                    </div>
                  </section>
                `;
        }).join('')}
            </div>

            <aside class="timeline-reader" id="timeline-reader" aria-live="polite">
              ${renderReader(activeItem)}
            </aside>
          </div>
        `;

        bindGalleries(root);
      }

      root.addEventListener('click', (e) => {
        const catBtn = e.target.closest('[data-cat]');
        if (catBtn) {
          activeCat = catBtn.dataset.cat;
          render();
          return;
        }

        const trigger = e.target.closest('.timeline-trigger');
        if (!trigger) return;
        const node = trigger.closest('[data-node-id]');
        if (!node) return;

        const id = node.dataset.nodeId;
        const isMobile = window.matchMedia('(max-width: 860px)').matches;

        if (isMobile) {
          const willOpen = !node.classList.contains('is-open');
          const prevOpen = root.querySelector('.timeline-node.is-open');
          let shiftAbove = 0;

          if (prevOpen && prevOpen !== node) {
            if (prevOpen.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) {
              const prevDrawer = prevOpen.querySelector('.timeline-mobile-drawer');
              shiftAbove = prevDrawer ? prevDrawer.getBoundingClientRect().height : 0;
            }
            prevOpen.classList.remove('is-open');
            prevOpen.querySelector('.timeline-trigger')?.setAttribute('aria-expanded', 'false');
            openMobileIds.delete(prevOpen.dataset.nodeId);
          }

          if (willOpen) openMobileIds.add(id);
          else openMobileIds.delete(id);

          node.classList.toggle('is-open', willOpen);
          trigger.setAttribute('aria-expanded', String(willOpen));

          if (willOpen) {
            const yearPill = node.closest('.timeline-year-group')?.querySelector('.timeline-year');
            const yearTop = yearPill ? parseFloat(getComputedStyle(yearPill).top) || 80 : 80;
            const yearHeight = yearPill ? yearPill.offsetHeight : 28;
            const targetOffset = yearTop + yearHeight + 10; // aligns node & circle mark just below sticky year pill
            const finalNodeY = window.scrollY + node.getBoundingClientRect().top - shiftAbove;

            window.scrollTo({
              top: Math.max(0, finalNodeY - targetOffset),
              behavior: 'smooth'
            });
          }
          return;
        }

        activeId = id;
        history.replaceState(null, '', `#${activeId}`);

        root.querySelectorAll('[data-node-id]').forEach((el) => {
          el.classList.toggle('is-active', el.dataset.nodeId === activeId);
        });

        const reader = document.getElementById('timeline-reader');
        const activeItem = items.find((i) => i.id === activeId);
        if (reader && activeItem) {
          reader.innerHTML = renderReader(activeItem);
          bindGalleries(reader);
        }
      });

      render();
      if (initialHash) {
        document.getElementById(initialHash)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
})();