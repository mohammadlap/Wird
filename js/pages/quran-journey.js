/* ==========================================================================
   WIRD | وِرد — «رحلتي مع القرآن» Journey, Levels, Goals, Badges & Khatmah
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  const nowInit = new Date();
  let calendarYear = nowInit.getFullYear();
  let calendarMonth = nowInit.getMonth(); // 0..11

  const MONTH_NAMES = [
    'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'
  ];

  function buildWeeklyQuranChartSVG(dailyLogs) {
    const todayKey = WIRD.Dates.getLocalDateKey();
    const days = WIRD.Dates.getLastNDaysKeys(7).map((k) => ({
      key: k,
      label: k === todayKey ? 'اليوم' : WIRD.Dates.formatArabicShortDate(k).split(' ')[0],
      pages: Number(dailyLogs?.[k]?.pages || 0)
    }));

    const width = 620;
    const height = 190;
    const padTop = 26;
    const padBottom = 38;
    const padX = 20;
    const chartH = height - padTop - padBottom;
    const maxVal = Math.max(4, ...days.map((d) => d.pages));
    const slotW = (width - padX * 2) / days.length;
    const barW = Math.min(40, slotW * 0.56);

    const bars = days
      .map((d, idx) => {
        const barH = Math.max(5, Math.round((d.pages / maxVal) * chartH));
        const x = padX + idx * slotW + (slotW - barW) / 2;
        const y = padTop + (chartH - barH);
        const cx = x + barW / 2;
        return `
          <g>
            <rect x="${x.toFixed(1)}" y="${padTop}" width="${barW.toFixed(1)}" height="${chartH}" rx="9" fill="var(--bg-surface-muted)" />
            <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH}" rx="9" fill="url(#quranBarGrad)" />
            <text x="${cx.toFixed(1)}" y="${(y - 7).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--text-primary)">${WIRD.Arabic.formatNumber(d.pages)}</text>
            <text x="${cx.toFixed(1)}" y="${height - 12}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--text-muted)">${WIRD.Arabic.escapeHtml(d.label)}</text>
          </g>
        `;
      })
      .join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" style="width:100%;min-width:440px;height:auto;" role="img" aria-label="رسم بياني لصفحات القراءة الأسبوعية">
        <defs>
          <linearGradient id="quranBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#B65D7A" />
            <stop offset="100%" stop-color="#493B4D" />
          </linearGradient>
        </defs>
        ${bars}
      </svg>
    `;
  }

  function buildMonthlyCalendarHTML(dailyLogs) {
    const firstDay = new Date(calendarYear, calendarMonth, 1);
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const startOffset = firstDay.getDay(); // 0 = Sunday
    const todayKey = WIRD.Dates.getLocalDateKey();

    const weekdays = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
    let cells = weekdays.map((w) => `<div class="calendar-weekday">${w}</div>`).join('');

    for (let i = 0; i < startOffset; i++) {
      cells += '<div class="calendar-cell is-empty"></div>';
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const mStr = String(calendarMonth + 1).padStart(2, '0');
      const dStr = String(day).padStart(2, '0');
      const key = `${calendarYear}-${mStr}-${dStr}`;
      const pages = Number(dailyLogs?.[key]?.pages || 0);
      const isToday = key === todayKey;

      cells += `
        <div class="calendar-cell ${pages > 0 ? 'has-reading' : ''} ${isToday ? 'is-today' : ''}" title="${pages > 0 ? `${pages} صفحة مقروءة` : 'لم تُسجّل قراءة'}">
          <span>${day}</span>
          ${pages > 0 ? `<span class="calendar-cell-pages">${pages}صـ</span>` : ''}
        </div>
      `;
    }

    return `
      <div class="calendar-header-row">
        <button type="button" class="btn btn-secondary btn-sm" id="cal-prev-month">السابق</button>
        <strong style="font-size:0.96rem;">${MONTH_NAMES[calendarMonth]} ${calendarYear}</strong>
        <button type="button" class="btn btn-secondary btn-sm" id="cal-next-month">التالي</button>
      </div>
      <div class="calendar-grid">${cells}</div>
    `;
  }

  function render() {
    const root = document.getElementById('page-quran-journey');
    if (!root) return;

    const qState = WIRD.QuranStore.getState();
    const summary = WIRD.QuranMotivation.getSummary(qState);
    const lastPosSurah = WIRD.QURAN_SURAHS?.[Number(qState.lastPosition?.surah || 1) - 1];
    const presetGoals = [
      { pages: 1, label: 'صفحة واحدة' },
      { pages: 4, label: '4 صفحات' },
      { pages: 5, label: '5 صفحات' },
      { pages: 10, label: '10 صفحات' },
      { pages: 20, label: 'جزء يومياً (20)' }
    ];
    const isCustomGoal = !presetGoals.some((g) => g.pages === summary.goalPages);

    const historyLogs = Object.keys(qState.dailyReadingLogs || {})
      .filter((k) => Number(qState.dailyReadingLogs[k]?.pages || 0) > 0)
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 12);

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('book')} <span>رحلتي مع القرآن</span></h1>
          <p class="section-subtitle">لوحة متابعة تلاوتك اليومية ومستوياتك والختمات والشارات</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="journey-open-mushaf">
          <span>تابع القراءة</span>
        </button>
      </section>

      <!-- Level & Encouragement Hero -->
      <section class="journey-hero-card">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
          <div>
            <span class="level-badge-pill">${summary.currentLevel.icon} المستوى الحالي: ${WIRD.Arabic.escapeHtml(summary.currentLevel.title)}</span>
            <p style="margin:10px 0 0;font-size:0.94rem;opacity:0.95;">${WIRD.Arabic.escapeHtml(summary.encouragementMessage)}</p>
          </div>
          <div style="text-align:center;min-width:92px;">
            <div style="font-size:1.7rem;font-weight:800;line-height:1.1;">${summary.khatmahPct}%</div>
            <div style="font-size:0.78rem;opacity:0.86;">الختمة الحالية</div>
          </div>
        </div>
        <div style="margin-top:14px;">
          <div style="display:flex;justify-content:space-between;font-size:0.8rem;opacity:0.9;margin-bottom:6px;">
            <span>${summary.nextLevel ? `المستوى التالي: ${summary.nextLevel.icon} ${summary.nextLevel.title}` : 'أعلى مستوى تنظيمي'}</span>
            <span>${WIRD.Arabic.escapeHtml(summary.remainingToNextText)}</span>
          </div>
          <div class="progress-track" style="background:rgba(255,253,251,0.2);">
            <div class="progress-fill" style="width:${summary.nextLevelProgressPct}%;background:#FFFDFB;"></div>
          </div>
        </div>
      </section>

      <!-- Main Metrics KPIs -->
      <section class="stats-kpi-grid">
        <div class="kpi-card">
          <span class="kpi-icon">${WIRD.UI.icon('book')}</span>
          <span class="kpi-value">${WIRD.Arabic.formatNumber(summary.totalPagesRead)}</span>
          <span class="kpi-label">إجمالي الصفحات المقروءة</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-icon">${WIRD.UI.icon('spark')}</span>
          <span class="kpi-value">${WIRD.Arabic.formatNumber(summary.totalAyahsRead)}</span>
          <span class="kpi-label">إجمالي الآيات المقروءة</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-icon">${WIRD.UI.icon('award')}</span>
          <span class="kpi-value">${WIRD.Arabic.formatNumber(summary.completedJuzCount)} / 30</span>
          <span class="kpi-label">الأجزاء المكتملة</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-icon">${WIRD.UI.icon('star')}</span>
          <span class="kpi-value">${WIRD.Arabic.formatNumber(summary.completedKhatmahs)}</span>
          <span class="kpi-label">الختمات المكتملة</span>
        </div>
      </section>

      <!-- Active Khatmah + Last Position -->
      <section class="card" style="margin-bottom:16px;">
        <div class="section-header" style="margin-bottom:10px;">
          <div>
            <h2 class="section-title" style="font-size:1.02rem;">الختمة الحالية (#${WIRD.Arabic.formatNumber(qState.currentKhatmah.number)})</h2>
            <p class="section-subtitle">
              بدأت في: ${WIRD.Arabic.escapeHtml(WIRD.Dates.formatArabicShortDate(qState.currentKhatmah.startedAt))} • آخر موضع: ${WIRD.Arabic.escapeHtml(lastPosSurah?.name || 'سورة الفاتحة')} (صفحة ${WIRD.Arabic.formatNumber(qState.lastPosition?.page || 1)})
            </p>
          </div>
          <span class="pill pill-berry">${WIRD.Arabic.formatNumber(summary.currentKhatmahPages)} / 604 صفحة</span>
        </div>
        <div class="progress-track" style="margin-bottom:12px;">
          <div class="progress-fill ${summary.khatmahPct >= 100 ? 'is-complete' : ''}" style="width:${summary.khatmahPct}%"></div>
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;">
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button type="button" class="btn btn-primary btn-sm" id="khatmah-resume-btn">تابع القراءة من صفحة ${WIRD.Arabic.formatNumber(qState.lastPosition?.page || 1)}</button>
            ${summary.currentKhatmahPages >= 604 ? `
              <button type="button" class="btn btn-primary btn-sm" style="background:var(--color-success);" id="khatmah-complete-btn">إتمام الختمة وتسجيلها</button>
            ` : ''}
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="khatmah-new-btn">بدء ختمة جديدة</button>
        </div>

        ${(qState.khatmahHistory || []).length > 0 ? `
          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border-subtle);">
            <strong style="font-size:0.86rem;">سجل الختمات السابقة:</strong>
            <div class="tasbih-session-list" style="margin-top:8px;">
              ${qState.khatmahHistory.map((kh) => `
                <div class="session-row">
                  <div>
                    <strong>الختمة #${WIRD.Arabic.formatNumber(kh.number)}</strong>
                    <div style="font-size:0.75rem;color:var(--text-muted);">البداية: ${WIRD.Arabic.escapeHtml(WIRD.Dates.formatArabicShortDate(kh.startedAt))} ${kh.completedAt ? `• أُتمّت: ${WIRD.Arabic.escapeHtml(WIRD.Dates.formatArabicShortDate(kh.completedAt))}` : '• محفوظة في الأرشيف'}</div>
                  </div>
                  <span class="pill ${kh.completedAt ? 'pill-success' : 'pill-plum'}">${WIRD.Arabic.formatNumber(kh.pagesCount)} صفحة</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </section>

      <!-- Daily Goal Configuration & Progress -->
      <section class="card" style="margin-bottom:16px;">
        <div class="section-header" style="margin-bottom:10px;">
          <div>
            <h2 class="section-title" style="font-size:1.02rem;">الهدف اليومي للقراءة</h2>
            <p class="section-subtitle">
              أنجزت اليوم ${WIRD.Arabic.formatNumber(summary.periods.todayPages)} من أصل ${WIRD.Arabic.formatNumber(summary.goalPages)} صفحات • المتبقي: ${WIRD.Arabic.formatNumber(Math.max(0, summary.goalPages - summary.periods.todayPages))}
            </p>
          </div>
          <span class="pill ${summary.dailyGoalPct >= 100 ? 'pill-success' : 'pill-berry'}">${summary.dailyGoalPct}%</span>
        </div>
        ${summary.dailyGoalPct >= 100 ? `
          <div class="celebration-callout" style="margin-bottom:12px;">
            <span style="font-size:1.3rem;">🎉</span>
            <span style="font-weight:700;font-size:0.88rem;">ما شاء الله! حققت هدفك اليومي في تلاوة كتاب الله.</span>
          </div>
        ` : ''}
        <div class="progress-track" style="margin-bottom:14px;">
          <div class="progress-fill ${summary.dailyGoalPct >= 100 ? 'is-complete' : ''}" style="width:${summary.dailyGoalPct}%"></div>
        </div>
        <div class="tasbih-presets-bar" style="justify-content:flex-start;">
          ${presetGoals.map((g) => `
            <button type="button" class="preset-pill ${summary.goalPages === g.pages ? 'active' : ''}" data-q-goal="${g.pages}">
              ${g.label}
            </button>
          `).join('')}
          <button type="button" class="preset-pill ${isCustomGoal ? 'active' : ''}" id="q-goal-custom-btn">هدف مخصص${isCustomGoal ? ` (${summary.goalPages})` : ''}</button>
        </div>
      </section>

      <!-- Period Breakdown & Streaks -->
      <section class="tasbih-summary-grid" style="margin-bottom:16px;">
        <div class="tasbih-stat-tile">
          <div>
            <span class="mini-stat-val">${WIRD.Arabic.formatNumber(summary.streaks.currentStreak)} يوم</span>
            <span class="mini-stat-lbl">أيام القراءة المتتالية (الأعلى: ${WIRD.Arabic.formatNumber(summary.streaks.bestStreak)})</span>
          </div>
          <span class="kpi-icon">${WIRD.UI.icon('sun')}</span>
        </div>
        <div class="tasbih-stat-tile">
          <div>
            <span class="mini-stat-val">${WIRD.Arabic.formatNumber(summary.periods.weekPages)} صفحة</span>
            <span class="mini-stat-lbl">قراءة الأسبوع (${WIRD.Arabic.formatNumber(summary.periods.weekAyahs)} آية)</span>
          </div>
          <span class="kpi-icon">${WIRD.UI.icon('chart')}</span>
        </div>
        <div class="tasbih-stat-tile">
          <div>
            <span class="mini-stat-val">${WIRD.Arabic.formatNumber(summary.periods.monthPages)} صفحة</span>
            <span class="mini-stat-lbl">قراءة الشهر (${WIRD.Arabic.formatNumber(summary.periods.monthAyahs)} آية)</span>
          </div>
          <span class="kpi-icon">${WIRD.UI.icon('moon')}</span>
        </div>
      </section>

      <!-- Weekly Chart -->
      <section class="card chart-card">
        <h2 class="section-title" style="font-size:1rem;margin-bottom:6px;">الصفحات المقروءة خلال آخر 7 أيام</h2>
        <div class="chart-svg-wrap">${buildWeeklyQuranChartSVG(qState.dailyReadingLogs)}</div>
      </section>

      <!-- Monthly Calendar & Reminder -->
      <div class="home-grid-two" style="margin-bottom:16px;">
        <section class="card">
          <h2 class="section-title" style="font-size:1rem;margin-bottom:12px;">التقويم الشهري للقراءة</h2>
          ${buildMonthlyCalendarHTML(qState.dailyReadingLogs)}
        </section>

        <section class="card">
          <h2 class="section-title" style="font-size:1rem;margin-bottom:8px;">التذكير اليومي وسجل القراءات</h2>
          <p style="margin:0 0 12px;font-size:0.82rem;color:var(--text-muted);">
            لا يُحذف تقدمك أو ينقص عند غياب أي يوم؛ نذكّرك بلطف للمداومة على وردك.
          </p>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--bg-surface-muted);margin-bottom:10px;">
            <span style="font-size:0.88rem;font-weight:700;">تفعيل تذكير القرآن اليومي</span>
            <label class="switch">
              <input type="checkbox" id="q-rem-toggle" ${qState.reminders?.enabled ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </label>
          </div>
          <div style="display:flex;gap:8px;align-items:center;margin-bottom:14px;">
            <input type="time" id="q-rem-time" class="input-field" value="${WIRD.Arabic.escapeHtml(qState.reminders?.time || '20:00')}" style="flex:1;" />
            <button type="button" class="btn btn-primary btn-sm" id="q-rem-save">حفظ الوقت</button>
          </div>

          <strong style="font-size:0.86rem;">أحدث أيام القراءة:</strong>
          ${historyLogs.length > 0 ? `
            <div class="tasbih-session-list" style="margin-top:8px;">
              ${historyLogs.slice(0, 5).map((k) => {
                const log = qState.dailyReadingLogs[k];
                return `
                  <div class="session-row">
                    <span>${WIRD.Arabic.escapeHtml(WIRD.Dates.formatArabicShortDate(k))}</span>
                    <span class="pill pill-berry">${WIRD.Arabic.formatNumber(log.pages)} صفحة • ${WIRD.Arabic.formatNumber(log.ayahs)} آية</span>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <p style="margin:8px 0 0;font-size:0.82rem;color:var(--text-muted);">لم يتم تأكيد قراءة صفحات بعد. افتح المصحف واضغط «إتمام القراءة» بعد إنهاء كل صفحة.</p>
          `}
        </section>
      </div>

      <!-- 6 Progressive Levels -->
      <section class="card" style="margin-bottom:16px;">
        <div class="section-header" style="margin-bottom:10px;">
          <div>
            <h2 class="section-title" style="font-size:1rem;">المستويات القرآنية</h2>
            <p class="section-subtitle">وسيلة تنظيمية محفّزة للمداومة على القراءة، وليست مقياساً للإيمان أو المنزلة الدينية</p>
          </div>
        </div>
        <div class="levels-grid">
          ${WIRD.QuranMotivation.QURAN_LEVELS.map((lvl) => {
            const isCurrent = lvl.id === summary.currentLevel.id;
            const isUnlocked = lvl.order <= summary.currentLevel.order;
            return `
              <div class="level-card ${isUnlocked ? 'is-unlocked' : ''} ${isCurrent ? 'is-current' : ''}">
                <span class="level-emoji-box">${lvl.icon}</span>
                <div>
                  <div style="font-weight:700;font-size:0.94rem;">${WIRD.Arabic.escapeHtml(lvl.title)}</div>
                  <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">${WIRD.Arabic.escapeHtml(lvl.criterionText)}</div>
                  <div style="font-size:0.73rem;font-weight:700;margin-top:4px;color:${isCurrent ? 'var(--color-berry)' : isUnlocked ? 'var(--color-success)' : 'var(--text-muted)'};">
                    ${isCurrent ? 'مستواك الحالي' : isUnlocked ? 'تم فتحه' : 'مقفل'}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- 10 Achievement Badges -->
      <section class="card">
        <div class="section-header" style="margin-bottom:12px;">
          <div>
            <h2 class="section-title" style="font-size:1rem;">شارات وإنجازات القرآن (${summary.badges.filter((b) => b.unlocked).length} / ${summary.badges.length})</h2>
            <p class="section-subtitle">تُفتح الشارات تلقائياً عند تأكيد قراءة الصفحات وإتمام الأجزاء والختمات</p>
          </div>
        </div>
        <div class="achievements-grid">
          ${summary.badges.map((b) => `
            <div class="badge-card ${b.unlocked ? 'unlocked' : ''}">
              <span class="badge-emblem"><span class="quran-badge-emoji">${b.icon}</span></span>
              <div>
                <div style="font-weight:700;font-size:0.9rem;">${WIRD.Arabic.escapeHtml(b.title)}</div>
                <div style="font-size:0.77rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(b.condition)}</div>
                <div style="font-size:0.72rem;font-weight:700;margin-top:3px;color:${b.unlocked ? 'var(--color-success)' : 'var(--text-muted)'};">
                  ${b.unlocked ? `مفتوحة ${b.unlockedAt ? `(${b.unlockedAt})` : ''}` : 'مقفلة'}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    root.querySelector('#journey-open-mushaf')?.addEventListener('click', () => {
      WIRD.Router.navigate('quran', { page: qState.lastPosition?.page || 1 });
    });

    root.querySelector('#khatmah-resume-btn')?.addEventListener('click', () => {
      WIRD.Router.navigate('quran', { page: qState.lastPosition?.page || 1 });
    });

    root.querySelector('#khatmah-complete-btn')?.addEventListener('click', () => {
      const res = WIRD.QuranStore.completeCurrentKhatmah();
      if (res.success) {
        WIRD.Notify.toast('تقبّل الله منك! تم تسجيل الختمة في سجلك وبدء ختمة جديدة', 'celebrate', 4000);
        render();
      }
    });

    root.querySelector('#khatmah-new-btn')?.addEventListener('click', () => {
      WIRD.UI.confirmModal({
        title: 'بدء ختمة جديدة',
        message: 'سيتم حفظ تقدم الختمة الحالية في سجل الختمات السابقة دون فقدان إجمالي الصفحات أو الشارات، ثم تبدأ ختمة جديدة من البداية. هل تريد المتابعة؟',
        confirmLabel: 'بدء ختمة جديدة',
        onConfirm: () => {
          WIRD.QuranStore.startNewKhatmah();
          WIRD.Notify.toast('تم بدء ختمة جديدة مع حفظ سجلاتك السابقة', 'success');
          render();
        }
      });
    });

    root.querySelectorAll('[data-q-goal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = Number(btn.getAttribute('data-q-goal'));
        WIRD.QuranStore.setDailyGoal(val);
        WIRD.Notify.toast(`تم ضبط الهدف اليومي على ${WIRD.Arabic.formatNumber(val)} صفحات`, 'success');
        render();
      });
    });

    root.querySelector('#q-goal-custom-btn')?.addEventListener('click', () => {
      WIRD.UI.openModal({
        title: 'تحديد هدف قراءة يومي مخصص',
        bodyHtml: `
          <div class="input-group">
            <label class="input-label" for="custom-q-goal-inp">عدد الصفحات يومياً (1 - 604)</label>
            <input type="number" id="custom-q-goal-inp" class="input-field" min="1" max="604" value="${summary.goalPages}" />
          </div>
        `,
        actionsHtml: `
          <button type="button" class="btn btn-secondary" id="q-goal-cancel">إلغاء</button>
          <button type="button" class="btn btn-primary" id="q-goal-save">حفظ الهدف</button>
        `,
        onMount: () => {
          document.getElementById('q-goal-cancel')?.addEventListener('click', WIRD.UI.closeModal);
          document.getElementById('q-goal-save')?.addEventListener('click', () => {
            const val = parseInt(document.getElementById('custom-q-goal-inp')?.value, 10);
            if (!val || val < 1) {
              WIRD.Notify.toast('أدخل رقماً صحيحاً أكبر من صفر');
              return;
            }
            WIRD.QuranStore.setDailyGoal(val);
            WIRD.UI.closeModal();
            WIRD.Notify.toast(`تم ضبط الهدف على ${WIRD.Arabic.formatNumber(val)} صفحة يومياً`, 'success');
            render();
          });
        }
      });
    });

    root.querySelector('#cal-prev-month')?.addEventListener('click', () => {
      calendarMonth -= 1;
      if (calendarMonth < 0) {
        calendarMonth = 11;
        calendarYear -= 1;
      }
      render();
    });

    root.querySelector('#cal-next-month')?.addEventListener('click', () => {
      calendarMonth += 1;
      if (calendarMonth > 11) {
        calendarMonth = 0;
        calendarYear += 1;
      }
      render();
    });

    const saveQuranReminder = async () => {
      const enabled = !!document.getElementById('q-rem-toggle')?.checked;
      const time = document.getElementById('q-rem-time')?.value || '20:00';
      let perm = 'granted';
      if (enabled) {
        perm = await WIRD.Reminders.requestNotificationPermission();
      }
      WIRD.QuranStore.updateState((s) => {
        s.reminders = s.reminders || {};
        s.reminders.enabled = enabled;
        s.reminders.time = time;
      });
      WIRD.Native?.scheduleSync?.();
      if (!enabled) {
        WIRD.Notify.toast('تم إيقاف تذكير القرآن', 'success');
      } else {
        WIRD.Reminders.notifyPermissionStatus(perm, 'تم تفعيل تذكير القرآن داخل التطبيق', 'تم تفعيل تذكير القرآن اليومي وإشعارات المتصفح');
      }
    };

    root.querySelector('#q-rem-toggle')?.addEventListener('change', saveQuranReminder);
    root.querySelector('#q-rem-save')?.addEventListener('click', saveQuranReminder);
  }

  WIRD.Pages.QuranJourney = { render };
})(window);
