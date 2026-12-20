/* ==========================================================================
   WIRD | وِرد — Hearts & Gentle Rewards (نظام القلوب والمكافآت المعنوية)
   A heart is earned for each completed prayer, each completed dhikr, and
   each completed daily wird. Awards are stored in an idempotent ledger
   inside tracker_state (key = date:type:id), so the same achievement can
   never be counted twice — locally, after a re-tap, or after a cloud
   merge between devices (the merge unions ledgers by key). Hearts are a
   private encouragement between the user and their Lord: no ranking, no
   competition, and un-checking an item never takes a heart away.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  // Spiritual milestones. 50 and 100 are the headline rewards the user
  // asked for; the ladder continues gently beyond them.
  const LEVELS = [
    { at: 0, name: 'بذرة النور', reward: 'بداية الطريق إلى الله بقلبٍ ذاكر' },
    { at: 10, name: 'خطوات المداومة', reward: 'لقب «خطوات المداومة» وشارة بداية الطريق' },
    { at: 25, name: 'قلبٌ ذاكر', reward: 'لقب «قلبٌ ذاكر» وشارة الذكر' },
    { at: 50, name: 'نور المداومة', reward: 'مكافأة الخمسين: لقب «نور المداومة» وشارة ذهبية ورسالة تشجيع خاصة' },
    { at: 100, name: 'قلبٌ مطمئن', reward: 'مكافأة المئة: لقب «قلبٌ مطمئن» وشارة الطمأنينة ورسالة تشجيع خاصة' },
    { at: 200, name: 'رفيق الأوراد', reward: 'لقب «رفيق الأوراد» وشارة الصحبة' },
    { at: 350, name: 'نورٌ على نور', reward: 'لقب «نورٌ على نور» وشارة النور' },
    { at: 500, name: 'قلبٌ عامر', reward: 'لقب «قلبٌ عامر» وشارة العمران' }
  ];

  const FIVE_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

  function ledgerOf(tracker) {
    if (!tracker.hearts || typeof tracker.hearts !== 'object') tracker.hearts = { ledger: {} };
    if (!tracker.hearts.ledger || typeof tracker.hearts.ledger !== 'object') tracker.hearts.ledger = {};
    return tracker.hearts.ledger;
  }

  function keyFor(dateKey, type, id) {
    return `${dateKey}:${type}:${id}`;
  }

  function levelFor(total) {
    let current = LEVELS[0];
    let next = null;
    for (const level of LEVELS) {
      if (total >= level.at) current = level;
      else { next = level; break; }
    }
    const span = next ? next.at - current.at : 0;
    const into = total - current.at;
    return {
      current,
      next,
      intoLevel: into,
      levelSpan: span,
      remaining: next ? next.at - total : 0,
      pct: next && span > 0 ? Math.min(100, Math.round((into / span) * 100)) : 100
    };
  }

  /**
   * One-time gentle backfill: achievements already recorded before the
   * hearts system existed (prayers log + completed adhkar) earn their
   * hearts too, under the same idempotent keys, so nothing is lost and
   * nothing can double-count later.
   */
  function ensureSeeded() {
    if (!WIRD.PrayerStore?.getTrackerState) return;
    const tracker = WIRD.PrayerStore.getTrackerState();
    if (tracker.hearts?.seededAt) return;
    const app = WIRD.Store?.getState?.() || {};
    WIRD.PrayerStore.updateTrackerState((s) => {
      const ledger = ledgerOf(s);
      for (const [dateKey, day] of Object.entries(s.prayersLog || {})) {
        for (const key of FIVE_PRAYERS) {
          if (day && day[key]) {
            const k = keyFor(dateKey, 'prayer', key);
            if (!ledger[k]) ledger[k] = { type: 'prayer', dateKey, id: key, awardedAt: null, seeded: true };
          }
        }
      }
      const items = WIRD.ADHKAR_ITEMS || [];
      for (const [dateKey, progress] of Object.entries(app.adhkarProgress || {})) {
        for (const item of items) {
          if (Number(progress?.[item.id] || 0) >= item.count) {
            const k = keyFor(dateKey, 'dhikr', item.id);
            if (!ledger[k]) ledger[k] = { type: 'dhikr', dateKey, id: item.id, awardedAt: null, seeded: true };
          }
        }
      }
      s.hearts.seededAt = new Date().toISOString();
    }, { skipSync: true });
  }

  function getSummary() {
    ensureSeeded();
    const tracker = WIRD.PrayerStore?.getTrackerState?.() || {};
    const ledger = (tracker.hearts && tracker.hearts.ledger) || {};
    const entries = Object.values(ledger);
    const todayKey = WIRD.Dates.getLocalDateKey();
    const byType = { prayer: 0, dhikr: 0, daily: 0 };
    let today = 0;
    for (const e of entries) {
      if (byType[e.type] !== undefined) byType[e.type] += 1;
      if (e.dateKey === todayKey) today += 1;
    }
    const total = entries.length;
    return { total, today, byType, ...levelFor(total), levels: LEVELS };
  }

  function notifyAward(result, label) {
    if (!result.awarded || !WIRD.Notify?.toast) return;
    if (result.milestone) {
      WIRD.Notify.toast(
        `بارك الله فيك! بلغت ${result.total} قلبًا ونلت مكافأة «${result.milestone.name}» — ${result.milestone.reward}`,
        'celebrate',
        6500
      );
      WIRD.Notify.vibrate?.([30, 60, 30, 60, 60]);
    } else {
      WIRD.Notify.toast(`قلب جديد لك ${label} — مجموع قلوبك ${result.total}`, 'celebrate', 2600);
    }
  }

  /**
   * Award one heart. Returns { awarded, total, milestone } where
   * milestone is set only when this award crosses a level threshold.
   */
  function award(type, id, dateKey = WIRD.Dates.getLocalDateKey(), opts = {}) {
    if (!WIRD.PrayerStore?.updateTrackerState) return { awarded: false, total: 0, milestone: null };
    ensureSeeded();
    const before = getSummary().total;
    const k = keyFor(dateKey, type, id);
    let awarded = false;
    WIRD.PrayerStore.updateTrackerState((s) => {
      const ledger = ledgerOf(s);
      if (!ledger[k]) {
        ledger[k] = { type, dateKey, id, awardedAt: new Date().toISOString() };
        awarded = true;
      }
    });
    const total = getSummary().total;
    const milestone = awarded
      ? LEVELS.find((l) => l.at > 0 && before < l.at && total >= l.at) || null
      : null;
    const result = { awarded, total, milestone };
    if (!opts.silent) {
      const label = type === 'prayer' ? 'لصلاتك' : type === 'dhikr' ? 'لذكرك' : 'لوردك اليومي';
      notifyAward(result, label);
    }
    return result;
  }

  function awardPrayer(prayerKey, dateKey = WIRD.Dates.getLocalDateKey(), opts = {}) {
    if (!FIVE_PRAYERS.includes(prayerKey)) return { awarded: false, total: getSummary().total, milestone: null };
    return award('prayer', prayerKey, dateKey, opts);
  }

  function awardDhikr(dhikrId, dateKey = WIRD.Dates.getLocalDateKey(), opts = {}) {
    if (!dhikrId) return { awarded: false, total: getSummary().total, milestone: null };
    const result = award('dhikr', dhikrId, dateKey, opts);
    checkDailyWird(dateKey, opts);
    return result;
  }

  /**
   * The daily wird: all five prayers recorded, the daily adhkar goal
   * reached, and the daily tasbih goal reached. One extra heart per day.
   */
  function dailyWirdProgress(dateKey = WIRD.Dates.getLocalDateKey()) {
    const tracker = WIRD.PrayerStore?.getTrackerState?.() || {};
    const app = WIRD.Store?.getState?.() || {};
    const prayersDone = FIVE_PRAYERS.filter((k) => tracker.prayersLog?.[dateKey]?.[k]).length;
    const adhkarGoal = Math.max(1, Number(app.settings?.dailyAdhkarGoal || 10));
    const tasbihGoal = Math.max(1, Number(app.settings?.dailyTasbihGoal || 100));
    const log = app.dailyLogs?.[dateKey] || {};
    const adhkarDone = Number(log.adhkarCompleted || 0);
    const tasbihDone = Number(log.tasbih || 0);
    const parts = [
      { id: 'prayers', label: 'الصلوات الخمس', done: prayersDone, goal: 5, complete: prayersDone >= 5 },
      { id: 'adhkar', label: 'هدف الأذكار اليومي', done: adhkarDone, goal: adhkarGoal, complete: adhkarDone >= adhkarGoal },
      { id: 'tasbih', label: 'هدف التسبيح اليومي', done: tasbihDone, goal: tasbihGoal, complete: tasbihDone >= tasbihGoal }
    ];
    return { parts, complete: parts.every((p) => p.complete) };
  }

  function checkDailyWird(dateKey = WIRD.Dates.getLocalDateKey(), opts = {}) {
    if (!dailyWirdProgress(dateKey).complete) return { awarded: false, total: getSummary().total, milestone: null };
    return award('daily', 'wird', dateKey, opts);
  }

  function hasHeart(type, id, dateKey = WIRD.Dates.getLocalDateKey()) {
    const tracker = WIRD.PrayerStore?.getTrackerState?.() || {};
    return Boolean(tracker.hearts?.ledger?.[keyFor(dateKey, type, id)]);
  }

  /** Union two ledgers by key (cloud merge / backup import safety). */
  function mergeLedgers(a, b) {
    return { ...(a || {}), ...(b || {}) };
  }

  WIRD.Hearts = {
    LEVELS,
    ensureSeeded,
    getSummary,
    award,
    awardPrayer,
    awardDhikr,
    dailyWirdProgress,
    checkDailyWird,
    hasHeart,
    mergeLedgers,
    levelFor,
    keyFor
  };
})(window);
