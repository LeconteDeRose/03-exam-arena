window.ExamArena = window.ExamArena || {};

window.ExamArena.Topics = (function () {
  const PAGE_SIZE = 40;
  const SECTION_NAMES = {
    1: "Раздел 1",
    2: "Раздел 2",
    3: "Раздел 3"
  };

  let visibleLimit = PAGE_SIZE;
  let searchTimer = null;
  let currentFiltered = [];

  function getGroupAllTitles(group) {
    const list = [group.title];
    (group.variants || []).forEach(v => {
      list.push(typeof v === "string" ? v : v.title);
    });
    return list;
  }

  function isGroupDone(group, doneSet) {
    return getGroupAllTitles(group).some(t => doneSet.has(t));
  }

  function pickCleanFormulation(group, doneSet, excludeDone) {
    const candidates = [{ title: group.title, year: group.year || "" }];
    (group.variants || []).forEach(v => {
      if (typeof v === "string") {
        candidates.push({ title: v, year: "" });
      } else {
        candidates.push({ title: v.title, year: v.year || "" });
      }
    });

    const pool = excludeDone
      ? candidates.filter(c => !doneSet.has(c.title))
      : candidates;
    const source = pool.length > 0 ? pool : candidates;
    return source[Math.floor(Math.random() * source.length)];
  }

  function populateSubtopics() {
    const secVal = document.getElementById("topics-section-filter").value;
    const subSel = document.getElementById("topics-subtopic-filter");
    const prevVal = subSel.value;

    const topics = secVal === "all"
      ? window.ExamArena.getAllTopics()
      : window.ExamArena.getTopicsBySection(Number(secVal));

    const seen = new Set();
    const subtopics = [];
    topics.forEach(t => {
      if (t.subtopic && !seen.has(t.subtopic)) {
        seen.add(t.subtopic);
        subtopics.push(t.subtopic);
      }
    });

    subSel.innerHTML = `<option value="all">Все тематические направления (${subtopics.length})</option>` +
      subtopics.map(s => `<option value="${window.ExamArena.escapeHtml(s)}">${window.ExamArena.escapeHtml(s)}</option>`).join("");

    if (seen.has(prevVal)) {
      subSel.value = prevVal;
    }
  }

  function updateHeaderStats() {
    const allGroups = window.ExamArena.getAllTopics();
    const totalFormulations = allGroups.reduce((acc, g) => acc + 1 + (g.variants ? g.variants.length : 0), 0);
    const doneCount = window.ExamArena.Store.getDoneTopics().length;
    const infoEl = document.getElementById("topics-loaded-info");

    if (allGroups.length === 0) {
      infoEl.textContent = "База тем не загружена — добавьте файлы topics-s1.js, topics-s2.js, topics-s3.js в папку data/.";
    } else {
      infoEl.textContent = `В базе ${allGroups.length} тематических групп (${totalFormulations} формулировок ФИПИ) • Написано: ${doneCount}`;
    }
  }

  function filterTopics() {
    const all = window.ExamArena.getAllTopics();
    const doneSet = new Set(window.ExamArena.Store.getDoneTopics());
    const favSet = new Set(window.ExamArena.Store.getFavTopics());

    const q = document.getElementById("topics-search").value.trim().toLowerCase();
    const secVal = document.getElementById("topics-section-filter").value;
    const subVal = document.getElementById("topics-subtopic-filter").value;
    const statusVal = document.getElementById("topics-status-filter").value;

    currentFiltered = all.filter(g => {
      if (secVal !== "all" && g.section !== Number(secVal)) return false;
      if (subVal !== "all" && g.subtopic !== subVal) return false;

      const done = isGroupDone(g, doneSet);
      const fav = favSet.has(g.id);
      if (statusVal === "done" && !done) return false;
      if (statusVal === "todo" && done) return false;
      if (statusVal === "fav" && !fav) return false;

      if (q) {
        const variantsStr = (g.variants || [])
          .map(v => typeof v === "string" ? v : `${v.title} ${v.year || ""}`)
          .join(" ");
        const hay = `${g.title} ${g.year || ""} ${g.subtopic || ""} ${variantsStr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    renderList();
  }

  function renderList() {
    const listEl = document.getElementById("topics-list");
    const countEl = document.getElementById("topics-count-info");
    const moreWrap = document.getElementById("topics-load-more-wrap");
    const moreBtn = document.getElementById("topics-load-more-btn");

    const doneSet = new Set(window.ExamArena.Store.getDoneTopics());
    const favSet = new Set(window.ExamArena.Store.getFavTopics());

    if (currentFiltered.length === 0) {
      countEl.textContent = "Найдено групп тем: 0";
      listEl.innerHTML = `<div class="card-box"><p class="muted">По заданным фильтрам тем не найдено. Попробуйте упростить запрос или сбросить фильтры.</p></div>`;
      moreWrap.classList.add("hidden");
      return;
    }

    const slice = currentFiltered.slice(0, visibleLimit);
    countEl.textContent = `Показано ${slice.length} из ${currentFiltered.length} групп тем`;

    listEl.innerHTML = slice.map(g => {
      const done = isGroupDone(g, doneSet);
      const fav = favSet.has(g.id);
      const variants = g.variants || [];
      const escTitle = window.ExamArena.escapeHtml(g.title);

      return `
        <article class="topic-card ${done ? "done" : ""}" data-group-id="${g.id}">
          <div class="topic-card-top">
            <div class="topic-badges">
              <span class="badge-soft">${SECTION_NAMES[g.section] || ""}</span>
              ${g.subtopic ? `<span class="badge-muted">${window.ExamArena.escapeHtml(g.subtopic)}</span>` : ""}
              ${g.year ? `<span class="badge-muted">${window.ExamArena.escapeHtml(g.year)}</span>` : ""}
              ${done ? `<span class="badge-accent">Написано ✓</span>` : ""}
            </div>
            <button class="fav-btn ${fav ? "active" : ""}" data-fav-id="${g.id}" title="Добавить в избранное">
              ${fav ? "★ В избранном" : "☆ В избранное"}
            </button>
          </div>

          <div class="topic-title">${escTitle}</div>

          <div class="topic-card-footer">
            <div class="topic-actions">
              <button class="mini-btn primary" data-arena-title="${escTitle}" data-arena-sec="${g.section}">Писать на Арене →</button>
              <button class="mini-btn" data-tutor-title="${escTitle}" data-tutor-sec="${g.section}">К репетитору</button>
              <button class="mini-btn" data-done-title="${escTitle}">${done ? "Снять отметку" : "Отметить написанной ✓"}</button>
            </div>
            ${variants.length > 0 ? `
              <button class="mini-btn" data-toggle-variants="var-${g.id}">
                Похожие формулировки (+${variants.length}) ▾
              </button>
            ` : ""}
          </div>

          ${variants.length > 0 ? `
            <div id="var-${g.id}" class="variants-box hidden">
              ${variants.map(v => {
                const vTitle = typeof v === "string" ? v : v.title;
                const vYear = typeof v === "string" ? "" : (v.year || "");
                const escV = window.ExamArena.escapeHtml(vTitle);
                return `
                  <div class="variant-row">
                    <div>
                      <span>${escV}</span>
                      ${vYear ? `<span class="badge-muted" style="margin-left: 6px;">${window.ExamArena.escapeHtml(vYear)}</span>` : ""}
                    </div>
                    <div class="topic-actions">
                      <button class="mini-btn primary" data-arena-title="${escV}" data-arena-sec="${g.section}">На Арену</button>
                      <button class="mini-btn" data-tutor-title="${escV}" data-tutor-sec="${g.section}">К репетитору</button>
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          ` : ""}
        </article>
      `;
    }).join("");

    const remaining = currentFiltered.length - slice.length;
    if (remaining > 0) {
      moreWrap.classList.remove("hidden");
      moreBtn.textContent = `Показать ещё ${Math.min(PAGE_SIZE, remaining)} (осталось ${remaining})`;
    } else {
      moreWrap.classList.add("hidden");
    }

    bindCardActions(listEl);
  }

  function bindCardActions(container) {
    container.querySelectorAll("[data-arena-title]").forEach(btn => {
      btn.addEventListener("click", () => {
        window.ExamArena.App.openArenaWithTopic(btn.dataset.arenaTitle, btn.dataset.arenaSec);
      });
    });

    container.querySelectorAll("[data-tutor-title]").forEach(btn => {
      btn.addEventListener("click", () => {
        window.ExamArena.App.openTutorWithTopic(btn.dataset.tutorTitle, btn.dataset.tutorSec);
      });
    });

    container.querySelectorAll("[data-done-title]").forEach(btn => {
      btn.addEventListener("click", () => {
        const nowDone = window.ExamArena.Store.toggleTopicDone(btn.dataset.doneTitle);
        updateHeaderStats();
        filterTopics();
        window.ExamArena.App.showToast(nowDone ? "Тема отмечена как написанная ✓" : "Отметка снята");
      });
    });

    container.querySelectorAll("[data-fav-id]").forEach(btn => {
      btn.addEventListener("click", () => {
        const nowFav = window.ExamArena.Store.toggleTopicFav(btn.dataset.favId);
        filterTopics();
        window.ExamArena.App.showToast(nowFav ? "Добавлено в избранное ★" : "Удалено из избранного");
      });
    });

    container.querySelectorAll("[data-toggle-variants]").forEach(btn => {
      btn.addEventListener("click", () => {
        const box = document.getElementById(btn.dataset.toggleVariants);
        if (box) box.classList.toggle("hidden");
      });
    });
  }

  function generateTicket() {
    const excludeDone = document.getElementById("ticket-exclude-done").checked;
    const doneSet = new Set(window.ExamArena.Store.getDoneTopics());
    const ticketItems = [];

    [1, 2, 3].forEach(secId => {
      const groups = window.ExamArena.getTopicsBySection(secId);
      if (groups.length === 0) return;

      let pool = excludeDone ? groups.filter(g => !isGroupDone(g, doneSet)) : groups.slice();
      if (pool.length < 2) pool = groups.slice();

      // Перемешиваем и берём 2 разные смысловые группы
      const shuffled = pool.slice().sort(() => Math.random() - 0.5);
      const picked = shuffled.slice(0, 2);

      picked.forEach(group => {
        const chosen = pickCleanFormulation(group, doneSet, excludeDone);
        ticketItems.push({
          section: secId,
          subtopic: group.subtopic || "",
          title: chosen.title,
          year: chosen.year
        });
      });
    });

    if (ticketItems.length === 0) {
      window.ExamArena.App.showToast("Сначала загрузите файлы базы тем в папку data/");
      return;
    }

    const box = document.getElementById("ticket-box");
    const grid = document.getElementById("ticket-grid");
    box.classList.remove("hidden");

    grid.innerHTML = ticketItems.map((item, idx) => {
      const escTitle = window.ExamArena.escapeHtml(item.title);
      return `
        <div class="ticket-item">
          <div>
            <div class="topic-badges" style="margin-bottom: 6px;">
              <span class="badge-soft">№ ${idx + 1} • ${SECTION_NAMES[item.section]}</span>
              ${item.year ? `<span class="badge-muted">${window.ExamArena.escapeHtml(item.year)}</span>` : ""}
            </div>
            <div class="ticket-item-text">${escTitle}</div>
          </div>
          <div class="ticket-item-actions">
            <button class="mini-btn primary" data-arena-title="${escTitle}" data-arena-sec="${item.section}">Писать сочинение →</button>
            <button class="mini-btn" data-tutor-title="${escTitle}" data-tutor-sec="${item.section}">Обсудить с репетитором</button>
          </div>
        </div>
      `;
    }).join("");

    bindCardActions(grid);
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function getRandomTopic(sectionId = null) {
    const all = sectionId
      ? window.ExamArena.getTopicsBySection(Number(sectionId))
      : window.ExamArena.getAllTopics();
    if (all.length === 0) return null;
    const doneSet = new Set(window.ExamArena.Store.getDoneTopics());
    const g = all[Math.floor(Math.random() * all.length)];
    const chosen = pickCleanFormulation(g, doneSet, true);
    return { title: chosen.title, section: g.section };
  }

  function refresh() {
    updateHeaderStats();
    populateSubtopics();
    filterTopics();
  }

  function init() {
    updateHeaderStats();
    populateSubtopics();
    filterTopics();

    document.getElementById("topics-search").addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        visibleLimit = PAGE_SIZE;
        filterTopics();
      }, 200);
    });

    document.getElementById("topics-section-filter").addEventListener("change", () => {
      visibleLimit = PAGE_SIZE;
      populateSubtopics();
      filterTopics();
    });

    document.getElementById("topics-subtopic-filter").addEventListener("change", () => {
      visibleLimit = PAGE_SIZE;
      filterTopics();
    });

    document.getElementById("topics-status-filter").addEventListener("change", () => {
      visibleLimit = PAGE_SIZE;
      filterTopics();
    });

    document.getElementById("topics-load-more-btn").addEventListener("click", () => {
      visibleLimit += PAGE_SIZE;
      renderList();
    });

    document.getElementById("generate-ticket-btn").addEventListener("click", generateTicket);
    document.getElementById("reroll-ticket-btn").addEventListener("click", generateTicket);
    document.getElementById("close-ticket-btn").addEventListener("click", () => {
      document.getElementById("ticket-box").classList.add("hidden");
    });
  }

  return { init, refresh, getRandomTopic };
})();
