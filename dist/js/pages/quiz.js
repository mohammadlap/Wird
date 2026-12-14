/* ==========================================================================
   WIRD | وِرد — Islamic Knowledge Quiz Page
   4 Categories, 3 Difficulty Levels, Instant Source Feedback & History Log
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let selectedCategory = 'all';
  let selectedDifficulty = 'all';
  let selectedCount = 5;

  let activeSession = null;
  // activeSession = { category, difficulty, questions: [], currentIndex: 0, answers: [], selectedOption: null, finished: false, result: null }

  const ARABIC_LETTERS = ['أ', 'ب', 'ج', 'د'];

  function getCategoryTitle(catId) {
    return (WIRD.QUIZ_CATEGORIES || []).find((c) => c.id === catId)?.title || catId;
  }

  function getDifficultyTitle(diffId) {
    return (WIRD.QUIZ_DIFFICULTIES || []).find((d) => d.id === diffId)?.title || diffId;
  }

  function startQuizRound() {
    const questions = WIRD.FeaturesStore.selectQuizQuestions({
      category: selectedCategory,
      difficulty: selectedDifficulty,
      count: selectedCount
    });
    if (!questions.length) {
      WIRD.Notify.toast('لا توجد أسئلة مطابقة لهذا التصنيف والمستوى حالياً', 'warning');
      return;
    }
    activeSession = {
      category: selectedCategory,
      difficulty: selectedDifficulty,
      questions,
      currentIndex: 0,
      answers: [],
      selectedOption: null,
      finished: false,
      result: null
    };
    render();
  }

  function renderLobby(root) {
    const fState = WIRD.FeaturesStore.getState();
    const quiz = fState.quiz || {};
    const stats = quiz.stats || { roundsPlayed: 0, totalAnswered: 0, totalCorrect: 0, bestPct: 0 };
    const accuracy = stats.totalAnswered ? Math.round((stats.totalCorrect / stats.totalAnswered) * 100) : 0;
    const history = quiz.history || [];
    const seenSet = new Set(quiz.seenIds || []);

    const matchingQuestions = (WIRD.QUIZ_QUESTIONS || []).filter((q) => {
      const catMatch = selectedCategory === 'all' || q.category === selectedCategory;
      const diffMatch = selectedDifficulty === 'all' || q.difficulty === selectedDifficulty;
      return catMatch && diffMatch;
    });
    const unseenCount = matchingQuestions.filter((q) => !seenSet.has(q.id)).length;

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('award')} <span>اختبر معلوماتك الإسلامية</span></h1>
          <p class="section-subtitle">أسئلة موثقة في القرآن والحديث والسيرة والعبادات مع الشرح والمصدر</p>
        </div>
      </section>

      <!-- Stats Summary -->
      <section class="card" style="margin-bottom:14px;">
        <div class="goal-stats-mini" style="margin-top:0;">
          <div class="mini-stat-box">
            <span class="mini-stat-val">${WIRD.Arabic.formatNumber(stats.roundsPlayed || 0)}</span>
            <span class="mini-stat-lbl">جولات مكتملة</span>
          </div>
          <div class="mini-stat-box">
            <span class="mini-stat-val">${WIRD.Arabic.formatNumber(stats.totalCorrect || 0)}</span>
            <span class="mini-stat-lbl">إجابات صحيحة</span>
          </div>
          <div class="mini-stat-box">
            <span class="mini-stat-val">${accuracy}%</span>
            <span class="mini-stat-lbl">نسبة الدقة</span>
          </div>
          <div class="mini-stat-box">
            <span class="mini-stat-val">${stats.bestPct || 0}%</span>
            <span class="mini-stat-lbl">أعلى نتيجة</span>
          </div>
        </div>
      </section>

      <!-- Configuration Card -->
      <section class="card" style="margin-bottom:14px;">
        <h2 class="section-title" style="font-size:1.05rem;margin-bottom:10px;">إعداد جولة جديدة</h2>

        <div class="input-group">
          <label class="input-label">التصنيف</label>
          <div class="tabs-scroll" style="margin-bottom:4px;">
            ${(WIRD.QUIZ_CATEGORIES || []).map((c) => `
              <button type="button" class="tab-chip ${selectedCategory === c.id ? 'active' : ''}" data-quiz-cat="${c.id}">
                ${WIRD.Arabic.escapeHtml(c.title)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="input-group">
          <label class="input-label">مستوى الصعوبة</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${(WIRD.QUIZ_DIFFICULTIES || []).map((d) => `
              <button type="button" class="btn ${selectedDifficulty === d.id ? 'btn-primary' : 'btn-secondary'} btn-sm" data-quiz-diff="${d.id}">
                ${WIRD.Arabic.escapeHtml(d.title)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="input-group">
          <label class="input-label">عدد الأسئلة في الجولة</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            ${[5, 10].map((cnt) => `
              <button type="button" class="btn ${selectedCount === cnt ? 'btn-plum' : 'btn-secondary'} btn-sm" data-quiz-count="${cnt}">
                ${WIRD.Arabic.formatNumber(cnt)} أسئلة
              </button>
            `).join('')}
            <span style="font-size:0.8rem;color:var(--text-muted);">
              المتاح: ${WIRD.Arabic.formatNumber(matchingQuestions.length)} (${WIRD.Arabic.formatNumber(unseenCount)} لم يُجب عنها بعد)
            </span>
          </div>
        </div>

        <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="quiz-start-btn" ${matchingQuestions.length === 0 ? 'disabled' : ''}>
            ▶ ابدأ الاختبار الآن
          </button>
        </div>
      </section>

      <!-- History Card -->
      <section class="card">
        <div class="section-header" style="margin-bottom:10px;">
          <div>
            <h2 class="section-title" style="font-size:1.02rem;">سجل النتائج السابقة</h2>
            <p class="section-subtitle">آخر الجولات المحفوظة محلياً على جهازك</p>
          </div>
          ${history.length ? `<button type="button" class="btn btn-danger btn-sm" id="quiz-clear-history-btn">مسح السجل</button>` : ''}
        </div>

        ${history.length === 0 ? `
          <div style="text-align:center;padding:18px;color:var(--text-muted);font-size:0.9rem;">
            لم تُسجّل نتائج سابقة بعد. ابدأ أول جولة لاختبار معلوماتك الشرعية!
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${history.slice(0, 10).map((item) => `
              <div class="quiz-history-row">
                <div>
                  <strong style="font-size:0.9rem;">${WIRD.Arabic.escapeHtml(getCategoryTitle(item.category))}</strong>
                  <span class="pill" style="margin-inline-start:6px;font-size:0.72rem;">${WIRD.Arabic.escapeHtml(getDifficultyTitle(item.difficulty))}</span>
                  <div style="font-size:0.76rem;color:var(--text-muted);margin-top:2px;">
                    ${WIRD.Arabic.escapeHtml(item.dateKey)} • صحيح: ${WIRD.Arabic.formatNumber(item.correct)} | خطأ: ${WIRD.Arabic.formatNumber(item.wrong)}
                  </div>
                </div>
                <span class="pill ${item.pct >= 70 ? 'pill-success' : 'pill-berry'}">${item.pct}% (${WIRD.Arabic.formatNumber(item.correct)}/${WIRD.Arabic.formatNumber(item.total)})</span>
              </div>
            `).join('')}
          </div>
        `}
      </section>
    `;

    root.querySelectorAll('[data-quiz-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCategory = btn.getAttribute('data-quiz-cat');
        render();
      });
    });

    root.querySelectorAll('[data-quiz-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedDifficulty = btn.getAttribute('data-quiz-diff');
        render();
      });
    });

    root.querySelectorAll('[data-quiz-count]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedCount = Number(btn.getAttribute('data-quiz-count')) || 5;
        render();
      });
    });

    root.querySelector('#quiz-start-btn')?.addEventListener('click', startQuizRound);

    root.querySelector('#quiz-clear-history-btn')?.addEventListener('click', () => {
      WIRD.UI.confirmModal({
        title: 'مسح سجل الاختبارات',
        message: 'هل تريد حذف سجل نتائجك السابقة وإعادة ضبط دورة الأسئلة؟',
        confirmLabel: 'نعم، مسح السجل',
        danger: true,
        onConfirm: () => {
          WIRD.FeaturesStore.clearQuizHistory();
          WIRD.Notify.toast('تم مسح سجل الاختبارات');
          render();
        }
      });
    });
  }

  function renderPlaying(root) {
    const q = activeSession.questions[activeSession.currentIndex];
    const total = activeSession.questions.length;
    const stepNum = activeSession.currentIndex + 1;
    const answeredCount = activeSession.answers.length;
    const correctSoFar = activeSession.answers.filter((a) => a.isCorrect).length;
    const wrongSoFar = answeredCount - correctSoFar;
    const hasAnsweredCurrent = activeSession.selectedOption !== null;
    const progressPct = Math.round(((hasAnsweredCurrent ? stepNum : stepNum - 1) / total) * 100);

    root.innerHTML = `
      <section class="section-header" style="margin-bottom:10px;">
        <div>
          <span class="pill pill-plum">${WIRD.Arabic.escapeHtml(getCategoryTitle(q.category))} • ${WIRD.Arabic.escapeHtml(getDifficultyTitle(q.difficulty))}</span>
          <h1 class="section-title" style="margin-top:8px;">السؤال ${WIRD.Arabic.formatNumber(stepNum)} من ${WIRD.Arabic.formatNumber(total)}</h1>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <span class="pill pill-success">✓ ${WIRD.Arabic.formatNumber(correctSoFar)}</span>
          <span class="pill" style="color:#c53030;">✗ ${WIRD.Arabic.formatNumber(wrongSoFar)}</span>
          <button type="button" class="btn btn-secondary btn-sm" id="quiz-abort-btn">خروج</button>
        </div>
      </section>

      <div class="progress-track" style="margin-bottom:16px;">
        <div class="progress-fill ${progressPct >= 100 ? 'is-complete' : ''}" style="width:${progressPct}%"></div>
      </div>

      <section class="card">
        <h2 style="margin:0 0 8px;font-size:1.15rem;line-height:1.75;color:var(--text-primary);">
          ${WIRD.Arabic.escapeHtml(q.question)}
        </h2>

        <div class="quiz-options-list">
          ${q.options.map((opt, idx) => {
            let cls = 'quiz-option-btn';
            if (hasAnsweredCurrent) {
              if (idx === q.correctIndex) cls += ' is-correct';
              else if (idx === activeSession.selectedOption) cls += ' is-wrong';
            }
            return `
              <button type="button" class="${cls}" data-quiz-opt="${idx}" ${hasAnsweredCurrent ? 'disabled' : ''}>
                <span class="quiz-option-letter">${ARABIC_LETTERS[idx] || idx + 1}</span>
                <span>${WIRD.Arabic.escapeHtml(opt)}</span>
              </button>
            `;
          }).join('')}
        </div>

        ${hasAnsweredCurrent ? `
          <div class="quiz-explanation-box">
            <div style="font-weight:800;margin-bottom:4px;color:${activeSession.selectedOption === q.correctIndex ? '#2f855a' : '#c53030'};">
              ${activeSession.selectedOption === q.correctIndex ? '✓ إجابة صحيحة — أحسنت!' : `✗ الإجابة الصحيحة هي: ${WIRD.Arabic.escapeHtml(q.options[q.correctIndex])}`}
            </div>
            <p style="margin:0 0 6px;font-size:0.9rem;line-height:1.75;color:var(--text-secondary);">
              ${WIRD.Arabic.escapeHtml(q.explanation)}
            </p>
            <div style="font-size:0.78rem;font-weight:700;color:var(--color-berry);">
              المصدر الموثق: ${WIRD.Arabic.escapeHtml(q.source)}
            </div>
          </div>
          <div style="margin-top:16px;display:flex;justify-content:flex-end;">
            <button type="button" class="btn btn-primary" id="quiz-next-btn">
              ${stepNum >= total ? 'عرض النتيجة النهائية' : 'السؤال التالي ←'}
            </button>
          </div>
        ` : ''}
      </section>
    `;

    root.querySelector('#quiz-abort-btn')?.addEventListener('click', () => {
      activeSession = null;
      render();
    });

    root.querySelectorAll('[data-quiz-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (activeSession.selectedOption !== null) return;
        const chosenIdx = Number(btn.getAttribute('data-quiz-opt'));
        const isCorrect = chosenIdx === q.correctIndex;
        activeSession.selectedOption = chosenIdx;
        activeSession.answers.push({
          question: q,
          chosenIdx,
          isCorrect
        });
        WIRD.Notify.vibrate(isCorrect ? 18 : [25, 30]);
        render();
      });
    });

    root.querySelector('#quiz-next-btn')?.addEventListener('click', () => {
      if (activeSession.currentIndex + 1 < activeSession.questions.length) {
        activeSession.currentIndex += 1;
        activeSession.selectedOption = null;
        render();
      } else {
        const totalQ = activeSession.questions.length;
        const correct = activeSession.answers.filter((a) => a.isCorrect).length;
        const wrong = totalQ - correct;
        const pct = Math.round((correct / totalQ) * 100);
        WIRD.FeaturesStore.recordQuizRound({
          category: activeSession.category,
          difficulty: activeSession.difficulty,
          total: totalQ,
          correct,
          wrong,
          questionIds: activeSession.questions.map((x) => x.id)
        });
        activeSession.finished = true;
        activeSession.result = { total: totalQ, correct, wrong, pct };
        render();
      }
    });
  }

  function renderResult(root) {
    const r = activeSession.result;
    const praise = r.pct >= 80
      ? 'ما شاء الله! حصيلة علمية مباركة — زادك الله علماً وفهماً.'
      : r.pct >= 50
        ? 'نتيجة طيبة! استمر في التعلم والمراجعة لتثبيت العلم.'
        : 'بداية طيبة لطلب العلم؛ راجع الإجابات ومصادرها وعاود المحاولة.';

    root.innerHTML = `
      <section class="card" style="text-align:center;margin-bottom:14px;">
        <span class="pill ${r.pct >= 70 ? 'pill-success' : 'pill-berry'}">نتيجة الجولة</span>
        <div style="font-size:2.6rem;font-weight:800;color:var(--color-berry);margin:10px 0 4px;">${r.pct}%</div>
        <h1 style="margin:0 0 8px;font-size:1.25rem;">أتممت ${WIRD.Arabic.formatNumber(r.total)} أسئلة في ${WIRD.Arabic.escapeHtml(getCategoryTitle(activeSession.category))}</h1>
        <p style="margin:0 auto 16px;max-width:480px;color:var(--text-secondary);font-size:0.92rem;">${praise}</p>

        <div class="goal-stats-mini" style="margin-bottom:18px;">
          <div class="mini-stat-box">
            <span class="mini-stat-val" style="color:#2f855a;">${WIRD.Arabic.formatNumber(r.correct)}</span>
            <span class="mini-stat-lbl">إجابات صحيحة</span>
          </div>
          <div class="mini-stat-box">
            <span class="mini-stat-val" style="color:#c53030;">${WIRD.Arabic.formatNumber(r.wrong)}</span>
            <span class="mini-stat-lbl">إجابات خاطئة</span>
          </div>
          <div class="mini-stat-box">
            <span class="mini-stat-val">${WIRD.Arabic.escapeHtml(getDifficultyTitle(activeSession.difficulty))}</span>
            <span class="mini-stat-lbl">المستوى</span>
          </div>
        </div>

        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="quiz-replay-btn">جولة جديدة دون تكرار</button>
          <button type="button" class="btn btn-secondary" id="quiz-back-lobby-btn">تغيير التصنيف والسجل</button>
        </div>
      </section>

      <section class="card">
        <h2 class="section-title" style="font-size:1.02rem;margin-bottom:12px;">مراجعة الإجابات والمصادر</h2>
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${activeSession.answers.map((ans, idx) => `
            <div class="quiz-history-row" style="align-items:flex-start;flex-direction:column;">
              <div style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:8px;">
                <strong style="font-size:0.92rem;">${idx + 1}. ${WIRD.Arabic.escapeHtml(ans.question.question)}</strong>
                <span class="pill ${ans.isCorrect ? 'pill-success' : ''}" style="${ans.isCorrect ? '' : 'color:#c53030;'}">
                  ${ans.isCorrect ? 'صحيحة' : 'خاطئة'}
                </span>
              </div>
              <div style="font-size:0.84rem;color:var(--text-secondary);">
                الإجابة الصحيحة: <strong>${WIRD.Arabic.escapeHtml(ans.question.options[ans.question.correctIndex])}</strong> — ${WIRD.Arabic.escapeHtml(ans.question.explanation)}
              </div>
              <div style="font-size:0.76rem;color:var(--color-berry);font-weight:700;">المصدر: ${WIRD.Arabic.escapeHtml(ans.question.source)}</div>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    root.querySelector('#quiz-replay-btn')?.addEventListener('click', startQuizRound);
    root.querySelector('#quiz-back-lobby-btn')?.addEventListener('click', () => {
      activeSession = null;
      render();
    });
  }

  function render() {
    const root = document.getElementById('page-quiz');
    if (!root) return;

    if (!activeSession) {
      renderLobby(root);
    } else if (activeSession.finished) {
      renderResult(root);
    } else {
      renderPlaying(root);
    }
  }

  WIRD.Pages.Quiz = { render };
})(window);
