/* ==========================================================================
   WIRD | وِرد — Capacitor Native Android Bridge & Background Alarm Scheduler
   Handles native local notifications (prayers, adhkar, Friday, Quran),
   Android notification channels, StatusBar theming, and SplashScreen lifecycle.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const PRAYER_CHANNEL_ID = 'wird_prayer';
  const PRAYER_SILENT_CHANNEL_ID = 'wird_prayer_silent';
  const ADHKAR_CHANNEL_ID = 'wird_adhkar';

  let cachedPerm = 'prompt';
  let cachedExactAlarm = 'prompt';
  let syncTimer = null;
  let syncPromise = Promise.resolve();
  let initialized = false;

  function isNative() {
    return Boolean(global.Capacitor && typeof global.Capacitor.isNativePlatform === 'function' && global.Capacitor.isNativePlatform());
  }

  function getPlugin(name) {
    return global.Capacitor?.Plugins?.[name] || null;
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

  async function ensureChannels() {
    const LN = getPlugin('LocalNotifications');
    if (!LN || typeof LN.createChannel !== 'function') return;
    const channels = [
      {
        id: PRAYER_CHANNEL_ID,
        name: 'مواقيت الصلاة والأذان',
        description: 'تنبيهات دخول أوقات الصلوات الخمس والتنبيه المسبق',
        importance: 4,
        visibility: 1,
        lights: true,
        lightColor: '#B65D7A',
        vibration: true
      },
      {
        id: PRAYER_SILENT_CHANNEL_ID,
        name: 'مواقيت الصلاة (صامت)',
        description: 'تنبيهات مواقيت الصلاة دون صوت',
        importance: 2,
        visibility: 1,
        vibration: true
      },
      {
        id: ADHKAR_CHANNEL_ID,
        name: 'الأذكار والقرآن والجمعة',
        description: 'تذكيرات أذكار الصباح والمساء والنوم والقرآن ويوم الجمعة',
        importance: 4,
        visibility: 1,
        lights: true,
        lightColor: '#B65D7A',
        vibration: true
      }
    ];
    for (const ch of channels) {
      try {
        await LN.createChannel(ch);
      } catch (_) {}
    }
  }

  async function refreshPermissionState() {
    if (!isNative()) return { display: 'prompt', exactAlarm: 'prompt' };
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

  async function requestPermissions({ promptExactAlarm = false } = {}) {
    if (!isNative()) return 'unsupported';
    const LN = getPlugin('LocalNotifications');
    if (!LN) return 'unsupported';
    try {
      const res = await LN.requestPermissions();
      cachedPerm = res?.display || 'prompt';
      if (cachedPerm === 'granted') {
        await ensureChannels();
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

  function buildScheduledItems(exactAllowed) {
    const items = [];
    const now = new Date();
    const nowMs = now.getTime();

    // 1. Prayer Times (next 3 days) + Pre-Prayer alerts
    const pState = WIRD.PrayerStore?.getPrayerState?.();
    if (pState && pState.notifications?.masterEnabled && WIRD.PrayerCalc && WIRD.CitiesData) {
      const { country, city } = WIRD.CitiesData.findCity(pState.countryCode, pState.cityId);
      const preMins = Number(pState.notifications.preMinutes || 0);
      const isSilent = pState.notifications.soundMode === 'silent';
      const channelId = isSilent ? PRAYER_SILENT_CHANNEL_ID : PRAYER_CHANNEL_ID;
      const fivePrayers = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

      for (let d = 0; d < 3; d++) {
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

        fivePrayers.forEach((key, idx) => {
          const cfg = pState.notifications.prayers?.[key];
          if (!cfg || !cfg.notify) return;
          const pMins = calc.minutes[key];
          if (pMins === null || pMins === undefined) return;
          const meta = (WIRD.PRAYER_META || []).find((m) => m.key === key);
          const fullName = meta?.fullName || key;
          const time12 = calc.formatted12[key];

          if (preMins > 0) {
            const preUtcMs = Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate(), 0, pMins - preMins, 0) - calc.tzOffset * 3600 * 1000;
            if (preUtcMs > nowMs + 5000) {
              items.push({
                id: 1000 + d * 20 + idx * 2,
                title: `وِرد | اقتربت ${fullName} (${city.name})`,
                body: `متبقي ${WIRD.Arabic.formatNumber(preMins)} دقائق — الموعد: ${time12}`,
                channelId,
                smallIcon: 'ic_stat_wird',
                iconColor: '#B65D7A',
                autoCancel: true,
                foreground: true,
                isExactNotification: exactAllowed,
                extra: { route: 'prayer' },
                schedule: { at: new Date(preUtcMs), allowWhileIdle: true }
              });
            }
          }

          const adhanUtcMs = Date.UTC(dt.getFullYear(), dt.getMonth(), dt.getDate(), 0, pMins, 0) - calc.tzOffset * 3600 * 1000;
          if (adhanUtcMs > nowMs + 5000) {
            items.push({
              id: 1000 + d * 20 + idx * 2 + 1,
              title: `وِرد | حان الآن موعد ${fullName} (${city.name})`,
              body: `الوقت: ${time12} — تقبّل الله طاعتكم`,
              channelId,
              smallIcon: 'ic_stat_wird',
              iconColor: '#B65D7A',
              autoCancel: true,
              foreground: true,
              isExactNotification: exactAllowed,
              extra: { route: 'prayer' },
              schedule: { at: new Date(adhanUtcMs), allowWhileIdle: true }
            });
          }
        });
      }
    }

    // 2. Daily Adhkar Reminders
    const appState = WIRD.Store?.getState?.();
    const rem = appState?.settings?.reminders;
    if (rem && rem.enabled) {
      const adhkarSlots = [
        { id: 2001, time: rem.morningTime || '06:30', title: 'وِرد | أذكار الصباح', body: 'لا تنسَ قراءة أذكار الصباح في تطبيق وِرد' },
        { id: 2002, time: rem.eveningTime || '17:30', title: 'وِرد | أذكار المساء', body: 'حان وقت أذكار المساء لحفظك وطمأنينتك' },
        { id: 2003, time: rem.sleepTime || '22:30', title: 'وِرد | أذكار النوم', body: 'اختم يومك بأذكار النوم والاستغفار' }
      ];
      for (const s of adhkarSlots) {
        const hm = parseHM(s.time);
        items.push({
          id: s.id,
          title: s.title,
          body: s.body,
          channelId: ADHKAR_CHANNEL_ID,
          smallIcon: 'ic_stat_wird',
          iconColor: '#B65D7A',
          autoCancel: true,
          foreground: true,
          isExactNotification: exactAllowed,
          extra: { route: 'adhkar' },
          schedule: { on: { hour: hm.hour, minute: hm.minute }, allowWhileIdle: true }
        });
      }
    }

    // 3. Daily Quran Reminder
    const qState = WIRD.QuranStore?.getState?.();
    if (qState?.reminders?.enabled) {
      const hm = parseHM(qState.reminders.time || '20:00', 20, 0);
      items.push({
        id: 2004,
        title: 'وِرد | تذكير القرآن الكريم',
        body: 'حان موعد وردك اليومي من القرآن الكريم',
        channelId: ADHKAR_CHANNEL_ID,
        smallIcon: 'ic_stat_wird',
        iconColor: '#B65D7A',
        autoCancel: true,
        foreground: true,
        isExactNotification: exactAllowed,
        extra: { route: 'quran-journey' },
        schedule: { on: { hour: hm.hour, minute: hm.minute }, allowWhileIdle: true }
      });
    }

    // 4. Weekly Friday Reminders (Weekday.Friday = 6)
    const fState = WIRD.FeaturesStore?.getState?.();
    if (fState?.friday?.enabled) {
      const kahfHM = parseHM(fState.friday.kahfTime || '09:00', 9, 0);
      const salawatHM = parseHM(fState.friday.salawatTime || '16:00', 16, 0);
      items.push({
        id: 2005,
        title: 'وِرد | سورة الكهف يوم الجمعة',
        body: '«مَنْ قَرَأَ سُورَةَ الْكَهْفِ فِي يَوْمِ الْجُمُعَةِ، أَضَاءَ لَهُ مِنَ النُّورِ مَا بَيْنَ الْجُمُعَتَيْنِ»',
        channelId: ADHKAR_CHANNEL_ID,
        smallIcon: 'ic_stat_wird',
        iconColor: '#B65D7A',
        autoCancel: true,
        foreground: true,
        isExactNotification: exactAllowed,
        extra: { route: 'friday' },
        schedule: { on: { weekday: 6, hour: kahfHM.hour, minute: kahfHM.minute }, allowWhileIdle: true }
      });
      items.push({
        id: 2006,
        title: 'وِرد | الصلاة على النبي ﷺ وساعة الإجابة',
        body: '«فَأَكْثِرُوا عَلَيَّ مِنَ الصَّلَاةِ فِيهِ» — ولا تنسَ تحري ساعة الإجابة بعد العصر',
        channelId: ADHKAR_CHANNEL_ID,
        smallIcon: 'ic_stat_wird',
        iconColor: '#B65D7A',
        autoCancel: true,
        foreground: true,
        isExactNotification: exactAllowed,
        extra: { route: 'friday' },
        schedule: { on: { weekday: 6, hour: salawatHM.hour, minute: salawatHM.minute }, allowWhileIdle: true }
      });
    }

    return items;
  }

  async function runSync() {
    if (!isNative()) return;
    const LN = getPlugin('LocalNotifications');
    if (!LN) return;
    const { display, exactAlarm } = await refreshPermissionState();
    if (display !== 'granted') return;

    await ensureChannels();

    try {
      const pending = await LN.getPending();
      const toCancel = (pending?.notifications || [])
        .filter((n) => n.id >= 1000 && n.id < 3000)
        .map((n) => ({ id: n.id }));
      if (toCancel.length) {
        await LN.cancel({ notifications: toCancel });
      }
    } catch (_) {}

    const notifications = buildScheduledItems(exactAlarm === 'granted');
    if (notifications.length) {
      try {
        await LN.schedule({ notifications });
      } catch (_) {}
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
    const LN = getPlugin('LocalNotifications');
    if (!LN) return false;
    const { display } = await refreshPermissionState();
    if (display !== 'granted') return false;
    await ensureChannels();
    const route = (String(url).split('#')[1] || 'home').split('?')[0];
    const id = 9000 + (Math.floor(Date.now() / 100) % 900);
    try {
      await LN.schedule({
        notifications: [
          {
            id,
            title,
            body,
            channelId: route === 'prayer' ? PRAYER_CHANNEL_ID : ADHKAR_CHANNEL_ID,
            smallIcon: 'ic_stat_wird',
            iconColor: '#B65D7A',
            autoCancel: true,
            foreground: true,
            isExactNotification: false,
            extra: { route },
            schedule: { at: new Date(Date.now() + 180) }
          }
        ]
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  async function init() {
    if (!isNative() || initialized) return;
    initialized = true;

    const LN = getPlugin('LocalNotifications');
    if (LN) {
      try {
        await LN.addListener('localNotificationActionPerformed', (ev) => {
          const target = ev?.notification?.extra?.route;
          if (target && WIRD.Router?.navigate) {
            WIRD.Router.navigate(target);
          }
        });
      } catch (_) {}

      const { display } = await refreshPermissionState();
      if (display === 'granted') {
        await ensureChannels();
        scheduleSync();
      }
      const route = WIRD.Router?.getCurrentRoute?.();
      if (['prayer', 'settings', 'friday'].includes(route)) {
        WIRD.Router.renderCurrent();
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          const prev = cachedPerm;
          refreshPermissionState().then(({ display: nextDisplay }) => {
            if (nextDisplay === 'granted') scheduleSync();
            if (nextDisplay !== prev && ['prayer', 'settings', 'friday'].includes(WIRD.Router?.getCurrentRoute?.())) {
              WIRD.Router.renderCurrent();
            }
          });
        }
      });
    }

    const SplashScreen = getPlugin('SplashScreen');
    if (SplashScreen && typeof SplashScreen.hide === 'function') {
      try {
        await SplashScreen.hide();
      } catch (_) {}
    }
  }

  WIRD.Native = {
    isNative,
    init,
    syncStatusBar,
    refreshPermissionState,
    getPermissionStatus,
    getExactAlarmStatus,
    requestPermissions,
    scheduleSync,
    showImmediateNotification
  };
})(window);
