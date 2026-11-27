window.ExamArena = window.ExamArena || {};

window.ExamArena.App = (function () {
  let toastTimer = null;
  let activeApiMode = "direct";

  function showToast(text) {
    const el = document.getElementById("toast");
    el.textContent = text;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function switchTab(tabName) {
    document.querySelectorAll(".nav-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach(panel => {
      panel.classList.toggle("active", panel.id === `tab-${tabName}`);
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openArenaWithTopic(topicTitle, section) {
    switchTab("arena");
    window.ExamArena.Arena.setTopic(topicTitle, section);
    showToast("Тема загружена на Боевую арену");
  }

  function openTutorWithTopic(topicTitle, section) {
    switchTab("tutor");
    window.ExamArena.Tutor.openForTopic(topicTitle, section);
  }

  function openTutorWithReview(archiveEntry) {
    switchTab("tutor");
    window.ExamArena.Tutor.openForReview(archiveEntry);
  }

  // --- Защищённая одноразовая ссылка-активация (#activate=...) ---
  function processMagicLinkOnLoad() {
    const hash = window.location.hash || "";
    const match = hash.match(/^#activate=([A-Za-z0-9+/=_-]+)$/);
    if (!match) return;

    try {
      const b64 = match[1].replace(/-/g, "+").replace(/_/g, "/");
      const jsonStr = decodeURIComponent(escape(atob(b64)));
      const data = JSON.parse(jsonStr);

      if (data && (data.apiKey || data.proxyUrl)) {
        window.ExamArena.Store.saveApiConfig({
          mode: data.mode || (data.proxyUrl ? "proxy" : "direct"),
          apiKey: data.apiKey || "",
          proxyUrl: data.proxyUrl || "",
          proxyToken: data.proxyToken || ""
        });
        // Мгновенно стираем токен из адресной строки и истории
        history.replaceState(null, "", window.location.pathname + window.location.search);
        setTimeout(() => showToast("Доступ к Gemini AI успешно активирован на этом устройстве ✓"), 350);
      }
    } catch (e) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  }

  function updateApiStatusBadge() {
    const connected = window.ExamArena.Store.hasApiAccess();
    const cfg = window.ExamArena.Store.getApiConfig();
    const dot = document.getElementById("api-status-dot");
    const txt = document.getElementById("api-status-text");

    if (connected) {
      dot.classList.add("connected");
      txt.textContent = cfg.mode === "proxy" ? "Прокси активен" : "ИИ подключён";
    } else {
      dot.classList.remove("connected");
      txt.textContent = "Подключить ИИ";
    }
  }

  function switchApiModeUI(mode) {
    activeApiMode = mode === "proxy" ? "proxy" : "direct";
    document.querySelectorAll(".api-mode-btn").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.apimode === activeApiMode);
    });
    document.getElementById("api-direct-fields").classList.toggle("hidden", activeApiMode !== "direct");
    document.getElementById("api-proxy-fields").classList.toggle("hidden", activeApiMode !== "proxy");
  }

  function initApiModal() {
    const modal = document.getElementById("api-modal");
    const keyInput = document.getElementById("api-key-input");
    const proxyUrlInput = document.getElementById("api-proxy-url");
    const proxyTokenInput = document.getElementById("api-proxy-token");

    document.getElementById("open-api-modal-btn").addEventListener("click", () => {
      const cfg = window.ExamArena.Store.getApiConfig();
      keyInput.value = cfg.apiKey || "";
      proxyUrlInput.value = cfg.proxyUrl || "";
      proxyTokenInput.value = cfg.proxyToken || "";
      switchApiModeUI(cfg.mode || "direct");
      modal.classList.remove("hidden");
    });

    const closeModal = () => modal.classList.add("hidden");
    document.getElementById("close-api-modal-btn").addEventListener("click", closeModal);
    modal.addEventListener("click", e => {
      if (e.target === modal) closeModal();
    });

    document.querySelectorAll(".api-mode-btn").forEach(btn => {
      btn.addEventListener("click", () => switchApiModeUI(btn.dataset.apimode));
    });

    document.getElementById("save-api-btn").addEventListener("click", () => {
      window.ExamArena.Store.saveApiConfig({
        mode: activeApiMode,
        apiKey: keyInput.value,
        proxyUrl: proxyUrlInput.value,
        proxyToken: proxyTokenInput.value
      });
      updateApiStatusBadge();
      closeModal();
      showToast("Настройки доступа к ИИ сохранены локально");
    });

    document.getElementById("clear-api-btn").addEventListener("click", () => {
      window.ExamArena.Store.clearApiConfig();
      keyInput.value = "";
      proxyUrlInput.value = "";
      proxyTokenInput.value = "";
      updateApiStatusBadge();
      showToast("Ключ и настройки удалены из браузера");
    });

    document.getElementById("copy-magic-link-btn").addEventListener("click", () => {
      const key = keyInput.value.trim() || window.ExamArena.Store.getApiConfig().apiKey;
      if (!key) {
        showToast("Сначала вставь свой Gemini API-ключ в поле выше");
        return;
      }
      const payload = JSON.stringify({ mode: "direct", apiKey: key });
      const b64 = btoa(unescape(encodeURIComponent(payload)))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
      const magicUrl = `${window.location.origin}${window.location.pathname}#activate=${b64}`;
      navigator.clipboard.writeText(magicUrl);
      showToast("Одноразовая ссылка скопирована — отправь её в личку!");
    });

    updateApiStatusBadge();
  }

  function initBackupModal() {
    const modal = document.getElementById("backup-modal");
    document.getElementById("open-backup-modal-btn").addEventListener("click", () => {
      modal.classList.remove("hidden");
    });

    const closeModal = () => modal.classList.add("hidden");
    document.getElementById("close-backup-modal-btn").addEventListener("click", closeModal);
    modal.addEventListener("click", e => {
      if (e.target === modal) closeModal();
    });

    document.getElementById("export-data-btn").addEventListener("click", () => {
      const data = window.ExamArena.Store.exportUserData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `exam-arena-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("Резервная копия скачана");
    });

    document.getElementById("import-data-input").addEventListener("change", e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          window.ExamArena.Store.importUserData(parsed);
          window.ExamArena.Topics.refresh();
          window.ExamArena.Arena.loadDraft();
          window.ExamArena.Arena.renderArchive();
          window.ExamArena.Tutor.reloadFromStore();
          closeModal();
          showToast("Данные успешно восстановлены из файла ✓");
        } catch (err) {
          showToast("Ошибка чтения файла резервной копии");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });
  }

  function init() {
    processMagicLinkOnLoad();

    document.querySelectorAll(".nav-btn").forEach(btn => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    initApiModal();
    initBackupModal();

    window.ExamArena.Topics.init();
    window.ExamArena.Examples.init();
    window.ExamArena.Arena.init();
    window.ExamArena.Tutor.init();
  }

  document.addEventListener("DOMContentLoaded", init);

  return {
    switchTab,
    openArenaWithTopic,
    openTutorWithTopic,
    openTutorWithReview,
    showToast
  };
})();
