/* ==========================================================================
   WIRD | وِرد — Adhan Audio Player, Offline Audio Cache & Prayer Alerts
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const ADHAN_CACHE_NAME = 'wird-adhan-audio-v1';
  const audio = typeof Audio !== 'undefined' ? new Audio() : null;
  let audioCtx = null;

  const playbackState = {
    playing: false,
    loading: false,
    muezzinId: null,
    label: '',
    currentTime: 0,
    duration: 0
  };

  const listeners = new Set();
  let alertLoopId = null;
  let activeAlertCardId = null;

  function emit() {
    for (const fn of listeners) {
      try {
        fn({ ...playbackState });
      } catch (_) {}
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function getMuezzin(id) {
    const list = WIRD.ADHAN_MUEZZINS || [];
    return list.find((m) => m.id === id) || list[0];
  }

  // Synthesize gentle harmonic Islamic chime locally using Web Audio API (100% Offline)
  function playGentleChime(volume = 0.85) {
    try {
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx) return false;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6 serene arpeggio
      notes.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.18);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.18);
        gain.gain.exponentialRampToValueAtTime(Math.max(0.05, volume * 0.28), now + idx * 0.18 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.18 + 0.9);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + idx * 0.18);
        osc.stop(now + idx * 0.18 + 0.95);
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  async function playAdhan(muezzinIdOverride = null, label = 'الأذان الكامل') {
    const pState = WIRD.PrayerStore.getPrayerState();
    const muezzinId = muezzinIdOverride || pState.adhan?.muezzinId || 'alafasy_a9';
    const muezzin = getMuezzin(muezzinId);
    const volume = Math.max(0, Math.min(1, Number(pState.adhan?.volume ?? 0.85)));

    if (!muezzin || muezzin.isBuiltIn || !muezzin.url) {
      stop();
      playGentleChime(volume);
      WIRD.Notify.toast('تم تشغيل التنبيه الصوتي الهادئ', 'success');
      return { ok: true, mode: 'chime' };
    }

    if (!audio) return { ok: false, reason: 'no-audio' };

    playbackState.loading = true;
    playbackState.playing = false;
    playbackState.muezzinId = muezzin.id;
    playbackState.label = `${label} — ${muezzin.name}`;
    emit();

    audio.volume = volume;
    audio.src = muezzin.url;

    try {
      await audio.play();
      playbackState.loading = false;
      playbackState.playing = true;
      emit();
      return { ok: true, mode: 'adhan' };
    } catch (err) {
      playbackState.loading = false;
      playbackState.playing = false;
      emit();
      // If autoplay blocked or offline without cached MP3, gently trigger built-in offline chime as fallback
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (offline) {
        playGentleChime(volume);
        WIRD.Notify.toast('تعذر تشغيل الأذان عبر الإنترنت؛ تم تشغيل التنبيه الصوتي المدمج. يمكنك تنزيل الأذان مسبقاً من صفحة مواقيت الصلاة.', 'warning', 4200);
      } else {
        WIRD.Notify.toast('اضغط على زر «تشغيل الأذان» لسماع الأذان كاملاً', 'default', 3000);
      }
      return { ok: false, reason: err?.name || 'play-error' };
    }
  }

  function stop() {
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
      audio.removeAttribute('src');
      audio.load();
    }
    playbackState.playing = false;
    playbackState.loading = false;
    playbackState.currentTime = 0;
    playbackState.duration = 0;
    emit();
  }

  function setVolume(vol) {
    const clean = Math.max(0, Math.min(1, Number(vol) || 0.85));
    if (audio) audio.volume = clean;
    WIRD.PrayerStore.updatePrayerState((s) => {
      s.adhan.volume = clean;
    });
  }

  async function isCachedOffline(muezzinId) {
    const m = getMuezzin(muezzinId);
    if (!m || m.isBuiltIn || !m.url) return true;
    if (!('caches' in global)) return false;
    try {
      const cache = await caches.open(ADHAN_CACHE_NAME);
      const match = await cache.match(m.url);
      return Boolean(match);
    } catch (_) {
      return false;
    }
  }

  async function downloadForOffline(muezzinId) {
    const m = getMuezzin(muezzinId);
    if (!m || m.isBuiltIn || !m.url) {
      return { ok: true, alreadyBuiltin: true };
    }
    if (!('caches' in global)) {
      WIRD.Notify.toast('المتصفح لا يدعم التخزين المؤقت الصوتي', 'warning');
      return { ok: false };
    }
    try {
      const cache = await caches.open(ADHAN_CACHE_NAME);
      // Use no-cors so CDN responses without ACAO headers can still be cached for <audio> playback
      const res = await fetch(m.url, { mode: 'no-cors' });
      await cache.put(m.url, res);
      WIRD.Notify.toast(`تم تنزيل أذان «${m.name}» للاستماع دون إنترنت`, 'success', 3200);
      return { ok: true };
    } catch (_) {
      WIRD.Notify.toast('تعذر تنزيل ملف الأذان، تأكد من اتصالك بالإنترنت', 'warning', 3200);
      return { ok: false };
    }
  }

  async function removeOfflineAudio(muezzinId) {
    const m = getMuezzin(muezzinId);
    if (!m || !m.url || !('caches' in global)) return false;
    try {
      const cache = await caches.open(ADHAN_CACHE_NAME);
      return await cache.delete(m.url);
    } catch (_) {
      return false;
    }
  }

  // Render the branded WIRD Prayer Notification Card (inspired by attached reference)
  function showPrayerAlertCard({ title, prayerName, time12, remainingText, cityName, iconName, canPlayAdhan, prayerKey, isPre }) {
    const alertId = `${prayerKey}_${isPre ? 'pre' : 'now'}_${Date.now()}`;
    activeAlertCardId = alertId;

    WIRD.UI.openModal({
      title: isPre ? 'تنبيه اقتراب الصلاة' : 'حان الآن موعد الصلاة',
      bodyHtml: `
        <div class="prayer-notif-preview">
          <div class="prayer-notif-top">
            <div style="display:flex;align-items:center;gap:8px;">
              <img src="./assets/icons/logo.svg" alt="WIRD" width="24" height="24" />
              <strong style="font-size:0.95rem;">وِرد | WIRD</strong>
            </div>
            <span class="pill" style="background:rgba(255,253,251,0.18);color:#FFFDFB;border-color:rgba(255,253,251,0.28);">
              ${WIRD.Arabic.escapeHtml(cityName)}
            </span>
          </div>

          <div class="prayer-notif-main">
            <div>
              <div style="font-size:0.84rem;opacity:0.9;">${WIRD.Arabic.escapeHtml(title)}</div>
              <div style="font-size:1.55rem;font-weight:800;line-height:1.25;">${WIRD.Arabic.escapeHtml(prayerName)}</div>
            </div>
            <div class="prayer-notif-icon-circle">
              ${WIRD.UI.icon(iconName || 'moon')}
            </div>
          </div>

          <div class="prayer-notif-meta">
            <span>الوقت: <strong>${WIRD.Arabic.escapeHtml(time12)}</strong></span>
            <span>${WIRD.Arabic.escapeHtml(remainingText)}</span>
          </div>
        </div>
      `,
      actionsHtml: `
        ${canPlayAdhan ? `<button type="button" class="btn btn-primary" id="notif-play-adhan-btn">▶ تشغيل الأذان</button>` : ''}
        <button type="button" class="btn btn-secondary" id="notif-stop-close-btn">حسناً</button>
      `,
      onMount: () => {
        document.getElementById('notif-play-adhan-btn')?.addEventListener('click', () => {
          playAdhan(null, prayerName);
        });
        document.getElementById('notif-stop-close-btn')?.addEventListener('click', () => {
          stop();
          WIRD.UI.closeModal();
        });
      }
    });
  }

  async function fireSystemNotification({ title, body, tag }) {
    if (WIRD.Notify?.showSystemNotification) {
      return WIRD.Notify.showSystemNotification({
        title,
        body,
        tag,
        url: './index.html#prayer'
      });
    }
    return false;
  }

  function checkDuePrayerAlerts(now = new Date()) {
    try {
      const pState = WIRD.PrayerStore.getPrayerState();
      if (!pState.notifications?.masterEnabled) return;

      const info = WIRD.PrayerCalc.getNextPrayerInfo(pState, now);
      const { city, todayCalc, cityMinutesNow } = info;
      const dateKey = todayCalc.dateKey;
      const preMins = Number(pState.notifications.preMinutes || 0);
      const sentLog = pState.notifications.sentLog || {};
      const fivePrayers = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

      for (const key of fivePrayers) {
        const cfg = pState.notifications.prayers?.[key];
        if (!cfg || !cfg.notify) continue;

        const pMins = todayCalc.minutes[key];
        if (pMins === null) continue;

        const meta = WIRD.PRAYER_META.find((m) => m.key === key);
        const fullName = meta?.fullName || key;
        const time12 = todayCalc.formatted12[key];

        // 1. Pre-prayer notification (exact minute window [pMins - preMins])
        if (preMins > 0 && cityMinutesNow === pMins - preMins) {
          const dedupKey = `${dateKey}_${city.id}_${key}_pre_${preMins}`;
          if (!sentLog[dedupKey]) {
            WIRD.PrayerStore.updatePrayerState((s) => {
              s.notifications.sentLog[dedupKey] = true;
            });
            if (pState.notifications.vibration) WIRD.Notify.vibrate([25, 30, 25]);
            if (pState.notifications.soundMode !== 'silent') {
              playGentleChime(pState.adhan?.volume ?? 0.85);
            }
            const remStr = `متبقي ${WIRD.Arabic.formatNumber(preMins)} دقائق`;
            showPrayerAlertCard({
              title: 'اقتراب وقت الصلاة',
              prayerName: fullName,
              time12,
              remainingText: remStr,
              cityName: city.name,
              iconName: meta?.icon,
              canPlayAdhan: false,
              prayerKey: key,
              isPre: true
            });
            fireSystemNotification({
              title: `وِرد | اقتربت ${fullName} (${city.name})`,
              body: `${remStr} — الموعد: ${time12}`,
              tag: dedupKey
            });
          }
        }

        // 2. At exact prayer entry minute
        if (cityMinutesNow === pMins) {
          const dedupKey = `${dateKey}_${city.id}_${key}_adhan`;
          if (!sentLog[dedupKey]) {
            WIRD.PrayerStore.updatePrayerState((s) => {
              s.notifications.sentLog[dedupKey] = true;
            });
            if (pState.notifications.vibration) WIRD.Notify.vibrate([35, 50, 35, 50]);

            const soundMode = pState.notifications.soundMode || 'adhan';
            const playFullAdhan = soundMode === 'adhan' && cfg.adhan !== false;
            if (playFullAdhan) {
              playAdhan(null, fullName);
            } else if (soundMode === 'chime' || (soundMode === 'adhan' && cfg.adhan === false)) {
              playGentleChime(pState.adhan?.volume ?? 0.85);
            }

            showPrayerAlertCard({
              title: 'حيّ على الصلاة — دخل الوقت الآن',
              prayerName: fullName,
              time12,
              remainingText: 'دخل وقت الصلاة الآن',
              cityName: city.name,
              iconName: meta?.icon,
              canPlayAdhan: cfg.adhan !== false,
              prayerKey: key,
              isPre: false
            });
            fireSystemNotification({
              title: `وِرد | حان الآن موعد ${fullName} (${city.name})`,
              body: `الوقت: ${time12} — تقبّل الله طاعتكم`,
              tag: dedupKey
            });
          }
        }
      }
    } catch (_) {}
  }

  function testAlertPreview() {
    const pState = WIRD.PrayerStore.getPrayerState();
    const info = WIRD.PrayerCalc.getNextPrayerInfo(pState, new Date());
    const np = info.nextPrayer;
    const countdown = WIRD.PrayerCalc.formatCountdown(np.remainingSeconds);

    if (pState.notifications.vibration) WIRD.Notify.vibrate([25, 40, 25]);
    if (pState.notifications.soundMode === 'chime') {
      playGentleChime(pState.adhan?.volume ?? 0.85);
    }

    showPrayerAlertCard({
      title: 'معاينة إشعار وِرد',
      prayerName: np.fullName,
      time12: np.time12,
      remainingText: `متبقي ${countdown}`,
      cityName: info.city.name,
      iconName: np.icon,
      canPlayAdhan: true,
      prayerKey: np.key,
      isPre: false
    });
    fireSystemNotification({
      title: `وِرد | ${np.fullName} — ${info.city.name}`,
      body: `الموعد: ${np.time12} • متبقي ${countdown}`,
      tag: 'wird_test_preview'
    });
  }

  function syncWithServiceWorker() {
    try {
      if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller) return;
      const pState = WIRD.PrayerStore.getPrayerState();
      const info = WIRD.PrayerCalc.getNextPrayerInfo(pState, new Date());
      navigator.serviceWorker.controller.postMessage({
        type: 'SYNC_PRAYER_SCHEDULE',
        payload: {
          city: info.city.name,
          dateKey: info.todayCalc.dateKey,
          timings: info.todayCalc.formatted12,
          notificationsEnabled: Boolean(pState.notifications?.masterEnabled)
        }
      });
    } catch (_) {}
  }

  /* ---- Prayer follow-up («هل صليت؟») — web/PWA path ----
     Native Android schedules this in the system with notification
     actions; on the web it fires while the app/PWA window is open. */
  function followUpState(pState) {
    const fu = pState.notifications?.followUp || {};
    return {
      enabled: fu.enabled !== false,
      delayMinutes: Math.max(5, Math.min(180, Number(fu.delayMinutes ?? 30) || 30)),
      snoozeMinutes: Math.max(5, Math.min(180, Number(fu.snoozeMinutes ?? 30) || 30))
    };
  }

  function markFollowUpAsked(dedupKey) {
    WIRD.PrayerStore.updatePrayerState((st) => {
      st.notifications.followUpState = st.notifications.followUpState || { asked: {}, snoozedUntil: {} };
      st.notifications.followUpState.asked[dedupKey] = true;
    }, { skipSync: true });
  }

  function snoozeFollowUp(prayerKey, dateKey) {
    const pState = WIRD.PrayerStore.getPrayerState();
    const { snoozeMinutes } = followUpState(pState);
    const dedupKey = `${dateKey}_${prayerKey}_followup`;
    WIRD.PrayerStore.updatePrayerState((st) => {
      st.notifications.followUpState = st.notifications.followUpState || { asked: {}, snoozedUntil: {} };
      delete st.notifications.followUpState.asked[dedupKey];
      st.notifications.followUpState.snoozedUntil[dedupKey] = Date.now() + snoozeMinutes * 60000;
    }, { skipSync: true });
    WIRD.Notify.toast(`سنذكّرك بعد ${snoozeMinutes} دقيقة بإذن الله`, 'default', 3000);
  }

  function showFollowUpCard(prayerKey, dateKey) {
    const meta = (WIRD.PRAYER_META || []).find((m) => m.key === prayerKey);
    const fullName = meta?.fullName || prayerKey;
    WIRD.UI.openModal({
      title: 'متابعة الصلاة',
      initialFocus: 'none',
      bodyHtml: `
        <div class="prayer-notif-preview">
          <div class="prayer-notif-main">
            <div>
              <div style="font-size:0.84rem;opacity:0.9;">تقبّل الله طاعتكم</div>
              <div style="font-size:1.55rem;font-weight:800;line-height:1.25;">هل صليت ${WIRD.Arabic.escapeHtml(fullName)}؟</div>
            </div>
            <div class="prayer-notif-icon-circle">${WIRD.UI.icon('heartFilled')}</div>
          </div>
          <div class="prayer-notif-meta"><span>إن صليت فسنسجّلها في متابعة الأوراد وتمنحك قلبًا</span></div>
        </div>`,
      actionsHtml: `
        <button type="button" class="btn btn-primary" id="followup-yes-btn">نعم، صليت</button>
        <button type="button" class="btn btn-secondary" id="followup-snooze-btn">ذكّرني لاحقًا</button>`,
      onMount: () => {
        document.getElementById('followup-yes-btn')?.addEventListener('click', () => {
          WIRD.PrayerStore.setPrayerCompleted(prayerKey, dateKey, true);
          WIRD.UI.closeModal();
          if (WIRD.Router?.getCurrentRoute?.() === 'tracker') WIRD.Router.renderCurrent();
        });
        document.getElementById('followup-snooze-btn')?.addEventListener('click', () => {
          snoozeFollowUp(prayerKey, dateKey);
          WIRD.UI.closeModal();
        });
      }
    });
    if (WIRD.Notify?.showSystemNotification) {
      WIRD.Notify.showSystemNotification({
        title: `وِرد | هل صليت ${fullName}؟`,
        body: 'إن صليت فسجّلها لتنال قلبًا في متابعة الأوراد، أو ذكّرني لاحقًا.',
        tag: `wird_followup_${dateKey}_${prayerKey}`,
        url: './index.html#tracker',
        actions: [
          { action: 'prayed-yes', title: 'نعم، صليت' },
          { action: 'prayed-snooze', title: 'ذكّرني لاحقًا' }
        ],
        data: { followUp: { prayerKey, dateKey } }
      });
    }
  }

  function checkDueFollowUps(now = new Date()) {
    try {
      if (WIRD.Native?.isNative?.()) return false; // native system alarms own this
      const pState = WIRD.PrayerStore.getPrayerState();
      if (!pState.notifications?.masterEnabled) return false;
      const fu = followUpState(pState);
      if (!fu.enabled) return false;
      const info = WIRD.PrayerCalc.getNextPrayerInfo(pState, now);
      const dateKey = info.todayCalc.dateKey;
      const five = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
      const state = pState.notifications.followUpState || { asked: {}, snoozedUntil: {} };
      for (let i = 0; i < five.length; i++) {
        const key = five[i];
        const cfg = pState.notifications.prayers?.[key];
        if (cfg && !cfg.notify) continue;
        const pMins = info.todayCalc.minutes[key];
        if (pMins === null || pMins === undefined) continue;
        const dueMins = pMins + fu.delayMinutes;
        const nextMins = i + 1 < five.length ? info.todayCalc.minutes[five[i + 1]] : 1440;
        const windowEnd = Math.min(nextMins - 10, dueMins + 120);
        if (info.cityMinutesNow < dueMins || info.cityMinutesNow >= windowEnd) continue;
        if (WIRD.PrayerStore.isPrayerCompleted(key, dateKey)) continue;
        const dedupKey = `${dateKey}_${key}_followup`;
        if (state.asked?.[dedupKey]) continue;
        if (Number(state.snoozedUntil?.[dedupKey] || 0) > Date.now()) continue;
        markFollowUpAsked(dedupKey);
        showFollowUpCard(key, dateKey);
        return true;
      }
    } catch (_) {}
    return false;
  }

  function startAlertLoop() {
    if (alertLoopId) clearInterval(alertLoopId);
    checkDuePrayerAlerts();
    checkDueFollowUps();
    syncWithServiceWorker();
    alertLoopId = setInterval(() => {
      checkDuePrayerAlerts();
      checkDueFollowUps();
    }, 15000);
  }

  if (audio) {
    audio.addEventListener('timeupdate', () => {
      playbackState.currentTime = audio.currentTime || 0;
      playbackState.duration = audio.duration || 0;
      emit();
    });
    audio.addEventListener('ended', () => {
      playbackState.playing = false;
      playbackState.currentTime = 0;
      emit();
    });
    audio.addEventListener('error', () => {
      playbackState.loading = false;
      playbackState.playing = false;
      emit();
    });
  }

  WIRD.AdhanPlayer = {
    getState: () => ({ ...playbackState }),
    subscribe,
    getMuezzin,
    playGentleChime,
    playAdhan,
    stop,
    setVolume,
    isCachedOffline,
    downloadForOffline,
    removeOfflineAudio,
    checkDuePrayerAlerts,
    checkDueFollowUps,
    showFollowUpCard,
    snoozeFollowUp,
    testAlertPreview,
    syncWithServiceWorker,
    startAlertLoop,
    getActiveAlertId: () => activeAlertCardId
  };
})(window);
