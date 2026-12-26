(() => {
  const THRESHOLD = 4;
  const grid = document.getElementById('award-grid');
  const moreWrap = document.getElementById('awards-more');
  const moreLink = document.getElementById('awards-more-link');
  if (!grid) return;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));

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

  function bindGalleries(root) {
    root.querySelectorAll('[data-gallery]').forEach((gallery) => {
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
      const aboveThreshold = items.length > THRESHOLD;
      const featured = items.filter((item) => item.featured);
      const visible = aboveThreshold
        ? (featured.length >= THRESHOLD ? featured.slice(0, THRESHOLD) : items.slice(0, THRESHOLD))
        : items;

      grid.innerHTML = visible.map((item, idx) => {
        const images = Array.isArray(item.images) && item.images.length ? item.images : ['assets/award-1.svg'];
        const story = Array.isArray(item.story) ? item.story : [item.description];
        const tags = Array.isArray(item.highlights) ? item.highlights : [];

        return `
          <article class="award-item reveal" data-award-idx="${idx}">
            <div class="award-row">
              <button type="button" class="award-thumb" data-toggle-award aria-expanded="false" aria-label="Expand ${esc(item.title)}">
                <img src="${esc(images[0])}" alt="${esc(item.title)}" loading="lazy">
                <span class="badge">${images.length} ${images.length === 1 ? 'photo' : 'photos'}</span>
              </button>
              <div class="award-content">
                <div class="award-header-text">
                  <span class="award-meta">${esc(item.date)} · ${esc(item.category || 'Milestone')} · ${esc(item.issuer)}</span>
                  <h3>${esc(item.title)}</h3>
                  <p class="award-summary">${esc(item.description)}</p>
                </div>
                <div class="award-foot">
                  <ul class="chips">${tags.slice(0, 3).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
                  <button type="button" class="view-post-btn" data-toggle-award aria-expanded="false">
                    <span>Read story</span>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="m6 9 6 6 6-6" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            <div class="award-drawer" aria-hidden="true">
              <div class="award-drawer-inner">
                <div class="award-detail-box">
                  ${renderRichGallery(images, item.title)}
                  <div class="award-story">
                    ${story.map((p) => `<p>${esc(p)}</p>`).join('')}
                    ${tags.length ? `<ul class="chips">${tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
                    <div class="award-story-actions">
                      ${item.link ? `
                        <a class="btn btn-primary" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">
                          <span>View Proof</span>
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M7 17 17 7M7 7h10v10" />
                          </svg>
                        </a>
                      ` : ''}
                      ${aboveThreshold && item.id ? `
                        <a class="btn" href="awards.html#${esc(item.id)}">Open in timeline</a>
                      ` : ''}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </article>
        `;
      }).join('');

      bindGalleries(grid);

      grid.addEventListener('click', (e) => {
        const trigger = e.target.closest('[data-toggle-award]') ||
          (window.matchMedia('(max-width: 680px)').matches && e.target.closest('.award-row'));
        if (!trigger || e.target.closest('a')) return;

        const card = trigger.closest('.award-item');
        if (!card) return;
        const willOpen = !card.classList.contains('is-open');

        card.classList.toggle('is-open', willOpen);
        card.querySelector('.award-drawer')?.setAttribute('aria-hidden', String(!willOpen));
        card.querySelectorAll('[data-toggle-award]').forEach((b) => b.setAttribute('aria-expanded', String(willOpen)));
        const label = card.querySelector('.view-post-btn span');
        if (label) label.textContent = willOpen ? 'Hide story' : 'Read story';
      });

      if (moreWrap && moreLink && items.length > 0) {
        const label = aboveThreshold
          ? `View full timeline (${items.length})`
          : 'Browse awards timeline';
        moreLink.innerHTML = `
          <span>${label}</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 5l7 7-7 7" />
          </svg>
        `;
        moreWrap.hidden = false;
        moreWrap.classList.remove('waiting');
      }
    });
})();