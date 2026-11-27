window.ExamArena = window.ExamArena || {};

window.ExamArena.GeminiExaminer = (function () {
  // Каскад моделей с индивидуальными настройками размышлений
  const FREE_TIER_CHAIN = [
    { model: "gemini-4-hydrogen", thinkingLevel: "MEDIUM" }, // 1. Основная: Gemini 4 Hydrogen (thinking: MEDIUM)
    { model: "gemini-3.8-flash" },                           // 2. Резерв 1: Gemini 3.8 Flash
    { model: "gemini-4-argon" },                             // 3. Резерв 2: Gemini 4 Argon
    { model: "gemini-4-neon" },                              // 4. Резерв 3: Gemini 4 Neon
    { model: "gemini-3.6-flash" }                            // 5. Резерв 4: Gemini 3.6 Flash
  ];

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  function buildBooksCompactList() {
    const books = window.ExamArena.BOOKS_INDEX || [];
    if (books.length === 0) return "База произведений не загружена.";
    return books
      .map((b, i) => `${i + 1}. ${b.author} «${b.title}» (${b.genre}) — ключевые темы: ${b.themes}. Анти-ошибки К2: ${b.antiError}`)
      .join("\n");
  }

  function buildPayloadForModel(basePayload, modelEntry) {
    const genConfig = { ...(basePayload.generationConfig || {}) };

    if (modelEntry.thinkingLevel) {
      genConfig.thinkingConfig = {
        ...(genConfig.thinkingConfig || {}),
        thinkingLevel: modelEntry.thinkingLevel
      };
    }

    return {
      ...basePayload,
      generationConfig: genConfig
    };
  }

  function extractResponseText(data) {
    const parts = data?.candidates?.[0]?.content?.parts;
    if (!Array.isArray(parts)) return "";
    return parts
      .filter(p => !p.thought && typeof p.text === "string")
      .map(p => p.text)
      .join("")
      .trim();
  }

  async function requestSingleModel(modelEntry, basePayload) {
    const cfg = window.ExamArena.Store.getApiConfig();
    const modelName = modelEntry.model;
    const requestPayload = buildPayloadForModel(basePayload, modelEntry);

    let url = "";
    const headers = { "Content-Type": "application/json" };
    let bodyObj = requestPayload;

    if (cfg.mode === "proxy") {
      if (!cfg.proxyUrl) {
        throw new Error("Не указан URL прокси-сервера. Открой кнопку «Доступ к ИИ» в правом верхнем углу.");
      }
      url = cfg.proxyUrl;
      if (cfg.proxyToken) {
        headers["X-Access-Token"] = cfg.proxyToken;
      }
      bodyObj = { model: modelName, payload: requestPayload };
    } else {
      if (!cfg.apiKey) {
        throw new Error("Не подключён Gemini API-ключ. Нажми «Доступ к ИИ» в правом верхнем углу и вставь ключ (он сохранится только в твоём браузере).");
      }
      url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;
      headers["X-goog-api-key"] = cfg.apiKey;
    }

    const res = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(bodyObj)
    });

    if (!res.ok) {
      let errText = `Ошибка API (${res.status})`;
      try {
        const errData = await res.json();
        if (errData.error && errData.error.message) {
          errText = errData.error.message;
        } else if (errData.message) {
          errText = errData.message;
        }
      } catch (e) {}
      const err = new Error(errText);
      err.status = res.status;
      throw err;
    }

    const data = await res.json();
    const text = extractResponseText(data);
    if (!text) {
      const err = new Error("Пустой ответ от модели Gemini.");
      err.status = 502;
      throw err;
    }
    return text;
  }

  async function callGeminiWithFallback(basePayload, onStatus = null) {
    let lastError = null;

    for (let i = 0; i < FREE_TIER_CHAIN.length; i++) {
      const entry = FREE_TIER_CHAIN[i];
      const label = entry.thinkingLevel
        ? `${entry.model} (${entry.thinkingLevel.toLowerCase()})`
        : entry.model;

      if (typeof onStatus === "function") {
        onStatus(
          i === 0
            ? `Отправляю запрос в ${label}...`
            : `Предыдущая модель перегружена, переключаюсь на ${label}...`
        );
      }

      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          return await requestSingleModel(entry, basePayload);
        } catch (err) {
          lastError = err;
          const status = err.status || 0;

          if (status === 401 || status === 403 || !status) {
            throw new Error(err.message);
          }

          const isTransient = status === 503 || status === 429 || status === 500 || status === 502 || status === 504;
          if (isTransient && attempt === 1) {
            if (typeof onStatus === "function") {
              onStatus(`Модель ${label} занята (${status}), пробую ещё раз...`);
            }
            await sleep(1200);
            continue;
          }
          break;
        }
      }
    }

    throw new Error(
      `Все модели временно перегружены. Последний ответ: ${lastError ? lastError.message : "503 Service Unavailable"}`
    );
  }

  // Строгий системный промпт для ИИ-репетитора
  function getTutorSystemInstruction(sessionContext) {
    return `Ты — личный репетитор по подготовке к Итоговому сочинению (ФИПИ 2026/27). Твоя ученица готовится к экзамену с нуля по чёткой системе и уже изучает базу из 26 универсальных произведений.

ТВОИ ЖЁСТКИЕ ПЕДАГОГИЧЕСКИЕ ПРАВИЛА:
1. Метод обучения: объясняй простым, человечным, понятным языком. НЕ пиши готовое сочинение целиком за ученицу (если она прямо не попросила показать 1 короткий пример отдельной связки или абзаца). Веди её наводящими вопросами, помогай формулировать собственный тезис, разбирай её черновики и предлагай ей самой доработать слабые места.
2. Тон: честный, спокойный, поддерживающий и предметный — БЕЗ дешёвой лести, шаблонных восторгов и пустых комплиментов. Если тезис пустой, аргумент притянут за уши или пошёл голый пересказ — говори об этом прямо, но тактично.
3. Архитектура сочинения (методика 6–7 абзацев):
   - Абзац 1 (или 1–2): Вступление + прямой тезис (ответ на вопрос темы с объяснением «почему»).
   - Абзац 2 (или 3): Аргумент 1 (30% сжатый эпизод / 70% анализ мотивации героя) + микровывод.
   - Абзац 3 (или 4): Смысловой мостик-переход (контраст или углубление мысли).
   - Абзац 4 (или 5): Аргумент 2 + анализ + микровывод.
   - Абзац 5 (или 6): Сравнение двух аргументов (синтез героев).
   - Абзац 6 (или 7): Заключение без новых книг и без лозунгов.
   - Стоп-лист: отучай от фраз «Я сразу вспомнила...», подмены тезиса словами «эта тема очень актуальна», пафосных призывов в финале.
4. Опора на базу произведений ученицы: при подборе книг для аргументов и пар для 5-го абзаца ВСЕГДА выбирай из её базы 26 произведений ниже (если ученица сама предложит другую книгу — честно проверь её по реальному тексту оригинала):
${buildBooksCompactList()}
5. Формат ответов: пиши структурированно и компактно (короткие абзацы, списки через «- », выделение ключевых слов через **жирный**). Не используй заголовки с решётками ###.

${sessionContext ? `ТЕКУЩИЙ КОНТЕКСТ ДИАЛОГА:\n${sessionContext}` : ""}`;
  }

  return {
    async evaluateEssay(topic, essayText, metrics, onStatus) {
      const booksRef = buildBooksCompactList();

      const systemText = `Ты — строгий, но объективный и справедливый эксперт ФИПИ по проверке Итогового сочинения (стандарты 2026/27).
Твоя задача — честно проверить работу, не завышать оценку из вежливости, но и не заниматься мелкими придирками там, где ошибок на самом деле нет.

ОФИЦИАЛЬНЫЕ ПРАВИЛА ОЦЕНКИ ФИПИ:
- Требование 1 (Объём): минимум 250 слов (рекомендуется от 350). Точный подсчёт слов уже выполнен программно: ${metrics.words} слов, абзацев: ${metrics.paragraphs}. Если меньше 250 слов — автоматический НЕЗАЧЁТ всей работы.
- К1 (Соответствие теме — ОБЯЗАТЕЛЬНЫЙ): незачёт ставится, только если сочинение не соответствует теме, в нём нет ответа на поставленный вопрос или не прослеживается конкретной цели высказывания.
- К2 (Аргументация. Привлечение литературного материала — ОБЯЗАТЕЛЬНЫЙ): сверяй факты и по реальному тексту произведений, и по справочнику анти-ошибок ниже. Незачёт ставится, если нет опоры на литературу, произведение лишь упомянуто формально или грубо искажено содержание/позиция автора. Если ученица привела верные детали из оригинального текста — это плюс.
- К3 (Композиция и логика рассуждения): проверяй наличие вступления, тезиса, логичной связи между абзацами, микровыводов и заключения. Незачёт — только если грубые логические нарушения реально мешают пониманию смысла или отсутствует тезисно-доказательная часть.
- К4 (Качество письменной речи): незачёт — только если низкое качество речи (грубые речевые ошибки, бедность, тяжёлые повторы) существенно затрудняет понимание смысла.
- К5 (Грамотность): незачёт — только если суммарно допущено БОЛЕЕ 5 ошибок (орфографических + пунктуационных + грамматических) на 100 слов. Для объёма ${metrics.words} слов порог — не более ${metrics.maxK5Errors} ошибок. Считай ТОЛЬКО реальные, бесспорные ошибки!
- Итоговый вердикт: «ЗАЧЁТ» ставится, если выполнены Требования 1–2, получены зачёты по К1 И К2, и всего зачтено не менее 3 критериев из 5.

ВАЖНО О СПИСКЕ ОШИБОК:
- Выписывай в блок mistakes только реальные, значимые ошибки (фактические искажения, реальную орфографию/пунктуацию/грамматику, явные логические провалы или грубые речевые нарушения). НЕ придирайся к допустимым авторским формулировкам ради длины списка.

СПРАВОЧНИК КЛЮЧЕВЫХ АНТИ-ОШИБОК БАЗЫ 26 КНИГ:
${booksRef}`;

      const userPrompt = `ТЕМА СОЧИНЕНИЯ:
${topic || "(Тема не указана — оцени, прослеживается ли тема из текста, и отметь отсутствие формулировки)"}

ПРОГРАММНЫЕ МЕТРИКИ:
Слов по ФИПИ: ${metrics.words} | Абзацев: ${metrics.paragraphs} | Максимум ошибок для зачёта К5: ${metrics.maxK5Errors}

ТЕКСТ СОЧИНЕНИЯ УЧЕНИЦЫ:
${essayText}

Верни СТРОГО валидный JSON-объект (без Markdown-обёрток) следующей структуры:
{
  "verdict": "ЗАЧЁТ" или "НЕЗАЧЁТ",
  "verdictReason": "1–2 чётких предложения с главной причиной итогового решения.",
  "criteria": {
    "k1": { "pass": true, "comment": "Краткое, строгое обоснование по К1." },
    "k2": { "pass": true, "comment": "Краткое обоснование по К2: какие книги взяты, есть ли анализ и фактическая точность." },
    "k3": { "pass": true, "comment": "Оценка композиции (6–7 абзацев), логики переходов, микровыводов и заключения." },
    "k4": { "pass": true, "comment": "Оценка точности речи, наличия штампов или повторов." },
    "k5": { "pass": true, "errorsFound": 0, "comment": "Сколько реальных орфографических/пунктуационных/грамматических ошибок найдено в сравнении с порогом." }
  },
  "strengths": ["1–3 конкретных сильных стороны работы без лишней лести"],
  "weaknesses": ["1–4 конкретных слабых места работы (что реально тянет вниз)"],
  "mistakes": [
    {
      "type": "Фактическая (К2) | Логическая (К3) | Речевая (К4) | Грамотность (К5)",
      "quote": "Точная короткая цитата из текста сочинения с ошибкой",
      "explanation": "В чём именно ошибка",
      "fix": "Как правильно исправить"
    }
  ],
  "actionPlan": ["2–4 конкретных шага, что переписать или усилить в первую очередь"]
}`;

      const payload = {
        systemInstruction: { parts: [{ text: systemText }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json"
        }
      };

      const raw = await callGeminiWithFallback(payload, onStatus);
      const cleaned = raw.replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/i, "").trim();
      const parsed = JSON.parse(cleaned);

      // Жёсткая математическая проверка итогового вердикта по правилам ФИПИ
      const c = parsed.criteria || {};
      const passedCount = ["k1", "k2", "k3", "k4", "k5"].filter(k => c[k] && c[k].pass).length;
      const officialPass =
        metrics.words >= 250 &&
        Boolean(c.k1 && c.k1.pass) &&
        Boolean(c.k2 && c.k2.pass) &&
        passedCount >= 3;

      parsed.verdict = officialPass ? "ЗАЧЁТ" : "НЕЗАЧЁТ";
      if (metrics.words < 250) {
        parsed.verdictReason = `Автоматический незачёт по Требованию 1: объём сочинения составляет ${metrics.words} слов при обязательном минимуме 250 слов.`;
      }

      return parsed;
    },

    async chatWithTutor(session, newUserText, onStatus) {
      const history = (session.messages || []).slice(-18);
      const contents = history.map(m => ({
        role: m.role === "model" ? "model" : "user",
        parts: [{ text: m.text }]
      }));

      contents.push({
        role: "user",
        parts: [{ text: newUserText }]
      });

      const payload = {
        systemInstruction: {
          parts: [{ text: getTutorSystemInstruction(session.context || "") }]
        },
        contents,
        generationConfig: {
          temperature: 0.45
        }
      };

      return await callGeminiWithFallback(payload, onStatus);
    }
  };
})();
