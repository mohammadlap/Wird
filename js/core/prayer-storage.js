/* ==========================================================================
   WIRD | وِرد — Prayer Times, Adhan, Notifications & Worship Tracker Storage
   Default Country: Syria (SY) | Default City: Idlib (idlib)
   Persists user choices in LocalStorage (mirrored to IndexedDB) and never
   resets city back to Idlib after user selects another city.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const PRAYER_STORAGE_KEY = 'wird_prayer_state';
  const TRACKER_STORAGE_KEY = 'wird_islamic_tracker';
  const SCHEMA_VERSION = 1;

  function createDefaultPrayerState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      countryCode: WIRD.DEFAULT_COUNTRY || 'SY',
      cityId: WIRD.DEFAULT_CITY || 'idlib',
      methodId: 'mwl',
      asrMethodId: 'shafi',
      notifications: {
        masterEnabled: true,
        preMinutes: 10, // 0 | 5 | 10 | 15
        vibration: true,
        soundMode: 'adhan', // 'adhan' | 'chime' | 'silent'
        pinnedEnabled: true, // إشعار مثبت بالصلاة القادمة والوقت المتبقي
        salawat: {
          enabled: true, // تذكيرات الصلاة على النبي ﷺ وذكر الله
          intervalMinutes: 60, // 30 | 60 | 120
          startHour: 7,
          endHour: 22,
          lastFiredSlot: null
        },
        prayers: {
          fajr: { notify: true, adhan: true },
          dhuhr: { notify: true, adhan: true },
          asr: { notify: true, adhan: true },
          maghrib: { notify: true, adhan: true },
          isha: { notify: true, adhan: true }
        },
        sentLog: {},
        followUp: {
          enabled: true, // «هل صليت؟» بعد كل صلاة
          delayMinutes: 30, // بعد دخول الوقت
          snoozeMinutes: 30 // عند اختيار «ذكّرني لاحقًا»
        }
      },
      adhan: {
        muezzinId: 'alafasy_a9',
        volume: 0.85
      }
    };
  }

  function createDefaultTrackerState() {
    return {
      schemaVersion: 1,
      prayersLog: {}, // [dateKey]: { fajr: bool, dhuhr: bool, asr: bool, maghrib: bool, isha: bool }
      fastingDates: [], // ['YYYY-MM-DD', ...]
      charityLog: {}, // [dateKey]: ['charity_id', ...]
      zakatPrefs: {
        goldGramPrice: 85,
        silverGramPrice: 1.05,
        currencyLabel: 'USD'
      },
      favoriteDuas: [],
      favoriteNames: [],
      hearts: { ledger: {}, seededAt: null } // نظام القلوب: سجل idempotent
    };
  }

  let prayerMem = null;
  let trackerMem = null;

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

  function getPrayerState() {
    if (prayerMem) return prayerMem;
    const def = createDefaultPrayerState();
    try {
      const raw = global.localStorage.getItem(PRAYER_STORAGE_KEY);
      if (!raw) {
        prayerMem = def;
        savePrayerState(def);
        return def;
      }
      const parsed = JSON.parse(raw);
      prayerMem = mergeDeep(def, parsed);
      prayerMem.schemaVersion = SCHEMA_VERSION;
      return prayerMem;
    } catch (_) {
      prayerMem = def;
      return def;
    }
  }

  function savePrayerState(state) {
    prayerMem = state;
    try {
      // Prune old sentLog entries older than 7 days to keep storage clean
      const todayKey = WIRD.Dates.getLocalDateKey();
      const sent = state.notifications?.sentLog;
      if (sent && Object.keys(sent).length > 80) {
        const keepPrefix = todayKey;
        const nextSent = {};
        for (const k of Object.keys(sent)) {
          if (k.startsWith(keepPrefix)) nextSent[k] = sent[k];
        }
        state.notifications.sentLog = nextSent;
      }
      global.localStorage.setItem(PRAYER_STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (_) {
      return false;
    }
  }

  function updatePrayerState(mutator, opts = {}) {
    const s = getPrayerState();
    mutator(s);
    s.updatedAt = new Date().toISOString();
    savePrayerState(s);
    if (WIRD.AdhanPlayer?.syncWithServiceWorker) {
      WIRD.AdhanPlayer.syncWithServiceWorker();
    }
    if (WIRD.Native?.scheduleSync) {
      WIRD.Native.scheduleSync();
    }
    if (!opts.skipSync && WIRD.CloudSync?.markDirty) {
      WIRD.CloudSync.markDirty('prayer');
    }
    return s;
  }

  function replacePrayerFromCloud(incoming) {
    const def = createDefaultPrayerState();
    const next = incoming && typeof incoming === 'object' ? mergeDeep(def, incoming) : def;
    if (incoming && typeof incoming.updatedAt === 'string') {
      next.updatedAt = incoming.updatedAt;
    }
    prayerMem = next;
    savePrayerState(next);
    if (WIRD.AdhanPlayer?.syncWithServiceWorker) {
      WIRD.AdhanPlayer.syncWithServiceWorker();
    }
    if (WIRD.Native?.scheduleSync) {
      WIRD.Native.scheduleSync();
    }
    return next;
  }

  function setCity(countryCode, cityId) {
    const { country, city } = WIRD.CitiesData.findCity(countryCode, cityId);
    return updatePrayerState((s) => {
      s.countryCode = country.code;
      s.cityId = city.id;
    });
  }

  function getTrackerState() {
    if (trackerMem) return trackerMem;
    const def = createDefaultTrackerState();
    try {
      const raw = global.localStorage.getItem(TRACKER_STORAGE_KEY);
      if (!raw) {
        trackerMem = def;
        saveTrackerState(def);
        return def;
      }
      trackerMem = mergeDeep(def, JSON.parse(raw));
      return trackerMem;
    } catch (_) {
      trackerMem = def;
      return def;
    }
  }

  function saveTrackerState(state) {
    trackerMem = state;
    try {
      global.localStorage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (_) {
      return false;
    }
  }

  function updateTrackerState(mutator, opts = {}) {
    const s = getTrackerState();
    mutator(s);
    s.updatedAt = new Date().toISOString();
    saveTrackerState(s);
    if (!opts.skipSync && WIRD.CloudSync?.markDirty) {
      WIRD.CloudSync.markDirty('tracker');
    }
    return s;
  }

  function replaceTrackerFromCloud(incoming) {
    const def = createDefaultTrackerState();
    const next = incoming && typeof incoming === 'object' ? mergeDeep(def, incoming) : def;
    // Never lose earned hearts: union the local ledger with the incoming
    // one (older backups/cloud rows may predate the hearts system).
    const localLedger = trackerMem?.hearts?.ledger || {};
    const incomingLedger = next.hearts?.ledger || {};
    next.hearts = {
      ...(next.hearts || {}),
      ledger: { ...localLedger, ...incomingLedger },
      seededAt: next.hearts?.seededAt || trackerMem?.hearts?.seededAt || null
    };
    if (incoming && typeof incoming.updatedAt === 'string') {
      next.updatedAt = incoming.updatedAt;
    }
    trackerMem = next;
    saveTrackerState(next);
    return next;
  }

  function togglePrayerCompleted(prayerKey, dateKey = WIRD.Dates.getLocalDateKey()) {
    let checked = false;
    updateTrackerState((s) => {
      s.prayersLog = s.prayersLog || {};
      s.prayersLog[dateKey] = s.prayersLog[dateKey] || {};
      checked = !s.prayersLog[dateKey][prayerKey];
      s.prayersLog[dateKey][prayerKey] = checked;
    });
    if (checked && WIRD.Hearts?.awardPrayer) {
      WIRD.Hearts.awardPrayer(prayerKey, dateKey);
      WIRD.Hearts.checkDailyWird?.(dateKey);
    }
    return checked;
  }

  function setPrayerCompleted(prayerKey, dateKey = WIRD.Dates.getLocalDateKey(), done = true) {
    updateTrackerState((s) => {
      s.prayersLog = s.prayersLog || {};
      s.prayersLog[dateKey] = s.prayersLog[dateKey] || {};
      s.prayersLog[dateKey][prayerKey] = Boolean(done);
    });
    if (done && WIRD.Hearts?.awardPrayer) {
      WIRD.Hearts.awardPrayer(prayerKey, dateKey);
      WIRD.Hearts.checkDailyWird?.(dateKey);
    }
    return Boolean(done);
  }

  function isPrayerCompleted(prayerKey, dateKey = WIRD.Dates.getLocalDateKey()) {
    const s = getTrackerState();
    return Boolean(s.prayersLog?.[dateKey]?.[prayerKey]);
  }

  function toggleFastingDate(dateKey = WIRD.Dates.getLocalDateKey()) {
    let added = false;
    updateTrackerState((s) => {
      s.fastingDates = Array.isArray(s.fastingDates) ? s.fastingDates : [];
      const idx = s.fastingDates.indexOf(dateKey);
      if (idx === -1) {
        s.fastingDates.push(dateKey);
        s.fastingDates.sort();
        added = true;
      } else {
        s.fastingDates.splice(idx, 1);
        added = false;
      }
    });
    return added;
  }

  function toggleCharityDeed(deedId, dateKey = WIRD.Dates.getLocalDateKey()) {
    let added = false;
    updateTrackerState((s) => {
      s.charityLog = s.charityLog || {};
      const list = Array.isArray(s.charityLog[dateKey]) ? s.charityLog[dateKey] : [];
      const idx = list.indexOf(deedId);
      if (idx === -1) {
        list.push(deedId);
        added = true;
      } else {
        list.splice(idx, 1);
        added = false;
      }
      s.charityLog[dateKey] = list;
    });
    return added;
  }

  WIRD.PrayerStore = {
    getPrayerState,
    updatePrayerState,
    replacePrayerFromCloud,
    createDefaultPrayerState,
    setCity,
    getTrackerState,
    updateTrackerState,
    replaceTrackerFromCloud,
    createDefaultTrackerState,
    togglePrayerCompleted,
    setPrayerCompleted,
    isPrayerCompleted,
    toggleFastingDate,
    toggleCharityDeed
  };
})(window);
