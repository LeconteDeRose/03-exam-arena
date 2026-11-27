(function () {
  if (document.getElementById("is-portal-nav")) return;

  const SITES = [
    {
      id: "01",
      shortLabel: "Структура",
      fullLabel: "Структура и клише",
      url: "https://lecontederose.github.io/01-structure-cliches/",
      match: "01-structure-cliches"
    },
    {
      id: "02",
      shortLabel: "Книги",
      fullLabel: "Библиотека и тесты",
      url: "https://lecontederose.github.io/02-literature-hub/",
      match: "02-literature-hub"
    },
    {
      id: "03",
      shortLabel: "Арена",
      fullLabel: "Арена и эксперт",
      url: "https://lecontederose.github.io/03-exam-arena/",
      match: "03-exam-arena"
    }
  ];

  const currentScript = document.currentScript;

  function detectActiveSite() {
    if (currentScript && currentScript.dataset && currentScript.dataset.active) {
      return currentScript.dataset.active;
    }

    const href = window.location.href.toLowerCase();
    for (let i = 0; i < SITES.length; i++) {
      if (href.includes(SITES[i].match)) return SITES[i].id;
    }

    const badge = document.querySelector(".brand-badge");
    if (badge) {
      const m = badge.textContent.match(/0[123]/);
      if (m) return m[0];
    }

    return "";
  }

  function getProgressBadges() {
    const badges = {};
    try {
      // Ищем сохранённые изученные книги Сайта 02 (lithub_v2_*)
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith("lithub_v2_")) continue;
        const raw = localStorage.getItem(key);
        if (!raw || raw[0] !== "[") continue;
        const arr = JSON.parse(raw);
        if (Array.isArray(arr) && arr.length > 0 && arr.every(x => typeof x === "string" && /^\d{2}-/.test(x))) {
          badges["02"] = `${arr.length}/26`;
          break;
        }
      }

      // Проверенные сочинения Сайта 03
      const archiveRaw = localStorage.getItem("exam_arena_v1_archive");
      if (archiveRaw) {
        const arch = JSON.parse(archiveRaw);
        if (Array.isArray(arch) && arch.length > 0) {
          badges["03"] = `${arch.length} ✓`;
        }
      }
    } catch (e) {}
    return badges;
  }

  function injectStyles() {
    if (document.getElementById("is-portal-nav-styles")) return;
    const style = document.createElement("style");
    style.id = "is-portal-nav-styles";
    style.textContent = `
      #is-portal-nav {
        background: #131926;
        border-bottom: 1px solid #252f44;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
        color: #cbd5e1;
        width: 100%;
        position: relative;
        z-index: 45;
      }
      #is-portal-nav * {
        box-sizing: border-box;
      }
      .is-pn-inner {
        max-width: 1220px;
        margin: 0 auto;
        padding: 7px 20px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .is-pn-brand {
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        color: #94a3b8;
        white-space: nowrap;
      }
      .is-pn-links {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: nowrap;
      }
      .is-pn-link {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 5px 11px;
        border-radius: 7px;
        text-decoration: none;
        font-size: 12.5px;
        font-weight: 600;
        color: #cbd5e1;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid transparent;
        transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
        white-space: nowrap;
      }
      .is-pn-link:hover {
        background: rgba(255, 255, 255, 0.11);
        color: #ffffff;
      }
      .is-pn-link.active {
        background: #254edb;
        color: #ffffff;
        border-color: #4f73f5;
      }
      .is-pn-num {
        font-size: 10.5px;
        font-weight: 700;
        padding: 1px 5px;
        border-radius: 4px;
        background: rgba(255, 255, 255, 0.14);
        color: #e2e8f0;
      }
      .is-pn-link.active .is-pn-num {
        background: rgba(255, 255, 255, 0.24);
        color: #ffffff;
      }
      .is-pn-badge {
        font-size: 10.5px;
        font-weight: 700;
        padding: 1px 6px;
        border-radius: 99px;
        background: rgba(16, 185, 129, 0.2);
        color: #6ee7b7;
      }
      .is-pn-link.active .is-pn-badge {
        background: rgba(255, 255, 255, 0.2);
        color: #ffffff;
      }
      .is-pn-arrow {
        color: #475569;
        font-size: 12px;
        user-select: none;
      }
      .is-pn-short { display: none; }

      @media (max-width: 760px) {
        .is-pn-inner { padding: 7px 12px; }
        .is-pn-brand { display: none; }
        .is-pn-links { width: 100%; justify-content: space-between; }
        .is-pn-link { flex: 1; justify-content: center; padding: 6px 8px; }
        .is-pn-full { display: none; }
        .is-pn-short { display: inline; }
      }
      @media (max-width: 480px) {
        .is-pn-arrow { display: none; }
        .is-pn-badge { display: none; }
        .is-pn-link { font-size: 12px; gap: 5px; }
      }
    `;
    document.head.appendChild(style);
  }

  function mountNav() {
    if (!document.body || document.getElementById("is-portal-nav")) return;

    injectStyles();
    const activeId = detectActiveSite();
    const badges = getProgressBadges();

    const nav = document.createElement("nav");
    nav.id = "is-portal-nav";
    nav.setAttribute("aria-label", "Навигация между сайтами подготовки к ИС");

    const linksHtml = SITES.map((site, idx) => {
      const isActive = site.id === activeId;
      const badgeHtml = badges[site.id]
        ? `<span class="is-pn-badge">${badges[site.id]}</span>`
        : "";
      const arrowHtml = idx < SITES.length - 1
        ? `<span class="is-pn-arrow" aria-hidden="true">→</span>`
        : "";

      return `
        <a class="is-pn-link ${isActive ? "active" : ""}" href="${site.url}" ${isActive ? 'aria-current="page"' : ""}>
          <span class="is-pn-num">${site.id}</span>
          <span class="is-pn-full">${site.fullLabel}</span>
          <span class="is-pn-short">${site.shortLabel}</span>
          ${badgeHtml}
        </a>
        ${arrowHtml}
      `;
    }).join("");

    nav.innerHTML = `
      <div class="is-pn-inner">
        <span class="is-pn-brand">Итоговое сочинение • 3 этапа</span>
        <div class="is-pn-links">${linksHtml}</div>
      </div>
    `;

    document.body.insertBefore(nav, document.body.firstChild);
  }

  if (document.body) {
    mountNav();
  } else {
    document.addEventListener("DOMContentLoaded", mountNav);
  }
})();
