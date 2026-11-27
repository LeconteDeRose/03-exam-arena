window.ExamArena = window.ExamArena || {};

window.ExamArena.Arena = (function () {
  const EXAM_DURATION_SEC = 3 * 3600 + 55 * 60; // 3 часа 55 минут
  let remainingSec = EXAM_DURATION_SEC;
  let timerInterval = null;
  let lastOpenedReport = null;

  const CRITERIA_META = [
    { key: "k1", title: "К1. Соответствие теме", required: true },
    { key: "k2", title: "К2. Литературный аргумент", required: true },
    { key: "k3", title: "К3. Композиция и логика", required: false },
    { key: "k4", title: "К4. Качество речи", required: false },
    { key: "k5", title: "К5. Грамотность", required: false }
  ];

  // --- Таймер ---
  function formatTime(sec) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return [h, m, s].map(n => String(n).padStart(2, "0")).join(":");
  }

  function updateTimerDisplay() {
    const el = document.getElementById("arena-timer-display");
    el.textContent = formatTime(remainingSec);
    el.style.color = remainingSec <= 900 ? "var(--danger)" : "var(--text)";
  }

  function startTimer() {
    if (timerInterval) return;
    timerInterval = setInterval(() => {
      if (remainingSec > 0) {
        remainingSec -= 1;
        updateTimerDisplay();
      } else {
        pauseTimer();
        window.ExamArena.App.showToast("Время экзамена (3:55) вышло!");
      }
    }, 1000);
  }

  function pauseTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function resetTimer() {
    pauseTimer();
    remainingSec = EXAM_DURATION_SEC;
    updateTimerDisplay();
  }

  // --- Метрики ФИПИ и автосохранение черновика ---
  function updateMetricsAndSave() {
    const topic = document.getElementById("arena-topic-input").value;
    const section = document.getElementById("arena-topic-section").value;
    const text = document.getElementById("arena-editor").value;

    window.ExamArena.Store.saveDraft({ topic, section, text });

    const m = window.ExamArena.FipiCounter.analyze(text);
    document.getElementById("arena-word-count").textContent = m.words;
    document.getElementById("arena-para-count").textContent = m.paragraphs;
    document.getElementById("arena-k5-limit").textContent = m.maxK5Errors;

    const wordBadge = document.getElementById("arena-word-badge");
    wordBadge.textContent = m.statusLabel;
    wordBadge.className = m.status === "optimal"
      ? "badge-accent"
      : (m.status === "pass" ? "badge-warn" : "badge-danger");

    const paraBadge = document.getElementById("arena-para-badge");
    if (m.paragraphs >= 6 && m.paragraphs <= 7) {
      paraBadge.textContent = "Схема 6–7 ✓";
      paraBadge.className = "badge-accent";
    } else if (m.paragraphs > 0) {
      paraBadge.textContent = "Цель: 6–7";
      paraBadge.className = "badge-warn";
    } else {
      paraBadge.textContent = "Цель: 6–7";
      paraBadge.className = "badge-muted";
    }
  }

  function loadDraft() {
    const draft = window.ExamArena.Store.getDraft();
    document.getElementById("arena-topic-input").value = draft.topic || "";
    document.getElementById("arena-topic-section").value = draft.section || "1";
    document.getElementById("arena-editor").value = draft.text || "";
    updateMetricsAndSave();
  }

  function setTopic(topicTitle, section = "1") {
    document.getElementById("arena-topic-input").value = topicTitle || "";
    document.getElementById("arena-topic-section").value = String(section || "1");
    updateMetricsAndSave();
    document.getElementById("arena-editor").focus();
  }

  // --- Отображение строгого отчёта эксперта ---
  function renderReport(entry) {
    lastOpenedReport = entry;
    const container = document.getElementById("arena-report-container");
    const r = entry.report;
    const isPass = r.verdict === "ЗАЧЁТ";
    const c = r.criteria || {};
    const passedCount = CRITERIA_META.filter(m => c[m.key] && c[m.key].pass).length;

    container.classList.remove("hidden");
    container.innerHTML = `
      <div class="report-card">
        <div class="verdict-banner ${isPass ? "pass" : "fail"}">
          <div>
            <h3>Итоговый вердикт эксперта: ${window.ExamArena.escapeHtml(r.verdict)} (${passedCount} из 5 критериев)</h3>
            <p style="margin-top: 4px; font-size: 14px;">${window.ExamArena.escapeHtml(r.verdictReason || "")}</p>
            <p class="small" style="margin-top: 4px; opacity: 0.85;">
              Объём: <strong>${entry.words} слов</strong> • Абзацев: <strong>${entry.paragraphs}</strong> • Тема: ${window.ExamArena.escapeHtml(entry.topic || "не указана")}
            </p>
          </div>
          <button id="report-to-tutor-btn" class="btn-primary">Разобрать ошибки с репетитором →</button>
        </div>

        <div class="criteria-grid">
          ${CRITERIA_META.map(meta => {
            const item = c[meta.key] || { pass: false, comment: "Нет оценки" };
            return `
              <div class="criterion-card ${item.pass ? "pass" : "fail"}">
                <div class="criterion-top">
                  <span>${meta.title}${meta.required ? " *" : ""}</span>
                  <span class="${item.pass ? "badge-accent" : "badge-danger"}">${item.pass ? "Зачёт" : "Незачёт"}</span>
                </div>
                <p>${window.ExamArena.escapeHtml(item.comment || "")}</p>
              </div>
            `;
          }).join("")}
        </div>

        <div class="pros-cons-grid">
          <div class="pros-box">
            <h4>Что получилось хорошо</h4>
            <ul>
              ${(r.strengths && r.strengths.length > 0 ? r.strengths : ["Значимых сильных сторон не выделено."])
                .map(s => `<li>${window.ExamArena.escapeHtml(s)}</li>`).join("")}
            </ul>
          </div>
          <div class="cons-box">
            <h4>Что получилось плохо (главные недочёты)</h4>
            <ul>
              ${(r.weaknesses && r.weaknesses.length > 0 ? r.weaknesses : ["Существенных провалов не обнаружено."])
                .map(w => `<li>${window.ExamArena.escapeHtml(w)}</li>`).join("")}
            </ul>
          </div>
        </div>

        ${Array.isArray(r.mistakes) && r.mistakes.length > 0 ? `
          <h4 style="margin-bottom: 10px; font-size: 15px;">Разбор конкретных ошибок по тексту (${r.mistakes.length}):</h4>
          <div class="mistakes-list">
            ${r.mistakes.map(m => `
              <div class="mistake-item">
                <div><span class="badge-danger">${window.ExamArena.escapeHtml(m.type || "Ошибка")}</span></div>
                ${m.quote ? `<div class="mistake-quote">«${window.ExamArena.escapeHtml(m.quote)}»</div>` : ""}
                <div>${window.ExamArena.escapeHtml(m.explanation || "")}</div>
                ${m.fix ? `<div class="mistake-fix">Как исправить: ${window.ExamArena.escapeHtml(m.fix)}</div>` : ""}
              </div>
            `).join("")}
          </div>
        ` : `<p class="muted small mb-16">Грубых фактических, логических или грамматических ошибок для отдельного разбора не выявлено.</p>`}

        ${Array.isArray(r.actionPlan) && r.actionPlan.length > 0 ? `
          <div class="action-plan-box">
            <h4>План доработки сочинения:</h4>
            <ol>
              ${r.actionPlan.map(step => `<li>${window.ExamArena.escapeHtml(step)}</li>`).join("")}
            </ol>
          </div>
        ` : ""}
      </div>
    `;

    document.getElementById("report-to-tutor-btn").addEventListener("click", () => {
      window.ExamArena.App.openTutorWithReview(entry);
    });

    container.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // --- Проверка через Gemini API ---
  async function handleEvaluate() {
    const topic = document.getElementById("arena-topic-input").value.trim();
    const section = document.getElementById("arena-topic-section").value;
    const essayText = document.getElementById("arena-editor").value.trim();
    const statusEl = document.getElementById("arena-ai-status");
    const checkBtn = document.getElementById("arena-check-btn");

    const metrics = window.ExamArena.FipiCounter.analyze(essayText);
    if (metrics.words < 40) {
      window.ExamArena.App.showToast("Слишком короткий текст для проверки (нужно хотя бы 40 слов)");
      return;
    }

    checkBtn.disabled = true;
    checkBtn.textContent = "Эксперт проверяет работу...";
    statusEl.classList.remove("hidden");
    statusEl.textContent = "Готовлю текст и метрики ФИПИ к проверке...";

    try {
      const report = await window.ExamArena.GeminiExaminer.evaluateEssay(
        topic,
        essayText,
        metrics,
        msg => { statusEl.textContent = msg; }
      );

      const entry = {
        id: `rev_${Date.now()}`,
        createdAt: new Date().toISOString(),
        topic: topic || "Без указанной темы",
        section,
        text: essayText,
        words: metrics.words,
        paragraphs: metrics.paragraphs,
        report
      };

      window.ExamArena.Store.addArchiveEntry(entry);

      if (report.verdict === "ЗАЧЁТ" && topic) {
        window.ExamArena.Store.markTopicDone(topic);
        window.ExamArena.Topics.refresh();
      }

      statusEl.classList.add("hidden");
      renderReport(entry);
      renderArchive();
      window.ExamArena.App.showToast(`Проверка завершена: ${report.verdict}`);
    } catch (err) {
      statusEl.textContent = `Ошибка проверки: ${err.message}`;
      window.ExamArena.App.showToast("Не удалось выполнить проверку");
    } finally {
      checkBtn.disabled = false;
      checkBtn.textContent = "Отправить строгому эксперту ФИПИ";
    }
  }

  // --- Архив проверенных сочинений ---
  function renderArchive() {
    const list = window.ExamArena.Store.getArchive();
    const container = document.getElementById("arena-archive-list");
    const clearBtn = document.getElementById("clear-archive-btn");

    clearBtn.classList.toggle("hidden", list.length === 0);

    if (list.length === 0) {
      container.innerHTML = `<div class="card-box"><p class="muted small">Пока нет проверенных сочинений. Напиши первую работу выше и отправь её эксперту.</p></div>`;
      return;
    }

    container.innerHTML = list.map(entry => {
      const dateStr = new Date(entry.createdAt).toLocaleString("ru-RU", {
        day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"
      });
      const isPass = entry.report && entry.report.verdict === "ЗАЧЁТ";
      return `
        <div class="archive-item">
          <div>
            <div class="topic-badges" style="margin-bottom: 5px;">
              <span class="${isPass ? "badge-accent" : "badge-danger"}">${isPass ? "ЗАЧЁТ" : "НЕЗАЧЁТ"}</span>
              <span class="badge-muted">${entry.words} слов • ${entry.paragraphs} абз.</span>
              <span class="badge-muted">${dateStr}</span>
            </div>
            <strong style="font-size: 14.5px;">${window.ExamArena.escapeHtml(entry.topic)}</strong>
          </div>
          <div class="topic-actions">
            <button class="mini-btn primary" data-arch-open="${entry.id}">Открыть разбор</button>
            <button class="mini-btn" data-arch-load="${entry.id}">В редактор</button>
            <button class="mini-btn" data-arch-tutor="${entry.id}">К репетитору</button>
            <button class="mini-btn danger" data-arch-del="${entry.id}">✕</button>
          </div>
        </div>
      `;
    }).join("");

    container.querySelectorAll("[data-arch-open]").forEach(btn => {
      btn.addEventListener("click", () => {
        const found = list.find(e => e.id === btn.dataset.archOpen);
        if (found) renderReport(found);
      });
    });

    container.querySelectorAll("[data-arch-load]").forEach(btn => {
      btn.addEventListener("click", () => {
        const found = list.find(e => e.id === btn.dataset.archLoad);
        if (!found) return;
        document.getElementById("arena-topic-input").value = found.topic;
        document.getElementById("arena-topic-section").value = found.section || "1";
        document.getElementById("arena-editor").value = found.text;
        updateMetricsAndSave();
        window.scrollTo({ top: 0, behavior: "smooth" });
        window.ExamArena.App.showToast("Текст загружен в редактор для доработки");
      });
    });

    container.querySelectorAll("[data-arch-tutor]").forEach(btn => {
      btn.addEventListener("click", () => {
        const found = list.find(e => e.id === btn.dataset.archTutor);
        if (found) window.ExamArena.App.openTutorWithReview(found);
      });
    });

    container.querySelectorAll("[data-arch-del]").forEach(btn => {
      btn.addEventListener("click", () => {
        window.ExamArena.Store.deleteArchiveEntry(btn.dataset.archDel);
        renderArchive();
        window.ExamArena.App.showToast("Запись удалена из архива");
      });
    });
  }

  function init() {
    updateTimerDisplay();
    loadDraft();
    renderArchive();

    document.getElementById("timer-start-btn").addEventListener("click", startTimer);
    document.getElementById("timer-pause-btn").addEventListener("click", pauseTimer);
    document.getElementById("timer-reset-btn").addEventListener("click", resetTimer);

    ["arena-topic-input", "arena-topic-section", "arena-editor"].forEach(id => {
      document.getElementById(id).addEventListener("input", updateMetricsAndSave);
    });

    document.getElementById("arena-random-topic-btn").addEventListener("click", () => {
      const rand = window.ExamArena.Topics.getRandomTopic();
      if (!rand) {
        window.ExamArena.App.showToast("База тем ещё не загружена");
        return;
      }
      setTopic(rand.title, rand.section);
      window.ExamArena.App.showToast("Подобрана случайная тема ФИПИ");
    });

    document.getElementById("arena-to-tutor-btn").addEventListener("click", () => {
      const topic = document.getElementById("arena-topic-input").value.trim();
      const sec = document.getElementById("arena-topic-section").value;
      window.ExamArena.App.openTutorWithTopic(topic || "Свободный вопрос по сочинению", sec);
    });

    document.getElementById("arena-check-btn").addEventListener("click", handleEvaluate);

    document.getElementById("arena-mark-done-btn").addEventListener("click", () => {
      const topic = document.getElementById("arena-topic-input").value.trim();
      if (!topic) {
        window.ExamArena.App.showToast("Сначала укажи формулировку темы");
        return;
      }
      window.ExamArena.Store.markTopicDone(topic);
      window.ExamArena.Topics.refresh();
      window.ExamArena.App.showToast("Тема отмечена как написанная ✓");
    });

    document.getElementById("arena-copy-btn").addEventListener("click", () => {
      const topic = document.getElementById("arena-topic-input").value.trim();
      const text = document.getElementById("arena-editor").value.trim();
      if (!text) {
        window.ExamArena.App.showToast("Редактор пуст");
        return;
      }
      const out = topic ? `Тема: ${topic}\n\n${text}` : text;
      navigator.clipboard.writeText(out);
      window.ExamArena.App.showToast("Сочинение скопировано в буфер");
    });

    document.getElementById("arena-clear-btn").addEventListener("click", () => {
      if (!document.getElementById("arena-editor").value.trim()) return;
      if (!confirm("Очистить текст в редакторе?")) return;
      document.getElementById("arena-editor").value = "";
      document.getElementById("arena-report-container").classList.add("hidden");
      updateMetricsAndSave();
      window.ExamArena.App.showToast("Редактор очищен");
    });

    document.getElementById("clear-archive-btn").addEventListener("click", () => {
      if (!confirm("Удалить всю историю проверенных сочинений?")) return;
      window.ExamArena.Store.clearArchive();
      document.getElementById("arena-report-container").classList.add("hidden");
      renderArchive();
      window.ExamArena.App.showToast("Архив очищен");
    });
  }

  return { init, setTopic, renderArchive, loadDraft };
})();
