/* ==========================================================================
   WIRD | وِرد — Quranic Motivational Engine (Levels, Badges, Streaks & Juz Math)
   Levels are purely organizational milestones to encourage regular reading.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const QURAN_LEVELS = [
    {
      id: 'seed',
      order: 1,
      icon: '🌱',
      title: 'البداية المباركة',
      minPages: 0,
      requireKhatmah: 0,
      criterionText: 'بداية رحلتك مع كتاب الله',
      message: 'خطوة مباركة! اجعل لك ورداً ثابتاً كل يوم ولو صفحة واحدة.'
    },
    {
      id: 'companion',
      order: 2,
      icon: '🌿',
      title: 'رفيق القرآن',
      minPages: 20,
      requireKhatmah: 0,
      criterionText: 'إتمام 20 صفحة من القراءة المؤكدة',
      message: 'هنيئاً لك مداومتك! استمراريّتك تفتح لك أبواب الأنس بالقرآن.'
    },
    {
      id: 'anees',
      order: 3,
      icon: '🌸',
      title: 'أنيس القرآن',
      minPages: 100,
      requireKhatmah: 0,
      criterionText: 'إتمام 100 صفحة من القراءة المؤكدة',
      message: 'ما شاء الله! تجاوزت مائة صفحة في صحبتك المباركة للمصحف.'
    },
    {
      id: 'noor',
      order: 4,
      icon: '⭐',
      title: 'نور القرآن',
      minPages: 302,
      requireKhatmah: 0,
      criterionText: 'إتمام 302 صفحة (ما يعادل نصف المصحف)',
      message: 'إنجاز رائع! بلغت نصف المصحف همةً وثباتاً، واصل طريقك نحو الختمة.'
    },
    {
      id: 'himmah',
      order: 5,
      icon: '✨',
      title: 'همة عالية',
      minPages: 450,
      requireKhatmah: 0,
      criterionText: 'إتمام 450 صفحة من القراءة المؤكدة',
      message: 'همة عالية ومثابرة طيبة! لم يتبقَّ إلا القليل على إتمام المصحف.'
    },
    {
      id: 'khatmah',
      order: 6,
      icon: '🏆',
      title: 'إتمام الختمة',
      minPages: 604,
      requireKhatmah: 1,
      criterionText: 'إتمام 604 صفحات أو إتمام ختمة كاملة',
      message: 'تقبّل الله منك! أتممت قراءة القرآن الكريم، جعلها الله في ميزان حسناتك.'
    }
  ];

  const QURAN_BADGES = [
    {
      id: 'first_page',
      icon: '📖',
      title: 'أول صفحة',
      condition: 'تأكيد قراءة أول صفحة من القرآن الكريم',
      check: (ctx) => ctx.totalPagesRead >= 1
    },
    {
      id: 'pages_10',
      icon: '🌿',
      title: 'أول 10 صفحات',
      condition: 'إتمام قراءة 10 صفحات مؤكدة',
      check: (ctx) => ctx.totalPagesRead >= 10
    },
    {
      id: 'pages_100',
      icon: '🌸',
      title: 'أول 100 صفحة',
      condition: 'إتمام قراءة 100 صفحة مؤكدة',
      check: (ctx) => ctx.totalPagesRead >= 100
    },
    {
      id: 'juz_1',
      icon: '🧩',
      title: 'إتمام أول جزء',
      condition: 'إتمام جميع صفحات جزء واحد في الختمة',
      check: (ctx) => ctx.completedJuzCount >= 1 || ctx.completedKhatmahs >= 1
    },
    {
      id: 'juz_5',
      icon: '🌙',
      title: 'إتمام 5 أجزاء',
      condition: 'إتمام 5 أجزاء كاملة في الختمة',
      check: (ctx) => ctx.completedJuzCount >= 5 || ctx.completedKhatmahs >= 1
    },
    {
      id: 'juz_10',
      icon: '⭐',
      title: 'إتمام 10 أجزاء',
      condition: 'إتمام 10 أجزاء كاملة في الختمة',
      check: (ctx) => ctx.completedJuzCount >= 10 || ctx.completedKhatmahs >= 1
    },
    {
      id: 'half_quran',
      icon: '✨',
      title: 'إتمام نصف المصحف',
      condition: 'إتمام 302 صفحة (15 جزءاً) في ختمة واحدة',
      check: (ctx) => ctx.maxKhatmahPages >= 302 || ctx.completedKhatmahs >= 1
    },
    {
      id: 'full_quran',
      icon: '🏆',
      title: 'إتمام القرآن الكريم كاملاً',
      condition: 'إتمام 604 صفحات أو تسجيل ختمة كاملة',
      check: (ctx) => ctx.completedKhatmahs >= 1 || ctx.currentKhatmahPages >= 604
    },
    {
      id: 'streak_7',
      icon: '🔥',
      title: '7 أيام متتالية',
      condition: 'القراءة لمدة 7 أيام متتالية دون انقطاع',
      check: (ctx) => ctx.bestStreak >= 7
    },
    {
      id: 'days_30',
      icon: '💎',
      title: 'القراءة 30 يوماً',
      condition: 'تسجيل القراءة في 30 يوماً مختلفاً',
      check: (ctx) => ctx.totalActiveDays >= 30
    }
  ];

  let cachedJuzPages = null;

  function getJuzPageSets() {
    if (cachedJuzPages) return cachedJuzPages;
    const map = {};
    for (let j = 1; j <= 30; j++) map[j] = new Set();
    for (const ay of WIRD.QURAN_AYAHS || []) {
      const page = ay[3];
      const juz = ay[4];
      if (map[juz]) map[juz].add(page);
    }
    cachedJuzPages = {};
    for (let j = 1; j <= 30; j++) {
      cachedJuzPages[j] = Array.from(map[j]).sort((a, b) => a - b);
    }
    return cachedJuzPages;
  }

  function getJuzProgressList(readPagesSet) {
    const sets = getJuzPageSets();
    const list = [];
    for (let j = 1; j <= 30; j++) {
      const pages = sets[j];
      let done = 0;
      for (const p of pages) {
        if (readPagesSet.has(p)) done++;
      }
      const total = pages.length || 1;
      const pct = Math.round((done / total) * 100);
      list.push({
        juz: j,
        donePages: done,
        totalPages: total,
        pct,
        completed: done >= total
      });
    }
    return list;
  }

  function computeStreaks(dailyLogs) {
    const activeKeys = Object.keys(dailyLogs || {})
      .filter((k) => Number(dailyLogs[k]?.pages || 0) > 0)
      .sort();

    const totalActiveDays = activeKeys.length;
    if (totalActiveDays === 0) {
      return { currentStreak: 0, bestStreak: 0, totalActiveDays: 0 };
    }

    const activeSet = new Set(activeKeys);

    // Compute best streak across all active keys
    let bestStreak = 1;
    let running = 1;
    for (let i = 1; i < activeKeys.length; i++) {
      const prev = new Date(activeKeys[i - 1] + 'T00:00:00');
      const curr = new Date(activeKeys[i] + 'T00:00:00');
      const diffDays = Math.round((curr - prev) / 86400000);
      if (diffDays === 1) {
        running += 1;
        if (running > bestStreak) bestStreak = running;
      } else if (diffDays > 1) {
        running = 1;
      }
    }

    // Current streak: count backwards from today or yesterday (graceful: today hasn't ended yet!)
    const now = new Date();
    const todayKey = WIRD.Dates.getLocalDateKey(now);
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterdayKey = WIRD.Dates.getLocalDateKey(yesterday);

    let cursorDate = null;
    if (activeSet.has(todayKey)) {
      cursorDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    } else if (activeSet.has(yesterdayKey)) {
      cursorDate = yesterday;
    }

    let currentStreak = 0;
    if (cursorDate) {
      while (true) {
        const key = WIRD.Dates.getLocalDateKey(cursorDate);
        if (activeSet.has(key)) {
          currentStreak += 1;
          cursorDate = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), cursorDate.getDate() - 1);
        } else {
          break;
        }
      }
    }

    return { currentStreak, bestStreak, totalActiveDays };
  }

  function getPeriodTotals(dailyLogs) {
    const now = new Date();
    const todayKey = WIRD.Dates.getLocalDateKey(now);
    const todayPages = Number(dailyLogs?.[todayKey]?.pages || 0);
    const todayAyahs = Number(dailyLogs?.[todayKey]?.ayahs || 0);

    let weekPages = 0;
    let weekAyahs = 0;
    for (const k of WIRD.Dates.getLastNDaysKeys(7)) {
      weekPages += Number(dailyLogs?.[k]?.pages || 0);
      weekAyahs += Number(dailyLogs?.[k]?.ayahs || 0);
    }

    const monthPrefix = todayKey.slice(0, 7); // YYYY-MM
    let monthPages = 0;
    let monthAyahs = 0;
    for (const k of Object.keys(dailyLogs || {})) {
      if (k.startsWith(monthPrefix)) {
        monthPages += Number(dailyLogs[k]?.pages || 0);
        monthAyahs += Number(dailyLogs[k]?.ayahs || 0);
      }
    }

    return {
      todayPages,
      todayAyahs,
      weekPages,
      weekAyahs,
      monthPages,
      monthAyahs
    };
  }

  function getSummary(state = WIRD.QuranStore.getState()) {
    const readPagesArr = state.currentKhatmah?.readPages || [];
    const readPagesSet = new Set(readPagesArr);
    const juzList = getJuzProgressList(readPagesSet);
    const completedJuzCount = juzList.filter((j) => j.completed).length;

    const totalPagesRead = Number(state.stats?.totalPagesRead || 0);
    const totalAyahsRead = Number(state.stats?.totalAyahsRead || 0);
    const completedKhatmahs = Number(state.stats?.completedKhatmahs || 0);
    const currentKhatmahPages = readPagesArr.length;
    const maxKhatmahPages = Math.max(Number(state.stats?.maxKhatmahPages || 0), currentKhatmahPages);
    const khatmahPct = Math.min(100, Math.round((currentKhatmahPages / 604) * 100));

    const streaks = computeStreaks(state.dailyReadingLogs || {});
    const periods = getPeriodTotals(state.dailyReadingLogs || {});

    // Determine current level based on totalPagesRead & completedKhatmahs
    let currentLevel = QURAN_LEVELS[0];
    for (const lvl of QURAN_LEVELS) {
      const meetsPages = totalPagesRead >= lvl.minPages;
      const meetsKhatmah = lvl.requireKhatmah ? (completedKhatmahs >= lvl.requireKhatmah || currentKhatmahPages >= 604) : true;
      if (meetsPages && meetsKhatmah) {
        currentLevel = lvl;
      }
    }

    const nextIdx = QURAN_LEVELS.findIndex((l) => l.id === currentLevel.id) + 1;
    const nextLevel = nextIdx < QURAN_LEVELS.length ? QURAN_LEVELS[nextIdx] : null;
    let nextLevelProgressPct = 100;
    let remainingToNextText = 'بلغت أعلى مستوى تنظيمي! واصل حفظ وردك المبارك.';
    if (nextLevel) {
      const span = Math.max(1, nextLevel.minPages - currentLevel.minPages);
      const progressed = Math.max(0, totalPagesRead - currentLevel.minPages);
      nextLevelProgressPct = Math.min(99, Math.round((progressed / span) * 100));
      const remPages = Math.max(1, nextLevel.minPages - totalPagesRead);
      remainingToNextText =
        nextLevel.requireKhatmah && remPages === 0
          ? 'أتمم الختمة الحالية للوصول إلى المستوى التالي'
          : `متبقي ${WIRD.Arabic.formatNumber(remPages)} صفحة للوصول إلى «${nextLevel.title}»`;
    }

    const goalPages = Math.max(1, Number(state.dailyGoalPages || 4));
    const dailyGoalPct = Math.min(100, Math.round((periods.todayPages / goalPages) * 100));

    let encouragementMessage = 'ابدأ وردك اليومي اليوم بصفحة واحدة أو أكثر؛ قليل دائم خير من كثير منقطع.';
    if (periods.todayPages >= goalPages) {
      encouragementMessage = 'ما شاء الله! حققت هدفك القرآني اليوم، بارك الله في وقتك وزادك توفيقاً.';
    } else if (periods.todayPages > 0) {
      encouragementMessage = `أحسنت! قرأت ${WIRD.Arabic.formatNumber(periods.todayPages)} من أصل ${WIRD.Arabic.formatNumber(goalPages)} صفحات اليوم.`;
    } else if (streaks.currentStreak === 0 && totalPagesRead > 0) {
      encouragementMessage = 'أهلاً بعودتك لكتاب الله! تقدمك السابق محفوظ بالكامل، يمكنك المواصلة في أي وقت.';
    } else if (streaks.currentStreak >= 3) {
      encouragementMessage = `مبارك استمرارك لليوم ${WIRD.Arabic.formatNumber(streaks.currentStreak)} على التوالي!`;
    }

    const badgeCtx = {
      totalPagesRead,
      totalAyahsRead,
      completedJuzCount,
      completedKhatmahs,
      currentKhatmahPages,
      maxKhatmahPages,
      bestStreak: streaks.bestStreak,
      totalActiveDays: streaks.totalActiveDays
    };

    const badges = QURAN_BADGES.map((b) => {
      const unlocked = Boolean(state.unlockedBadges?.[b.id]) || b.check(badgeCtx);
      return {
        ...b,
        unlocked,
        unlockedAt: state.unlockedBadges?.[b.id] || null
      };
    });

    return {
      totalPagesRead,
      totalAyahsRead,
      completedKhatmahs,
      currentKhatmahPages,
      khatmahPct,
      completedJuzCount,
      juzList,
      streaks,
      periods,
      currentLevel,
      nextLevel,
      nextLevelProgressPct,
      remainingToNextText,
      goalPages,
      dailyGoalPct,
      encouragementMessage,
      badges
    };
  }

  function syncBadges(state) {
    const summary = getSummary(state);
    const newlyUnlocked = [];
    const todayKey = WIRD.Dates.getLocalDateKey();
    WIRD.QuranStore.updateState((s) => {
      s.unlockedBadges = s.unlockedBadges || {};
      for (const b of summary.badges) {
        if (b.unlocked && !s.unlockedBadges[b.id]) {
          s.unlockedBadges[b.id] = todayKey;
          newlyUnlocked.push(b);
        }
      }
    });
    return newlyUnlocked;
  }

  function getLevelOrder(levelId) {
    return QURAN_LEVELS.find((l) => l.id === levelId)?.order || 1;
  }

  WIRD.QuranMotivation = {
    QURAN_LEVELS,
    QURAN_BADGES,
    getJuzPageSets,
    getSummary,
    syncBadges,
    getLevelOrder
  };
})(window);
