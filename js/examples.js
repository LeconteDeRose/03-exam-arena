window.ExamArena = window.ExamArena || {};

window.ExamArena.Examples = (function () {
  let activeSection = "all";
  let activeEssayId = null;

  function getFilteredEssays() {
    const list = window.ExamArena.EXEMPLARY_ESSAYS || [];
    if (activeSection === "all") return list;
    return list.filter(e => e.section === Number(activeSection));
  }

  function render() {
    const navEl = document.getElementById("examples-nav");
    const readerEl = document.getElementById("examples-reader");
    const essays = getFilteredEssays();

    if (essays.length === 0) {
      navEl.innerHTML = "";
      readerEl.innerHTML = `<p class="muted">Эталонные сочинения для этого раздела ещё не загружены (файл <code>data/exemplary-essays.js</code>).</p>`;
      return;
    }

    if (!activeEssayId || !essays.some(e => e.id === activeEssayId)) {
      activeEssayId = essays[0].id;
    }

    navEl.innerHTML = essays.map(e => `
      <button class="example-nav-card ${e.id === activeEssayId ? "active" : ""}" data-ex-id="${e.id}">
        <span class="badge-soft">Раздел ${e.section} • ${e.paraCount} абз.</span>
        <div class="example-nav-title">${window.ExamArena.escapeHtml(e.topic)}</div>
        <div class="example-nav-books">${window.ExamArena.escapeHtml((e.booksUsed || []).join(" + "))}</div>
      </button>
    `).join("");

    navEl.querySelectorAll(".example-nav-card").forEach(btn => {
      btn.addEventListener("click", () => {
        activeEssayId = btn.dataset.exId;
        render();
      });
    });

    const current = essays.find(e => e.id === activeEssayId) || essays[0];
    const xrayOn = document.getElementById("examples-xray-toggle").checked;
    readerEl.classList.toggle("xray-on", xrayOn);

    readerEl.innerHTML = `
      <div class="example-meta-bar">
        <span class="badge-soft">Раздел ${current.section}</span>
        <span class="badge-accent">Зачёт 5 из 5</span>
        <span class="badge-muted">Объём: ~${current.wordCount} слов</span>
        <span class="badge-muted">Композиция: ${current.paraCount} абзацев</span>
      </div>

      <h3 style="font-size: 20px; margin-bottom: 6px;">${window.ExamArena.escapeHtml(current.topic)}</h3>
      <p class="muted small mb-16">Опорные произведения: <strong>${window.ExamArena.escapeHtml((current.booksUsed || []).join(" • "))}</strong></p>

      ${xrayOn ? `
        <div class="muted small mb-16" style="display: flex; gap: 14px; flex-wrap: wrap;">
          <span><span class="hl-bridge">Синим</span> выделены связки, клише и мостики</span>
          <span><span class="hl-micro">Зелёным</span> выделены тезис и микровыводы</span>
        </div>
      ` : ""}

      <div class="example-body">
        ${(current.paragraphs || []).map((p, i) => `
          <div class="example-para-block ${p.isBridge ? "bridge" : ""}">
            <div class="example-para-label">
              <span>Абзац ${i + 1}: ${window.ExamArena.escapeHtml(p.role)}</span>
              <span>${p.words} слов</span>
            </div>
            <div class="example-para-text">${p.html}</div>
          </div>
        `).join("")}
      </div>

      <div class="example-why-box">
        <h4>Почему эксперт ФИПИ ставит здесь уверенные 5 из 5:</h4>
        <ul>
          ${(current.whyFiveOutOfFive || []).map(item => `<li>${window.ExamArena.escapeHtml(item)}</li>`).join("")}
        </ul>
      </div>

      <div class="arena-actions">
        <button id="ex-try-arena-btn" class="btn-primary">Написать свой вариант по этой теме на Арене →</button>
        <button id="ex-discuss-tutor-btn" class="btn-secondary">Разобрать приёмы с репетитором</button>
      </div>
    `;

    document.getElementById("ex-try-arena-btn").addEventListener("click", () => {
      window.ExamArena.App.openArenaWithTopic(current.topic, String(current.section));
    });

    document.getElementById("ex-discuss-tutor-btn").addEventListener("click", () => {
      window.ExamArena.App.openTutorWithTopic(current.topic, String(current.section));
    });
  }

  function init() {
    document.querySelectorAll("#examples-filter-bar .filter-chip").forEach(chip => {
      chip.addEventListener("click", () => {
        document.querySelectorAll("#examples-filter-bar .filter-chip").forEach(c => c.classList.remove("active"));
        chip.classList.add("active");
        activeSection = chip.dataset.exsec;
        activeEssayId = null;
        render();
      });
    });

    document.getElementById("examples-xray-toggle").addEventListener("change", render);
    render();
  }

  return { init, render };
})();
