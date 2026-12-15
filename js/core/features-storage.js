/* ==========================================================================
   WIRD | وِرد — Quiz History, Anti-Repetition & Friday Reminder Storage
   Persists quiz results, question rotation, and weekly Friday reminder settings
   and Sunnah deeds checklist safely in LocalStorage.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const FEATURES_KEY = 'wird_features_state';
  const SCHEMA_VERSION = 1;

  function createDefaultFeaturesState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      quiz: {
        seenIds: [],
        history: [],
        stats: {
          roundsPlayed: 0,
          totalAnswered: 0,
          totalCorrect: 0,
          bestPct: 0
        }
      },
      friday: {
        enabled: true,
        kahfTime: '09:00',
        salawatTime: '16:00',
        lastFired: {},
        deedsLog: {}
      }
    };
  }

  let memCache = null;

  function mergeDeep(base, incoming) {
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return base;
    const out = { ...base };
    for (const k of Object.keys(incoming)) {
      const b = base[k];
      const i = incoming[k];
      if (b && typeof b === 'object' && !Array.isArray(b) && i && typeof i === 'object' && !Array.isArray(i)) {
        out[k] = mergeDeep(b, i);
      } else if (i !== undefined) {
        out[k] = i;
      }
    }
    return out;
  }

  function getState() {
    if (memCache) return memCache;
    const def = createDefaultFeaturesState();
    try {
      const raw = global.localStorage.getItem(FEATURES_KEY);
      if (!raw) {
        memCache = def;
        saveState(def);
        return def;
      }
      const parsed = JSON.parse(raw);
      memCache = mergeDeep(def, parsed);
      memCache.schemaVersion = SCHEMA_VERSION;
      return memCache;
    } catch (_) {
      memCache = def;
      return def;
    }
  }

  function saveState(state) {
    memCache = state;
    try {
      global.localStorage.setItem(FEATURES_KEY, JSON.stringify(state));
      return true;
    } catch (_) {
      return false;
    }
  }

  function updateState(mutator, opts = {}) {
    const s = getState();
    mutator(s);
    s.updatedAt = new Date().toISOString();
    saveState(s);
    if (!opts.skipSync && WIRD.CloudSync?.markDirty) {
      WIRD.CloudSync.markDirty('features');
    }
    return s;
  }

  function replaceFromCloud(incoming) {
    const def = createDefaultFeaturesState();
    const next = incoming && typeof incoming === 'object' ? mergeDeep(def, incoming) : def;
    if (incoming && typeof incoming.updatedAt === 'string') {
      next.updatedAt = incoming.updatedAt;
    }
    memCache = next;
    saveState(next);
    return next;
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  // Pick diverse questions prioritizing unseen ones, falling back to oldest-seen
  // cleanly so questions never repeat immediately in back-to-back rounds.
  function selectQuizQuestions({ category = 'all', difficulty = 'all', count = 5 } = {}) {
    const bank = WIRD.QUIZ_QUESTIONS || [];
    const filtered = bank.filter((q) => {
      const catMatch = category === 'all' || q.category === category;
      const diffMatch = difficulty === 'all' || q.difficulty === difficulty;
      return catMatch && diffMatch;
    });
    if (!filtered.length) return [];

    const state = getState();
    const seen = Array.isArray(state.quiz?.seenIds) ? state.quiz.seenIds : [];
    const seenSet = new Set(seen);

    const unseenPool = shuffleArray(filtered.filter((q) => !seenSet.has(q.id)));
    const seenPool = filtered
      .filter((q) => seenSet.has(q.id))
      .sort((a, b) => seen.indexOf(a.id) - seen.indexOf(b.id));

    const limit = Math.min(Math.max(1, Number(count) || 5), filtered.length);
    const chosen = unseenPool.slice(0, limit);
    if (chosen.length < limit) {
      const needed = limit - chosen.length;
      chosen.push(...seenPool.slice(0, needed));
    }
    return chosen;
  }

  function recordQuizRound({ category = 'all', difficulty = 'all', total = 0, correct = 0, wrong = 0, questionIds = [] }) {
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const entry = {
      id: 'qr_' + Date.now(),
      dateKey: WIRD.Dates.getLocalDateKey(),
      timestamp: new Date().toISOString(),
      category,
      difficulty,
      total,
      correct,
      wrong,
      pct
    };

    return updateState((s) => {
      s.quiz.stats.roundsPlayed = Number(s.quiz.stats.roundsPlayed || 0) + 1;
      s.quiz.stats.totalAnswered = Number(s.quiz.stats.totalAnswered || 0) + total;
      s.quiz.stats.totalCorrect = Number(s.quiz.stats.totalCorrect || 0) + correct;
      s.quiz.stats.bestPct = Math.max(Number(s.quiz.stats.bestPct || 0), pct);

      s.quiz.history = Array.isArray(s.quiz.history) ? s.quiz.history : [];
      s.quiz.history.unshift(entry);
      if (s.quiz.history.length > 30) s.quiz.history = s.quiz.history.slice(0, 30);

      // Move newly answered IDs to the tail of seenIds so unseen / oldest cycle naturally
      const prevSeen = (s.quiz.seenIds || []).filter((id) => !questionIds.includes(id));
      s.quiz.seenIds = [...prevSeen, ...questionIds];
    });
  }

  function clearQuizHistory() {
    return updateState((s) => {
      s.quiz = {
        seenIds: [],
        history: [],
        stats: {
          roundsPlayed: 0,
          totalAnswered: 0,
          totalCorrect: 0,
          bestPct: 0
        }
      };
    });
  }

  // Returns YYYY-MM-DD of current Friday (if today is Friday) or the upcoming Friday of this week
  function getFridayWeekKey(now = new Date()) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const day = d.getDay(); // 0 Sun .. 5 Fri .. 6 Sat
    const daysUntilFriday = (5 - day + 7) % 7;
    d.setDate(d.getDate() + daysUntilFriday);
    return WIRD.Dates.getLocalDateKey(d);
  }

  function toggleFridayDeed(deedId, weekKey = getFridayWeekKey()) {
    let checked = false;
    updateState((s) => {
      s.friday.deedsLog = s.friday.deedsLog || {};
      const list = Array.isArray(s.friday.deedsLog[weekKey]) ? s.friday.deedsLog[weekKey] : [];
      const idx = list.indexOf(deedId);
      if (idx === -1) {
        list.push(deedId);
        checked = true;
      } else {
        list.splice(idx, 1);
        checked = false;
      }
      s.friday.deedsLog[weekKey] = list;
    });
    return checked;
  }

  function isFridayDeedDone(deedId, weekKey = getFridayWeekKey()) {
    const s = getState();
    return (s.friday?.deedsLog?.[weekKey] || []).includes(deedId);
  }

  function updateFridaySettings({ enabled, kahfTime, salawatTime }) {
    return updateState((s) => {
      if (typeof enabled === 'boolean') s.friday.enabled = enabled;
      if (kahfTime) s.friday.kahfTime = String(kahfTime);
      if (salawatTime) s.friday.salawatTime = String(salawatTime);
    });
  }

  WIRD.FeaturesStore = {
    getState,
    updateState,
    replaceFromCloud,
    createDefaultFeaturesState,
    selectQuizQuestions,
    recordQuizRound,
    clearQuizHistory,
    getFridayWeekKey,
    toggleFridayDeed,
    isFridayDeedDone,
    updateFridaySettings
  };
})(window);
