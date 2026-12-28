(() => {
  // Active only from November (10) through the end of February (1)
  const month = new Date().getMonth();
  const isSnowSeason = month >= 10 || month <= 1;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  if (!isSnowSeason || reducedMotion.matches) return;

  const STORAGE_KEY = "snow-paused";
  const readPaused = () => {
    try { return localStorage.getItem(STORAGE_KEY) === "1"; }
    catch { return false; }
  };
  const writePaused = (val) => {
    try { localStorage.setItem(STORAGE_KEY, val ? "1" : "0"); }
    catch {}
  };

  let userPaused = readPaused();

  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: "4",
  });
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Programmatically inject liquid-glass wrapper + snowman toggle button
  const snowGlass = document.createElement("div");
  snowGlass.setAttribute("data-glass", "");
  snowGlass.dataset.glassShape = "circle";
  snowGlass.dataset.glassDepth = "36";
  snowGlass.dataset.glassBlur = "1";
  snowGlass.dataset.glassBezel = "32";
  snowGlass.className = "snow-glass";

  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.className = "snow-toggle";
  toggleBtn.innerHTML = `
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M8.6 6.4h6.8M9.9 6.4V4.2a.7.7 0 0 1 .7-.7h2.8a.7.7 0 0 1 .7.7v2.2" />
      <circle cx="12" cy="9.2" r="2.9" />
      <circle cx="11" cy="9" r=".45" fill="currentColor" stroke="none" />
      <circle cx="13" cy="9" r=".45" fill="currentColor" stroke="none" />
      <path d="M13.6 12.1a4.5 4.5 0 1 1-3.2 0" />
      <path d="M7.7 15.2 4.8 13.4M16.3 15.2l2.9-1.8" />
      <path d="M12 15.2h.01M12 17.8h.01" stroke-width="2.2" />
      <path class="snow-slash" d="M4.5 4.5l15 15" stroke-width="2" />
    </svg>
  `;
  snowGlass.appendChild(toggleBtn);
  document.body.appendChild(snowGlass);

  function syncButtonUI() {
    toggleBtn.setAttribute("aria-pressed", String(!userPaused));
    toggleBtn.setAttribute("aria-label", userPaused ? "Turn snow on" : "Turn snow off");
    toggleBtn.title = userPaused ? "Resume snow" : "Pause snow";
  }
  syncButtonUI();

  const SPRITE_SIZE = 32;
  const POP_IN = 0.55;   // slower, softer spring pop-in (was 0.28)
  const POP_OUT = 0.50;  // slower, gentle pop-out (was 0.24)

  let width = 0;
  let height = 0;
  let sprites = [];
  let flakes = [];
  let rafId = 0;
  let lastTime = 0;

  function getThemeColor() {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    return isDark
      ? { stroke: "rgba(238, 244, 250, 0.65)", glow: "rgba(56, 189, 248, 0.16)" }
      : { stroke: "rgba(88, 103, 122, 0.48)", glow: "rgba(2, 119, 189, 0.10)" };
  }

  function buildSprites() {
    const { stroke, glow } = getThemeColor();
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const px = SPRITE_SIZE * scale;

    sprites = [0, 1, 2, 3].map((variant) => {
      const off = document.createElement("canvas");
      off.width = px;
      off.height = px;
      const c = off.getContext("2d");
      c.scale(scale, scale);

      const mid = SPRITE_SIZE / 2;
      const r = mid - 4;

      c.translate(mid, mid);
      c.strokeStyle = stroke;
      c.fillStyle = stroke;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.shadowColor = glow;
      c.shadowBlur = 1.5;

      for (let i = 0; i < 6; i++) {
        c.save();
        c.rotate((i * Math.PI) / 3);
        c.lineWidth = variant === 2 ? 1.05 : 1.2;
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(0, -r);
        c.stroke();

        if (variant === 0) {
          c.lineWidth = 1;
          for (const [pos, len] of [[0.45, 3.5], [0.74, 2.5]]) {
            const y = -r * pos;
            c.beginPath();
            c.moveTo(-len * 0.75, y - len * 0.65);
            c.lineTo(0, y);
            c.lineTo(len * 0.75, y - len * 0.65);
            c.stroke();
          }
        } else if (variant === 1) {
          const y1 = -r * 0.42;
          c.beginPath();
          c.moveTo(-2.4, y1 + 1.1);
          c.lineTo(0, y1);
          c.lineTo(2.4, y1 + 1.1);
          c.stroke();
          c.beginPath();
          c.arc(0, -r * 0.8, 1, 0, Math.PI * 2);
          c.fill();
        } else if (variant === 2) {
          c.lineWidth = 0.95;
          for (const [pos, len] of [[0.34, 2.8], [0.58, 3.1], [0.8, 1.9]]) {
            const y = -r * pos;
            c.beginPath();
            c.moveTo(-len * 0.8, y - len * 0.55);
            c.lineTo(0, y);
            c.lineTo(len * 0.8, y - len * 0.55);
            c.stroke();
          }
        } else {
          const y = -r * 0.62;
          c.beginPath();
          c.moveTo(-2.7, y - 2.1);
          c.lineTo(0, y);
          c.lineTo(2.7, y - 2.1);
          c.stroke();
        }
        c.restore();
      }

      c.beginPath();
      c.arc(0, 0, 1, 0, Math.PI * 2);
      c.fill();
      return off;
    });
  }

  function lifePop(age, maxLife) {
    if (age < POP_IN) {
      const t = age / POP_IN;
      const u = t - 1;
      const scale = 1 + 2.55 * u * u * u + 1.55 * u * u; // gentle overshoot (~1.09)
      return { scale: Math.max(0, scale), alpha: Math.min(1, t * 1.6) };
    }
    const rem = maxLife - age;
    if (rem < POP_OUT) {
      const t = Math.max(0, rem / POP_OUT);
      const u = 1 - t;
      const scale = 1 - (2.1 * u * u * u - 1.1 * u * u); // soft swell then shrink to 0
      return { scale: Math.max(0, scale), alpha: Math.min(1, t * 1.4) };
    }
    return { scale: 1, alpha: 1 };
  }

  function createFlake(staggerAge = false) {
    const depth = 0.45 + Math.random() * 0.75;
    const maxLife = 5.2 + Math.random() * 3.6; // longer, calmer drift
    return {
      x: Math.random() * width,
      y: Math.random() * (height * 0.78),
      size: 6.5 + depth * 6.5,
      speedY: 7 + depth * 11,                // ~12–20 px/s (half the previous speed)
      swayAmp: 9 + Math.random() * 14,
      swayFreq: 0.38 + Math.random() * 0.45, // gentler sway
      phase: Math.random() * Math.PI * 2,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 0.45,    // gentler spin
      alpha: 0.28 + depth * 0.36,
      age: staggerAge ? Math.random() * (maxLife * 0.8) : 0,
      maxLife,
      variant: Math.floor(Math.random() * 4),
    };
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targetCount = Math.max(18, Math.min(44, Math.round(width / 34)));
    while (flakes.length < targetCount) flakes.push(createFlake(true));
    if (flakes.length > targetCount) flakes.length = targetCount;
  }

  function frame(now) {
    if (!lastTime) lastTime = now;
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    ctx.clearRect(0, 0, width, height);
    const t = now / 1000;

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      f.age += dt;
      f.y += f.speedY * dt;
      f.angle += f.spin * dt;

      if (f.age >= f.maxLife || f.y > height + f.size) {
        flakes[i] = createFlake(false);
        continue;
      }

      const pop = lifePop(f.age, f.maxLife);
      const drawSize = f.size * pop.scale;
      if (drawSize <= 0.1) continue;

      const half = drawSize / 2;
      const x = f.x + Math.sin(t * f.swayFreq + f.phase) * f.swayAmp;

      ctx.save();
      ctx.globalAlpha = f.alpha * pop.alpha;
      ctx.translate(x, f.y);
      ctx.rotate(f.angle);
      ctx.drawImage(sprites[f.variant], -half, -half, drawSize, drawSize);
      ctx.restore();
    }

    rafId = requestAnimationFrame(frame);
  }

  const start = () => {
    if (rafId || document.hidden || userPaused || reducedMotion.matches) return;
    lastTime = 0;
    rafId = requestAnimationFrame(frame);
  };

  const stop = (clear = false) => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (clear) ctx.clearRect(0, 0, width, height);
  };

  toggleBtn.addEventListener("click", () => {
    userPaused = !userPaused;
    writePaused(userPaused);
    syncButtonUI();
    if (userPaused) {
      stop(true);
    } else {
      flakes = flakes.map(() => createFlake(false));
      start();
    }
  });

  buildSprites();
  resize();
  if (!userPaused) start();

  window.addEventListener("resize", resize, { passive: true });
  document.addEventListener("visibilitychange", () => (document.hidden ? stop(false) : start()));
  reducedMotion.addEventListener?.("change", (e) => {
    if (e.matches) {
      stop(true);
      snowGlass.hidden = true;
    } else {
      snowGlass.hidden = false;
      start();
    }
  });

  new MutationObserver(() => buildSprites()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
})();