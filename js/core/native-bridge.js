/* ==========================================================================
   WIRD | وِرد — Capacitor Native Android Bridge & Notification Scheduler
   Builds a concrete 14-day schedule (adhan alarms with sound, pre-alerts,
   salawat/dhikr reminders, daily adhkar, Friday, Quran, pinned next-prayer
   boundaries) and hands it to the native WirdNotify plugin, which arms
   exact alarms that fire while the app is closed. Falls back to the
   Capacitor LocalNotifications plugin on older APK builds.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const DAYS_AHEAD = 14;
  const FIVE_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

  const SALAWAT_PHRASES = [
    { title: 'اللهم صلِّ وسلِّم على نبينا محمد ﷺ', body: 'من صلّى عليّ حين يصبح وحين يمسي أدركته شفاعتي يوم القيامة' },
    { title: 'سبحان الله وبحمده', body: 'من قالها مئة مرة حُطّت خطاياه وإن كانت مثل زبد البحر' },
    { title: 'اللهم صلِّ على محمد وعلى آل محمد ﷺ', body: 'أكثروا من الصلاة عليّ يوم الجمعة وليلة الجمعة' },
    { title: 'لا إله إلا الله وحده لا شريك له', body: 'له الملك وله الحمد وهو على كل شيء قدير' },
    { title: 'أستغفر الله العظيم وأتوب إليه', body: 'من لزم الاستغفار جعل الله له من كل همٍّ فرجاً' },
    { title: 'اللهم صلِّ وسلِّم وبارك على سيدنا محمد ﷺ', body: 'صلاة واحدة منك يصلّي الله بها عليك عشراً' },
    { title: 'الحمد لله حمداً كثيراً طيباً مباركاً فيه', body: 'ألا بذكر الله تطمئن القلوب' },
    { title: 'لا حول ولا قوة إلا بالله', body: 'كنز من كنوز الجنة' }
  ];

  let cachedPerm = 'prompt';
  let cachedExactAlarm = 'prompt';
  let cachedBatteryOptimized = false;
  let cachedAdhanAudioReady = false;
  let lastSyncError = '';
  let lastSyncAt = 0;
  let lastSyncInfo = null;
  let nativeDiag = {};
  const pluginCache = {};
  let syncTimer = null;
  let syncPromise = Promise.resolve();
  let initialized = false;

  function isNative() {
    return Boolean(global.Capacitor && typeof global.Capacitor.isNativePlatform === 'function' && global.Capacitor.isNativePlatform());
  }

  function getPlugin(name) {
    if (pluginCache[name]) return pluginCache[name];
    const cap = global.Capacitor;
    if (!cap) return null;
    let plugin = cap.Plugins?.[name] || null;
    if (!plugin && typeof cap.registerPlugin === 'function') {
      // ROOT CAUSE of the total notification failure: Capacitor only puts a
      // plugin into Capacitor.Plugins after JS calls registerPlugin(name).
      // Native registration (MainActivity) only publishes PluginHeaders.
      // This app has no bundler and never called registerPlugin, so
      // WirdNotify/LocalNotifications/StatusBar/SplashScreen were all
      // undefined and every call silently no-opped.
      const header = (cap.PluginHeaders || []).find((h) => h && h.name === name);
      const available = header || (typeof cap.isPluginAvailable === 'function' && cap.isPluginAvailable(name));
      if (available) {
        try { plugin = cap.registerPlugin(name); } catch (e) { lastSyncError = `registerPlugin(${name}): ${e?.message || e}`; }
      }
    }
    if (plugin) pluginCache[name] = plugin;
    return plugin;
  }

  function pluginHeaderNames() {
    return (global.Capacitor?.PluginHeaders || []).map((h) => h?.name).filter(Boolean);
  }

  function hasWirdNotify() {
    return Boolean(getPlugin('WirdNotify'));
  }

  function parseHM(hm, fallbackH = 8, fallbackM = 0) {
    const parts = String(hm || '').split(':');
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    return {
      hour: Number.isFinite(h) && h >= 0 && h <= 23 ? h : fallbackH,
      minute: Number.isFinite(m) && m >= 0 && m <= 59 ? m : fallbackM
    };
  }

  async function syncStatusBar(theme) {
    if (!isNative()) return;
    const StatusBar = getPlugin('StatusBar');
    if (!StatusBar) return;
    const isDark = theme === 'dark';
    try {
      await StatusBar.setOverlaysWebView({ overlay: false });
      await StatusBar.setStyle({ style: 'DARK' });
      await StatusBar.setBackgroundColor({ color: isDark ? '#2A212F' : '#B65D7A' });
    } catch (_) {}
  }

  /* ------------------------------------------------------------------ */
  /* Schedule payload (pure; unit-tested headlessly)                     */
  /* ------------------------------------------------------------------ */

  function salawatSlots({ startHour = 7, endHour = 22, intervalMinutes = 60 } = {}) {
    const slots = [];
    const interval = [30, 60, 120].includes(Number(intervalMinutes)) ? Number(intervalMinutes) : 60;
    const start = Math.max(0, Math.min(23, Number(startHour) || 7)) * 60;
    const end = Math.max(start + interval, Math.min(24, Number(endHour) || 22) * 60);
    for (let t = start; t < end; t += interval) slots.push(t);
    return slots;
  }

  // Daily dhikr/hadith for the home-screen widget, from the app's own
  // verified hadith library, rotating by day. Falls back to a salawat
  // phrase when the library is not loaded yet.
  function widgetDhikr(now = new Date()) {
    const list = WIRD.HADITH_ITEMS || [];
    if (list.length) {
      const seed = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate();
      const h = list[seed % list.length];
      return {
        text: String(h.text || '').slice(0, 220),
        source: [h.narrator, h.source].filter(Boolean).join(' — ').slice(0, 120)
      };
    }
    const phrase = SALAWAT_PHRASES[now.getDate() % SALAWAT_PHRASES.length];
    return { text: phrase.title, source: phrase.body };
  }

  function buildSchedulePayload({ pState, appState, quranState, featuresState, trackerState, now = new Date() } = {}) {
    const alarms = [];
    const pinnedStates = [];
    const nowMs = now.getTime();
    const notif = pState?.notifications || {};
    const master = Boolean(notif.masterEnabled);
    const pinnedEnabled = notif.pinnedEnabled !== false;
    const salawat = notif.salawat || {};
    const adhanTimesMs = [];
    const prayerEvents = [];
    const followUpCfg = notif.followUp || {};
    const followUpEnabled = followUpCfg.enabled !== false;
    const followUpDelay = Math.max(5, Math.min(180, Number(followUpCfg.delayMinutes ?? 30) || 30));
    const followUpSnooze = Math.max(5, Math.min(180, Number(followUpCfg.snoozeMinutes ?? 30) || 30));

    let city = null;
    if (pState && WIRD.PrayerCalc && WIRD.CitiesData) {
      const found = WIRD.CitiesData.findCity(pState.countryCode, pState.cityId);
      const country = found.country;
      city = found.city;
      const preMins = Number(notif.preMinutes || 0);
      const soundMode = notif.soundMode || 'adhan';

      for (let d = 0; d < DAYS_AHEAD; d++) {
        const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
        const calc = WIRD.PrayerCalc.calculateDayTimes({
          date: dt,
          lat: city.lat,
          lng: city.lng,
          timeZone: country.timezone,
          fallbackOffset: country.defaultOffsetHours,
          methodId: pState.methodId,
          asrMethodId: pState.asrMethodId
        });

        const dayTimes = FIVE_PRAYERS.map((key) => {
          const meta = (WIRD.PRAYER_META || []).find((m) => m.key === key);
          return { key, name: meta?.name || key, timeText: calc.formatted12[key] || '' };
        });

        FIVE_PRAYERS.forEach((key, idx) => {
          const pMins = calc.minutes[key];
          if (pMins === null || pMins === undefined) return;
          const meta = (WIRD.PRAYER_META || []).find((m) => m.key === key);
          const fullName = meta?.fullName || key;
          const time12 = calc.formatted12[key];
          const adhanMs = Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate(), 0, pMins, 0) - calc.tzOffset * 3600 * 1000;
          adhanTimesMs.push(adhanMs);
          prayerEvents.push({
            key, fullName, adhanMs,
            dateKey: WIRD.Dates.getLocalDateKey(dt),
            dayIndex: d, prayerIndex: idx
          });

          if (pinnedEnabled && adhanMs > nowMs) {
            pinnedStates.push({ name: fullName, shortName: meta?.name || key, key, icon: meta?.icon || 'sun', at: adhanMs, timeText: time12, city: city.name, day: dayTimes });
            alarms.push({
              id: 30000 + d * 10 + idx,
              at: adhanMs + 30000,
              type: 'pinned',
              title: '',
              body: '',
              route: 'prayer',
              sound: 'none'
            });
          }

          if (!master) return;
          const cfg = notif.prayers?.[key];
          if (!cfg || !cfg.notify) return;

          if (preMins > 0) {
            const preMs = adhanMs - preMins * 60000;
            if (preMs > nowMs + 5000) {
              alarms.push({
                id: 10000 + d * 20 + idx * 2,
                at: preMs,
                type: 'pre',
                title: `وِرد | اقتربت ${fullName} (${city.name})`,
                body: `متبقي ${preMins} دقائق — الموعد: ${time12}`,
                route: 'prayer',
                sound: soundMode === 'silent' ? 'none' : 'default'
              });
            }
          }

          if (adhanMs > nowMs + 5000) {
            const sound = soundMode === 'silent'
              ? 'none'
              : soundMode === 'adhan' && cfg.adhan !== false
                ? 'adhan'
                : 'chime';
            alarms.push({
              id: 10000 + d * 20 + idx * 2 + 1,
              at: adhanMs,
              type: 'adhan',
              title: `وِرد | حان الآن موعد ${fullName} (${city.name})`,
              body: `الوقت: ${time12} — تقبّل الله طاعتكم`,
              route: 'prayer',
              sound
            });
          }
        });
      }
    }

    // Prayer follow-up («هل صليت؟»): one interactive reminder between each
    // prayer and the next, never crowding the next prayer itself.
    if (master && followUpEnabled) {
      const sortedEvents = [...prayerEvents].sort((a, b) => a.adhanMs - b.adhanMs);
      sortedEvents.forEach((ev, i) => {
        const cfg = notif.prayers?.[ev.key];
        if (cfg && !cfg.notify) return;
        if (trackerState?.prayersLog?.[ev.dateKey]?.[ev.key]) return; // already prayed
        let at = ev.adhanMs + followUpDelay * 60000;
        const nextAt = sortedEvents[i + 1]?.adhanMs;
        if (nextAt && at > nextAt - 15 * 60000) at = nextAt - 15 * 60000;
        if (at <= ev.adhanMs + 5 * 60000) return; // gap too short to ask kindly
        if (at <= nowMs + 5000) return;
        alarms.push({
          id: 50000 + ev.dayIndex * 10 + ev.prayerIndex,
          at,
          type: 'followup',
          title: `وِرد | هل صليت ${ev.fullName}؟`,
          body: 'تقبّل الله منك. إن صليت فسجّلها لتنال قلبًا في متابعة الأوراد، أو ذكّرني لاحقًا.',
          route: 'tracker',
          sound: 'default',
          prayerKey: ev.key,
          dateKey: ev.dateKey
        });
      });
    }

    // Salawat / dhikr reminders (device-local clock, quiet hours respected)
    if (salawat.enabled) {
      const slots = salawatSlots(salawat);
      let counter = 0;
      for (let d = 0; d < DAYS_AHEAD; d++) {
        for (const slotMins of slots) {
          const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 0, slotMins, 0).getTime();
          counter += 1;
          if (at <= nowMs + 5000) continue;
          // Avoid clashing with an adhan within 10 minutes either side.
          if (adhanTimesMs.some((t) => Math.abs(t - at) < 10 * 60000)) continue;
          const phrase = SALAWAT_PHRASES[counter % SALAWAT_PHRASES.length];
          alarms.push({
            id: 40000 + counter,
            at,
            type: 'reminder',
            title: `وِرد | ${phrase.title}`,
            body: phrase.body,
            route: 'tasbih',
            sound: 'default'
          });
        }
      }
    }

    // Daily adhkar + Quran reminders (concrete times, device-local)
    const rem = appState?.settings?.reminders;
    const dailySlots = [];
    if (rem?.enabled) {
      dailySlots.push(
        { time: rem.morningTime || '06:30', title: 'وِرد | أذكار الصباح', body: 'لا تنسَ قراءة أذكار الصباح في تطبيق وِرد', route: 'adhkar' },
        { time: rem.eveningTime || '17:30', title: 'وِرد | أذكار المساء', body: 'حان وقت أذكار المساء لحفظك وطمأنينتك', route: 'adhkar' },
        { time: rem.sleepTime || '22:30', title: 'وِرد | أذكار النوم', body: 'اختم يومك بأذكار النوم والاستغفار', route: 'adhkar' }
      );
    }
    if (quranState?.reminders?.enabled) {
      dailySlots.push({
        time: quranState.reminders.time || '20:00',
        title: 'وِرد | تذكير القرآن الكريم',
        body: 'حان موعد وردك اليومي من القرآن الكريم',
        route: 'quran-journey'
      });
    }
    dailySlots.forEach((slot, slotIdx) => {
      const hm = parseHM(slot.time);
      for (let d = 0; d < DAYS_AHEAD; d++) {
        const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, hm.hour, hm.minute, 0).getTime();
        if (at <= nowMs + 5000) continue;
        alarms.push({
          id: 20000 + d * 10 + slotIdx,
          at,
          type: 'daily',
          title: slot.title,
          body: slot.body,
          route: slot.route,
          sound: 'default'
        });
      }
    });

    // Friday reminders (next two Fridays)
    const friday = featuresState?.friday;
    if (friday?.enabled) {
      const kahfHM = parseHM(friday.kahfTime || '09:00', 9, 0);
      const salawatHM = parseHM(friday.salawatTime || '16:00', 16, 0);
      let added = 0;
      for (let d = 0; d < DAYS_AHEAD && added < 2; d++) {
        const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
        if (dt.getDay() !== 5) continue;
        added += 1;
        const items = [
          { hm: kahfHM, title: 'وِرد | سورة الكهف يوم الجمعة', body: '«مَنْ قَرَأَ سُورَةَ الْكَهْفِ فِي يَوْمِ الْجُمُعَةِ، أَضَاءَ لَهُ مِنَ النُّورِ مَا بَيْنَ الْجُمُعَتَيْنِ»' },
          { hm: salawatHM, title: 'وِرد | الصلاة على النبي ﷺ وساعة الإجابة', body: '«فَأَكْثِرُوا عَلَيَّ مِنَ الصَّلَاةِ فِيهِ» — ولا تنسَ تحري ساعة الإجابة بعد العصر' }
        ];
        items.forEach((item, i) => {
          const at = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), item.hm.hour, item.hm.minute, 0).getTime();
          if (at <= nowMs + 5000) return;
          alarms.push({
            id: 21000 + added * 10 + i,
            at,
            type: 'daily',
            title: item.title,
            body: item.body,
            route: 'friday',
            sound: 'default'
          });
        });
      }
    }

    alarms.sort((a, b) => a.at - b.at);
    pinnedStates.sort((a, b) => a.at - b.at);

    const muezzin = (WIRD.ADHAN_MUEZZINS || []).find((m) => m.id === pState?.adhan?.muezzinId)
      || (WIRD.ADHAN_MUEZZINS || [])[0];

    return {
      version: 2,
      generatedAt: nowMs,
      alarms: alarms.slice(0, 900),
      pinned: { enabled: pinnedEnabled, states: pinnedStates.slice(0, 80) },
      adhanAudioUrl: notif.soundMode === 'adhan' && muezzin?.url ? muezzin.url : '',
      adhanVolume: Math.max(0, Math.min(1, Number(pState?.adhan?.volume ?? 0.85))),
      followUp: { enabled: Boolean(master && followUpEnabled), delayMinutes: followUpDelay, snoozeMinutes: followUpSnooze },
      widget: {
        states: pinnedStates.slice(0, 80),
        city: city ? city.name : '',
        dhikr: widgetDhikr(now)
      }
    };
  }

  function currentPayload() {
    return buildSchedulePayload({
      pState: WIRD.PrayerStore?.getPrayerState?.(),
      appState: WIRD.Store?.getState?.(),
      quranState: WIRD.QuranStore?.getState?.(),
      featuresState: WIRD.FeaturesStore?.getState?.(),
      trackerState: WIRD.PrayerStore?.getTrackerState?.(),
      now: new Date()
    });
  }

  /* ------------------------------------------------------------------ */
  /* Permission state                                                    */
  /* ------------------------------------------------------------------ */

  async function refreshPermissionState() {
    if (!isNative()) return { display: 'prompt', exactAlarm: 'prompt' };
    const WN = getPlugin('WirdNotify');
    if (WN) {
      try {
        const st = await WN.getStatus();
        cachedPerm = st?.display || 'prompt';
        cachedExactAlarm = st?.exactAlarm || 'prompt';
        cachedBatteryOptimized = Boolean(st?.batteryOptimized);
        cachedAdhanAudioReady = Boolean(st?.adhanAudioReady);
        nativeDiag = st || {};
      } catch (e) { lastSyncError = `getStatus: ${e?.message || e}`; }
      return { display: cachedPerm, exactAlarm: cachedExactAlarm };
    }
    const LN = getPlugin('LocalNotifications');
    if (!LN) return { display: 'denied', exactAlarm: 'denied' };
    try {
      const permRes = await LN.checkPermissions();
      cachedPerm = permRes?.display || 'prompt';
    } catch (_) {}
    try {
      if (typeof LN.checkExactNotificationSetting === 'function') {
        const exactRes = await LN.checkExactNotificationSetting();
        cachedExactAlarm = exactRes?.exact_alarm || 'granted';
      } else {
        cachedExactAlarm = 'granted';
      }
    } catch (_) {}
    return { display: cachedPerm, exactAlarm: cachedExactAlarm };
  }

  function getPermissionStatus() {
    if (cachedPerm === 'granted') return 'granted';
    if (cachedPerm === 'denied') return 'denied';
    return 'default';
  }

  function getExactAlarmStatus() {
    return cachedExactAlarm;
  }

  function getNativeStatus() {
    return {
      display: cachedPerm,
      exactAlarm: cachedExactAlarm,
      batteryOptimized: cachedBatteryOptimized,
      adhanAudioReady: cachedAdhanAudioReady,
      hasWirdNotify: hasWirdNotify(),
      pluginHeaders: pluginHeaderNames(),
      scheduledCount: Number(nativeDiag.scheduledCount || 0),
      nextAlarmAt: Number(nativeDiag.nextAlarmAt || 0),
      notificationsEnabled: nativeDiag.notificationsEnabled !== false,
      channelImportance: nativeDiag.channelImportanceAdhan !== undefined
        ? nativeDiag.channelImportanceAdhan
        : (nativeDiag.channelImportance && typeof nativeDiag.channelImportance === 'object'
          ? nativeDiag.channelImportance.adhan
          : nativeDiag.channelImportance),
      channelSoundEnabled: nativeDiag.channelSoundEnabledAdhan,
      dndFilter: Number(nativeDiag.dndFilter) >= 0 ? nativeDiag.dndFilter : undefined,
      alarmVolume: nativeDiag.alarmVolume,
      alarmVolumeMax: nativeDiag.alarmVolumeMax,
      ringerMode: nativeDiag.ringerMode,
      adhanAudioState: nativeDiag.adhanAudioState || (cachedAdhanAudioReady ? 'ready' : 'bundled'),
      lastAdhanAt: Number(nativeDiag.lastAdhanAt || 0),
      lastAdhanOk: nativeDiag.lastAdhanOk,
      lastAdhanSource: nativeDiag.lastAdhanSource || '',
      lastAdhanError: nativeDiag.lastAdhanError || '',
      widgetPinSupported: Boolean(nativeDiag.widgetPinSupported),
      widgetCount: Number(nativeDiag.widgetCount || 0),
      sdk: Number(nativeDiag.sdk || 0),
      lastSyncAt,
      lastSyncError: lastSyncError || nativeDiag.lastError || '',
      lastSyncInfo
    };
  }

  function getLastError() { return lastSyncError || nativeDiag.lastError || ''; }

  async function requestPermissions({ promptExactAlarm = false } = {}) {
    if (!isNative()) return 'unsupported';
    const WN = getPlugin('WirdNotify');
    if (WN) {
      try {
        const st = await Promise.race([
          WN.requestPermissions(),
          new Promise((_, reject) => setTimeout(() => reject(new Error('انتهت مهلة طلب الإذن دون رد من النظام')), 90000))
        ]);
        cachedPerm = st?.display || 'prompt';
        cachedExactAlarm = st?.exactAlarm || cachedExactAlarm;
        nativeDiag = st || nativeDiag;
        if (cachedPerm === 'granted') {
          lastSyncError = '';
          scheduleSync();
          return 'granted';
        }
        return cachedPerm === 'denied' ? 'denied' : 'default';
      } catch (e) {
        lastSyncError = `requestPermissions: ${e?.message || e}`;
        return 'denied';
      }
    }
    const LN = getPlugin('LocalNotifications');
    if (!LN) return 'unsupported';
    try {
      const res = await LN.requestPermissions();
      cachedPerm = res?.display || 'prompt';
      if (cachedPerm === 'granted') {
        if (promptExactAlarm && typeof LN.checkExactNotificationSetting === 'function') {
          const ex = await LN.checkExactNotificationSetting();
          cachedExactAlarm = ex?.exact_alarm || 'granted';
          if (cachedExactAlarm !== 'granted' && typeof LN.changeExactNotificationSetting === 'function') {
            const changed = await LN.changeExactNotificationSetting();
            cachedExactAlarm = changed?.exact_alarm || cachedExactAlarm;
          }
        }
        scheduleSync();
        return 'granted';
      }
      return cachedPerm === 'denied' ? 'denied' : 'default';
    } catch (_) {
      return 'denied';
    }
  }

  async function openAppSettings() {
    const WN = getPlugin('WirdNotify');
    if (WN) { try { await WN.openAppSettings(); } catch (_) {} }
  }

  async function openExactAlarmSettings() {
    const WN = getPlugin('WirdNotify');
    if (WN) { try { await WN.openExactAlarmSettings(); return; } catch (_) {} }
    const LN = getPlugin('LocalNotifications');
    if (LN && typeof LN.changeExactNotificationSetting === 'function') {
      try { await LN.changeExactNotificationSetting(); } catch (_) {}
    }
  }

  async function openBatterySettings() {
    const WN = getPlugin('WirdNotify');
    if (WN) { try { await WN.openBatterySettings(); } catch (_) {} }
  }

  async function testNotification(kind = 'reminder') {
    if (!isNative()) return { ok: false, error: 'ليس تطبيق أندرويد' };
    const WN = getPlugin('WirdNotify');
    if (!WN) return { ok: false, error: `إضافة WirdNotify غير موجودة (headers: ${pluginHeaderNames().join(', ') || 'لا شيء'})` };
    const { display } = await refreshPermissionState();
    if (display !== 'granted') return { ok: false, error: `إذن الإشعارات غير ممنوح (${display})` };
    try {
      const res = await WN.testNotification({ kind });
      if (res?.posted) return { ok: true, error: '' };
      return { ok: false, error: res?.error || 'رفض النظام عرض الإشعار دون سبب معلن' };
    } catch (e) {
      lastSyncError = `testNotification: ${e?.message || e}`;
      return { ok: false, error: lastSyncError };
    }
  }

  /** Test the adhan and verify audio actually started playing. */
  async function testAdhan() {
    if (!isNative()) return { ok: false, playing: false, error: 'ليس تطبيق أندرويد' };
    const WN = getPlugin('WirdNotify');
    if (!WN) return { ok: false, playing: false, error: 'إضافة WirdNotify غير موجودة في هذا الإصدار' };
    const { display } = await refreshPermissionState();
    if (display !== 'granted') return { ok: false, playing: false, error: `إذن الإشعارات غير ممنوح (${display})` };
    scheduleSync();
    try {
      if (typeof WN.testAdhan === 'function') {
        const res = await WN.testAdhan();
        await refreshPermissionState();
        return {
          ok: Boolean(res?.ok && res?.playing),
          playing: Boolean(res?.playing),
          source: res?.source || '',
          error: res?.error || ''
        };
      }
      const res = await testNotification('adhan');
      return { ok: res.ok, playing: res.ok, source: 'legacy', error: res.error || '' };
    } catch (e) {
      lastSyncError = `testAdhan: ${e?.message || e}`;
      return { ok: false, playing: false, error: lastSyncError };
    }
  }

  async function openChannelSettings(channel = 'adhan') {
    const WN = getPlugin('WirdNotify');
    if (WN && typeof WN.openChannelSettings === 'function') {
      try { await WN.openChannelSettings({ channel }); return true; } catch (_) {}
    }
    await openAppSettings();
    return false;
  }

  async function requestPinWidget() {
    if (!isNative()) return { ok: false, supported: false, error: 'الويدجت متاح في تطبيق أندرويد' };
    const WN = getPlugin('WirdNotify');
    if (!WN || typeof WN.requestPinWidget !== 'function') {
      return { ok: false, supported: false, error: 'إصدار التطبيق الحالي لا يدعم إضافة الويدجت من الداخل' };
    }
    scheduleSync();
    try {
      const res = await WN.requestPinWidget();
      return { ok: Boolean(res?.ok), supported: Boolean(res?.supported), error: res?.error || '' };
    } catch (e) {
      return { ok: false, supported: false, error: e?.message || String(e) };
    }
  }

  /**
   * Apply «نعم، صليت» answers given from the native follow-up
   * notification while the app was closed. Idempotent via hearts ledger.
   */
  async function consumeFollowUpActions() {
    const WN = getPlugin('WirdNotify');
    if (!WN || typeof WN.consumeFollowUpActions !== 'function') return 0;
    try {
      const res = await WN.consumeFollowUpActions();
      const actions = Array.isArray(res?.actions) ? res.actions : [];
      let applied = 0;
      for (const a of actions) {
        if (a?.prayerKey && a?.dateKey && WIRD.PrayerStore?.setPrayerCompleted) {
          WIRD.PrayerStore.setPrayerCompleted(a.prayerKey, a.dateKey, true);
          applied += 1;
        }
      }
      if (applied && WIRD.Router?.getCurrentRoute?.() === 'tracker') {
        WIRD.Router.renderCurrent();
      }
      return applied;
    } catch (_) {
      return 0;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Sync                                                                */
  /* ------------------------------------------------------------------ */

  async function runSync() {
    if (!isNative()) return;
    const payload = currentPayload();
    const WN = getPlugin('WirdNotify');
    if (WN) {
      try {
        const res = await WN.syncSchedule({ config: payload });
        if (res?.exactAlarm) cachedExactAlarm = res.exactAlarm;
        cachedAdhanAudioReady = Boolean(res?.adhanAudioReady);
        lastSyncAt = Date.now();
        lastSyncError = res?.error || '';
        lastSyncInfo = {
          alarms: payload.alarms.length,
          pinnedStates: payload.pinned.states.length,
          armed: Boolean(res?.armed),
          nextAt: Number(res?.nextAt || 0),
          scheduledCount: Number(res?.scheduledCount || 0)
        };
        nativeDiag = { ...nativeDiag, scheduledCount: lastSyncInfo.scheduledCount, nextAlarmAt: lastSyncInfo.nextAt };
      } catch (e) {
        lastSyncAt = Date.now();
        lastSyncError = `syncSchedule: ${e?.message || e}`;
      }
      return;
    }
    lastSyncError = `إضافة WirdNotify غير موجودة (headers: ${pluginHeaderNames().join(', ') || 'لا شيء'})`;
    // Legacy fallback for older APK builds without the WirdNotify plugin.
    const LN = getPlugin('LocalNotifications');
    if (!LN) return;
    const { display, exactAlarm } = await refreshPermissionState();
    if (display !== 'granted') return;
    try {
      await LN.createChannel({
        id: 'wird_prayer', name: 'مواقيت الصلاة والأذان', importance: 4,
        visibility: 1, vibration: true, lightColor: '#B65D7A'
      });
      await LN.createChannel({
        id: 'wird_adhkar', name: 'الأذكار والتذكيرات', importance: 4,
        visibility: 1, vibration: true, lightColor: '#B65D7A'
      });
    } catch (_) {}
    try {
      const pending = await LN.getPending();
      const toCancel = (pending?.notifications || []).map((n) => ({ id: n.id }));
      if (toCancel.length) await LN.cancel({ notifications: toCancel });
    } catch (_) {}
    const notifications = payload.alarms
      .filter((a) => a.type !== 'pinned')
      .slice(0, 60)
      .map((a) => ({
        id: a.id % 100000,
        title: a.title,
        body: a.body,
        channelId: a.type === 'adhan' || a.type === 'pre' ? 'wird_prayer' : 'wird_adhkar',
        smallIcon: 'ic_stat_wird',
        iconColor: '#B65D7A',
        autoCancel: true,
        foreground: true,
        isExactNotification: exactAlarm === 'granted',
        extra: { route: a.route },
        schedule: { at: new Date(a.at), allowWhileIdle: true }
      }));
    if (notifications.length) {
      try { await LN.schedule({ notifications }); } catch (_) {}
    }
  }

  function scheduleSync() {
    if (!isNative()) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncPromise = syncPromise.then(runSync).catch(() => {});
    }, 250);
  }

  async function showImmediateNotification({ title, body = '', url = './index.html' } = {}) {
    if (!isNative()) return false;
    const route = (String(url).split('#')[1] || 'home').split('?')[0];
    const { display } = await refreshPermissionState();
    if (display !== 'granted') return false;
    const WN = getPlugin('WirdNotify');
    if (WN) {
      try {
        const res = await WN.postNow({ title, body, route });
        return Boolean(res?.posted);
      } catch (_) {
        return false;
      }
    }
    const LN = getPlugin('LocalNotifications');
    if (!LN) return false;
    const id = 9000 + (Math.floor(Date.now() / 100) % 900);
    try {
      await LN.schedule({
        notifications: [{
          id, title, body,
          channelId: route === 'prayer' ? 'wird_prayer' : 'wird_adhkar',
          smallIcon: 'ic_stat_wird',
          iconColor: '#B65D7A',
          autoCancel: true,
          foreground: true,
          extra: { route },
          schedule: { at: new Date(Date.now() + 180) }
        }]
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  async function consumePendingRoute() {
    const WN = getPlugin('WirdNotify');
    if (!WN) return;
    try {
      const res = await WN.consumeRoute();
      if (res?.route && WIRD.Router?.navigate) WIRD.Router.navigate(res.route);
    } catch (_) {}
  }

  async function init() {
    if (!isNative() || initialized) return;
    initialized = true;

    const LN = getPlugin('LocalNotifications');
    if (LN) {
      try {
        await LN.addListener('localNotificationActionPerformed', (ev) => {
          const target = ev?.notification?.extra?.route;
          if (target && WIRD.Router?.navigate) WIRD.Router.navigate(target);
        });
      } catch (_) {}
    }

    const { display } = await refreshPermissionState();
    // Always hand the schedule to native code, even before permission is
    // granted, so alarms/pinned exist the moment the user allows it.
    scheduleSync();
    if (display === 'prompt' || display === 'prompt-with-rationale') {
      // Root-cause fix: master notifications default to ON, but the OS
      // permission was never requested unless the user found a toggle.
      // Ask once, shortly after first launch.
      let asked = false;
      try { asked = global.localStorage.getItem('wird_notif_prompted_v2') === '1'; } catch (_) {}
      const pState = WIRD.PrayerStore?.getPrayerState?.();
      if (!asked && pState?.notifications?.masterEnabled) {
        setTimeout(async () => {
          const perm = await requestPermissions();
          try { global.localStorage.setItem('wird_notif_prompted_v2', '1'); } catch (_) {}
          if (perm === 'granted') scheduleSync();
          if (['prayer', 'settings', 'friday'].includes(WIRD.Router?.getCurrentRoute?.())) {
            WIRD.Router.renderCurrent();
          }
        }, 1500);
      }
    }

    await consumePendingRoute();
    await consumeFollowUpActions();
    const route = WIRD.Router?.getCurrentRoute?.();
    if (['prayer', 'settings', 'friday'].includes(route)) {
      WIRD.Router.renderCurrent();
    }

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        const prev = cachedPerm;
        refreshPermissionState().then(({ display: nextDisplay }) => {
          if (nextDisplay === 'granted') scheduleSync();
          consumePendingRoute();
          consumeFollowUpActions();
          if (nextDisplay !== prev && ['prayer', 'settings', 'friday'].includes(WIRD.Router?.getCurrentRoute?.())) {
            WIRD.Router.renderCurrent();
          }
        });
      }
    });

    const SplashScreen = getPlugin('SplashScreen');
    if (SplashScreen && typeof SplashScreen.hide === 'function') {
      try { await SplashScreen.hide(); } catch (_) {}
    }
  }

  WIRD.Native = {
    isNative,
    init,
    syncStatusBar,
    refreshPermissionState,
    getPermissionStatus,
    getExactAlarmStatus,
    getNativeStatus,
    getLastError,
    pluginHeaderNames,
    requestPermissions,
    openAppSettings,
    openExactAlarmSettings,
    openBatterySettings,
    testNotification,
    testAdhan,
    openChannelSettings,
    requestPinWidget,
    consumeFollowUpActions,
    widgetDhikr,
    scheduleSync,
    showImmediateNotification,
    buildSchedulePayload,
    salawatSlots,
    SALAWAT_PHRASES
  };
})(window);
