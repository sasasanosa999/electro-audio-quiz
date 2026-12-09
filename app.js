(function () {
  const STORAGE_KEY = "electro_audio_quiz_progress_v1";
  const CHOICE_LABELS = ["A", "B", "C", "D"];

  const appEl = document.getElementById("app");
  const statClearedEl = document.getElementById("stat-cleared");
  const brandBtn = document.getElementById("brand-btn");

  const state = {
    catalog: null, // { modes: { basic: {...}, advanced: {...} } }
    loading: true,
    error: null,
    view: "home", // "home" | "categories" | "sets" | "lesson" | "quiz" | "result"
    modeId: null,
    categoryId: null,
    setId: null,
    activeQuestions: [],
    currentIndex: 0,
    shuffledChoices: [],
    answered: false,
    selectedChoiceIdx: null,
    score: 0,
    streak: 0,
    missedQuestions: [],
    notebookEntries: [],
    inQuizReviewingLesson: false,
    progress: loadProgress()
  };

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.clearedIds === "object") {
          return parsed;
        }
      }
    } catch (_) {
      // ignore storage errors
    }
    return { clearedIds: {} };
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
    } catch (_) {
      // ignore storage errors
    }
  }

  function assembleCatalog(modesList, setsList) {
    const modesMap = {};
    modesList.forEach((m) => {
      modesMap[m.id] = {
        ...m,
        categories: m.categories.map((c) => ({ ...c, sets: [] }))
      };
    });

    setsList.forEach((set) => {
      const mode = modesMap[set.mode];
      if (!mode) return;
      const cat = mode.categories.find((c) => c.id === set.category);
      if (!cat) return;
      cat.sets.push(set);
    });

    Object.values(modesMap).forEach((mode) => {
      mode.categories.forEach((cat) => {
        cat.sets.sort((a, b) => a.title.localeCompare(b.title, "ja"));
      });
    });

    return { modes: modesMap };
  }

  async function loadQuizCatalog() {
    state.loading = true;
    state.error = null;
    render();

    try {
      // 1) Dynamic API from local server (auto-scans data/sets/*.json in real time)
      const apiRes = await fetch("/api/quizzes", { cache: "no-store" });
      if (apiRes.ok) {
        const data = await apiRes.json();
        state.catalog = assembleCatalog(data.modes, data.sets);
        state.loading = false;
        render();
        return;
      }
    } catch (_) {
      // fall through to static manifest loading
    }

    try {
      // 2) Static hosting fallback (GitHub Pages / Netlify etc.)
      const [catRes, manRes] = await Promise.all([
        fetch("./data/categories.json", { cache: "no-store" }),
        fetch("./data/manifest.json", { cache: "no-store" })
      ]);
      if (!catRes.ok || !manRes.ok) {
        throw new Error("クイズデータ（categories.json / manifest.json）を読み込めませんでした。");
      }
      const catData = await catRes.json();
      const manifest = await manRes.json();
      const setResponses = await Promise.all(
        manifest.files.map((url) => fetch(url, { cache: "no-store" }).then((r) => r.json()))
      );
      state.catalog = assembleCatalog(catData.modes, setResponses);
      state.loading = false;
      render();
    } catch (err) {
      state.loading = false;
      state.error = err.message || "データの読み込みに失敗しました。";
      render();
    }
  }

  function getAllQuestionIds() {
    if (!state.catalog) return [];
    const ids = [];
    Object.values(state.catalog.modes).forEach((mode) => {
      mode.categories.forEach((cat) => {
        cat.sets.forEach((set) => {
          set.questions.forEach((q) => ids.push(q.id));
        });
      });
    });
    return ids;
  }

  function getCategoryStats(cat) {
    let total = 0;
    let cleared = 0;
    cat.sets.forEach((set) => {
      set.questions.forEach((q) => {
        total += 1;
        if (state.progress.clearedIds[q.id]) cleared += 1;
      });
    });
    return { total, cleared };
  }

  function getModeStats(mode) {
    let total = 0;
    let cleared = 0;
    mode.categories.forEach((cat) => {
      const s = getCategoryStats(cat);
      total += s.total;
      cleared += s.cleared;
    });
    return { total, cleared };
  }

  function updateTopbarStats() {
    if (!state.catalog) return;
    const allIds = getAllQuestionIds();
    const clearedCount = allIds.filter((id) => state.progress.clearedIds[id]).length;
    statClearedEl.textContent = `クリア: ${clearedCount} / ${allIds.length}問`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderMath(rootEl) {
    if (typeof window.renderMathInElement === "function") {
      window.renderMathInElement(rootEl, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false }
        ],
        throwOnError: false
      });
    }
  }

  function shuffleQuestionChoices(question) {
    const items = question.choices.map((text, idx) => ({
      text,
      isCorrect: idx === question.answer
    }));
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function getCurrentMode() {
    return state.catalog ? state.catalog.modes[state.modeId] : null;
  }

  function getCurrentCategory() {
    const mode = getCurrentMode();
    return mode ? mode.categories.find((c) => c.id === state.categoryId) : null;
  }

  function getCurrentSet() {
    const cat = getCurrentCategory();
    return cat ? cat.sets.find((s) => s.id === state.setId) : null;
  }

  function openLesson(modeId, categoryId, setId, fromQuiz = false) {
    state.modeId = modeId;
    state.categoryId = categoryId;
    state.setId = setId;
    state.inQuizReviewingLesson = fromQuiz;
    state.view = "lesson";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startSet(modeId, categoryId, setId, customQuestions) {
    state.modeId = modeId;
    state.categoryId = categoryId;
    state.setId = setId;
    state.inQuizReviewingLesson = false;
    const set = getCurrentSet();
    state.activeQuestions = customQuestions ? [...customQuestions] : [...set.questions];
    state.currentIndex = 0;
    state.score = 0;
    state.streak = 0;
    state.missedQuestions = [];
    state.notebookEntries = [];
    prepareCurrentQuestion();
    state.view = "quiz";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function prepareCurrentQuestion() {
    const q = state.activeQuestions[state.currentIndex];
    state.shuffledChoices = shuffleQuestionChoices(q);
    state.answered = false;
    state.selectedChoiceIdx = null;
  }

  function handleAnswer(choiceIdx) {
    if (state.answered) return;
    state.answered = true;
    state.selectedChoiceIdx = choiceIdx;

    const q = state.activeQuestions[state.currentIndex];
    const picked = state.shuffledChoices[choiceIdx];
    if (picked.isCorrect) {
      state.score += 1;
      state.streak += 1;
      state.progress.clearedIds[q.id] = true;
      saveProgress();
      updateTopbarStats();
    } else {
      state.streak = 0;
      state.missedQuestions.push(q);
    }

    const noteFormula = q.noteLine || q.choices[q.answer];
    const shortTag = q.stepLabel || `Q${state.currentIndex + 1}`;
    state.notebookEntries.push({
      stepIndex: state.currentIndex + 1,
      tag: shortTag,
      formula: noteFormula,
      wasCorrect: picked.isCorrect
    });

    render();
  }

  function handleNext() {
    if (!state.answered) return;
    if (state.currentIndex + 1 < state.activeQuestions.length) {
      state.currentIndex += 1;
      prepareCurrentQuestion();
      render();
    } else {
      state.view = "result";
      render();
    }
  }

  function renderHome() {
    const basic = state.catalog.modes.basic;
    const advanced = state.catalog.modes.advanced;
    const basicStats = getModeStats(basic);
    const advStats = getModeStats(advanced);

    appEl.innerHTML = `
      <section class="hero">
        <h1>インプット → アウトプットで着実にマスター</h1>
        <p>まず短い解説で全体像と公式をインプットしてから、4択問題でアウトプット。基礎の試験大問は1ステップずつ分解して確実に解けます。</p>
      </section>

      <section class="mode-grid">
        <button class="mode-card basic" type="button" data-mode="basic">
          <span class="mode-badge">📘 ${escapeHtml(basic.badge)}</span>
          <h2>${escapeHtml(basic.title)}</h2>
          <p class="mode-subtitle">${escapeHtml(basic.subtitle)}</p>
          <p class="mode-desc">${escapeHtml(basic.description)}</p>
          <div class="mode-meta">
            <span>${basic.categories.length} 分野・全 ${basicStats.total} 問</span>
            <span>クリア ${basicStats.cleared} / ${basicStats.total} →</span>
          </div>
        </button>

        <button class="mode-card advanced" type="button" data-mode="advanced">
          <span class="mode-badge">🎧 ${escapeHtml(advanced.badge)}</span>
          <h2>${escapeHtml(advanced.title)}</h2>
          <p class="mode-subtitle">${escapeHtml(advanced.subtitle)}</p>
          <p class="mode-desc">${escapeHtml(advanced.description)}</p>
          <div class="mode-meta">
            <span>${advanced.categories.length} 分野・全 ${advStats.total} 問</span>
            <span>クリア ${advStats.cleared} / ${advStats.total} →</span>
          </div>
        </button>
      </section>
    `;

    appEl.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.modeId = btn.getAttribute("data-mode");
        state.view = "categories";
        render();
      });
    });
  }

  function renderCategories() {
    const mode = getCurrentMode();
    appEl.innerHTML = `
      <div class="nav-row">
        <button class="btn" type="button" id="back-home">← スタート画面へ</button>
      </div>
      <div class="section-header">
        <h1>${escapeHtml(mode.title)}：分野を選ぼう</h1>
        <p>${escapeHtml(mode.description)}</p>
      </div>
      <section class="category-grid">
        ${mode.categories
          .map((cat) => {
            const stats = getCategoryStats(cat);
            const pct = stats.total ? Math.round((stats.cleared / stats.total) * 100) : 0;
            return `
              <button class="category-card" type="button" data-cat="${escapeHtml(cat.id)}">
                <div class="category-top">
                  <div class="category-icon">${cat.icon}</div>
                  <div>
                    <h2 class="category-name">${escapeHtml(cat.name)}</h2>
                    <p class="category-tagline">${escapeHtml(cat.tagline)}</p>
                  </div>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width: ${pct}%"></div>
                </div>
                <div class="category-foot">
                  <span>${cat.sets.length} セット（全 ${stats.total} 問）</span>
                  <span>${stats.cleared} / ${stats.total} クリア (${pct}%)</span>
                </div>
              </button>
            `;
          })
          .join("")}
      </section>
    `;

    document.getElementById("back-home").addEventListener("click", () => {
      state.view = "home";
      render();
    });

    appEl.querySelectorAll("[data-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.categoryId = btn.getAttribute("data-cat");
        const cat = getCurrentCategory();
        if (cat.sets.length === 1) {
          openLesson(state.modeId, cat.id, cat.sets[0].id);
        } else {
          state.view = "sets";
          render();
        }
      });
    });
  }

  function renderSets() {
    const cat = getCurrentCategory();
    appEl.innerHTML = `
      <div class="nav-row">
        <button class="btn" type="button" id="back-cats">← 分野選択へ</button>
      </div>
      <div class="section-header">
        <h1>${cat.icon} ${escapeHtml(cat.name)}</h1>
        <p>${escapeHtml(cat.tagline)} — テーマを選ぶとまずインプット解説から始まります。</p>
      </div>
      <section class="set-list">
        ${cat.sets
          .map((set) => {
            const cleared = set.questions.filter((q) => state.progress.clearedIds[q.id]).length;
            return `
              <div class="set-card">
                <div class="set-info">
                  <h2 class="set-title">${escapeHtml(set.title)}</h2>
                  <p class="set-meta">全 ${set.questions.length} 問・クリア済み ${cleared} / ${set.questions.length}</p>
                </div>
                <div class="set-actions">
                  <button class="btn btn-primary" type="button" data-lesson="${escapeHtml(set.id)}">📖 解説を読んで始める →</button>
                  <button class="btn btn-ghost" type="button" data-quick="${escapeHtml(set.id)}">⚡ すぐ解く</button>
                </div>
              </div>
            `;
          })
          .join("")}
      </section>
    `;

    document.getElementById("back-cats").addEventListener("click", () => {
      state.view = "categories";
      render();
    });

    appEl.querySelectorAll("[data-lesson]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openLesson(state.modeId, state.categoryId, btn.getAttribute("data-lesson"));
      });
    });

    appEl.querySelectorAll("[data-quick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        startSet(state.modeId, state.categoryId, btn.getAttribute("data-quick"));
      });
    });

    renderMath(appEl);
  }

  function renderLesson() {
    const cat = getCurrentCategory();
    const set = getCurrentSet();
    const lesson = set.lesson || {
      headline: set.title,
      summary: "このセットの問題に挑戦しましょう。",
      keyPoints: []
    };

    appEl.innerHTML = `
      <div class="nav-row">
        <button class="btn" type="button" id="lesson-back">
          ${state.inQuizReviewingLesson ? "← 問題に戻る" : cat.sets.length > 1 ? "← テーマ一覧へ" : "← 分野選択へ"}
        </button>
      </div>

      <article class="lesson-card">
        <span class="lesson-phase">📖 INPUT（事前インプット解説） • ${cat.icon} ${escapeHtml(cat.name)}</span>
        <h1>${escapeHtml(lesson.headline)}</h1>
        <p class="lesson-summary">${escapeHtml(lesson.summary)}</p>

        ${
          set.diagram
            ? `
            <div class="diagram-card">
              <img src="${escapeHtml(set.diagram)}" alt="${escapeHtml(set.title)} の図解" />
              <div class="diagram-caption"><span>🖼️ 全体イメージ図解</span><span>問題中もいつでも確認できます</span></div>
            </div>
          `
            : ""
        }

        ${
          lesson.keyPoints && lesson.keyPoints.length > 0
            ? `
            <div class="keypoint-grid">
              ${lesson.keyPoints
                .map(
                  (kp) => `
                  <div class="keypoint-card">
                    <h3 class="keypoint-title">${escapeHtml(kp.title)}</h3>
                    ${kp.formula ? `<div class="formula-chip">${escapeHtml(kp.formula)}</div>` : ""}
                    <p class="keypoint-body">${escapeHtml(kp.body)}</p>
                  </div>
                `
                )
                .join("")}
            </div>
          `
            : ""
        }

        ${
          set.examPrompt
            ? `
            <div class="exam-box">
              <strong>📋 これから解く元の大問（全体ゴール）</strong>
              <p>${escapeHtml(set.examPrompt)}</p>
            </div>
          `
            : ""
        }

        ${
          lesson.roadmap && lesson.roadmap.length > 0
            ? `
            <div class="roadmap-box">
              <h3>🗺️ 大問を解く道筋（ステップの流れ）</h3>
              <ol class="roadmap-list">
                ${lesson.roadmap.map((step) => `<li>${escapeHtml(step)}</li>`).join("")}
              </ol>
            </div>
          `
            : ""
        }

        <div class="lesson-cta">
          <button class="btn btn-primary" type="button" id="start-output-btn">
            ${
              state.inQuizReviewingLesson
                ? "✅ 確認OK！問題の続きに戻る →"
                : `✅ インプット完了！アウトプット（全 ${set.questions.length} 問）へ進む →`
            }
          </button>
        </div>
      </article>
    `;

    document.getElementById("lesson-back").addEventListener("click", () => {
      if (state.inQuizReviewingLesson) {
        state.inQuizReviewingLesson = false;
        state.view = "quiz";
      } else {
        state.view = cat.sets.length > 1 ? "sets" : "categories";
      }
      render();
    });

    document.getElementById("start-output-btn").addEventListener("click", () => {
      if (state.inQuizReviewingLesson) {
        state.inQuizReviewingLesson = false;
        state.view = "quiz";
        render();
      } else {
        startSet(state.modeId, state.categoryId, state.setId);
      }
    });

    renderMath(appEl);
  }

  function renderQuiz() {
    const cat = getCurrentCategory();
    const set = getCurrentSet();
    const q = state.activeQuestions[state.currentIndex];
    const total = state.activeQuestions.length;
    const progressPct = Math.round(((state.currentIndex + (state.answered ? 1 : 0)) / total) * 100);
    const picked = state.answered ? state.shuffledChoices[state.selectedChoiceIdx] : null;
    const diagramSrc = q.diagram || set.diagram || null;
    const showNextBlank = !state.answered;
    const currentStepLabel = q.stepLabel || `Q${state.currentIndex + 1}`;

    appEl.classList.add("wide-quiz");

    appEl.innerHTML = `
      <div class="quiz-shell">
        <div class="quiz-header">
          <div class="quiz-header-row">
            <div class="set-actions">
              <button class="btn btn-ghost" type="button" id="quit-quiz">← ${cat.sets.length > 1 ? "テーマ一覧へ" : "分野選択へ"}</button>
              <button class="btn btn-ghost" type="button" id="review-lesson">📖 事前解説を見直す</button>
            </div>
            <div class="quiz-counters">
              ${state.streak >= 2 ? `<span class="streak-badge">🔥 ${state.streak}連続正解</span>` : ""}
              <span>問題 ${state.currentIndex + 1} / ${total}</span>
            </div>
          </div>
          <div class="quiz-title-small">${cat.icon} ${escapeHtml(set.title)}</div>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${progressPct}%"></div>
          </div>
        </div>

        ${
          set.examPrompt
            ? `
            <details class="exam-box">
              <summary>📋 元の大問（全体像）を確認する</summary>
              <p>${escapeHtml(set.examPrompt)}</p>
            </details>
          `
            : ""
        }

        <div class="quiz-workspace has-notebook">
          <aside class="quiz-side-panel">
            ${
              diagramSrc
                ? `
                <div class="diagram-card">
                  <img src="${escapeHtml(diagramSrc)}" alt="${escapeHtml(set.title)} の図解" />
                </div>
              `
                : ""
            }

            <section class="notebook-card" aria-label="解法ノート">
              <div class="notebook-head">
                <h3 class="notebook-title">📝 解法ノート（これまでの式・ポイント）</h3>
                <span class="notebook-count">${state.notebookEntries.length} / ${total} 行記入済み</span>
              </div>
              <div class="notebook-lines" id="notebook-lines">
                ${state.notebookEntries
                  .map((entry, idx) => {
                    const isNewest = state.answered && idx === state.notebookEntries.length - 1;
                    return `
                      <div class="notebook-line ${isNewest ? "is-new" : ""}">
                        <span class="notebook-step-tag">${entry.wasCorrect ? "✅" : "📌"} ${escapeHtml(entry.tag)}</span>
                        <span class="notebook-formula">${escapeHtml(entry.formula)}</span>
                      </div>
                    `;
                  })
                  .join("")}
                ${
                  showNextBlank
                    ? `
                    <div class="notebook-line is-blank">
                      <span class="notebook-step-tag">✏️ ${escapeHtml(currentStepLabel)}</span>
                      <span class="notebook-formula">[ 回答すると、ここに新しい式・答えが書き込まれます ]</span>
                    </div>
                  `
                    : ""
                }
              </div>
            </section>
          </aside>

          <section class="question-card">
            ${q.stepLabel ? `<span class="step-pill">${escapeHtml(q.stepLabel)}</span>` : ""}
            <h2 class="question-text">${escapeHtml(q.question)}</h2>

            <div class="choices">
              ${state.shuffledChoices
                .map((choice, idx) => {
                  let cls = "choice-btn";
                  if (state.answered) {
                    if (choice.isCorrect) cls += " is-correct";
                    else if (idx === state.selectedChoiceIdx) cls += " is-wrong";
                  }
                  return `
                    <button class="${cls}" type="button" data-choice="${idx}" ${state.answered ? "disabled" : ""}>
                      <span class="choice-key">${CHOICE_LABELS[idx]}</span>
                      <span class="choice-text">${escapeHtml(choice.text)}</span>
                    </button>
                  `;
                })
                .join("")}
            </div>

            ${
              state.answered
                ? `
                <div class="feedback-box ${picked.isCorrect ? "correct" : "wrong"}">
                  <p class="feedback-title">${picked.isCorrect ? "⭕ 正解！解法ノートに追記しました" : "❌ おしい！正解を解法ノートに追記しました"}</p>
                  <p class="feedback-body">${escapeHtml(q.explanation)}</p>
                </div>
                <div class="next-row">
                  <button class="btn btn-primary" type="button" id="next-btn">
                    ${state.currentIndex + 1 < total ? "次の問題へ →" : "結果を見る →"}
                  </button>
                </div>
              `
                : ""
            }
          </section>
        </div>
      </div>
    `;

    document.getElementById("quit-quiz").addEventListener("click", () => {
      state.view = cat.sets.length > 1 ? "sets" : "categories";
      render();
    });

    document.getElementById("review-lesson").addEventListener("click", () => {
      openLesson(state.modeId, state.categoryId, state.setId, true);
    });

    appEl.querySelectorAll("[data-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        handleAnswer(Number(btn.getAttribute("data-choice")));
      });
    });

    const nextBtn = document.getElementById("next-btn");
    if (nextBtn) {
      nextBtn.addEventListener("click", handleNext);
    }

    renderMath(appEl);

    const linesEl = document.getElementById("notebook-lines");
    if (linesEl) {
      linesEl.scrollTop = linesEl.scrollHeight;
    }
  }

  function renderResult() {
    const cat = getCurrentCategory();
    const set = getCurrentSet();
    const total = state.activeQuestions.length;
    const pct = Math.round((state.score / total) * 100);
    const comment =
      pct === 100
        ? "パーフェクト！インプットがしっかり定着しています 🎉"
        : pct >= 70
        ? "ナイス！よく理解できています 👍"
        : "いい練習になりました！間違えたステップだけ復習すると一気に定着します 💪";

    appEl.innerHTML = `
      <section class="result-card">
        <span class="step-pill">${cat.icon} ${escapeHtml(set.title)}</span>
        <div class="result-score">${state.score} / ${total}</div>
        <p class="result-sub">正答率 ${pct}% — ${comment}</p>

        ${
          set.audioTip
            ? `<div class="tip-box"><strong>🎧 オーディオ・開発とのつながり：</strong><br>${escapeHtml(set.audioTip)}</div>`
            : ""
        }

        <div class="result-actions">
          ${
            state.missedQuestions.length > 0
              ? `<button class="btn btn-primary" type="button" id="retry-missed">間違えた ${state.missedQuestions.length} 問だけ復習する</button>`
              : ""
          }
          <button class="btn" type="button" id="retry-lesson">📖 解説からやり直す</button>
          <button class="btn" type="button" id="retry-all">もう一度解く</button>
          <button class="btn btn-ghost" type="button" id="back-to-cats">分野選択に戻る</button>
        </div>
      </section>
    `;

    const retryMissedBtn = document.getElementById("retry-missed");
    if (retryMissedBtn) {
      retryMissedBtn.addEventListener("click", () => {
        startSet(state.modeId, state.categoryId, state.setId, state.missedQuestions);
      });
    }

    document.getElementById("retry-lesson").addEventListener("click", () => {
      openLesson(state.modeId, state.categoryId, state.setId, false);
    });

    document.getElementById("retry-all").addEventListener("click", () => {
      startSet(state.modeId, state.categoryId, state.setId);
    });

    document.getElementById("back-to-cats").addEventListener("click", () => {
      state.view = cat.sets.length > 1 ? "sets" : "categories";
      render();
    });

    renderMath(appEl);
  }

  function render() {
    if (state.loading) {
      appEl.innerHTML = `<section class="result-card"><p>クイズデータを読み込み中...</p></section>`;
      return;
    }
    if (state.error) {
      appEl.innerHTML = `<section class="result-card"><h2>読み込みエラー</h2><p>${escapeHtml(state.error)}</p></section>`;
      return;
    }

    updateTopbarStats();
    if (state.view !== "quiz") {
      appEl.classList.remove("wide-quiz");
    }
    if (state.view === "home") renderHome();
    else if (state.view === "categories") renderCategories();
    else if (state.view === "sets") renderSets();
    else if (state.view === "lesson") renderLesson();
    else if (state.view === "quiz") renderQuiz();
    else if (state.view === "result") renderResult();
  }

  brandBtn.addEventListener("click", () => {
    state.inQuizReviewingLesson = false;
    state.view = "home";
    render();
  });

  document.addEventListener("keydown", (e) => {
    if (state.view === "lesson" && e.key === "Enter") {
      e.preventDefault();
      const btn = document.getElementById("start-output-btn");
      if (btn) btn.click();
      return;
    }
    if (state.view !== "quiz") return;
    if (!state.answered && ["1", "2", "3", "4"].includes(e.key)) {
      const idx = Number(e.key) - 1;
      if (idx < state.shuffledChoices.length) handleAnswer(idx);
    } else if (state.answered && e.key === "Enter") {
      e.preventDefault();
      handleNext();
    }
  });

  loadQuizCatalog();
})();
