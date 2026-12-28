/* Glass video player for video files (native <video>) + demo link buttons */
(() => {
  const isYouTube = (url = '') => /^https?:\/\/([\w-]+\.)*(youtube\.com|youtu\.be)\//i.test(url);
  const toConfig = (v) => (typeof v === 'string' ? { url: v } : v || {});

  const esc = (str = '') =>
    String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));

  const fmtTime = (sec) => {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const s = Math.floor(sec);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  window.getVideoPoster = (videoConfig, fallback = '') => toConfig(videoConfig).poster || fallback;

  window.getDemoLinks = ({ youtube, demo } = {}) =>
    [[demo, 'Live Demo'], [youtube, 'Watch on YouTube']]
      .filter(([url]) => url)
      .map(([url, label]) =>
        `<a class="post-demo-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`)
      .join('');

  window.mountGlassVideo = (stage, videoConfig, fallbackPoster = '', title = 'Project demo') => {
    if (!stage) return;

    stage.vpCleanup?.();

    const cfg = toConfig(videoConfig);
    if (!cfg.url || isYouTube(cfg.url)) {
      stage.hidden = true;
      stage.innerHTML = '';
      return;
    }

    stage.hidden = false;
    stage.style.aspectRatio = '';
    stage.style.maxWidth = '';
    stage.style.marginInline = '';
    const posterUrl = window.getVideoPoster(cfg, fallbackPoster);

    stage.classList.remove('is-started', 'is-playing', 'is-muted', 'is-low-vol', 'is-loading', 'is-idle', 'is-fs');
    stage.classList.add('vp-stage', 'is-muted');
    stage.tabIndex = 0;
    stage.setAttribute('role', 'region');
    stage.setAttribute('aria-label', `${title} video player`);

    stage.innerHTML = `
      <div class="vp-media"><video muted playsinline preload="metadata"></video></div>
      ${posterUrl ? `<img class="vp-poster" src="${esc(posterUrl)}" alt="${esc(title)} preview" loading="lazy">` : ''}
      <div class="vp-scrim" aria-hidden="true"></div>
      <div class="vp-hit" aria-hidden="true"></div>

      <div class="vp-mid">
        <button type="button" class="vp-circle vp-circle--step vp-rew-btn" data-glass data-glass-animate data-glass-shape="circle"
          data-glass-bezel="22"
          data-glass-adaptive="false" data-glass-tint="#101418" data-glass-opacity="0.42"
          aria-label="Rewind 5 seconds">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5.2a7.8 7.8 0 1 1-6.8 4.3" />
            <path d="M14.2 2.8 11.5 5.2l2.7 2.4" />
            <text x="12" y="13.8" text-anchor="middle" dominant-baseline="central"
              fill="currentColor" stroke="none"
              font-family="Inter, system-ui, sans-serif" font-size="8.2" font-weight="700">5</text>
          </svg>
        </button>

        <button type="button" class="vp-circle vp-circle--main vp-play-btn" data-glass data-glass-animate data-glass-shape="circle"
          data-glass-bezel="28"
          data-glass-adaptive="false" data-glass-tint="#101418" data-glass-opacity="0.42"
          aria-label="Play or pause">
          <svg class="vp-ico-play" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8.5 5.2a1 1 0 0 0-1.5.86v11.88a1 1 0 0 0 1.5.86l9.8-5.94a1 1 0 0 0 0-1.72L8.5 5.2Z" />
          </svg>
          <svg class="vp-ico-pause" viewBox="0 0 24 24" aria-hidden="true">
            <rect x="6.5" y="5" width="4" height="14" rx="1.2" />
            <rect x="13.5" y="5" width="4" height="14" rx="1.2" />
          </svg>
          <span class="vp-spinner" aria-hidden="true"></span>
        </button>

        <button type="button" class="vp-circle vp-circle--step vp-fwd-btn" data-glass data-glass-animate data-glass-shape="circle"
          data-glass-bezel="22"
          data-glass-adaptive="false" data-glass-tint="#101418" data-glass-opacity="0.42"
          aria-label="Forward 5 seconds">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 5.2a7.8 7.8 0 1 0 6.8 4.3" />
            <path d="M9.8 2.8 12.5 5.2 9.8 7.6" />
            <text x="12" y="13.8" text-anchor="middle" dominant-baseline="central"
              fill="currentColor" stroke="none"
              font-family="Inter, system-ui, sans-serif" font-size="8.2" font-weight="700">5</text>
          </svg>
        </button>
      </div>

      <div class="vp-bottom">
        <div class="vp-scrub" role="slider" tabindex="0" aria-label="Seek video"
          aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <div class="vp-scrub-track">
            <div class="vp-scrub-fill"></div>
          </div>
          <div class="vp-scrub-thumb"></div>
        </div>
        <div class="vp-bottom-row">
          <span class="vp-time">0:00 / 0:00</span>
          <div class="vp-bottom-actions">
            <div class="vp-vol">
              <button type="button" class="vp-plain-btn vp-mute-btn" aria-label="Adjust volume or mute">
                <svg class="vp-ico-vol" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M11 5 6 9H3v6h3l5 4V5Z" />
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  <path class="vp-vol-wave-hi" d="M18.5 6a8.5 8.5 0 0 1 0 12" />
                </svg>
                <svg class="vp-ico-muted" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M11 5 6 9H3v6h3l5 4V5Z" />
                  <path d="m21 9-6 6M15 9l6 6" />
                </svg>
              </button>
              <div class="vp-vol-scrub" role="slider" tabindex="0" aria-label="Volume"
                aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
                <div class="vp-vol-track">
                  <div class="vp-vol-fill"></div>
                </div>
                <div class="vp-vol-thumb"></div>
              </div>
            </div>
            <button type="button" class="vp-plain-btn vp-fs-btn" aria-label="Toggle fullscreen">
              <svg class="vp-ico-fs" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 9V5h4M20 9V5h-4M4 15v4h4M20 15v4h-4" />
              </svg>
              <svg class="vp-ico-exit" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 4v4H4M16 4v4h4M8 20v-4H4M16 20v-4h4" />
              </svg>
            </button>
          </div>
        </div>
      </div>`;

    const $ = (sel) => stage.querySelector(sel);
    const video = $('video');
    const hit = $('.vp-hit');
    const scrub = $('.vp-scrub');
    const volWrap = $('.vp-vol');
    const volScrub = $('.vp-vol-scrub');
    const timeEl = $('.vp-time');
    const abort = new AbortController();
    const on = (el, type, fn) => el.addEventListener(type, fn, { signal: abort.signal });

    let isDragging = false;
    let isVolDragging = false;
    let dragTime = 0;
    let lastVol = 1;
    let idleTimer = 0;

    video.defaultMuted = true;
    video.muted = true;
    video.src = cfg.url;

    stage.vpCleanup = () => {
      abort.abort();
      clearTimeout(idleTimer);
      video.pause();
      stage.style.aspectRatio = '';
      stage.style.maxWidth = '';
      stage.style.marginInline = '';
    };

    const getDuration = () => (Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0);

    const hideOverlay = () => {
      if (!video.paused && !isDragging && !isVolDragging) {
        stage.classList.add('is-idle');
        volWrap.classList.remove('is-open');
      }
    };
    const showOverlay = () => {
      stage.classList.remove('is-idle');
      clearTimeout(idleTimer);
      if (!video.paused) idleTimer = setTimeout(hideOverlay, 2400);
    };

    const syncUI = () => {
      const duration = getDuration();
      const time = isDragging ? dragTime : video.currentTime;
      const pct = duration ? Math.min(100, Math.max(0, (time / duration) * 100)) : 0;
      const vol = video.muted ? 0 : video.volume;

      stage.classList.toggle('is-playing', !video.paused);
      stage.classList.toggle('is-muted', vol === 0);
      stage.classList.toggle('is-low-vol', vol > 0 && vol < 0.5);

      scrub.style.setProperty('--vp-prog', `${pct}%`);
      scrub.setAttribute('aria-valuenow', String(Math.round(pct)));
      volScrub.style.setProperty('--vp-vol', `${vol * 100}%`);
      volScrub.setAttribute('aria-valuenow', String(Math.round(vol * 100)));
      timeEl.textContent = `${fmtTime(time)} / ${fmtTime(duration)}`;
    };

    const setLoading = (value) => stage.classList.toggle('is-loading', value);

    const togglePlay = () => {
      if (video.paused) {
        stage.classList.add('is-started');
        setLoading(video.readyState < 3);
        video.play().catch(() => setLoading(false));
      } else {
        video.pause();
      }
    };
    const seekBy = (delta) => {
      const duration = getDuration();
      if (!duration) return;
      video.currentTime = Math.min(duration, Math.max(0, video.currentTime + delta));
      syncUI();
      showOverlay();
    };
    const toggleMute = () => {
      if (video.muted || video.volume === 0) {
        video.muted = false;
        if (video.volume === 0) video.volume = lastVol || 1;
      } else {
        lastVol = video.volume;
        video.muted = true;
      }
      showOverlay();
    };
    const toggleFullscreen = () => {
      if (document.fullscreenElement === stage) document.exitFullscreen();
      else if (stage.requestFullscreen) stage.requestFullscreen().catch(() => video.webkitEnterFullscreen?.());
      else video.webkitEnterFullscreen?.();
    };

    on(video, 'loadedmetadata', () => {
      if (video.videoWidth && video.videoHeight) {
        stage.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
        stage.style.maxWidth = video.videoHeight > video.videoWidth ? 'min(100%, 380px)' : '';
        stage.style.marginInline = video.videoHeight > video.videoWidth ? 'auto' : '';
      }
      syncUI();
      window.Glass?.refresh();
    });

    ['durationchange', 'loadeddata', 'timeupdate', 'seeked', 'volumechange'].forEach((t) => on(video, t, syncUI));
    ['play', 'pause', 'ended'].forEach((t) => on(video, t, () => { syncUI(); showOverlay(); }));
    ['pause', 'canplay', 'seeked', 'error'].forEach((t) => on(video, t, () => setLoading(false)));
    on(video, 'seeking', () => { if (video.readyState < 3) setLoading(true); });
    on(video, 'waiting', () => setLoading(true));
    on(video, 'playing', () => {
      setLoading(false);
      stage.classList.add('is-started');
    });

    on($('.vp-play-btn'), 'click', togglePlay);
    on($('.vp-rew-btn'), 'click', () => seekBy(-5));
    on($('.vp-fwd-btn'), 'click', () => seekBy(5));
    on($('.vp-fs-btn'), 'click', toggleFullscreen);

    // Sound icon: on touch/first click opens slider; clicking again (or on hover) toggles mute
    let lastSoundPointer = 'mouse';
    on($('.vp-mute-btn'), 'pointerdown', (e) => { lastSoundPointer = e.pointerType; });
    on($('.vp-mute-btn'), 'click', () => {
      if (lastSoundPointer === 'touch' && !volWrap.classList.contains('is-open')) {
        volWrap.classList.add('is-open');
        showOverlay();
        return;
      }
      volWrap.classList.add('is-open');
      toggleMute();
    });

    // Touch tap on video shows/hides controls; mouse click plays/pauses
    let lastPointer = 'mouse';
    on(hit, 'pointerdown', (e) => { lastPointer = e.pointerType; });
    on(hit, 'click', () => {
      volWrap.classList.remove('is-open');
      if (lastPointer !== 'touch' || !stage.classList.contains('is-started')) togglePlay();
      else if (stage.classList.contains('is-idle')) showOverlay();
      else stage.classList.add('is-idle');
    });
    on(hit, 'dblclick', () => { if (lastPointer !== 'touch') toggleFullscreen(); });
    on(stage, 'pointermove', (e) => { if (e.pointerType !== 'touch') showOverlay(); });
    on(stage, 'pointerleave', (e) => { if (e.pointerType !== 'touch') hideOverlay(); });

    // Timeline scrubber
    const dragTo = (x) => {
      const duration = getDuration();
      if (!duration) return;
      const r = scrub.getBoundingClientRect();
      dragTime = Math.min(1, Math.max(0, (x - r.left) / r.width)) * duration;
      syncUI();
    };
    on(scrub, 'pointerdown', (e) => {
      if (!getDuration()) return;
      e.preventDefault();
      isDragging = true;
      scrub.setPointerCapture(e.pointerId);
      dragTo(e.clientX);
      showOverlay();
    });
    on(scrub, 'pointermove', (e) => { if (isDragging) dragTo(e.clientX); });
    const endDrag = () => {
      if (!isDragging) return;
      isDragging = false;
      video.currentTime = dragTime;
      syncUI();
      showOverlay();
    };
    on(scrub, 'pointerup', endDrag);
    on(scrub, 'pointercancel', endDrag);

    // Volume slider
    const setVolAt = (x) => {
      const r = volScrub.getBoundingClientRect();
      const v = Math.min(1, Math.max(0, (x - r.left) / r.width));
      video.volume = v;
      video.muted = v === 0;
      if (v > 0) lastVol = v;
      syncUI();
    };
    on(volScrub, 'pointerdown', (e) => {
      e.preventDefault();
      isVolDragging = true;
      volWrap.classList.add('is-open');
      volScrub.setPointerCapture(e.pointerId);
      setVolAt(e.clientX);
      showOverlay();
    });
    on(volScrub, 'pointermove', (e) => { if (isVolDragging) setVolAt(e.clientX); });
    const endVolDrag = () => {
      if (!isVolDragging) return;
      isVolDragging = false;
      showOverlay();
    };
    on(volScrub, 'pointerup', endVolDrag);
    on(volScrub, 'pointercancel', endVolDrag);

    on(stage, 'fullscreenchange', () => {
      stage.classList.toggle('is-fs', document.fullscreenElement === stage);
      window.Glass?.refresh();
    });

    on(stage, 'keydown', (e) => {
      if (e.key === ' ' && e.target.closest('button')) return;
      const keys = {
        ' ': togglePlay, k: togglePlay, m: toggleMute, f: toggleFullscreen,
        arrowleft: () => seekBy(-5), arrowright: () => seekBy(5)
      };
      const fn = keys[e.key.toLowerCase()];
      if (fn && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); fn(); }
    });

    syncUI();
    window.Glass?.refresh();
  };
})();