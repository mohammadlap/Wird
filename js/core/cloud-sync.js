/* ==========================================================================
   WIRD | وِرد — Cloud Sync & Migration Engine (Zero-Loss + Smart Merge)
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const SYNC_META_KEY = 'wird_sync_meta';
  const BACKUP_KEY = 'wird_pre_sync_backup';
  const DAILY_DUA_KEY = 'wird_daily_dua_reminder_date';
  const APP_VERSION = '1.3.9';
  const PUSH_DEBOUNCE_MS = 3500;

  let pushTimer = null;
  let syncInFlight = null;
  let initialized = false;
  let pendingRemoteConflict = null;
  let lastError = null;
  let listeners = [];

  function clone(val) {
    try {
      return JSON.parse(JSON.stringify(val));
    } catch (_) {
      return val;
    }
  }

  function defaultMeta() {
    return {
      lastSyncedUserId: null,
      lastSyncedAt: null,
      lastServerUpdatedAt: null,
      dirty: false,
      dirtyDomains: [],
      dirtyAt: null,
      schemaVersion: 1
    };
  }

  function loadMeta() {
    try {
      const raw = global.localStorage.getItem(SYNC_META_KEY);
      if (!raw) return defaultMeta();
      const parsed = JSON.parse(raw);
      return {
        ...defaultMeta(),
        ...(parsed && typeof parsed === 'object' ? parsed : {}),
        dirtyDomains: Array.isArray(parsed?.dirtyDomains) ? parsed.dirtyDomains : []
      };
    } catch (_) {
      return defaultMeta();
    }
  }

  function saveMeta(meta) {
    try {
      global.localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
    } catch (_) {
      // Non-fatal fallback
    }
    notify();
  }

  function isOnline() {
    if (WIRD.Auth?.isOffline?.()) return false;
    return typeof navigator === 'undefined' ? true : navigator.onLine !== false;
  }

  function getStatus() {
    const meta = loadMeta();
    let status = 'idle';
    if (syncInFlight) status = 'syncing';
    else if (pendingRemoteConflict) status = 'conflict';
    else if (lastError) status = 'error';
    else if (!isOnline() && meta.dirty) status = 'offline_pending';
    else if (meta.dirty) status = 'pending';
    else if (meta.lastSyncedAt) status = 'synced';

    return {
      status,
      syncing: Boolean(syncInFlight),
      lastSyncedUserId: meta.lastSyncedUserId,
      lastSyncedAt: meta.lastSyncedAt,
      lastServerUpdatedAt: meta.lastServerUpdatedAt,
      pendingChanges: Boolean(meta.dirty),
      dirtyDomains: [...(meta.dirtyDomains || [])],
      conflictPending: Boolean(pendingRemoteConflict),
      lastError
    };
  }

  function notify() {
    const snapshot = getStatus();
    for (const fn of listeners) {
      try {
        fn(snapshot);
      } catch (err) {
        console.warn('[WIRD CloudSync] Listener error:', err);
      }
    }
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.push(fn);
    try {
      fn(getStatus());
    } catch (_) {}
    return () => {
      listeners = listeners.filter((item) => item !== fn);
    };
  }

  function getDailyDuaDate() {
    if (WIRD.App?.getDailyDuaDate) return WIRD.App.getDailyDuaDate() || '';
    try {
      return global.localStorage.getItem(DAILY_DUA_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function setDailyDuaDateFromCloud(dateStr) {
    const clean = typeof dateStr === 'string' ? dateStr : '';
    if (WIRD.App?.setDailyDuaDateFromCloud) {
      WIRD.App.setDailyDuaDateFromCloud(clean);
      return;
    }
    try {
      if (clean) global.localStorage.setItem(DAILY_DUA_KEY, clean);
      else global.localStorage.removeItem(DAILY_DUA_KEY);
    } catch (_) {}
  }

  function collectLocalBundle() {
    return {
      app_state: clone(WIRD.Store?.getState?.() || {}),
      quran_state: clone(WIRD.QuranStore?.getState?.() || {}),
      prayer_state: clone(WIRD.PrayerStore?.getPrayerState?.() || {}),
      tracker_state: clone(WIRD.PrayerStore?.getTrackerState?.() || {}),
      features_state: clone(WIRD.FeaturesStore?.getState?.() || {}),
      daily_dua_date: getDailyDuaDate(),
      profile_avatar: clone(WIRD.Auth?.getLocalAvatarRecord?.() || null),
      schema_version: 1,
      client_updated_at: new Date().toISOString()
    };
  }

  function savePreSyncBackup(reason, userId, bundle) {
    try {
      const payload = {
        savedAt: new Date().toISOString(),
        reason: reason || 'pre_sync',
        userId: userId || null,
        bundle: bundle || collectLocalBundle()
      };
      global.localStorage.setItem(BACKUP_KEY, JSON.stringify(payload));
      return true;
    } catch (_) {
      return false;
    }
  }

  function getPreSyncBackup() {
    try {
      const raw = global.localStorage.getItem(BACKUP_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function applyBundle(bundle) {
    if (!bundle || typeof bundle !== 'object') return;
    if (WIRD.Store?.replaceFromCloud) {
      WIRD.Store.replaceFromCloud(bundle.app_state || {});
    }
    if (WIRD.QuranStore?.replaceFromCloud) {
      WIRD.QuranStore.replaceFromCloud(bundle.quran_state || {});
    }
    if (WIRD.PrayerStore?.replacePrayerFromCloud) {
      WIRD.PrayerStore.replacePrayerFromCloud(bundle.prayer_state || {});
    }
    if (WIRD.PrayerStore?.replaceTrackerFromCloud) {
      WIRD.PrayerStore.replaceTrackerFromCloud(bundle.tracker_state || {});
    }
    if (WIRD.FeaturesStore?.replaceFromCloud) {
      WIRD.FeaturesStore.replaceFromCloud(bundle.features_state || {});
    }
    if (typeof bundle.daily_dua_date === 'string') {
      setDailyDuaDateFromCloud(bundle.daily_dua_date);
    }
    if ('profile_avatar' in bundle && WIRD.Auth?.applyLocalAvatarRecord) {
      WIRD.Auth.applyLocalAvatarRecord(bundle.profile_avatar || null);
    }
    const nextTheme = bundle.app_state?.theme === 'dark' ? 'dark' : 'light';
    if (WIRD.App?.applyTheme) {
      WIRD.App.applyTheme(nextTheme, { skipStore: true, skipSync: true });
    }
    if (WIRD.Auth?.canEnterApp?.() && WIRD.Router?.renderCurrent) {
      WIRD.Router.renderCurrent();
    }
  }

  function hasMeaningfulLocalData(bundle) {
    const b = bundle || collectLocalBundle();
    const app = b.app_state || {};
    const quran = b.quran_state || {};
    const prayer = b.prayer_state || {};
    const tracker = b.tracker_state || {};
    const features = b.features_state || {};

    if (b.profile_avatar?.dataUrl) return true;
    if (app.theme === 'dark') return true;
    if (Number(app.tasbih?.totalAllTime || 0) > 0 || Number(app.tasbih?.currentCount || 0) > 0) return true;
    if (Array.isArray(app.tasbih?.customPhrases) && app.tasbih.customPhrases.length > 0) return true;
    if (Array.isArray(app.tasbih?.sessions) && app.tasbih.sessions.length > 0) return true;

    const favs = app.favorites || {};
    if ((favs.adhkar?.length || 0) + (favs.hadiths?.length || 0) + (favs.ayahs?.length || 0) > 0) return true;

    for (const dayBucket of Object.values(app.adhkarProgress || {})) {
      if (dayBucket && Object.values(dayBucket).some((v) => Number(v || 0) > 0)) return true;
    }
    for (const log of Object.values(app.dailyLogs || {})) {
      if (log && (Number(log.tasbih || 0) > 0 || Number(log.adhkarCompleted || 0) > 0)) return true;
    }

    const defAppSettings = WIRD.Store?.createDefaultState?.()?.settings;
    if (defAppSettings && app.settings) {
      if (Number(app.settings.dailyTasbihGoal) !== Number(defAppSettings.dailyTasbihGoal)) return true;
      if (Number(app.settings.dailyAdhkarGoal) !== Number(defAppSettings.dailyAdhkarGoal)) return true;
      if (app.settings.vibration !== defAppSettings.vibration) return true;
    }

    if ((quran.currentKhatmah?.readPages?.length || 0) > 0) return true;
    if ((quran.khatmahHistory?.length || 0) > 0) return true;
    if ((quran.bookmarks?.length || 0) > 0) return true;
    if ((quran.unlockedBadges?.length || 0) > 0) return true;
    if (Number(quran.stats?.totalPagesRead || 0) > 0 || Number(quran.stats?.completedKhatmahs || 0) > 0) return true;
    if (Number(quran.lastPosition?.page || 1) > 1 || Boolean(quran.lastPosition?.updatedAt)) return true;
    if (quran.listening?.updatedAt) return true;

    const defPrayer = WIRD.PrayerStore?.createDefaultPrayerState?.() || {
      countryCode: 'SY',
      cityId: 'idlib',
      methodId: 'mwl',
      asrMethodId: 'shafi',
      notifications: { masterEnabled: true },
      adhan: { muezzinId: 'alafasy_a9' }
    };
    if (prayer.countryCode && prayer.countryCode !== defPrayer.countryCode) return true;
    if (prayer.cityId && prayer.cityId !== defPrayer.cityId) return true;
    if (prayer.methodId && prayer.methodId !== defPrayer.methodId) return true;
    if (prayer.asrMethodId && prayer.asrMethodId !== defPrayer.asrMethodId) return true;
    if (prayer.notifications && prayer.notifications.masterEnabled !== defPrayer.notifications?.masterEnabled) return true;
    if (prayer.adhan?.muezzinId && prayer.adhan.muezzinId !== defPrayer.adhan?.muezzinId) return true;

    for (const dayPrayers of Object.values(tracker.prayersLog || {})) {
      if (dayPrayers && Object.values(dayPrayers).some(Boolean)) return true;
    }
    if ((tracker.fastingDates?.length || 0) > 0) return true;
    for (const deeds of Object.values(tracker.charityLog || {})) {
      if (Array.isArray(deeds) && deeds.length > 0) return true;
    }
    if ((tracker.favoriteDuas?.length || 0) > 0 || (tracker.favoriteNames?.length || 0) > 0) return true;
    if (Object.keys(tracker.hearts?.ledger || {}).length > 0) return true;

    if (Number(features.quiz?.stats?.roundsCompleted || 0) > 0) return true;
    if ((features.quiz?.seenIds?.length || 0) > 0 || (features.quiz?.history?.length || 0) > 0) return true;
    for (const weekDeeds of Object.values(features.friday?.deedsLog || {})) {
      if (Array.isArray(weekDeeds) && weekDeeds.length > 0) return true;
    }

    return false;
  }

  function parseMs(iso) {
    if (!iso) return 0;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : 0;
  }

  function pickNewest(aVal, aIso, bVal, bIso) {
    return parseMs(bIso) > parseMs(aIso) ? bVal : aVal;
  }

  function unionPrimitive(a, b) {
    return Array.from(new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]));
  }

  function dedupeObjectsBy(arrA, arrB, keyFn) {
    const map = new Map();
    for (const item of [...(Array.isArray(aA(arrA)) ? arrA : []), ...(Array.isArray(bB(arrB)) ? arrB : [])]) {
      if (!item || typeof item !== 'object') continue;
      const key = String(keyFn(item) || '');
      if (!key) continue;
      map.set(key, item);
    }
    return Array.from(map.values());
  }

  function aA(v) {
    return v;
  }

  function bB(v) {
    return v;
  }

  function mergeAppState(localRaw, cloudRaw) {
    const def = WIRD.Store?.createDefaultState?.() || {};
    const local = { ...clone(def), ...(clone(localRaw) || {}) };
    const cloud = { ...clone(def), ...(clone(cloudRaw) || {}) };
    const useCloudPref = parseMs(cloud.updatedAt) > parseMs(local.updatedAt);
    const newer = useCloudPref ? cloud : local;

    const mergedAdhkar = {};
    const adhkarDates = unionPrimitive(Object.keys(local.adhkarProgress || {}), Object.keys(cloud.adhkarProgress || {}));
    for (const d of adhkarDates) {
      const lb = local.adhkarProgress?.[d] || {};
      const cb = cloud.adhkarProgress?.[d] || {};
      mergedAdhkar[d] = {};
      for (const id of unionPrimitive(Object.keys(lb), Object.keys(cb))) {
        mergedAdhkar[d][id] = Math.max(Number(lb[id] || 0), Number(cb[id] || 0));
      }
    }

    const mergedLogs = {};
    const logDates = unionPrimitive(Object.keys(local.dailyLogs || {}), Object.keys(cloud.dailyLogs || {}));
    for (const d of logDates) {
      const l = local.dailyLogs?.[d] || {};
      const c = cloud.dailyLogs?.[d] || {};
      mergedLogs[d] = {
        tasbih: Math.max(Number(l.tasbih || 0), Number(c.tasbih || 0)),
        adhkarCompleted: Math.max(Number(l.adhkarCompleted || 0), Number(c.adhkarCompleted || 0))
      };
    }

    const mergedCustomPhrases = dedupeObjectsBy(
      cloud.tasbih?.customPhrases,
      local.tasbih?.customPhrases,
      (p) => p.id || p.text
    );

    const mergedSessions = dedupeObjectsBy(
      cloud.tasbih?.sessions,
      local.tasbih?.sessions,
      (s) => s.id || `${s.startedAt}_${s.phraseId}_${s.count}`
    )
      .sort((a, b) => parseMs(b.endedAt || b.startedAt) - parseMs(a.endedAt || a.startedAt))
      .slice(0, 40);

    return {
      schemaVersion: local.schemaVersion || 1,
      theme: newer.theme === 'dark' ? 'dark' : 'light',
      updatedAt: new Date().toISOString(),
      settings: clone(newer.settings || def.settings),
      tasbih: {
        selectedPhraseId: newer.tasbih?.selectedPhraseId || 'subhanallah',
        target: Number(newer.tasbih?.target || 33),
        currentCount: Math.max(
          Number(local.tasbih?.currentCount || 0),
          Number(cloud.tasbih?.currentCount || 0)
        ),
        totalAllTime: Math.max(
          Number(local.tasbih?.totalAllTime || 0),
          Number(cloud.tasbih?.totalAllTime || 0)
        ),
        customPhrases: mergedCustomPhrases,
        sessions: mergedSessions
      },
      adhkarProgress: mergedAdhkar,
      dailyLogs: mergedLogs,
      favorites: {
        adhkar: unionPrimitive(local.favorites?.adhkar, cloud.favorites?.adhkar),
        hadiths: unionPrimitive(local.favorites?.hadiths, cloud.favorites?.hadiths),
        ayahs: unionPrimitive(local.favorites?.ayahs, cloud.favorites?.ayahs)
      }
    };
  }

  function mergeQuranState(localRaw, cloudRaw) {
    const def = WIRD.QuranStore?.createDefaultQuranState?.() || {};
    const local = { ...clone(def), ...(clone(localRaw) || {}) };
    const cloud = { ...clone(def), ...(clone(cloudRaw) || {}) };
    const useCloudRoot = parseMs(cloud.updatedAt) > parseMs(local.updatedAt);
    const newerRoot = useCloudRoot ? cloud : local;

    const history = dedupeObjectsBy(
      cloud.khatmahHistory,
      local.khatmahHistory,
      (k) => k.id || `${k.number}_${k.startedAt}`
    ).sort((a, b) => Number(b.number || 0) - Number(a.number || 0));

    const lKh = local.currentKhatmah || def.currentKhatmah;
    const cKh = cloud.currentKhatmah || def.currentKhatmah;
    let currentKhatmah;
    if (Number(cKh.number || 1) > Number(lKh.number || 1)) {
      currentKhatmah = clone(cKh);
    } else if (Number(lKh.number || 1) > Number(cKh.number || 1)) {
      currentKhatmah = clone(lKh);
    } else {
      const mergedPages = unionPrimitive(lKh.readPages, cKh.readPages)
        .map((n) => Number(n))
        .filter((n) => n >= 1 && n <= 604)
        .sort((a, b) => a - b);
      currentKhatmah = {
        id: lKh.id || cKh.id || 'kh_1',
        number: Number(lKh.number || 1),
        startedAt: lKh.startedAt && cKh.startedAt
          ? (lKh.startedAt <= cKh.startedAt ? lKh.startedAt : cKh.startedAt)
          : (lKh.startedAt || cKh.startedAt),
        readPages: mergedPages,
        completed: Boolean(lKh.completed || cKh.completed || mergedPages.length >= 604),
        completedAt: lKh.completedAt || cKh.completedAt || null
      };
    }

    const dailyReadingLogs = {};
    const qDates = unionPrimitive(Object.keys(local.dailyReadingLogs || {}), Object.keys(cloud.dailyReadingLogs || {}));
    for (const d of qDates) {
      const lr = local.dailyReadingLogs?.[d] || {};
      const cr = cloud.dailyReadingLogs?.[d] || {};
      const pageNumbers = unionPrimitive(lr.pageNumbers, cr.pageNumbers)
        .map((n) => Number(n))
        .filter((n) => n >= 1 && n <= 604)
        .sort((a, b) => a - b);
      dailyReadingLogs[d] = {
        pages: Math.max(Number(lr.pages || 0), Number(cr.pages || 0), pageNumbers.length),
        ayahs: Math.max(Number(lr.ayahs || 0), Number(cr.ayahs || 0)),
        pageNumbers
      };
    }

    const bookmarks = dedupeObjectsBy(
      cloud.bookmarks,
      local.bookmarks,
      (b) => b.globalNo || `${b.surah}:${b.ayahInSurah}`
    ).sort((a, b) => parseMs(b.createdAt) - parseMs(a.createdAt));

    const lastPosition = clone(
      pickNewest(local.lastPosition, local.lastPosition?.updatedAt, cloud.lastPosition, cloud.lastPosition?.updatedAt) ||
        newerRoot.lastPosition
    );

    const listening = clone(
      pickNewest(local.listening, local.listening?.updatedAt, cloud.listening, cloud.listening?.updatedAt) ||
        newerRoot.listening
    );

    let highestLevelId = newerRoot.highestLevelId || 'seed';
    if (WIRD.QuranMotivation?.getLevelOrder) {
      const lOrd = WIRD.QuranMotivation.getLevelOrder(local.highestLevelId || 'seed');
      const cOrd = WIRD.QuranMotivation.getLevelOrder(cloud.highestLevelId || 'seed');
      highestLevelId = cOrd > lOrd ? cloud.highestLevelId : local.highestLevelId;
    }

    const maxPages = Math.max(
      Number(local.stats?.maxKhatmahPages || 0),
      Number(cloud.stats?.maxKhatmahPages || 0),
      currentKhatmah.readPages?.length || 0
    );

    const remNewer = clone(newerRoot.reminders || def.reminders);
    const lFired = local.reminders?.lastFiredDate || '';
    const cFired = cloud.reminders?.lastFiredDate || '';
    remNewer.lastFiredDate = lFired >= cFired ? (lFired || null) : (cFired || null);

    return {
      ...clone(newerRoot),
      updatedAt: new Date().toISOString(),
      currentKhatmah,
      khatmahHistory: history,
      lastPosition,
      listening,
      dailyGoalPages: Number(newerRoot.dailyGoalPages || 4),
      dailyReadingLogs,
      bookmarks,
      unlockedBadges: unionPrimitive(local.unlockedBadges, cloud.unlockedBadges),
      highestLevelId: highestLevelId || 'seed',
      reminders: remNewer,
      stats: {
        totalPagesRead: Math.max(Number(local.stats?.totalPagesRead || 0), Number(cloud.stats?.totalPagesRead || 0)),
        totalAyahsRead: Math.max(Number(local.stats?.totalAyahsRead || 0), Number(cloud.stats?.totalAyahsRead || 0)),
        completedKhatmahs: Math.max(
          Number(local.stats?.completedKhatmahs || 0),
          Number(cloud.stats?.completedKhatmahs || 0),
          history.filter((k) => k.completedAt).length
        ),
        maxKhatmahPages: maxPages
      }
    };
  }

  function mergePrayerState(localRaw, cloudRaw) {
    const def = WIRD.PrayerStore?.createDefaultPrayerState?.() || {};
    const local = { ...clone(def), ...(clone(localRaw) || {}) };
    const cloud = { ...clone(def), ...(clone(cloudRaw) || {}) };
    const newer = parseMs(cloud.updatedAt) > parseMs(local.updatedAt) ? cloud : local;
    const mergedSent = { ...(cloud.notifications?.sentLog || {}), ...(local.notifications?.sentLog || {}) };
    const out = clone(newer);
    out.updatedAt = new Date().toISOString();
    out.notifications = { ...(out.notifications || {}), sentLog: mergedSent };
    return out;
  }

  function mergeTrackerState(localRaw, cloudRaw) {
    const def = WIRD.PrayerStore?.createDefaultTrackerState?.() || {};
    const local = { ...clone(def), ...(clone(localRaw) || {}) };
    const cloud = { ...clone(def), ...(clone(cloudRaw) || {}) };

    const prayersLog = {};
    const pDates = unionPrimitive(Object.keys(local.prayersLog || {}), Object.keys(cloud.prayersLog || {}));
    for (const d of pDates) {
      const ld = local.prayersLog?.[d] || {};
      const cd = cloud.prayersLog?.[d] || {};
      prayersLog[d] = {};
      for (const p of unionPrimitive(Object.keys(ld), Object.keys(cd))) {
        prayersLog[d][p] = Boolean(ld[p] || cd[p]);
      }
    }

    const charityLog = {};
    const chDates = unionPrimitive(Object.keys(local.charityLog || {}), Object.keys(cloud.charityLog || {}));
    for (const d of chDates) {
      charityLog[d] = unionPrimitive(local.charityLog?.[d], cloud.charityLog?.[d]);
    }

    const newerTracker = parseMs(cloud.updatedAt) > parseMs(local.updatedAt) ? cloud : local;
    return {
      updatedAt: new Date().toISOString(),
      prayersLog,
      fastingDates: unionPrimitive(local.fastingDates, cloud.fastingDates).sort(),
      charityLog,
      zakatPrefs: clone(newerTracker.zakatPrefs || def.zakatPrefs),
      favoriteDuas: unionPrimitive(local.favoriteDuas, cloud.favoriteDuas),
      favoriteNames: unionPrimitive(local.favoriteNames, cloud.favoriteNames),
      hearts: {
        ledger: { ...(cloud.hearts?.ledger || {}), ...(local.hearts?.ledger || {}) },
        seededAt: local.hearts?.seededAt || cloud.hearts?.seededAt || null
      }
    };
  }

  function mergeFeaturesState(localRaw, cloudRaw) {
    const def = WIRD.FeaturesStore?.createDefaultFeaturesState?.() || {};
    const local = { ...clone(def), ...(clone(localRaw) || {}) };
    const cloud = { ...clone(def), ...(clone(cloudRaw) || {}) };

    const deedsLog = {};
    const weeks = unionPrimitive(Object.keys(local.friday?.deedsLog || {}), Object.keys(cloud.friday?.deedsLog || {}));
    for (const w of weeks) {
      deedsLog[w] = unionPrimitive(local.friday?.deedsLog?.[w], cloud.friday?.deedsLog?.[w]);
    }

    const history = dedupeObjectsBy(
      cloud.quiz?.history,
      local.quiz?.history,
      (h) => h.id || `${h.dateKey}_${h.category}_${h.score}`
    )
      .sort((a, b) => parseMs(b.completedAt || b.dateKey) - parseMs(a.completedAt || a.dateKey))
      .slice(0, 30);

    return {
      updatedAt: new Date().toISOString(),
      quiz: {
        seenIds: unionPrimitive(local.quiz?.seenIds, cloud.quiz?.seenIds),
        history,
        stats: {
          totalAnswered: Math.max(Number(local.quiz?.stats?.totalAnswered || 0), Number(cloud.quiz?.stats?.totalAnswered || 0)),
          totalCorrect: Math.max(Number(local.quiz?.stats?.totalCorrect || 0), Number(cloud.quiz?.stats?.totalCorrect || 0)),
          roundsCompleted: Math.max(
            Number(local.quiz?.stats?.roundsCompleted || 0),
            Number(cloud.quiz?.stats?.roundsCompleted || 0),
            history.length
          ),
          bestScore: Math.max(Number(local.quiz?.stats?.bestScore || 0), Number(cloud.quiz?.stats?.bestScore || 0))
        }
      },
      friday: {
        deedsLog
      }
    };
  }

  function smartMergeBundles(localBundle, cloudBundle) {
    const l = localBundle || collectLocalBundle();
    const c = cloudBundle || {};
    const ld = String(l.daily_dua_date || '');
    const cd = String(c.daily_dua_date || '');
    return {
      app_state: mergeAppState(l.app_state, c.app_state),
      quran_state: mergeQuranState(l.quran_state, c.quran_state),
      prayer_state: mergePrayerState(l.prayer_state, c.prayer_state),
      tracker_state: mergeTrackerState(l.tracker_state, c.tracker_state),
      features_state: mergeFeaturesState(l.features_state, c.features_state),
      daily_dua_date: ld >= cd ? ld : cd,
      schema_version: 1,
      client_updated_at: new Date().toISOString()
    };
  }

  function detectPlatform() {
    if (global.Capacitor?.getPlatform) {
      const p = String(global.Capacitor.getPlatform() || '').toLowerCase();
      if (p === 'android' || p === 'ios') return p;
    }
    if (WIRD.Native?.isNative?.()) return 'android';
    return 'web';
  }

  function buildActivitySummary(bundle, userId) {
    const app = bundle.app_state || {};
    const quran = bundle.quran_state || {};
    const prayer = bundle.prayer_state || {};
    const tracker = bundle.tracker_state || {};
    const features = bundle.features_state || {};

    let prayersLogged = 0;
    for (const day of Object.values(tracker.prayersLog || {})) {
      if (!day || typeof day !== 'object') continue;
      prayersLogged += Object.values(day).filter(Boolean).length;
    }

    const surahNum = Math.max(1, Math.min(114, Number(quran.listening?.surah || 1) || 1));

    return {
      user_id: userId,
      total_tasbih: Math.max(0, Math.floor(Number(app.tasbih?.totalAllTime || 0))),
      total_pages_read: Math.max(0, Math.floor(Number(quran.stats?.totalPagesRead || 0))),
      completed_khatmahs: Math.max(0, Math.floor(Number(quran.stats?.completedKhatmahs || 0))),
      prayers_logged: Math.max(0, Math.floor(prayersLogged)),
      fasting_days: Array.isArray(tracker.fastingDates) ? tracker.fastingDates.length : 0,
      quiz_rounds: Math.max(0, Math.floor(Number(features.quiz?.stats?.roundsCompleted || 0))),
      listening_surah: surahNum,
      country_code: String(prayer.countryCode || WIRD.DEFAULT_COUNTRY || 'SY').slice(0, 12),
      city_id: String(prayer.cityId || WIRD.DEFAULT_CITY || 'idlib').slice(0, 64),
      platform: detectPlatform(),
      app_version: APP_VERSION
    };
  }

  function isAuthOrDisabledError(err) {
    if (!err) return false;
    const status = Number(err.status || err.code || 0);
    const code = String(err.code || '');
    const msg = String(err.message || '').toLowerCase();
    return status === 401 || status === 403 || code === '42501' || code === 'PGRST301' || msg.includes('row-level security');
  }

  async function handleRemoteError(err) {
    lastError = err?.message || 'تعذر إتمام المزامنة السحابية';
    if (isAuthOrDisabledError(err) && WIRD.Auth?.verifySessionNow) {
      await WIRD.Auth.verifySessionNow({ quiet: true });
    }
    notify();
  }

  async function pushBundleToCloud(bundle, userId) {
    const client = WIRD.getSupabaseClient?.();
    if (!client) throw new Error('Supabase client unavailable');

    const snapshotPayload = {
      user_id: userId,
      app_state: bundle.app_state || {},
      quran_state: bundle.quran_state || {},
      prayer_state: bundle.prayer_state || {},
      tracker_state: bundle.tracker_state || {},
      features_state: bundle.features_state || {},
      daily_dua_date: String(bundle.daily_dua_date || ''),
      schema_version: Number(bundle.schema_version || 1),
      client_updated_at: bundle.client_updated_at || new Date().toISOString()
    };

    const { data, error } = await client
      .from('user_sync_snapshots')
      .upsert(snapshotPayload, { onConflict: 'user_id' })
      .select('server_updated_at')
      .single();

    if (error) throw error;

    const activityPayload = buildActivitySummary(bundle, userId);
    const { error: actErr } = await client
      .from('user_activity_summary')
      .upsert(activityPayload, { onConflict: 'user_id' });

    if (actErr) {
      console.warn('[WIRD CloudSync] Activity summary upsert warning:', actErr);
    }

    const nowIso = new Date().toISOString();
    saveMeta({
      lastSyncedUserId: userId,
      lastSyncedAt: nowIso,
      lastServerUpdatedAt: data?.server_updated_at || nowIso,
      dirty: false,
      dirtyDomains: [],
      dirtyAt: null,
      schemaVersion: 1
    });
    lastError = null;
    return data;
  }

  async function resolveConflict(strategy) {
    if (!pendingRemoteConflict) return { ok: false, reason: 'no_conflict' };
    const { userId, localBundle, remoteRow, isNewCloudAccount } = pendingRemoteConflict;
    let finalBundle = localBundle;

    if (strategy === 'merge') {
      finalBundle = smartMergeBundles(localBundle, remoteRow || {});
      applyBundle(finalBundle);
    } else if (strategy === 'use_cloud') {
      finalBundle = remoteRow
        ? {
            app_state: remoteRow.app_state || {},
            quran_state: remoteRow.quran_state || {},
            prayer_state: remoteRow.prayer_state || {},
            tracker_state: remoteRow.tracker_state || {},
            features_state: remoteRow.features_state || {},
            daily_dua_date: remoteRow.daily_dua_date || '',
            schema_version: remoteRow.schema_version || 1,
            client_updated_at: remoteRow.client_updated_at || new Date().toISOString()
          }
        : {
            app_state: WIRD.Store?.createDefaultState?.() || {},
            quran_state: WIRD.QuranStore?.createDefaultQuranState?.() || {},
            prayer_state: WIRD.PrayerStore?.createDefaultPrayerState?.() || {},
            tracker_state: WIRD.PrayerStore?.createDefaultTrackerState?.() || {},
            features_state: WIRD.FeaturesStore?.createDefaultFeaturesState?.() || {},
            daily_dua_date: '',
            schema_version: 1,
            client_updated_at: new Date().toISOString()
          };
      applyBundle(finalBundle);
    } else if (strategy === 'keep_local') {
      finalBundle = localBundle;
    } else {
      return { ok: false, reason: 'invalid_strategy' };
    }

    savePreSyncBackup(isNewCloudAccount ? 'switch_account_new_cloud' : `conflict_${strategy}`, userId, localBundle);

    if (isNewCloudAccount && strategy === 'use_cloud') {
      pendingRemoteConflict = null;
      await pushBundleToCloud(finalBundle, userId);
    } else {
      pendingRemoteConflict = null;
      await pushBundleToCloud(finalBundle, userId);
    }

    WIRD.Notify?.toast?.(
      strategy === 'merge'
        ? 'تم دمج بياناتك وحفظها في السحابة بنجاح'
        : strategy === 'use_cloud'
          ? 'تمت استعادة نسختك السحابية بنجاح'
          : 'تم اعتماد بيانات هذا الجهاز ورفعها للسحابة',
      'success'
    );
    notify();
    return { ok: true, strategy };
  }

  function showConflictModal() {
    if (!pendingRemoteConflict || !WIRD.UI?.openModal) return;
    const { isNewCloudAccount, remoteRow } = pendingRemoteConflict;
    const remoteUpdatedText = remoteRow?.server_updated_at
      ? new Date(remoteRow.server_updated_at).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' })
      : 'نسخة محفوظة سابقاً';

    const title = isNewCloudAccount ? 'بيانات محلية موجودة على الجهاز' : 'تعارض بين نسخة الجهاز والسحابة';
    const description = isNewCloudAccount
      ? 'توجد أوراد وقراءات محفوظة محلياً على هذا الجهاز من جلسة أخرى. اختر كيفية التعامل معها قبل المزامنة مع هذا الحساب:'
      : `توجد بيانات محفوظة على هذا الجهاز ونسخة أخرى في السحابة (${remoteUpdatedText}). اختر الطريقة المناسبة دون فقدان أي بيانات:`;

    WIRD.UI.openModal({
      title,
      bodyHtml: `
        <div class="auth-alert is-info" style="margin-bottom:12px;">
          ${WIRD.Arabic.escapeHtml(description)}
        </div>
        <div style="display:grid;gap:10px;">
          <button type="button" class="btn btn-primary" id="sync-choice-merge">
            ${isNewCloudAccount ? 'دمج/ترحيل بيانات الجهاز مع الحساب (موصى به)' : 'دمج ذكي للنسختين معاً (موصى به)'}
          </button>
          <button type="button" class="btn btn-secondary" id="sync-choice-local">
            إبقاء بيانات هذا الجهاز واعتمادها
          </button>
          <button type="button" class="btn btn-secondary" id="sync-choice-cloud">
            ${isNewCloudAccount ? 'البدء بحساب جديد نظيف (مع حفظ نسخة احتياطية)' : 'استعادة نسخة السحابة على هذا الجهاز'}
          </button>
        </div>
        <p style="margin:12px 0 0;font-size:0.78rem;color:var(--text-muted);">
          يتم دائماً حفظ نسخة احتياطية محلية قبل تنفيذ أي دمج أو استبدال.
        </p>
      `,
      actionsHtml: `<button type="button" class="btn btn-secondary btn-sm" id="sync-choice-later">تأجيل الآن</button>`,
      onMount: () => {
        const bind = (id, strategy) => {
          const btn = document.getElementById(id);
          btn?.addEventListener('click', async () => {
            btn.disabled = true;
            try {
              WIRD.UI.closeModal();
              await resolveConflict(strategy);
            } catch (err) {
              await handleRemoteError(err);
              WIRD.Notify?.toast?.(err?.message || 'تعذر تنفيذ المزامنة', 'warning');
            }
          });
        };
        bind('sync-choice-merge', 'merge');
        bind('sync-choice-local', 'keep_local');
        bind('sync-choice-cloud', 'use_cloud');
        document.getElementById('sync-choice-later')?.addEventListener('click', () => {
          WIRD.UI.closeModal();
        });
      }
    });
  }

  async function runSync({ interactive = false } = {}) {
    const authSt = WIRD.Auth?.getState?.();
    if (!authSt || authSt.status !== 'authenticated' || !authSt.user?.id) {
      return { ok: false, reason: 'unauthenticated' };
    }
    if (!isOnline()) {
      notify();
      return { ok: false, reason: 'offline' };
    }
    if (pendingRemoteConflict) {
      if (interactive) showConflictModal();
      return { ok: false, reason: 'conflict_pending' };
    }
    if (syncInFlight) return syncInFlight;

    const userId = authSt.user.id;
    syncInFlight = (async () => {
      try {
        lastError = null;
        notify();
        const client = WIRD.getSupabaseClient?.();
        if (!client) throw new Error('Supabase client unavailable');

        const { data: remoteRow, error } = await client
          .from('user_sync_snapshots')
          .select('user_id, app_state, quran_state, prayer_state, tracker_state, features_state, daily_dua_date, schema_version, client_updated_at, server_updated_at')
          .eq('user_id', userId)
          .maybeSingle();

        if (error) throw error;

        const meta = loadMeta();
        const localBundle = collectLocalBundle();
        const meaningfulLocal = hasMeaningfulLocalData(localBundle);
        const sameSyncedUser = meta.lastSyncedUserId === userId;

        if (!remoteRow) {
          if (meta.lastSyncedUserId && meta.lastSyncedUserId !== userId && meaningfulLocal) {
            savePreSyncBackup('switch_to_empty_cloud', userId, localBundle);
            pendingRemoteConflict = { userId, localBundle, remoteRow: null, isNewCloudAccount: true };
            notify();
            showConflictModal();
            return { ok: true, action: 'conflict_prompted' };
          }

          await pushBundleToCloud(localBundle, userId);
          if (meaningfulLocal && interactive !== false) {
            WIRD.Notify?.toast?.('تم ترحيل بياناتك المحلية إلى السحابة بأمان', 'success');
          }
          return { ok: true, action: 'migrated_initial' };
        }

        const remoteChanged = remoteRow.server_updated_at !== meta.lastServerUpdatedAt;

        if (sameSyncedUser) {
          if (!meta.dirty && !remoteChanged) {
            saveMeta({ ...meta, lastSyncedAt: new Date().toISOString() });
            return { ok: true, action: 'noop' };
          }
          if (meta.dirty && !remoteChanged) {
            await pushBundleToCloud(localBundle, userId);
            return { ok: true, action: 'pushed' };
          }
          if (!meta.dirty && remoteChanged) {
            savePreSyncBackup('cloud_pull', userId, localBundle);
            applyBundle(remoteRow);
            saveMeta({
              lastSyncedUserId: userId,
              lastSyncedAt: new Date().toISOString(),
              lastServerUpdatedAt: remoteRow.server_updated_at,
              dirty: false,
              dirtyDomains: [],
              dirtyAt: null,
              schemaVersion: 1
            });
            return { ok: true, action: 'pulled' };
          }
          // Both local dirty and remote changed concurrently for the same user: Smart Merge
          savePreSyncBackup('concurrent_smart_merge', userId, localBundle);
          const merged = smartMergeBundles(localBundle, remoteRow);
          applyBundle(merged);
          await pushBundleToCloud(merged, userId);
          WIRD.Notify?.toast?.('تمت مزامنة ودمج تحديثاتك بين أجهزتك بنجاح', 'success');
          return { ok: true, action: 'smart_merged' };
        }

        // First login on this device (lastSyncedUserId == null) OR switched user with an existing remote snapshot
        if (!meaningfulLocal) {
          applyBundle(remoteRow);
          saveMeta({
            lastSyncedUserId: userId,
            lastSyncedAt: new Date().toISOString(),
            lastServerUpdatedAt: remoteRow.server_updated_at,
            dirty: false,
            dirtyDomains: [],
            dirtyAt: null,
            schemaVersion: 1
          });
          WIRD.Notify?.toast?.('تم استرداد بياناتك السحابية على هذا الجهاز', 'success');
          return { ok: true, action: 'hydrated_clean_device' };
        }

        // Both local meaningful data & remote cloud snapshot exist on first link / account switch
        savePreSyncBackup('initial_or_switch_conflict', userId, localBundle);
        pendingRemoteConflict = { userId, localBundle, remoteRow, isNewCloudAccount: false };
        notify();
        showConflictModal();
        return { ok: true, action: 'conflict_prompted' };
      } catch (err) {
        await handleRemoteError(err);
        if (interactive) {
          WIRD.Notify?.toast?.(err?.message || 'تعذرت المزامنة حالياً، تم الاحتفاظ بتعديلاتك محلياً', 'warning');
        }
        return { ok: false, error: err?.message || 'sync_failed' };
      } finally {
        syncInFlight = null;
        notify();
      }
    })();

    return syncInFlight;
  }

  function schedulePush() {
    if (pushTimer) {
      clearTimeout(pushTimer);
      pushTimer = null;
    }
    // Guests accumulate local changes (dirty) but never sync until sign-in,
    // where syncOnLogin merges/uploads them through the existing flow.
    if (!WIRD.Auth?.isAuthenticated?.()) return;
    if (pendingRemoteConflict) return;
    if (!isOnline()) {
      notify();
      return;
    }
    pushTimer = setTimeout(() => {
      pushTimer = null;
      runSync({ interactive: false });
    }, PUSH_DEBOUNCE_MS);
  }

  function markDirty(domain) {
    const meta = loadMeta();
    const domains = new Set(meta.dirtyDomains || []);
    if (domain) domains.add(String(domain));
    saveMeta({
      ...meta,
      dirty: true,
      dirtyDomains: Array.from(domains),
      dirtyAt: meta.dirtyAt || new Date().toISOString()
    });
    schedulePush();
  }

  function flushIfDirty({ quiet = true } = {}) {
    const meta = loadMeta();
    if (!meta.dirty || pendingRemoteConflict) return Promise.resolve({ ok: true, skipped: true });
    if (pushTimer) {
      clearTimeout(pushTimer);
      pushTimer = null;
    }
    return runSync({ interactive: !quiet });
  }

  function init() {
    if (initialized) return;
    initialized = true;

    global.addEventListener('online', () => {
      flushIfDirty({ quiet: true });
      notify();
    });
    global.addEventListener('offline', () => {
      notify();
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
          flushIfDirty({ quiet: true });
        }
      });
    }
    global.addEventListener('pagehide', () => {
      flushIfDirty({ quiet: true });
    });
  }

  function syncOnLogin() {
    init();
    return runSync({ interactive: false });
  }

  function syncNow({ interactive = true } = {}) {
    init();
    return runSync({ interactive });
  }

  function resetSessionRuntime() {
    if (pushTimer) {
      clearTimeout(pushTimer);
      pushTimer = null;
    }
    pendingRemoteConflict = null;
    lastError = null;
    notify();
  }

  WIRD.CloudSync = {
    init,
    syncOnLogin,
    syncNow,
    markDirty,
    flushIfDirty,
    resolveConflict,
    showConflictModal,
    subscribe,
    getStatus,
    resetSessionRuntime,
    collectLocalBundle,
    applyBundle,
    hasMeaningfulLocalData,
    smartMergeBundles,
    buildActivitySummary,
    getPreSyncBackup,
    savePreSyncBackup
  };
})(window);
