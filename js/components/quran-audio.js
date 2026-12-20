/* ==========================================================================
   WIRD | وِرد — Quran Audio Recitation Controller
   Playing audio NEVER counts as reading a page.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const audio = typeof Audio !== 'undefined' ? new Audio() : null;
  if (audio) {
    audio.preload = 'none';
  }

  const state = {
    playing: false,
    loading: false,
    globalNo: null,
    surah: null,
    ayahInSurah: null,
    page: null,
    reciterId: 'ar.alafasy',
    repeatAyah: false
  };

  const listeners = new Set();

  function emit() {
    for (const fn of listeners) {
      try {
        fn({ ...state });
      } catch (_) {}
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function getReciter(reciterId) {
    const list = WIRD.QURAN_RECITERS || [];
    return list.find((r) => r.id === reciterId) || list[0];
  }

  function buildAudioUrl(globalNo, reciterId) {
    const rec = getReciter(reciterId);
    const bitrate = rec?.bitrate || 128;
    const code = rec?.id || 'ar.alafasy';
    return `https://cdn.islamic.network/quran/audio/${bitrate}/${code}/${globalNo}.mp3`;
  }

  function findAyahByGlobal(globalNo) {
    const idx = Number(globalNo) - 1;
    const row = WIRD.QURAN_AYAHS?.[idx];
    if (!row || row[2] !== Number(globalNo)) {
      return (WIRD.QURAN_AYAHS || []).find((a) => a[2] === Number(globalNo)) || null;
    }
    return row;
  }

  async function playGlobalAyah(globalNo, reciterIdOverride = null) {
    if (!audio) return;
    if (WIRD.QuranListenAudio?.getState?.().playing) {
      WIRD.QuranListenAudio.pause();
    }
    // Quran data is lazy-loaded by route; home's ayah-of-the-day audio may
    // be the first thing that needs it.
    if (!WIRD.QURAN_AYAHS && WIRD.Lazy) {
      try { await WIRD.Lazy.loadScripts(['./data/quran-data.js']); } catch (_) {}
    }
    const row = findAyahByGlobal(globalNo);
    if (!row) return;

    const storedReciter = WIRD.QuranStore?.getState()?.reader?.reciterId || 'ar.alafasy';
    const reciterId = reciterIdOverride || state.reciterId || storedReciter;

    state.globalNo = row[2];
    state.surah = row[0];
    state.ayahInSurah = row[1];
    state.page = row[3];
    state.reciterId = reciterId;
    state.loading = true;
    state.playing = false;
    emit();

    const url = buildAudioUrl(state.globalNo, reciterId);
    audio.src = url;
    try {
      await audio.play();
      state.loading = false;
      state.playing = true;
      emit();
    } catch (err) {
      state.loading = false;
      state.playing = false;
      emit();
      if (WIRD.Notify) {
        const offlineHint = typeof navigator !== 'undefined' && navigator.onLine === false
          ? 'أنت غير متصل بالإنترنت؛ يتطلب بث التلاوة اتصالاً بالإنترنت بينما تبقى القراءة متاحة دون اتصال.'
          : 'تعذر تشغيل التلاوة الصوتية حالياً، يرجى المحاولة مرة أخرى.';
        WIRD.Notify.toast(offlineHint, 'warning', 3600);
      }
    }
  }

  function togglePlayPause() {
    if (!audio) return;
    if (!state.globalNo) return;
    if (state.playing) {
      audio.pause();
      state.playing = false;
      emit();
    } else {
      audio
        .play()
        .then(() => {
          state.playing = true;
          emit();
        })
        .catch(() => playGlobalAyah(state.globalNo, state.reciterId));
    }
  }

  function playNext() {
    if (!state.globalNo) return;
    const nextNo = state.globalNo + 1;
    if (nextNo <= 6236) {
      playGlobalAyah(nextNo, state.reciterId);
    } else {
      stop();
    }
  }

  function playPrev() {
    if (!state.globalNo) return;
    const prevNo = Math.max(1, state.globalNo - 1);
    playGlobalAyah(prevNo, state.reciterId);
  }

  function stop() {
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    state.playing = false;
    state.loading = false;
    state.globalNo = null;
    state.surah = null;
    state.ayahInSurah = null;
    state.page = null;
    emit();
  }

  function setReciter(reciterId) {
    state.reciterId = reciterId;
    WIRD.QuranStore?.updateReaderSettings({ reciterId });
    if (state.globalNo && (state.playing || state.loading)) {
      playGlobalAyah(state.globalNo, reciterId);
    } else {
      emit();
    }
  }

  function toggleRepeat() {
    state.repeatAyah = !state.repeatAyah;
    emit();
  }

  if (audio) {
    audio.addEventListener('ended', () => {
      if (state.repeatAyah && state.globalNo) {
        playGlobalAyah(state.globalNo, state.reciterId);
      } else if (state.globalNo && state.globalNo < 6236) {
        playNext();
      } else {
        stop();
      }
    });

    audio.addEventListener('error', () => {
      if (state.loading || state.playing) {
        state.loading = false;
        state.playing = false;
        emit();
        if (WIRD.Notify) {
          WIRD.Notify.toast('تعذر تحميل التلاوة الصوتية — تحقق من الاتصال بالإنترنت', 'warning', 3200);
        }
      }
    });
  }

  WIRD.QuranAudio = {
    getState: () => ({ ...state }),
    subscribe,
    playGlobalAyah,
    togglePlayPause,
    playNext,
    playPrev,
    stop,
    setReciter,
    toggleRepeat
  };
})(window);
