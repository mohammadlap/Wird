/* ==========================================================================
   WIRD | وِرد — Full-Surah Quran Audio Player, MediaSession & Sleep Timer
   - Streams full surahs from verified reciter servers (MP3Quran & Way2Quran)
   - Saves last surah, reciter & exact timestamp cleanly in QuranStore
   - Supports MediaSession lock-screen controls & wall-clock Sleep Timer
   - Never alters reading/Khatmah page counts
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const audio = typeof Audio !== 'undefined' ? new Audio() : null;
  if (audio) {
    audio.preload = 'metadata';
  }

  const state = {
    playing: false,
    loading: false,
    surah: 1,
    reciterId: 'ar.alafasy',
    currentTime: 0,
    duration: 0,
    volume: 0.9,
    muted: false,
    autoNext: true,
    repeatSurah: false,
    sleepEndsAt: null,
    sleepDurationMin: 0,
    error: ''
  };

  const listeners = new Set();
  const progressListeners = new Set();

  let pendingSeekSec = null;
  let lastSavedSec = -1;
  let lastSavedAtMs = 0;
  let sleepTimeoutId = null;
  let sleepIntervalId = null;
  let fadeTimerId = null;
  let hydrated = false;

  function hydrateFromStore() {
    if (hydrated || !WIRD.QuranStore?.getListeningState) return;
    hydrated = true;
    const saved = WIRD.QuranStore.getListeningState();
    const validRec = getReciter(saved.reciterId);
    state.reciterId = validRec ? validRec.id : 'ar.alafasy';
    state.surah = resolveValidSurah(saved.surah || 1, state.reciterId);
    state.currentTime = Number(saved.positionSec || 0);
    state.duration = Number(saved.durationSec || 0);
    state.volume = Number.isFinite(Number(saved.volume))
      ? Math.max(0, Math.min(1, Number(saved.volume)))
      : 0.9;
    state.autoNext = saved.autoNext !== false;
    state.repeatSurah = Boolean(saved.repeatSurah);
    if (audio) {
      audio.volume = state.muted ? 0 : state.volume;
    }
  }

  function getReciters() {
    return WIRD.QURAN_LISTEN_RECITERS || WIRD.QURAN_RECITERS || [];
  }

  function getReciter(reciterId) {
    const list = getReciters();
    return list.find((r) => r.id === reciterId) || list[0] || null;
  }

  function getAvailableSurahs(reciterId) {
    const rec = getReciter(reciterId);
    if (rec && Array.isArray(rec.availableSurahs) && rec.availableSurahs.length) {
      return rec.availableSurahs.slice().sort((a, b) => a - b);
    }
    return Array.from({ length: 114 }, (_, i) => i + 1);
  }

  function isSurahAvailable(surahNo, reciterId) {
    const rec = getReciter(reciterId);
    if (!rec || !Array.isArray(rec.availableSurahs)) return true;
    return rec.availableSurahs.includes(Number(surahNo));
  }

  function resolveValidSurah(surahNo, reciterId) {
    const num = Math.max(1, Math.min(114, Number(surahNo) || 1));
    if (isSurahAvailable(num, reciterId)) return num;
    const avail = getAvailableSurahs(reciterId);
    // Prefer Surah Al-Mulk (67) or closest available surah
    if (avail.includes(67)) return 67;
    return avail[0] || 1;
  }

  function getSurahObj(surahNo) {
    return WIRD.QURAN_SURAHS?.[Number(surahNo) - 1] || WIRD.QURAN_SURAHS?.[0] || null;
  }

  function buildSurahUrl(surahNo, reciterId) {
    const rec = getReciter(reciterId);
    if (!rec || !rec.surahServer) return '';
    const pad3 = String(Math.max(1, Math.min(114, Number(surahNo) || 1))).padStart(3, '0');
    return `${rec.surahServer}${pad3}.mp3`;
  }

  function getSleepRemainingSeconds() {
    if (!state.sleepEndsAt) return 0;
    return Math.max(0, Math.ceil((state.sleepEndsAt - Date.now()) / 1000));
  }

  function formatTime(totalSec) {
    if (!Number.isFinite(totalSec) || totalSec < 0) return '00:00';
    const s = Math.floor(totalSec);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function getSnapshot() {
    hydrateFromStore();
    return {
      ...state,
      sleepRemainingSec: getSleepRemainingSeconds()
    };
  }

  function emit() {
    const snap = getSnapshot();
    for (const fn of listeners) {
      try {
        fn(snap);
      } catch (_) {}
    }
  }

  function emitProgress() {
    const snap = getSnapshot();
    for (const fn of progressListeners) {
      try {
        fn(snap);
      } catch (_) {}
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function subscribeProgress(fn) {
    progressListeners.add(fn);
    return () => progressListeners.delete(fn);
  }

  function persistPosition(force = false) {
    if (!WIRD.QuranStore?.updateListeningState) return;
    const nowMs = Date.now();
    const pos = Math.max(0, Math.floor(state.currentTime || 0));
    const dur = Math.max(0, Math.floor(state.duration || 0));
    if (!force && Math.abs(pos - lastSavedSec) < 3 && nowMs - lastSavedAtMs < 3000) {
      return;
    }
    lastSavedSec = pos;
    lastSavedAtMs = nowMs;
    WIRD.QuranStore.updateListeningState({
      surah: state.surah,
      reciterId: state.reciterId,
      positionSec: pos,
      durationSec: dur,
      volume: state.volume,
      autoNext: state.autoNext,
      repeatSurah: state.repeatSurah
    });
  }

  function updateMediaSessionMetadata() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      const sObj = getSurahObj(state.surah);
      const rec = getReciter(state.reciterId);
      if (typeof MediaMetadata !== 'undefined') {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: sObj?.name || `سورة ${state.surah}`,
          artist: rec?.name || 'القرآن الكريم',
          album: 'وِرد | الاستماع للقرآن الكريم',
          artwork: [
            { src: './assets/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: './assets/icons/icon-512.png', sizes: '512x512', type: 'image/png' }
          ]
        });
      }
      navigator.mediaSession.playbackState = state.playing ? 'playing' : 'paused';
      if (typeof navigator.mediaSession.setPositionState === 'function' && state.duration > 0) {
        navigator.mediaSession.setPositionState({
          duration: state.duration,
          playbackRate: 1,
          position: Math.min(state.duration, Math.max(0, state.currentTime || 0))
        });
      }
    } catch (_) {}
  }

  function bindMediaSessionActions() {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const handlers = {
      play: () => togglePlayPause(),
      pause: () => pause(),
      previoustrack: () => prevSurah(),
      nexttrack: () => nextSurah(),
      seekbackward: (details) => seekBy(-(details?.seekOffset || 15)),
      seekforward: (details) => seekBy(details?.seekOffset || 15),
      seekto: (details) => {
        if (typeof details?.seekTime === 'number') seekTo(details.seekTime);
      },
      stop: () => pause()
    };
    for (const [action, fn] of Object.entries(handlers)) {
      try {
        ms.setActionHandler(action, fn);
      } catch (_) {}
    }
  }

  function clearFade() {
    if (fadeTimerId) {
      clearInterval(fadeTimerId);
      fadeTimerId = null;
    }
    if (audio) {
      audio.volume = state.muted ? 0 : state.volume;
    }
  }

  function clearSleepTimersOnly() {
    if (sleepTimeoutId) {
      clearTimeout(sleepTimeoutId);
      sleepTimeoutId = null;
    }
    if (sleepIntervalId) {
      clearInterval(sleepIntervalId);
      sleepIntervalId = null;
    }
  }

  function clearSleepTimer(silent = false) {
    clearSleepTimersOnly();
    const hadTimer = Boolean(state.sleepEndsAt);
    state.sleepEndsAt = null;
    state.sleepDurationMin = 0;
    if (hadTimer) {
      emit();
      emitProgress();
      if (!silent && WIRD.Notify) {
        WIRD.Notify.toast('تم إلغاء مؤقت النوم');
      }
    }
  }

  function finalizeSleepStop() {
    clearSleepTimersOnly();
    clearFade();
    state.sleepEndsAt = null;
    state.sleepDurationMin = 0;
    if (audio && !audio.paused) {
      audio.pause();
    }
    state.playing = false;
    state.loading = false;
    persistPosition(true);
    updateMediaSessionMetadata();
    emit();
    emitProgress();
    if (WIRD.Notify) {
      WIRD.Notify.toast('انتهى مؤقت النوم — تم إيقاف التلاوة وحفظ موضع الاستماع', 'celebrate', 4200);
    }
  }

  function checkSleepExpiry() {
    if (!state.sleepEndsAt) return false;
    if (Date.now() < state.sleepEndsAt) return false;

    clearSleepTimersOnly();
    // If screen is locked or page is hidden, pause immediately without multi-step fade
    const isVisible = typeof document !== 'undefined' && document.visibilityState === 'visible';
    if (!audio || audio.paused || !isVisible) {
      finalizeSleepStop();
      return true;
    }

    // Gentle 450ms volume fade-out when user is actively viewing the app
    const startVol = audio.volume;
    let step = 0;
    const steps = 6;
    if (fadeTimerId) clearInterval(fadeTimerId);
    fadeTimerId = setInterval(() => {
      step++;
      const factor = Math.max(0, 1 - step / steps);
      try {
        audio.volume = startVol * factor;
      } catch (_) {}
      if (step >= steps) {
        finalizeSleepStop();
      }
    }, 75);
    return true;
  }

  function setSleepTimer(minutes) {
    const mins = Math.max(1, Math.min(360, Math.round(Number(minutes) || 0)));
    if (!mins) return false;
    clearSleepTimersOnly();
    clearFade();
    const durationMs = mins * 60 * 1000;
    state.sleepDurationMin = mins;
    state.sleepEndsAt = Date.now() + durationMs;

    sleepTimeoutId = setTimeout(() => {
      checkSleepExpiry();
    }, durationMs + 60);

    sleepIntervalId = setInterval(() => {
      if (!checkSleepExpiry()) {
        emitProgress();
      }
    }, 1000);

    emit();
    emitProgress();
    if (WIRD.Notify) {
      WIRD.Notify.toast(`تم ضبط مؤقت الإيقاف التلقائي بعد ${WIRD.Arabic.formatNumber(mins)} دقيقة`, 'success');
    }
    return true;
  }

  async function playSurah(surahNo = state.surah, reciterIdOverride = null, resumeSec = null) {
    hydrateFromStore();
    if (!audio) return;
    clearFade();

    // Stop ayah-by-ayah reader player if active so two recitations never overlap
    if (WIRD.QuranAudio?.getState?.().globalNo) {
      WIRD.QuranAudio.stop();
    }

    const targetRecId = reciterIdOverride || state.reciterId;
    if (!isSurahAvailable(surahNo, targetRecId)) {
      const rec = getReciter(targetRecId);
      if (WIRD.Notify) {
        WIRD.Notify.toast(`هذه السورة غير مسجلة كاملة بصوت ${rec?.name || 'القارئ'} حالياً`, 'warning', 3600);
      }
      return false;
    }

    const sNum = Math.max(1, Math.min(114, Number(surahNo) || 1));
    const url = buildSurahUrl(sNum, targetRecId);
    if (!url) return false;

    const targetResume = resumeSec !== null ? Math.max(0, Number(resumeSec) || 0) : 0;
    const sameTrackLoaded =
      audio.src === url && state.surah === sNum && state.reciterId === targetRecId;

    state.surah = sNum;
    state.reciterId = targetRecId;
    state.error = '';

    if (sameTrackLoaded && audio.readyState >= 1) {
      if (resumeSec !== null && targetResume < (audio.duration || Infinity) - 2) {
        audio.currentTime = targetResume;
        state.currentTime = targetResume;
      }
      state.loading = false;
      try {
        await audio.play();
        state.playing = true;
        updateMediaSessionMetadata();
        persistPosition(true);
        emit();
        return true;
      } catch (_) {}
    }

    pendingSeekSec = targetResume > 1 ? targetResume : null;
    state.currentTime = targetResume;
    state.duration = 0;
    state.loading = true;
    state.playing = false;
    emit();

    audio.src = url;
    audio.volume = state.muted ? 0 : state.volume;
    try {
      await audio.play();
      state.loading = false;
      state.playing = true;
      updateMediaSessionMetadata();
      persistPosition(true);
      emit();
      return true;
    } catch (_) {
      state.loading = false;
      state.playing = false;
      state.error =
        typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'أنت غير متصل بالإنترنت؛ يتطلب بث السور اتصالاً بالإنترنت.'
          : 'تعذر تشغيل السورة حالياً، يرجى المحاولة مرة أخرى.';
      emit();
      if (WIRD.Notify) {
        WIRD.Notify.toast(state.error, 'warning', 3600);
      }
      return false;
    }
  }

  function pause() {
    if (!audio) return;
    clearFade();
    if (!audio.paused) {
      audio.pause();
    }
    state.playing = false;
    state.loading = false;
    persistPosition(true);
    updateMediaSessionMetadata();
    emit();
  }

  async function togglePlayPause() {
    hydrateFromStore();
    if (!audio) return;
    if (state.playing) {
      pause();
      return;
    }
    const expectedUrl = buildSurahUrl(state.surah, state.reciterId);
    if (audio.src && audio.src === expectedUrl && audio.readyState >= 1) {
      try {
        clearFade();
        audio.volume = state.muted ? 0 : state.volume;
        await audio.play();
        state.playing = true;
        state.loading = false;
        updateMediaSessionMetadata();
        emit();
        return;
      } catch (_) {}
    }
    await playSurah(state.surah, state.reciterId, state.currentTime || 0);
  }

  function seekTo(seconds) {
    hydrateFromStore();
    const dur = audio?.duration || state.duration || 0;
    const clamped = dur > 0 ? Math.max(0, Math.min(dur, Number(seconds) || 0)) : Math.max(0, Number(seconds) || 0);
    state.currentTime = clamped;
    if (audio && audio.readyState >= 1) {
      audio.currentTime = clamped;
    } else {
      pendingSeekSec = clamped;
    }
    persistPosition(true);
    updateMediaSessionMetadata();
    emitProgress();
  }

  function seekBy(deltaSeconds) {
    hydrateFromStore();
    const base = audio && audio.readyState >= 1 ? audio.currentTime : state.currentTime;
    seekTo((base || 0) + Number(deltaSeconds || 0));
  }

  function nextSurah() {
    hydrateFromStore();
    const avail = getAvailableSurahs(state.reciterId);
    if (!avail.length) return;
    const idx = avail.indexOf(state.surah);
    const nextNo = idx >= 0 && idx + 1 < avail.length ? avail[idx + 1] : avail[0];
    playSurah(nextNo, state.reciterId, 0);
  }

  function prevSurah() {
    hydrateFromStore();
    const avail = getAvailableSurahs(state.reciterId);
    if (!avail.length) return;
    const idx = avail.indexOf(state.surah);
    const prevNo = idx > 0 ? avail[idx - 1] : avail[avail.length - 1];
    playSurah(prevNo, state.reciterId, 0);
  }

  function selectSurah(surahNo) {
    hydrateFromStore();
    const sNum = Math.max(1, Math.min(114, Number(surahNo) || 1));
    if (!isSurahAvailable(sNum, state.reciterId)) {
      return false;
    }
    const sameSurah = state.surah === sNum;
    const resume = sameSurah ? state.currentTime : 0;
    playSurah(sNum, state.reciterId, resume);
    return true;
  }

  function setReciter(reciterId) {
    hydrateFromStore();
    const rec = getReciter(reciterId);
    if (!rec) return;
    const wasPlaying = state.playing || state.loading;
    const nextSurahNo = resolveValidSurah(state.surah, rec.id);
    const switchedSurah = nextSurahNo !== state.surah;

    state.reciterId = rec.id;
    state.surah = nextSurahNo;
    state.currentTime = 0;
    state.duration = 0;
    pendingSeekSec = null;

    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    state.playing = false;
    state.loading = false;
    persistPosition(true);

    if (switchedSurah && WIRD.Notify) {
      const sObj = getSurahObj(nextSurahNo);
      WIRD.Notify.toast(
        `تتوفر بصوت ${rec.name} ${WIRD.Arabic.formatNumber(getAvailableSurahs(rec.id).length)} سورة كاملة — تم الانتقال إلى ${sObj?.name || ''}`,
        'default',
        4200
      );
    }

    if (wasPlaying) {
      playSurah(nextSurahNo, rec.id, 0);
    } else {
      updateMediaSessionMetadata();
      emit();
    }
  }

  function setVolume(vol) {
    hydrateFromStore();
    const v = Math.max(0, Math.min(1, Number(vol)));
    if (!Number.isFinite(v)) return;
    state.volume = v;
    if (v > 0) state.muted = false;
    if (audio) audio.volume = state.muted ? 0 : v;
    persistPosition(true);
    emit();
  }

  function toggleMute() {
    hydrateFromStore();
    state.muted = !state.muted;
    if (audio) audio.volume = state.muted ? 0 : state.volume;
    emit();
  }

  function toggleAutoNext() {
    hydrateFromStore();
    state.autoNext = !state.autoNext;
    persistPosition(true);
    emit();
  }

  function toggleRepeatSurah() {
    hydrateFromStore();
    state.repeatSurah = !state.repeatSurah;
    persistPosition(true);
    emit();
  }

  if (audio) {
    bindMediaSessionActions();

    audio.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        state.duration = audio.duration;
      }
      if (pendingSeekSec !== null) {
        const target = pendingSeekSec;
        pendingSeekSec = null;
        if (target > 0 && (!state.duration || target < state.duration - 2)) {
          try {
            audio.currentTime = target;
            state.currentTime = target;
          } catch (_) {}
        }
      }
      updateMediaSessionMetadata();
      emit();
      emitProgress();
    });

    audio.addEventListener('timeupdate', () => {
      state.currentTime = audio.currentTime || 0;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        state.duration = audio.duration;
      }
      checkSleepExpiry();
      persistPosition(false);
      emitProgress();
    });

    audio.addEventListener('play', () => {
      state.playing = true;
      state.loading = false;
      updateMediaSessionMetadata();
      emit();
    });

    audio.addEventListener('pause', () => {
      state.playing = false;
      state.loading = false;
      persistPosition(true);
      updateMediaSessionMetadata();
      emit();
    });

    audio.addEventListener('waiting', () => {
      if (state.playing) {
        state.loading = true;
        emit();
      }
    });

    audio.addEventListener('playing', () => {
      state.loading = false;
      state.playing = true;
      emit();
    });

    audio.addEventListener('seeked', () => {
      state.currentTime = audio.currentTime || 0;
      persistPosition(true);
      updateMediaSessionMetadata();
      emitProgress();
    });

    audio.addEventListener('ended', () => {
      state.currentTime = 0;
      persistPosition(true);
      if (checkSleepExpiry()) return;
      if (state.repeatSurah) {
        playSurah(state.surah, state.reciterId, 0);
      } else if (state.autoNext) {
        nextSurah();
      } else {
        state.playing = false;
        updateMediaSessionMetadata();
        emit();
      }
    });

    audio.addEventListener('error', () => {
      if (audio.src) {
        state.loading = false;
        state.playing = false;
        state.error =
          typeof navigator !== 'undefined' && navigator.onLine === false
            ? 'أنت غير متصل بالإنترنت؛ يتطلب بث السور اتصالاً بالإنترنت.'
            : 'تعذر تحميل ملف السورة الصوتي حالياً، حاول مرة أخرى.';
        emit();
        if (WIRD.Notify) {
          WIRD.Notify.toast(state.error, 'warning', 3400);
        }
      }
    });
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        persistPosition(true);
      } else {
        checkSleepExpiry();
        emitProgress();
      }
    });
  }

  if (typeof global.addEventListener === 'function') {
    global.addEventListener('pagehide', () => persistPosition(true));
    global.addEventListener('beforeunload', () => persistPosition(true));
  }

  WIRD.QuranListenAudio = {
    getState: getSnapshot,
    getReciters,
    getReciter,
    getAvailableSurahs,
    isSurahAvailable,
    formatTime,
    subscribe,
    subscribeProgress,
    playSurah,
    selectSurah,
    togglePlayPause,
    pause,
    seekTo,
    seekBy,
    nextSurah,
    prevSurah,
    setReciter,
    setVolume,
    toggleMute,
    toggleAutoNext,
    toggleRepeatSurah,
    setSleepTimer,
    clearSleepTimer
  };
})(window);
