window.ExamArena = window.ExamArena || {};

window.ExamArena.Tutor = (function () {
  let sessions = [];
  let activeSessionId = null;
  let isSending = false;

  // Безопасный лёгкий рендер текста ответа репетитора (экранирование HTML + **жирный** + списки)
  function formatModelText(raw) {
    const escaped = window.ExamArena.escapeHtml(raw || "");
    const lines = escaped.split(/\r?\n/);
    let html = "";
    let inList = false;

    const applyInline = str =>
      str.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

    lines.forEach(line => {
      const trimmed = line.trim();
      if (!trimmed) {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        return;
      }

      const listMatch = trimmed.match(/^[-*•]\s+(.*)$/);
      if (listMatch) {
        if (!inList) {
          html += "<ul>";
          inList = true;
        }
        html += `<li>${applyInline(listMatch[1])}</li>`;
      } else {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        html += `<p>${applyInline(trimmed)}</p>`;
      }
    });

    if (inList) html += "</ul>";
    return html || `<p>${escaped}</p>`;
  }

  function persist() {
    window.ExamArena.Store.saveTutorSessions(sessions);
  }

  function getActiveSession() {
    return sessions.find(s => s.id === activeSessionId) || null;
  }

  function createSession({ title, context, subtitle }) {
    const session = {
      id: `chat_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      title: title || "Новый диалог с репетитором",
      subtitle: subtitle || "Знает методику 6–7 абзацев и базу из 26 произведений",
      context: context || "",
      updatedAt: new Date().toISOString(),
      messages: []
    };
    sessions.unshift(session);
    activeSessionId = session.id;
    persist();
    renderAll();
    return session;
  }

  function ensureAtLeastOneSession() {
    sessions = window.ExamArena.Store.getTutorSessions();
    if (sessions.length === 0) {
      createSession({
        title: "Общая консультация по ИС",
        subtitle: "Можно спросить про тезис, книги, клише или проверить отдельный абзац",
        context: ""
      });
    } else if (!activeSessionId || !sessions.some(s => s.id === activeSessionId)) {
      activeSessionId = sessions[0].id;
    }
  }

  function renderSessionsList() {
    const listEl = document.getElementById("tutor-sessions-list");
    listEl.innerHTML = sessions.map(s => {
      const count = (s.messages || []).length;
      const dateStr = new Date(s.updatedAt).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" });
      return `
        <button class="session-item ${s.id === activeSessionId ? "active" : ""}" data-sid="${s.id}">
          <div class="session-item-title">${window.ExamArena.escapeHtml(s.title)}</div>
          <div class="session-item-meta">${dateStr} • сообщений: ${count}</div>
        </button>
      `;
    }).join("");

    listEl.querySelectorAll(".session-item").forEach(btn => {
      btn.addEventListener("click", () => {
        activeSessionId = btn.dataset.sid;
        renderAll();
      });
    });
  }

  function renderMessages() {
    const session = getActiveSession();
    const titleEl = document.getElementById("tutor-chat-title");
    const ctxEl = document.getElementById("tutor-chat-context");
    const boxEl = document.getElementById("tutor-messages");

    if (!session) return;

    titleEl.textContent = session.title;
    ctxEl.textContent = session.subtitle || "Знает методику 6–7 абзацев и базу из 26 произведений";

    // Приветственное сообщение показываем только в UI (не пишем в историю API, чтобы contents всегда начинался с user)
    let html = `
      <div class="chat-msg model">
        <p><strong>Привет! Я твой репетитор по Итоговому сочинению.</strong></p>
        <p>Я знаю нашу схему на 6–7 абзацев и всю базу из 26 произведений. Нажми одну из быстрых кнопок ниже или напиши свой вопрос, тезис или черновой абзац — разберёмся вместе без лишней воды.</p>
      </div>
    `;

    html += (session.messages || []).map(m => {
      if (m.role === "user") {
        return `<div class="chat-msg user">${window.ExamArena.escapeHtml(m.text)}</div>`;
      }
      return `<div class="chat-msg model">${formatModelText(m.text)}</div>`;
    }).join("");

    boxEl.innerHTML = html;
    boxEl.scrollTop = boxEl.scrollHeight;
  }

  function renderAll() {
    renderSessionsList();
    renderMessages();
  }

  async function sendMessage(customText = null) {
    if (isSending) return;
    const inputEl = document.getElementById("tutor-input");
    const sendBtn = document.getElementById("tutor-send-btn");
    const statusEl = document.getElementById("tutor-ai-status");

    const text = (customText !== null ? customText : inputEl.value).trim();
    if (!text) return;

    const session = getActiveSession();
    if (!session) return;

    // Снимок истории ДО нового сообщения, чтобы не дублировать его в запросе к API
    const priorSnapshot = {
      ...session,
      messages: (session.messages || []).slice()
    };

    session.messages.push({ role: "user", text });
    session.updatedAt = new Date().toISOString();
    if (customText === null) inputEl.value = "";
    persist();
    renderAll();

    isSending = true;
    sendBtn.disabled = true;
    statusEl.classList.remove("hidden");
    statusEl.textContent = "Репетитор думает над ответом...";

    try {
      const reply = await window.ExamArena.GeminiExaminer.chatWithTutor(
        priorSnapshot,
        text,
        msg => { statusEl.textContent = msg; }
      );
      session.messages.push({ role: "model", text: reply });
      session.updatedAt = new Date().toISOString();
      persist();
      statusEl.classList.add("hidden");
      renderAll();
    } catch (err) {
      statusEl.textContent = `Ошибка: ${err.message}`;
      // Откатываем неотправленное сообщение пользователя в поле ввода, чтобы не потерялось
      session.messages.pop();
      persist();
      renderAll();
      inputEl.value = text;
    } finally {
      isSending = false;
      sendBtn.disabled = false;
    }
  }

  function openForTopic(topicTitle, section) {
    const shortTitle = topicTitle.length > 52 ? topicTitle.slice(0, 52) + "…" : topicTitle;
    createSession({
      title: `Тема: ${shortTitle}`,
      subtitle: `Раздел ${section || "?"} • ${topicTitle}`,
      context: `Выбранная тема сочинения (Раздел ${section || "?"}): «${topicTitle}». Помогай ученице разобрать именно эту тему.`
    });
  }

  function openForReview(entry) {
    const r = entry.report || {};
    const mistakesSummary = (r.mistakes || [])
      .map((m, i) => `${i + 1}) [${m.type}] «${m.quote}» — ${m.explanation}`)
      .join("\n");

    const ctx = [
      `РАЗБОР ПРОВЕРЕННОГО СОЧИНЕНИЯ УЧЕНИЦЫ:`,
      `Тема: ${entry.topic}`,
      `Объём: ${entry.words} слов, абзацев: ${entry.paragraphs}`,
      `Итоговый вердикт эксперта: ${r.verdict} (${r.verdictReason || ""})`,
      `Слабые места: ${(r.weaknesses || []).join("; ")}`,
      mistakesSummary ? `Найденные ошибки:\n${mistakesSummary}` : "",
      `ТЕКСТ СОЧИНЕНИЯ:\n${entry.text}`
    ].filter(Boolean).join("\n\n");

    const shortTitle = entry.topic.length > 46 ? entry.topic.slice(0, 46) + "…" : entry.topic;
    createSession({
      title: `Разбор: ${shortTitle}`,
      subtitle: `Вердикт: ${r.verdict} • ${entry.words} слов`,
      context: ctx
    });

    sendMessage("Разбери со мной главные ошибки из этой проверки простым языком и помоги переписать самый слабый фрагмент шаг за шагом.");
  }

  function reloadFromStore() {
    activeSessionId = null;
    ensureAtLeastOneSession();
    renderAll();
  }

  function init() {
    ensureAtLeastOneSession();
    renderAll();

    document.getElementById("tutor-new-chat-btn").addEventListener("click", () => {
      createSession({
        title: `Диалог #${sessions.length + 1}`,
        subtitle: "Свободный разбор тем, тезисов и аргументов",
        context: ""
      });
    });

    document.getElementById("tutor-delete-chat-btn").addEventListener("click", () => {
      if (sessions.length <= 1) {
        const cur = getActiveSession();
        if (cur) {
          cur.messages = [];
          cur.context = "";
          cur.title = "Общая консультация по ИС";
          cur.subtitle = "Знает методику 6–7 абзацев и базу из 26 произведений";
          persist();
          renderAll();
          window.ExamArena.App.showToast("Диалог очищен");
        }
        return;
      }
      sessions = sessions.filter(s => s.id !== activeSessionId);
      activeSessionId = sessions[0].id;
      persist();
      renderAll();
      window.ExamArena.App.showToast("Диалог удалён");
    });

    document.getElementById("tutor-send-btn").addEventListener("click", () => sendMessage());

    document.getElementById("tutor-input").addEventListener("keydown", e => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    document.querySelectorAll(".quick-prompt-btn[data-prompt]").forEach(btn => {
      btn.addEventListener("click", () => {
        const prompt = btn.dataset.prompt;
        const inputEl = document.getElementById("tutor-input");
        // Если кнопка требует вставить свой текст (заканчивается переносами строк) — кладём в поле ввода
        if (prompt.endsWith("\n\n")) {
          inputEl.value = prompt;
          inputEl.focus();
        } else {
          sendMessage(prompt);
        }
      });
    });

    document.getElementById("tutor-load-last-review-btn").addEventListener("click", () => {
      const archive = window.ExamArena.Store.getArchive();
      if (archive.length === 0) {
        window.ExamArena.App.showToast("В архиве пока нет проверенных сочинений");
        return;
      }
      openForReview(archive[0]);
    });
  }

  return { init, openForTopic, openForReview, reloadFromStore };
})();
