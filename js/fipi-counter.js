window.ExamArena = window.ExamArena || {};

window.ExamArena.FipiCounter = (function () {
  function countWords(text) {
    if (!text) return 0;
    const cleaned = text
      .replace(/[«»"()[\]{}—–,:;!?…]/g, " ")
      .replace(/\s-\s/g, " ")
      .replace(/(^|\s)-+(\s|$)/g, " ")
      .trim();

    if (!cleaned) return 0;

    const tokens = cleaned.split(/\s+/);
    let count = 0;

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i].replace(/^\.+|\.+$/g, "");
      if (!token) continue;

      // Числа цифрами без букв по правилам ФИПИ не учитываются
      if (!/[а-яА-ЯёЁa-zA-Z]/.test(token)) continue;

      // Инициалы с фамилией (А.С. Пушкин или А. С. Пушкин) считаются как 1 слово
      const raw = tokens[i];
      if (/^[А-ЯЁ]\.([А-ЯЁ]\.)?$/.test(raw) && i + 1 < tokens.length && /^[А-ЯЁ][а-яё-]+$/.test(tokens[i + 1].replace(/[.,!?]+$/, ""))) {
        count += 1;
        i += 1;
        continue;
      }
      if (
        /^[А-ЯЁ]\.$/.test(raw) &&
        i + 2 < tokens.length &&
        /^[А-ЯЁ]\.$/.test(tokens[i + 1]) &&
        /^[А-ЯЁ][а-яё-]+$/.test(tokens[i + 2].replace(/[.,!?]+$/, ""))
      ) {
        count += 1;
        i += 2;
        continue;
      }

      // Слова через дефис (всё-таки, кто-то, по-своему) и служебные части речи считаются как 1 слово
      count += 1;
    }

    return count;
  }

  function countParagraphs(text) {
    if (!text) return 0;
    return text
      .split(/\n+/)
      .map(line => line.trim())
      .filter(line => line.length > 0).length;
  }

  function analyze(text) {
    const words = countWords(text);
    const paragraphs = countParagraphs(text);
    // Критерий К5: незачёт при сумме > 5 ошибок на 100 слов
    const maxK5Errors = Math.floor((words / 100) * 5);

    let status = "fail"; // < 250
    let statusLabel = "Меньше 250 (незачёт)";
    if (words >= 350) {
      status = "optimal";
      statusLabel = "Норма 350+ ✓";
    } else if (words >= 250) {
      status = "pass";
      statusLabel = "Порог пройден (цель 350+)";
    }

    return { words, paragraphs, maxK5Errors, status, statusLabel };
  }

  return { countWords, countParagraphs, analyze };
})();
