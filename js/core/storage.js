/* ==========================================================================
   WIRD | وِرد — Resilient Versioned LocalStorage State Manager
   Preserves user data across updates and handles storage errors gracefully.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const STORAGE_KEY = 'wird_app_state';
  const SCHEMA_VERSION = 1;

  function createDefaultState() {
    const today = WIRD.Dates.getLocalDateKey();
    return {
      schemaVersion: SCHEMA_VERSION,
      theme: 'light',
      settings: {
        vibration: true,
        dailyTasbihGoal: 100,
        dailyAdhkarGoal: 10,
        reminders: {
          enabled: false,
          morningTime: '06:30',
          eveningTime: '17:30',
          sleepTime: '22:30',
          lastFired: {}
        }
      },
      tasbih: {
        activePhraseId: 'subhanallah',
        currentCount: 0,
        target: 33,
        totalAllTime: 0,
        customPhrases: [],
        undoStack: [],
        sessions: []
      },
      adhkarProgress: {
        // [dateKey]: { [dhikrId]: numberDone }
        [today]: {}
      },
      dailyLogs: {
        // [dateKey]: { tasbih: number, adhkarCompleted: number }
        [today]: { tasbih: 0, adhkarCompleted: 0 }
      },
      favorites: {
        adhkar: [],
        hadiths: [],
        ayahs: []
      }
    };
  }

  let memoryFallback = null;
  let storageWarningShown = false;

  function mergeDeep(base, incoming) {
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      return base;
    }
    const result = { ...base };
    for (const key of Object.keys(incoming)) {
      const bVal = base[key];
      const iVal = incoming[key];
      if (
        bVal &&
        typeof bVal === 'object' &&
        !Array.isArray(bVal) &&
        iVal &&
        typeof iVal === 'object' &&
        !Array.isArray(iVal)
      ) {
        result[key] = mergeDeep(bVal, iVal);
      } else if (iVal !== undefined) {
        result[key] = iVal;
      }
    }
    return result;
  }

  function loadState() {
    if (memoryFallback) return memoryFallback;
    const defaults = createDefaultState();
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        memoryFallback = defaults;
        saveState(defaults);
        return defaults;
      }
      const parsed = JSON.parse(raw);
      const migrated = mergeDeep(defaults, parsed);
      migrated.schemaVersion = SCHEMA_VERSION;
      memoryFallback = migrated;
      ensureTodayBucket(memoryFallback);
      return memoryFallback;
    } catch (err) {
      console.warn('[WIRD Storage] Failed reading localStorage, using safe defaults:', err);
      memoryFallback = defaults;
      return memoryFallback;
    }
  }

  function saveState(state) {
    memoryFallback = state;
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.warn('[WIRD Storage] Could not persist to localStorage:', err);
      if (!storageWarningShown && WIRD.Notify) {
        storageWarningShown = true;
        WIRD.Notify.toast('تعذر الحفظ الدائم في المتصفح (الذاكرة ممتلئة أو التصفح الخاص)', 'warning');
      }
      return false;
    }
  }

  function ensureTodayBucket(state) {
    const today = WIRD.Dates.getLocalDateKey();
    if (!state.adhkarProgress || typeof state.adhkarProgress !== 'object') {
      state.adhkarProgress = {};
    }
    if (!state.adhkarProgress[today]) {
      state.adhkarProgress[today] = {};
      // Keep only the most recent 30 days of granular dhikr progress to keep storage lean
      const keys = Object.keys(state.adhkarProgress).sort();
      while (keys.length > 30) {
        const oldest = keys.shift();
        delete state.adhkarProgress[oldest];
      }
    }
    if (!state.dailyLogs || typeof state.dailyLogs !== 'object') {
      state.dailyLogs = {};
    }
    if (!state.dailyLogs[today]) {
      state.dailyLogs[today] = { tasbih: 0, adhkarCompleted: 0 };
    }
    return today;
  }

  function getState() {
    const state = loadState();
    ensureTodayBucket(state);
    return state;
  }

  function updateState(mutator, opts = {}) {
    const state = getState();
    mutator(state);
    state.updatedAt = new Date().toISOString();
    saveState(state);
    if (!opts.skipSync && WIRD.CloudSync?.markDirty) {
      WIRD.CloudSync.markDirty('app');
    }
    return state;
  }

  function replaceFromCloud(incoming) {
    const defaults = createDefaultState();
    const migrated = incoming && typeof incoming === 'object' ? mergeDeep(defaults, incoming) : defaults;
    migrated.schemaVersion = SCHEMA_VERSION;
    if (incoming && typeof incoming.updatedAt === 'string') {
      migrated.updatedAt = incoming.updatedAt;
    }
    memoryFallback = migrated;
    ensureTodayBucket(memoryFallback);
    saveState(memoryFallback);
    return memoryFallback;
  }

  function getAllTasbihPhrases() {
    const state = getState();
    return [...(WIRD.TASBIH_PRESETS || []), ...(state.tasbih.customPhrases || [])];
  }

  function getPhraseById(id) {
    const all = getAllTasbihPhrases();
    return all.find((p) => p.id === id) || all[0];
  }

  function incrementTasbih() {
    let targetReachedNow = false;
    const state = updateState((s) => {
      const today = ensureTodayBucket(s);
      s.tasbih.undoStack = Array.isArray(s.tasbih.undoStack) ? s.tasbih.undoStack : [];
      s.tasbih.undoStack.push(s.tasbih.currentCount);
      if (s.tasbih.undoStack.length > 50) s.tasbih.undoStack.shift();

      s.tasbih.currentCount += 1;
      s.tasbih.totalAllTime += 1;
      s.dailyLogs[today].tasbih += 1;

      if (s.tasbih.target > 0 && s.tasbih.currentCount === s.tasbih.target) {
        targetReachedNow = true;
      }
    });
    if (targetReachedNow && WIRD.Hearts?.checkDailyWird) {
      WIRD.Hearts.checkDailyWird();
    }
    return { state, targetReachedNow };
  }

  function undoTasbih() {
    const state = updateState((s) => {
      const today = ensureTodayBucket(s);
      if (!s.tasbih.undoStack || s.tasbih.undoStack.length === 0) {
        if (s.tasbih.currentCount > 0) {
          s.tasbih.currentCount -= 1;
          if (s.tasbih.totalAllTime > 0) s.tasbih.totalAllTime -= 1;
          if (s.dailyLogs[today].tasbih > 0) s.dailyLogs[today].tasbih -= 1;
        }
        return;
      }
      const prevCount = s.tasbih.undoStack.pop();
      const diff = s.tasbih.currentCount - prevCount;
      s.tasbih.currentCount = prevCount;
      if (diff > 0) {
        s.tasbih.totalAllTime = Math.max(0, s.tasbih.totalAllTime - diff);
        s.dailyLogs[today].tasbih = Math.max(0, s.dailyLogs[today].tasbih - diff);
      }
    });
    return state;
  }

  function resetCurrentTasbih() {
    return updateState((s) => {
      s.tasbih.currentCount = 0;
      s.tasbih.undoStack = [];
    });
  }

  function startNewTasbihSession() {
    return updateState((s) => {
      if (s.tasbih.currentCount > 0) {
        const phrase = getPhraseById(s.tasbih.activePhraseId);
        s.tasbih.sessions = Array.isArray(s.tasbih.sessions) ? s.tasbih.sessions : [];
        s.tasbih.sessions.unshift({
          id: 'sess_' + Date.now(),
          phraseId: s.tasbih.activePhraseId,
          phraseText: phrase ? phrase.text : 'تسبيح',
          count: s.tasbih.currentCount,
          target: s.tasbih.target,
          dateKey: WIRD.Dates.getLocalDateKey(),
          timestamp: new Date().toISOString()
        });
        if (s.tasbih.sessions.length > 40) {
          s.tasbih.sessions = s.tasbih.sessions.slice(0, 40);
        }
      }
      s.tasbih.currentCount = 0;
      s.tasbih.undoStack = [];
    });
  }

  function setTasbihPhrase(phraseId) {
    return updateState((s) => {
      if (s.tasbih.activePhraseId !== phraseId) {
        if (s.tasbih.currentCount > 0) {
          const prevPhrase = getPhraseById(s.tasbih.activePhraseId);
          s.tasbih.sessions = Array.isArray(s.tasbih.sessions) ? s.tasbih.sessions : [];
          s.tasbih.sessions.unshift({
            id: 'sess_' + Date.now(),
            phraseId: s.tasbih.activePhraseId,
            phraseText: prevPhrase ? prevPhrase.text : 'تسبيح',
            count: s.tasbih.currentCount,
            target: s.tasbih.target,
            dateKey: WIRD.Dates.getLocalDateKey(),
            timestamp: new Date().toISOString()
          });
          if (s.tasbih.sessions.length > 40) s.tasbih.sessions = s.tasbih.sessions.slice(0, 40);
        }
        s.tasbih.activePhraseId = phraseId;
        s.tasbih.currentCount = 0;
        s.tasbih.undoStack = [];
      }
    });
  }

  function setTasbihTarget(target) {
    const clean = Math.max(1, Math.min(100000, parseInt(target, 10) || 33));
    return updateState((s) => {
      s.tasbih.target = clean;
    });
  }

  function addCustomTasbihPhrase(text, defaultTarget = 33) {
    const cleanText = String(text || '').trim();
    if (!cleanText) return null;
    const newItem = {
      id: 'custom_' + Date.now(),
      text: cleanText,
      defaultTarget: Math.max(1, parseInt(defaultTarget, 10) || 33),
      virtue: 'تسبيحة مضافة من قبل المستخدم — «أَحَبُّ الْأَعْمَالِ إِلَى اللَّهِ أَدْوَمُهَا وَإِنْ قَلَّ».',
      source: 'ذكر مخصص',
      isCustom: true
    };
    updateState((s) => {
      s.tasbih.customPhrases = Array.isArray(s.tasbih.customPhrases) ? s.tasbih.customPhrases : [];
      s.tasbih.customPhrases.push(newItem);
      s.tasbih.activePhraseId = newItem.id;
      s.tasbih.currentCount = 0;
      s.tasbih.target = newItem.defaultTarget;
      s.tasbih.undoStack = [];
    });
    return newItem;
  }

  function deleteCustomTasbihPhrase(phraseId) {
    return updateState((s) => {
      s.tasbih.customPhrases = (s.tasbih.customPhrases || []).filter((p) => p.id !== phraseId);
      if (s.tasbih.activePhraseId === phraseId) {
        s.tasbih.activePhraseId = 'subhanallah';
        s.tasbih.currentCount = 0;
      }
    });
  }

  function getDhikrDoneCount(dhikrId) {
    const state = getState();
    const today = WIRD.Dates.getLocalDateKey();
    return Number(state.adhkarProgress?.[today]?.[dhikrId] || 0);
  }

  function incrementDhikr(dhikrId, maxCount) {
    let justCompleted = false;
    const state = updateState((s) => {
      const today = ensureTodayBucket(s);
      const current = Number(s.adhkarProgress[today][dhikrId] || 0);
      if (current < maxCount) {
        const next = current + 1;
        s.adhkarProgress[today][dhikrId] = next;
        if (next === maxCount) {
          justCompleted = true;
          s.dailyLogs[today].adhkarCompleted = countTodayCompletedAdhkar(s, today);
        }
      }
    });
    if (justCompleted && WIRD.Hearts?.awardDhikr) {
      WIRD.Hearts.awardDhikr(dhikrId);
    }
    return { state, justCompleted };
  }

  function resetCategoryAdhkar(categoryId) {
    return updateState((s) => {
      const today = ensureTodayBucket(s);
      const items = (WIRD.ADHKAR_ITEMS || []).filter((d) => d.category === categoryId);
      for (const item of items) {
        delete s.adhkarProgress[today][item.id];
      }
      s.dailyLogs[today].adhkarCompleted = countTodayCompletedAdhkar(s, today);
    });
  }

  function countTodayCompletedAdhkar(state, todayKey) {
    const progress = state.adhkarProgress?.[todayKey] || {};
    let completed = 0;
    for (const item of WIRD.ADHKAR_ITEMS || []) {
      if ((progress[item.id] || 0) >= item.count) {
        completed += 1;
      }
    }
    return completed;
  }

  function isFavorite(type, id) {
    const state = getState();
    const list = state.favorites?.[type] || [];
    return list.includes(id);
  }

  function toggleFavorite(type, id) {
    let added = false;
    const state = updateState((s) => {
      if (!s.favorites[type]) s.favorites[type] = [];
      const idx = s.favorites[type].indexOf(id);
      if (idx === -1) {
        s.favorites[type].push(id);
        added = true;
      } else {
        s.favorites[type].splice(idx, 1);
        added = false;
      }
    });
    return { state, added };
  }

  function resetAllStats() {
    return updateState((s) => {
      const today = WIRD.Dates.getLocalDateKey();
      s.tasbih.currentCount = 0;
      s.tasbih.totalAllTime = 0;
      s.tasbih.undoStack = [];
      s.tasbih.sessions = [];
      s.adhkarProgress = { [today]: {} };
      s.dailyLogs = { [today]: { tasbih: 0, adhkarCompleted: 0 } };
    });
  }

  WIRD.Store = {
    getState,
    updateState,
    replaceFromCloud,
    createDefaultState,
    getAllTasbihPhrases,
    getPhraseById,
    incrementTasbih,
    undoTasbih,
    resetCurrentTasbih,
    startNewTasbihSession,
    setTasbihPhrase,
    setTasbihTarget,
    addCustomTasbihPhrase,
    deleteCustomTasbihPhrase,
    getDhikrDoneCount,
    incrementDhikr,
    resetCategoryAdhkar,
    countTodayCompletedAdhkar,
    isFavorite,
    toggleFavorite,
    resetAllStats
  };
})(window);
