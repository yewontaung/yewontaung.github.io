(() => {
  const el = document.getElementById("typing");
  if (!el) return;

  const words = (el.dataset.words || el.textContent)
    .split("|")
    .map((w) => w.trim())
    .filter(Boolean);

  if (words.length <= 1) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reducedMotion.matches) {
    el.textContent = words[0];
    return;
  }

  const caret = el.nextElementSibling?.classList.contains("caret")
    ? el.nextElementSibling
    : null;

  let wordIdx = 0;
  let charIdx = words[0].length; // Start with first phrase already visible
  let deleting = true;
  let timer = 0;

  const setTyping = (active) => caret?.classList.toggle("is-typing", active);

  function step() {
    if (document.hidden) return;

    const word = words[wordIdx];

    if (deleting) {
      setTyping(true);
      charIdx = Math.max(0, charIdx - 1);
      el.textContent = word.slice(0, charIdx);

      if (charIdx === 0) {
        deleting = false;
        wordIdx = (wordIdx + 1) % words.length;
        setTyping(false);
        timer = setTimeout(step, 280);
      } else {
        timer = setTimeout(step, 26);
      }
      return;
    }

    setTyping(true);
    charIdx = Math.min(word.length, charIdx + 1);
    el.textContent = word.slice(0, charIdx);

    if (charIdx === word.length) {
      deleting = true;
      setTyping(false);
      timer = setTimeout(step, 1900);
    } else {
      // Slight human variance so typing feels crisp, not robotic
      const jitter = 42 + Math.random() * 34;
      timer = setTimeout(step, jitter);
    }
  }

  // Wait before deleting the initial visible phrase
  timer = setTimeout(step, 2100);

  document.addEventListener("visibilitychange", () => {
    clearTimeout(timer);
    if (!document.hidden && !reducedMotion.matches) {
      timer = setTimeout(step, 400);
    }
  });

  reducedMotion.addEventListener?.("change", (e) => {
    clearTimeout(timer);
    if (e.matches) {
      setTyping(false);
      el.textContent = words[0];
    } else {
      timer = setTimeout(step, 800);
    }
  });
})();