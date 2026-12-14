/* ==========================================================================
   WIRD | وِرد — Statistics, Charts & Achievements Page
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  function buildWeeklyChartSVG(daysData) {
    const width = 640;
    const height = 220;
    const padTop = 28;
    const padBottom = 42;
    const padX = 24;
    const chartH = height - padTop - padBottom;
    const maxVal = Math.max(10, ...daysData.map((d) => d.tasbih));
    const slotW = (width - padX * 2) / daysData.length;
    const barW = Math.min(42, slotW * 0.56);

    const bars = daysData
      .map((d, idx) => {
        const barH = Math.max(6, Math.round((d.tasbih / maxVal) * chartH));
        const x = padX + idx * slotW + (slotW - barW) / 2;
        const y = padTop + (chartH - barH);
        const cx = x + barW / 2;
        const labelShort = d.label.split(' ')[0];
        return `
          <g>
            <rect x="${x.toFixed(1)}" y="${padTop}" width="${barW.toFixed(1)}" height="${chartH}" rx="10" fill="var(--bg-surface-muted)" />
            <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH}" rx="10" fill="url(#statsBarGrad)" />
            <text x="${cx.toFixed(1)}" y="${(y - 7).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--text-primary)">${WIRD.Arabic.formatNumber(d.tasbih)}</text>
            <text x="${cx.toFixed(1)}" y="${height - 14}" text-anchor="middle" font-size="12" font-weight="600" fill="var(--text-muted)">${WIRD.Arabic.escapeHtml(labelShort)}</text>
          </g>
        `;
      })
      .join('');

    return `
      <svg viewBox="0 0 ${width} ${height}" style="width:100%;min-width:460px;height:auto;" role="img" aria-label="رسم بياني للتسبيحات خلال آخر سبعة أيام">
        <defs>
          <linearGradient id="statsBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#B65D7A" />
            <stop offset="100%" stop-color="#493B4D" />
          </linearGradient>
        </defs>
        ${bars}
      </svg>
    `;
  }

  function render() {
    const root = document.getElementById('page-stats');
    if (!root) return;

    const state = WIRD.Store.getState();
    const todayKey = WIRD.Dates.getLocalDateKey();
    const todayLog = state.dailyLogs[todayKey] || { tasbih: 0, adhkarCompleted: 0 };

    const tasbihGoal = Math.max(1, Number(state.settings.dailyTasbihGoal || 100));
    const adhkarGoal = Math.max(1, Number(state.settings.dailyAdhkarGoal || 10));

    const tasbihPct = Math.min(100, Math.round((todayLog.tasbih / tasbihGoal) * 100));
    const adhkarPct = Math.min(100, Math.round((todayLog.adhkarCompleted / adhkarGoal) * 100));
    const combinedPct = Math.round((tasbihPct + adhkarPct) / 2);

    const last7Keys = WIRD.Dates.getLastNDaysKeys(7);
    const weeklyData = last7Keys.map((k) => ({
      dateKey: k,
      label: k === todayKey ? 'اليوم' : WIRD.Dates.formatArabicShortDate(k),
      tasbih: Number(state.dailyLogs?.[k]?.tasbih || 0),
      adhkarCompleted: Number(state.dailyLogs?.[k]?.adhkarCompleted || 0)
    }));

    const historyRows = Object.keys(state.dailyLogs || {})
      .sort((a, b) => b.localeCompare(a))
      .slice(0, 14)
      .map((k) => ({
        dateKey: k,
        label: k === todayKey ? 'اليوم' : WIRD.Dates.formatArabicShortDate(k),
        tasbih: Number(state.dailyLogs[k]?.tasbih || 0),
        adhkarCompleted: Number(state.dailyLogs[k]?.adhkarCompleted || 0)
      }));

    const totalAllTime = Number(state.tasbih.totalAllTime || 0);
    const totalAdhkarHistory = Object.values(state.dailyLogs || {}).reduce(
      (acc, d) => acc + Number(d?.adhkarCompleted || 0),
      0
    );
    const qSummary = WIRD.QuranStore && WIRD.QuranMotivation ? WIRD.QuranMotivation.getSummary() : null;

    const achievements = [
      {
        title: 'بداية مباركة',
        desc: 'إتمام أول تسبيحة في وِرد',
        unlocked: totalAllTime >= 1
      },
      {
        title: 'مسبّح مثابر',
        desc: 'الوصول إلى 100 تسبيحة إجمالية',
        unlocked: totalAllTime >= 100
      },
      {
        title: 'ذاكر لله كثيراً',
        desc: 'الوصول إلى 1,000 تسبيحة إجمالية',
        unlocked: totalAllTime >= 1000
      },
      {
        title: 'تحقيق الهدف اليومي',
        desc: 'إكمال 100% من هدف التسبيح اليومي',
        unlocked: tasbihPct >= 100
      },
      {
        title: 'حصن المسلم',
        desc: 'إتمام 5 أذكار في يوم واحد',
        unlocked: todayLog.adhkarCompleted >= 5
      },
      {
        title: 'مداومة على الذكر',
        desc: 'إتمام 20 ذكراً عبر الأيام',
        unlocked: totalAdhkarHistory >= 20
      }
    ];

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('chart')} <span>الإحصائيات والإنجازات</span></h1>
          <p class="section-subtitle">متابعة دقيقة لذكرك وتسبيحك وإنجازك اليومي</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="stats-edit-goals">تعديل الأهداف</button>
      </section>

      <!-- KPI Cards -->
      <section class="stats-kpi-grid">
        <div class="kpi-card">
          <span class="kpi-icon">${WIRD.UI.icon('tasbihBeads')}</span>
          <span class="kpi-value">${WIRD.Arabic.formatNumber(totalAllTime)}</span>
          <span class="kpi-label">إجمالي التسبيحات</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-icon">${WIRD.UI.icon('sun')}</span>
          <span class="kpi-value">${WIRD.Arabic.formatNumber(todayLog.tasbih)}</span>
          <span class="kpi-label">تسبيحات اليوم</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-icon">${WIRD.UI.icon('check')}</span>
          <span class="kpi-value">${WIRD.Arabic.formatNumber(todayLog.adhkarCompleted)}</span>
          <span class="kpi-label">أذكار اليوم المكتملة</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-icon">${WIRD.UI.icon('target')}</span>
          <span class="kpi-value">${combinedPct}%</span>
          <span class="kpi-label">نسبة الإنجاز اليومي</span>
        </div>
      </section>

      <!-- Daily Goals Breakdown -->
      <section class="card" style="margin-bottom:16px;">
        <h2 class="section-title" style="font-size:1rem;margin-bottom:14px;">الأهداف اليومية</h2>
        <div style="display:flex;flex-direction:column;gap:14px;">
          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.86rem;font-weight:700;margin-bottom:6px;">
              <span>هدف التسبيح اليومي (${WIRD.Arabic.formatNumber(todayLog.tasbih)} / ${WIRD.Arabic.formatNumber(tasbihGoal)})</span>
              <span>${tasbihPct}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill ${tasbihPct >= 100 ? 'is-complete' : ''}" style="width:${tasbihPct}%"></div>
            </div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.86rem;font-weight:700;margin-bottom:6px;">
              <span>هدف الأذكار اليومي (${WIRD.Arabic.formatNumber(todayLog.adhkarCompleted)} / ${WIRD.Arabic.formatNumber(adhkarGoal)})</span>
              <span>${adhkarPct}%</span>
            </div>
            <div class="progress-track">
              <div class="progress-fill ${adhkarPct >= 100 ? 'is-complete' : ''}" style="width:${adhkarPct}%"></div>
            </div>
          </div>
        </div>
      </section>

      <!-- Weekly Chart -->
      <section class="card chart-card">
        <div class="section-header" style="margin-bottom:6px;">
          <div>
            <h2 class="section-title" style="font-size:1rem;">نشاط التسبيح خلال آخر 7 أيام</h2>
            <p class="section-subtitle">تمثيل بياني لتسبيحاتك اليومية</p>
          </div>
        </div>
        <div class="chart-svg-wrap">
          ${buildWeeklyChartSVG(weeklyData)}
        </div>
      </section>

      <!-- Quran Journey Summary Link Card -->
      ${qSummary ? `
        <section class="card" style="margin-bottom:16px;">
          <div class="section-header" style="margin-bottom:10px;">
            <div>
              <h2 class="section-title" style="font-size:1rem;">${WIRD.UI.icon('book')} <span>إحصائيات القرآن الكريم</span></h2>
              <p class="section-subtitle">${qSummary.currentLevel.icon} ${WIRD.Arabic.escapeHtml(qSummary.currentLevel.title)}</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="stats-open-journey">رحلتي مع القرآن</button>
          </div>
          <div class="tasbih-summary-grid">
            <div class="mini-stat-box">
              <span class="mini-stat-val">${WIRD.Arabic.formatNumber(qSummary.totalPagesRead)}</span>
              <span class="mini-stat-lbl">إجمالي الصفحات المقروءة</span>
            </div>
            <div class="mini-stat-box">
              <span class="mini-stat-val">${WIRD.Arabic.formatNumber(qSummary.completedJuzCount)} / 30</span>
              <span class="mini-stat-lbl">الأجزاء المكتملة</span>
            </div>
            <div class="mini-stat-box">
              <span class="mini-stat-val">${WIRD.Arabic.formatNumber(qSummary.completedKhatmahs)}</span>
              <span class="mini-stat-lbl">الختمات المكتملة</span>
            </div>
          </div>
        </section>
      ` : ''}

      <!-- Previous Days Log -->
      <section class="card" style="margin-bottom:16px;">
        <h2 class="section-title" style="font-size:1rem;margin-bottom:12px;">سجل الأيام السابقة</h2>
        <div class="tasbih-session-list">
          ${historyRows.map((row) => `
            <div class="session-row">
              <strong>${WIRD.Arabic.escapeHtml(row.label)}</strong>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <span class="pill pill-berry">${WIRD.Arabic.formatNumber(row.tasbih)} تسبيحة</span>
                <span class="pill pill-success">${WIRD.Arabic.formatNumber(row.adhkarCompleted)} أذكار</span>
              </div>
            </div>
          `).join('')}
        </div>
      </section>

      <!-- Achievements Badges -->
      <section class="card">
        <h2 class="section-title" style="font-size:1rem;margin-bottom:12px;">أوسمة الإنجاز</h2>
        <div class="achievements-grid">
          ${achievements.map((a) => `
            <div class="badge-card ${a.unlocked ? 'unlocked' : ''}">
              <span class="badge-emblem">${WIRD.UI.icon(a.unlocked ? 'award' : 'star')}</span>
              <div>
                <div style="font-weight:700;font-size:0.9rem;">${WIRD.Arabic.escapeHtml(a.title)}</div>
                <div style="font-size:0.78rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(a.desc)}</div>
                <div style="font-size:0.72rem;font-weight:700;color:${a.unlocked ? 'var(--color-success)' : 'var(--text-muted)'};margin-top:3px;">
                  ${a.unlocked ? 'مُحقق' : 'قيد التقدم'}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    root.querySelector('#stats-edit-goals')?.addEventListener('click', () => {
      WIRD.Router.navigate('settings');
    });
    root.querySelector('#stats-open-journey')?.addEventListener('click', () => {
      WIRD.Router.navigate('quran-journey');
    });
  }

  WIRD.Pages.Stats = { render };
})(window);
