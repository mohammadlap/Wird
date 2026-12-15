/* ==========================================================================
   WIRD | وِرد — Quran Progress, Bookmarks & Khatmah Storage (LocalStorage + IndexedDB)
   Strictly separates last reading position from confirmed read pages.
   Never double-counts pages or ayahs inside a Khatmah.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const QURAN_STORAGE_KEY = 'wird_quran_state';
  const QURAN_SCHEMA_VERSION = 1;
  const IDB_NAME = 'wird_quran_db';
  const IDB_STORE = 'state';

  function createDefaultQuranState() {
    const today = WIRD.Dates.getLocalDateKey();
    return {
      schemaVersion: QURAN_SCHEMA_VERSION,
      reader: {
        fontSize: 24,
        nightMode: false,
        reciterId: 'ar.alafasy'
      },
      listening: {
        surah: 1,
        reciterId: 'ar.alafasy',
        positionSec: 0,
        durationSec: 0,
        volume: 0.9,
        autoNext: true,
        repeatSurah: false,
        updatedAt: null
      },
      lastPosition: {
        page: 1,
        surah: 1,
        ayahInSurah: 1,
        updatedAt: null
      },
      bookmarks: [],
      dailyGoalPages: 4,
      reminders: {
        enabled: false,
        time: '20:00',
        lastFiredDate: null
      },
      currentKhatmah: {
        id: 'kh_' + Date.now(),
        number: 1,
        startedAt: today,
        readPages: [],
        completed: false,
        completedAt: null
      },
      khatmahHistory: [],
      stats: {
        totalPagesRead: 0,
        totalAyahsRead: 0,
        completedKhatmahs: 0,
        maxKhatmahPages: 0
      },
      dailyReadingLogs: {},
      unlockedBadges: {},
      highestLevelId: 'seed'
    };
  }

  let memoryCache = null;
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

  function openIdb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in global)) {
        reject(new Error('IndexedDB unsupported'));
        return;
      }
      const req = global.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function writeIdbBackup(state) {
    try {
      const db = await openIdb();
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(state, QURAN_STORAGE_KEY);
      tx.oncomplete = () => db.close();
    } catch (_) {
      // Optional mirror backup; LocalStorage remains primary
    }
  }

  async function restoreFromIdbIfNeeded() {
    try {
      const existing = global.localStorage.getItem(QURAN_STORAGE_KEY);
      if (existing) return;
      const db = await openIdb();
      const tx = db.transaction(IDB_STORE, 'readonly');
      const getReq = tx.objectStore(IDB_STORE).get(QURAN_STORAGE_KEY);
      getReq.onsuccess = () => {
        if (getReq.result && typeof getReq.result === 'object') {
          const restored = mergeDeep(createDefaultQuranState(), getReq.result);
          memoryCache = restored;
          try {
            global.localStorage.setItem(QURAN_STORAGE_KEY, JSON.stringify(restored));
          } catch (_) {}
          if (WIRD.Router) WIRD.Router.renderCurrent();
        }
        db.close();
      };
    } catch (_) {
      // Safe no-op
    }
  }

  function loadState() {
    if (memoryCache) return memoryCache;
    const defaults = createDefaultQuranState();
    try {
      const raw = global.localStorage.getItem(QURAN_STORAGE_KEY);
      if (!raw) {
        memoryCache = defaults;
        saveState(defaults);
        return defaults;
      }
      const parsed = JSON.parse(raw);
      const migrated = mergeDeep(defaults, parsed);
      migrated.schemaVersion = QURAN_SCHEMA_VERSION;
      if (!Array.isArray(migrated.currentKhatmah.readPages)) {
        migrated.currentKhatmah.readPages = [];
      }
      memoryCache = migrated;
      return memoryCache;
    } catch (err) {
      console.warn('[WIRD QuranStore] Failed reading localStorage, using defaults:', err);
      memoryCache = defaults;
      return memoryCache;
    }
  }

  function saveState(state) {
    memoryCache = state;
    try {
      global.localStorage.setItem(QURAN_STORAGE_KEY, JSON.stringify(state));
      writeIdbBackup(state);
      return true;
    } catch (err) {
      console.warn('[WIRD QuranStore] Could not persist state:', err);
      writeIdbBackup(state);
      if (!storageWarningShown && WIRD.Notify) {
        storageWarningShown = true;
        WIRD.Notify.toast('تعذر الحفظ الدائم في LocalStorage، يتم الاعتماد على النسخة الاحتياطية المؤقتة', 'warning');
      }
      return false;
    }
  }

  function getState() {
    return loadState();
  }

  function updateState(mutator, opts = {}) {
    const state = getState();
    mutator(state);
    state.updatedAt = new Date().toISOString();
    saveState(state);
    if (!opts.skipSync && WIRD.CloudSync?.markDirty) {
      WIRD.CloudSync.markDirty('quran');
    }
    return state;
  }

  function replaceFromCloud(incoming) {
    const defaults = createDefaultQuranState();
    const merged = incoming && typeof incoming === 'object' ? mergeDeep(defaults, incoming) : defaults;
    if (incoming && typeof incoming.updatedAt === 'string') {
      merged.updatedAt = incoming.updatedAt;
    }
    memoryCache = merged;
    saveState(merged);
    return merged;
  }

  // Only updates reading position (bookmark of where user stopped) — NEVER counts page as read
  function setLastPosition({ page, surah, ayahInSurah }) {
    const p = Math.max(1, Math.min(604, Number(page) || 1));
    const pageMeta = WIRD.QURAN_PAGES_META?.[p - 1];
    const resolvedSurah = surah || pageMeta?.surahStart || 1;
    const resolvedAyah = ayahInSurah || pageMeta?.ayahStart || 1;
    return updateState((s) => {
      s.lastPosition = {
        page: p,
        surah: resolvedSurah,
        ayahInSurah: resolvedAyah,
        updatedAt: new Date().toISOString()
      };
    });
  }

  function isPageConfirmedInKhatmah(pageNum) {
    const s = getState();
    return (s.currentKhatmah?.readPages || []).includes(Number(pageNum));
  }

  function confirmPageRead(pageNum) {
    const p = Math.max(1, Math.min(604, Number(pageNum) || 1));
    const state = getState();
    if ((state.currentKhatmah?.readPages || []).includes(p)) {
      return { alreadyRead: true, newlyConfirmed: false, state };
    }

    const pageMeta = WIRD.QURAN_PAGES_META?.[p - 1];
    const ayahCount = pageMeta?.indices?.length || 0;
    const todayKey = WIRD.Dates.getLocalDateKey();

    const prevSummary = WIRD.QuranMotivation
      ? WIRD.QuranMotivation.getSummary(state)
      : null;
    const prevLevelId = prevSummary?.currentLevel?.id || state.highestLevelId || 'seed';
    const prevTodayPages = Number(state.dailyReadingLogs?.[todayKey]?.pages || 0);
    const goalPages = Math.max(1, Number(state.dailyGoalPages || 4));

    const updated = updateState((s) => {
      s.currentKhatmah.readPages = Array.from(new Set([...(s.currentKhatmah.readPages || []), p])).sort((a, b) => a - b);
      s.stats.totalPagesRead = Number(s.stats.totalPagesRead || 0) + 1;
      s.stats.totalAyahsRead = Number(s.stats.totalAyahsRead || 0) + ayahCount;
      s.stats.maxKhatmahPages = Math.max(
        Number(s.stats.maxKhatmahPages || 0),
        s.currentKhatmah.readPages.length
      );

      if (!s.dailyReadingLogs[todayKey]) {
        s.dailyReadingLogs[todayKey] = { pages: 0, ayahs: 0, pageNumbers: [] };
      }
      s.dailyReadingLogs[todayKey].pages += 1;
      s.dailyReadingLogs[todayKey].ayahs += ayahCount;
      if (!Array.isArray(s.dailyReadingLogs[todayKey].pageNumbers)) {
        s.dailyReadingLogs[todayKey].pageNumbers = [];
      }
      if (!s.dailyReadingLogs[todayKey].pageNumbers.includes(p)) {
        s.dailyReadingLogs[todayKey].pageNumbers.push(p);
      }
    });

    let levelUp = null;
    let newBadges = [];
    if (WIRD.QuranMotivation) {
      const nextSummary = WIRD.QuranMotivation.getSummary(updated);
      if (nextSummary.currentLevel.id !== prevLevelId && nextSummary.currentLevel.order > (WIRD.QuranMotivation.getLevelOrder(prevLevelId))) {
        levelUp = nextSummary.currentLevel;
        updateState((s) => {
          s.highestLevelId = levelUp.id;
        });
      }
      newBadges = WIRD.QuranMotivation.syncBadges(updated);
    }

    const newTodayPages = Number(updated.dailyReadingLogs?.[todayKey]?.pages || 0);
    const dailyGoalJustReached = prevTodayPages < goalPages && newTodayPages >= goalPages;
    const khatmahCompletedNow = updated.currentKhatmah.readPages.length >= 604;

    return {
      alreadyRead: false,
      newlyConfirmed: true,
      ayahCount,
      levelUp,
      newBadges,
      dailyGoalJustReached,
      khatmahCompletedNow,
      state: getState()
    };
  }

  function unconfirmPageRead(pageNum) {
    const p = Number(pageNum);
    const state = getState();
    if (!(state.currentKhatmah?.readPages || []).includes(p)) return state;
    const pageMeta = WIRD.QURAN_PAGES_META?.[p - 1];
    const ayahCount = pageMeta?.indices?.length || 0;
    const todayKey = WIRD.Dates.getLocalDateKey();

    return updateState((s) => {
      s.currentKhatmah.readPages = (s.currentKhatmah.readPages || []).filter((x) => x !== p);
      s.stats.totalPagesRead = Math.max(0, Number(s.stats.totalPagesRead || 0) - 1);
      s.stats.totalAyahsRead = Math.max(0, Number(s.stats.totalAyahsRead || 0) - ayahCount);
      const log = s.dailyReadingLogs?.[todayKey];
      if (log && Array.isArray(log.pageNumbers) && log.pageNumbers.includes(p)) {
        log.pageNumbers = log.pageNumbers.filter((x) => x !== p);
        log.pages = Math.max(0, log.pages - 1);
        log.ayahs = Math.max(0, log.ayahs - ayahCount);
      }
    });
  }

  function completeCurrentKhatmah() {
    const state = getState();
    if (state.currentKhatmah.readPages.length < 604) {
      return { success: false, reason: 'incomplete' };
    }
    const todayKey = WIRD.Dates.getLocalDateKey();
    const updated = updateState((s) => {
      const doneEntry = {
        id: s.currentKhatmah.id,
        number: s.currentKhatmah.number,
        startedAt: s.currentKhatmah.startedAt,
        completedAt: todayKey,
        pagesCount: s.currentKhatmah.readPages.length
      };
      s.khatmahHistory = Array.isArray(s.khatmahHistory) ? s.khatmahHistory : [];
      s.khatmahHistory.unshift(doneEntry);
      s.stats.completedKhatmahs = Number(s.stats.completedKhatmahs || 0) + 1;
      s.currentKhatmah = {
        id: 'kh_' + Date.now(),
        number: doneEntry.number + 1,
        startedAt: todayKey,
        readPages: [],
        completed: false,
        completedAt: null
      };
    });
    if (WIRD.QuranMotivation) {
      WIRD.QuranMotivation.syncBadges(updated);
    }
    return { success: true, state: getState() };
  }

  function startNewKhatmah() {
    const todayKey = WIRD.Dates.getLocalDateKey();
    return updateState((s) => {
      const prev = s.currentKhatmah;
      const nextNum = (prev?.number || 1) + 1;
      if (prev && prev.readPages && prev.readPages.length > 0) {
        s.khatmahHistory = Array.isArray(s.khatmahHistory) ? s.khatmahHistory : [];
        s.khatmahHistory.unshift({
          id: prev.id,
          number: prev.number,
          startedAt: prev.startedAt,
          completedAt: prev.readPages.length >= 604 ? todayKey : null,
          archivedAt: todayKey,
          pagesCount: prev.readPages.length
        });
        if (prev.readPages.length >= 604) {
          s.stats.completedKhatmahs = Number(s.stats.completedKhatmahs || 0) + 1;
        }
      }
      s.currentKhatmah = {
        id: 'kh_' + Date.now(),
        number: nextNum,
        startedAt: todayKey,
        readPages: [],
        completed: false,
        completedAt: null
      };
    });
  }

  function toggleBookmark({ surah, ayahInSurah, globalNo, page, text }) {
    let added = false;
    const state = updateState((s) => {
      s.bookmarks = Array.isArray(s.bookmarks) ? s.bookmarks : [];
      const existingIdx = s.bookmarks.findIndex((b) => b.globalNo === globalNo);
      if (existingIdx !== -1) {
        s.bookmarks.splice(existingIdx, 1);
        added = false;
      } else {
        const surahObj = WIRD.QURAN_SURAHS?.[surah - 1];
        s.bookmarks.unshift({
          id: 'bm_' + globalNo,
          surah,
          ayahInSurah,
          globalNo,
          page,
          surahName: surahObj?.name || '',
          textSnippet: String(text || '').slice(0, 120),
          createdAt: new Date().toISOString()
        });
        added = true;
      }
    });
    return { state, added };
  }

  function isBookmarked(globalNo) {
    const s = getState();
    return (s.bookmarks || []).some((b) => b.globalNo === globalNo);
  }

  function removeBookmark(globalNo) {
    return updateState((s) => {
      s.bookmarks = (s.bookmarks || []).filter((b) => b.globalNo !== globalNo);
    });
  }

  function setDailyGoal(pages) {
    const clean = Math.max(1, Math.min(604, parseInt(pages, 10) || 4));
    return updateState((s) => {
      s.dailyGoalPages = clean;
    });
  }

  function updateReaderSettings(patch) {
    return updateState((s) => {
      s.reader = { ...(s.reader || {}), ...patch };
    });
  }

  function getListeningState() {
    const s = getState();
    return {
      surah: 1,
      reciterId: 'ar.alafasy',
      positionSec: 0,
      durationSec: 0,
      volume: 0.9,
      autoNext: true,
      repeatSurah: false,
      updatedAt: null,
      ...(s.listening || {})
    };
  }

  function updateListeningState(patch) {
    return updateState((s) => {
      s.listening = {
        ...(s.listening || {}),
        ...patch,
        updatedAt: new Date().toISOString()
      };
    });
  }

  function checkDueQuranReminder() {
    try {
      const state = getState();
      const rem = state.reminders;
      if (!rem || !rem.enabled) return;
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const hm = `${hh}:${mm}`;
      const todayKey = WIRD.Dates.getLocalDateKey(now);
      if (rem.time === hm && rem.lastFiredDate !== todayKey) {
        updateState((s) => {
          s.reminders.lastFiredDate = todayKey;
        });
        const msg = 'حان موعد وردك اليومي من القرآن الكريم';
        WIRD.Notify.toast(msg, 'celebrate', 5000);
        WIRD.Notify.showSystemNotification?.({
          title: 'وِرد | تذكير القرآن الكريم',
          body: msg,
          tag: `wird_quran_${todayKey}`,
          url: './index.html#quran-journey'
        });
      }
    } catch (_) {}
  }

  // Attempt asynchronous IDB restore if localStorage was cleared
  restoreFromIdbIfNeeded();

  WIRD.QuranStore = {
    getState,
    updateState,
    replaceFromCloud,
    createDefaultQuranState,
    setLastPosition,
    isPageConfirmedInKhatmah,
    confirmPageRead,
    unconfirmPageRead,
    completeCurrentKhatmah,
    startNewKhatmah,
    toggleBookmark,
    isBookmarked,
    removeBookmark,
    setDailyGoal,
    updateReaderSettings,
    getListeningState,
    updateListeningState,
    checkDueQuranReminder
  };
})(window);
