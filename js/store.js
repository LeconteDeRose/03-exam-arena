window.ExamArena = window.ExamArena || {};

(function (ns) {
  const topicBuckets = { 1: [], 2: [], 3: [] };

  ns.registerTopics = function (sectionId, items) {
    if (!topicBuckets[sectionId] || !Array.isArray(items)) return;
    topicBuckets[sectionId] = items.map((item, idx) => ({
      ...item,
      id: item.id || `s${sectionId}_${idx + 1}`,
      section: sectionId
    }));
  };

  ns.getAllTopics = function () {
    return [...topicBuckets[1], ...topicBuckets[2], ...topicBuckets[3]];
  };

  ns.getTopicsBySection = function (sectionId) {
    return topicBuckets[sectionId] || [];
  };

  ns.escapeHtml = function (str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  };

  const KEYS = {
    DONE_TOPICS: "exam_arena_v1_done_topics",
    FAV_TOPICS: "exam_arena_v1_fav_topics",
    DRAFT: "exam_arena_v1_draft",
    ARCHIVE: "exam_arena_v1_archive",
    TUTOR_SESSIONS: "exam_arena_v1_tutor_sessions",
    API_CONFIG: "exam_arena_v1_api_config"
  };

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(key, val) {
    localStorage.setItem(key, JSON.stringify(val));
  }

  ns.Store = {
    // --- Отработанные и избранные темы ---
    getDoneTopics() {
      return readJson(KEYS.DONE_TOPICS, []);
    },
    isTopicDone(topicText) {
      return this.getDoneTopics().includes(topicText);
    },
    markTopicDone(topicText) {
      if (!topicText) return;
      const list = this.getDoneTopics();
      if (!list.includes(topicText)) {
        list.push(topicText);
        writeJson(KEYS.DONE_TOPICS, list);
      }
    },
    toggleTopicDone(topicText) {
      const list = this.getDoneTopics();
      const idx = list.indexOf(topicText);
      if (idx === -1) list.push(topicText);
      else list.splice(idx, 1);
      writeJson(KEYS.DONE_TOPICS, list);
      return idx === -1;
    },

    getFavTopics() {
      return readJson(KEYS.FAV_TOPICS, []);
    },
    isTopicFav(topicId) {
      return this.getFavTopics().includes(topicId);
    },
    toggleTopicFav(topicId) {
      const list = this.getFavTopics();
      const idx = list.indexOf(topicId);
      if (idx === -1) list.push(topicId);
      else list.splice(idx, 1);
      writeJson(KEYS.FAV_TOPICS, list);
      return idx === -1;
    },

    // --- Черновик на Боевой арене ---
    getDraft() {
      return readJson(KEYS.DRAFT, { topic: "", section: "1", text: "" });
    },
    saveDraft(draft) {
      writeJson(KEYS.DRAFT, draft);
    },

    // --- Архив проверенных сочинений ---
    getArchive() {
      return readJson(KEYS.ARCHIVE, []);
    },
    addArchiveEntry(entry) {
      const list = this.getArchive();
      list.unshift(entry);
      // Храним до 50 последних проверок
      writeJson(KEYS.ARCHIVE, list.slice(0, 50));
    },
    deleteArchiveEntry(id) {
      const list = this.getArchive().filter(item => item.id !== id);
      writeJson(KEYS.ARCHIVE, list);
    },
    clearArchive() {
      writeJson(KEYS.ARCHIVE, []);
    },

    // --- Сессии чатов ИИ-репетитора ---
    getTutorSessions() {
      return readJson(KEYS.TUTOR_SESSIONS, []);
    },
    saveTutorSessions(sessions) {
      writeJson(KEYS.TUTOR_SESSIONS, sessions.slice(0, 30));
    },

    // --- Защищённые настройки Gemini API (только локально, без ключа в коде) ---
    getApiConfig() {
      return readJson(KEYS.API_CONFIG, {
        mode: "direct", // "direct" | "proxy"
        apiKey: "",
        proxyUrl: "",
        proxyToken: ""
      });
    },
    saveApiConfig(cfg) {
      writeJson(KEYS.API_CONFIG, {
        mode: cfg.mode === "proxy" ? "proxy" : "direct",
        apiKey: (cfg.apiKey || "").trim(),
        proxyUrl: (cfg.proxyUrl || "").trim().replace(/\/+$/, ""),
        proxyToken: (cfg.proxyToken || "").trim()
      });
    },
    clearApiConfig() {
      localStorage.removeItem(KEYS.API_CONFIG);
    },
    hasApiAccess() {
      const cfg = this.getApiConfig();
      if (cfg.mode === "proxy") return Boolean(cfg.proxyUrl);
      return Boolean(cfg.apiKey);
    },

    // --- Экспорт / Импорт прогресса (без API-ключа) ---
    exportUserData() {
      return {
        version: 1,
        exportedAt: new Date().toISOString(),
        doneTopics: this.getDoneTopics(),
        favTopics: this.getFavTopics(),
        draft: this.getDraft(),
        archive: this.getArchive(),
        tutorSessions: this.getTutorSessions()
      };
    },
    importUserData(data) {
      if (!data || typeof data !== "object") {
        throw new Error("Неверный формат файла резервной копии.");
      }
      if (Array.isArray(data.doneTopics)) writeJson(KEYS.DONE_TOPICS, data.doneTopics);
      if (Array.isArray(data.favTopics)) writeJson(KEYS.FAV_TOPICS, data.favTopics);
      if (data.draft && typeof data.draft === "object") writeJson(KEYS.DRAFT, data.draft);
      if (Array.isArray(data.archive)) writeJson(KEYS.ARCHIVE, data.archive);
      if (Array.isArray(data.tutorSessions)) writeJson(KEYS.TUTOR_SESSIONS, data.tutorSessions);
    }
  };
})(window.ExamArena);
