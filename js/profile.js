(() => {
  const year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  const ICONS = {
    github: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.18-3.37-1.18-.45-1.15-1.11-1.46-1.11-1.46-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.56-1.11-4.56-4.95 0-1.09.39-1.99 1.03-2.69-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.03A9.56 9.56 0 0 1 12 6.84c.85 0 1.71.11 2.51.34 1.91-1.3 2.75-1.03 2.75-1.03.55 1.38.2 2.4.1 2.65.64.7 1.03 1.6 1.03 2.69 0 3.85-2.34 4.7-4.57 4.95.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/></svg>',
    linkedin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.94 5a2 2 0 1 1-4-.002 2 2 0 0 1 4 .002ZM7 8.48H3V21h4V8.48Zm6.32 0H9.34V21h3.94v-6.57c0-3.66 4.77-4 4.77 0V21H22v-7.93c0-6.17-7.06-5.94-8.72-2.91l.04-1.68Z"/></svg>',
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5Z"/></svg>',
    telegram: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.5 4.5 2.9 11.7c-.8.3-.8 1.1-.1 1.4l4.7 1.5 1.8 5.6c.2.6.9.8 1.4.3l2.6-2.5 5 3.7c.6.4 1.4.1 1.6-.6l2.8-15.1c.2-.9-.5-1.5-1.2-1.2ZM9.4 14.3l8.3-5.2-6.6 6.4-.3 3.2-1.4-4.4Z"/></svg>',
    email: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2Zm0 4-8 5-8-5V6l8 5 8-5v2Z"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2Z"/></svg>',
  };

  fetch("data/profile.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((p) => {
      if (!p) return;

      document.querySelectorAll("[data-cv]").forEach((el) => {
        if (p.cv) el.href = p.cv;
      });

      // Footer contact items with Copy buttons
      document.querySelectorAll("[data-contact]").forEach((ul) => {
        ul.replaceChildren();
        const rows = [
          p.email && { label: p.email, href: `mailto:${p.email}`, icon: '<path d="M3 6h18v12H3z"/><path d="m3 7 9 6 9-6"/>' },
          p.phone && { label: p.phone, href: `tel:${p.phone.replace(/\s+/g, "")}`, icon: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z"/>' },
        ].filter(Boolean);

        rows.forEach(({ label, href, icon }) => {
          const li = document.createElement("li");
          li.className = "contact-item";
          li.innerHTML = `<span class="contact-icon"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg></span>`;

          const a = document.createElement("a");
          a.className = "contact-value";
          a.href = href;
          a.textContent = label;
          li.appendChild(a);

          const copy = document.createElement("button");
          copy.type = "button";
          copy.className = "copy-btn";
          copy.textContent = "Copy";
          copy.addEventListener("click", () => {
            navigator.clipboard?.writeText(label);
            copy.textContent = "Copied";
            copy.classList.add("copied");
            setTimeout(() => {
              copy.textContent = "Copy";
              copy.classList.remove("copied");
            }, 1500);
          });
          li.appendChild(copy);
          ul.appendChild(li);
        });
      });

      // Socials: focused 4-icon row in Hero (no Facebook/Phone), full labelled pills in Footer
      document.querySelectorAll("[data-socials]").forEach((ul) => {
        ul.replaceChildren();
        const inFooter = Boolean(ul.closest(".footer"));
        const entries = (p.socials || []).filter(
          (s) => /^https?:\/\//i.test(s.url) && (inFooter || !/^facebook$/i.test(s.name))
        );

        if (!inFooter && p.email) {
          entries.push({ name: "Email", url: `mailto:${p.email}`, title: p.email, direct: true });
        }

        entries.forEach((s) => {
          const li = document.createElement("li");
          const a = document.createElement("a");
          a.href = s.url;
          if (!s.direct) {
            a.target = "_blank";
            a.rel = "noopener noreferrer";
          }
          a.setAttribute("aria-label", s.title ? `${s.name}: ${s.title}` : s.name);
          if (s.title) a.title = s.title;
          const svg = ICONS[s.name.toLowerCase()] || "";
          if (inFooter) {
            a.className = "social-link";
            a.innerHTML = `${svg}<span>${s.name} ↗</span>`;
          } else {
            a.innerHTML = svg;
          }
          li.appendChild(a);
          ul.appendChild(li);
        });
      });
    })
    .catch(() => {});
})();