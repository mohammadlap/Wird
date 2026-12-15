/* ==========================================================================
   WIRD | وِرد — Home Dashboard Page (Serene, Concise & Organized)
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let homeCountdownTimer = null;
  let ayahAudioUnsub = null;

  function getAyahOfTheDay(now = new Date()) {
    const list = WIRD.DAILY_AYAHS || [];
    if (!list.length) return null;
    const seed = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate();
    return list[seed % list.length];
  }

  function syncFavoriteIndicators() {
    const state = WIRD.Store.getState();
    const favCount =
      (state.favorites.adhkar?.length || 0) +
      (state.favorites.hadiths?.length || 0) +
      (state.favorites.ayahs?.length || 0);
    const headerFavBtn = document.getElementById('header-fav-btn');
    if (headerFavBtn) headerFavBtn.classList.toggle('has-items', favCount > 0);
    const sidebarFavBadge = document.getElementById('sidebar-fav-count');
    if (sidebarFavBadge) {
      sidebarFavBadge.textContent = favCount > 0 ? String(favCount) : '';
      sidebarFavBadge.style.display = favCount > 0 ? 'inline-block' : 'none';
    }
  }

  function startHomePrayerTick() {
    if (homeCountdownTimer) clearInterval(homeCountdownTimer);
    homeCountdownTimer = setInterval(() => {
      if (WIRD.Router.getCurrentRoute() !== 'home') {
        clearInterval(homeCountdownTimer);
        homeCountdownTimer = null;
        return;
      }
      const pState = WIRD.PrayerStore.getPrayerState();
      const info = WIRD.PrayerCalc.getNextPrayerInfo(pState, new Date());
      const cdEl = document.getElementById('home-prayer-countdown');
      if (cdEl) {
        cdEl.textContent = WIRD.PrayerCalc.formatCountdown(info.nextPrayer.remainingSeconds);
      }
      const nameEl = document.getElementById('home-next-prayer-name');
      if (nameEl && nameEl.dataset.prayerKey !== info.nextPrayer.key) {
        render();
      }
    }, 1000);
  }

  function getAyahPlayLabel(playingThis, loading) {
    if (!playingThis) return '▶ استماع للتلاوة';
    return loading ? '⏳ جاري التحميل...' : '⏸ إيقاف التلاوة';
  }

  function syncAyahPlayButtons() {
    const curAyah = getAyahOfTheDay();
    if (!curAyah || !WIRD.QuranAudio) return;
    const st = WIRD.QuranAudio.getState();
    const playingThis = st.globalNo === curAyah.globalNo && (st.playing || st.loading);

    const homeBtn = document.getElementById('home-ayah-play-btn');
    if (homeBtn) {
      homeBtn.className = `btn ${playingThis ? 'btn-plum' : 'btn-primary'} btn-sm`;
      homeBtn.textContent = playingThis ? (st.loading ? '⏳ جاري التحميل...' : '⏸ إيقاف') : '▶ استماع';
    }

    const modalBtn = document.getElementById('modal-ayah-play-btn');
    if (modalBtn) {
      modalBtn.className = `btn ${playingThis ? 'btn-plum' : 'btn-primary'} btn-sm`;
      modalBtn.textContent = getAyahPlayLabel(playingThis, st.loading);
    }
  }

  function toggleAyahAudio(ayahToday) {
    if (!WIRD.QuranAudio || !ayahToday) return;
    const st = WIRD.QuranAudio.getState();
    if (st.globalNo === ayahToday.globalNo && (st.playing || st.loading)) {
      WIRD.QuranAudio.stop();
    } else {
      const qState = WIRD.QuranStore ? WIRD.QuranStore.getState() : null;
      const recId =
        document.getElementById('modal-ayah-reciter')?.value ||
        WIRD.QuranAudio.getState()?.reciterId ||
        qState?.reader?.reciterId ||
        'ar.alafasy';
      WIRD.QuranAudio.playGlobalAyah(ayahToday.globalNo, recId);
    }
  }

  function openAyahDetailsModal(ayahToday) {
    if (!ayahToday) return;
    const qState = WIRD.QuranStore ? WIRD.QuranStore.getState() : null;
    const activeReciterId = WIRD.QuranAudio?.getState?.().reciterId || qState?.reader?.reciterId || 'ar.alafasy';
    const audioSt = WIRD.QuranAudio?.getState?.() || {};
    const isPlaying = Boolean(audioSt.globalNo === ayahToday.globalNo && (audioSt.playing || audioSt.loading));
    const isFav = WIRD.Store.isFavorite('ayahs', ayahToday.id);

    WIRD.UI.openModal({
      title: `آية اليوم — ${ayahToday.surahName} (${WIRD.Arabic.formatNumber(ayahToday.ayah)})`,
      bodyHtml: `
        <div class="ayah-daily-verse-frame" style="margin-bottom:0;">
          <p class="ayah-daily-text">﴿${WIRD.Arabic.escapeHtml(ayahToday.text)}﴾</p>
        </div>

        <div class="ayah-tafsir-box" style="margin-bottom:0;">
          <div style="font-weight:700;font-size:0.84rem;color:var(--text-primary);margin-bottom:4px;">التفسير المختصر</div>
          <p style="margin:0 0 6px;font-size:0.88rem;line-height:1.85;color:var(--text-secondary);">${WIRD.Arabic.escapeHtml(ayahToday.tafsir)}</p>
          <div style="font-size:0.76rem;color:var(--color-berry);font-weight:700;">المصدر: ${WIRD.Arabic.escapeHtml(ayahToday.tafsirSource)}</div>
        </div>

        <div class="ayah-daily-controls">
          <div class="ayah-audio-controls">
            <button type="button" class="btn ${isPlaying ? 'btn-plum' : 'btn-primary'} btn-sm" id="modal-ayah-play-btn">
              ${getAyahPlayLabel(isPlaying, audioSt.loading)}
            </button>
            <select id="modal-ayah-reciter" class="select-field select-compact" aria-label="اختيار القارئ">
              ${(WIRD.QURAN_RECITERS || []).map((r) => `
                <option value="${r.id}" ${r.id === activeReciterId ? 'selected' : ''}>${WIRD.Arabic.escapeHtml(r.name)}</option>
              `).join('')}
            </select>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="icon-btn ${isFav ? 'is-favorite' : ''}" id="modal-ayah-fav" title="حفظ في المفضلة" aria-label="حفظ الآية في المفضلة">
              ${isFav ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart')}
            </button>
            <button type="button" class="icon-btn" id="modal-ayah-copy" title="نسخ الآية والتفسير" aria-label="نسخ الآية">
              ${WIRD.UI.icon('copy')}
            </button>
            <button type="button" class="icon-btn" id="modal-ayah-share" title="مشاركة الآية" aria-label="مشاركة الآية">
              ${WIRD.UI.icon('share')}
            </button>
          </div>
        </div>
      `,
      actionsHtml: `
        <button type="button" class="btn btn-secondary btn-sm" id="modal-ayah-close">إغلاق</button>
        <button type="button" class="btn btn-primary btn-sm" id="modal-ayah-open-quran">فتح في المصحف</button>
      `,
      onMount: () => {
        document.getElementById('modal-ayah-close')?.addEventListener('click', WIRD.UI.closeModal);
        document.getElementById('modal-ayah-open-quran')?.addEventListener('click', () => {
          WIRD.UI.closeModal();
          WIRD.Router.navigate('quran', { surah: ayahToday.surah, ayah: ayahToday.ayah });
        });
        document.getElementById('modal-ayah-reciter')?.addEventListener('change', (e) => {
          WIRD.QuranAudio?.setReciter?.(e.target.value);
        });
        document.getElementById('modal-ayah-play-btn')?.addEventListener('click', () => {
          toggleAyahAudio(ayahToday);
        });
        document.getElementById('modal-ayah-fav')?.addEventListener('click', (e) => {
          const { added } = WIRD.Store.toggleFavorite('ayahs', ayahToday.id);
          const btn = e.currentTarget;
          btn.classList.toggle('is-favorite', added);
          btn.innerHTML = added ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart');
          const homeFavBtn = document.getElementById('home-ayah-fav');
          if (homeFavBtn) {
            homeFavBtn.classList.toggle('is-favorite', added);
            homeFavBtn.innerHTML = added ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart');
          }
          syncFavoriteIndicators();
          WIRD.Notify.toast(added ? 'تم حفظ الآية في المفضلة' : 'تمت إزالة الآية من المفضلة');
        });
        document.getElementById('modal-ayah-copy')?.addEventListener('click', () => {
          WIRD.UI.copyText(`﴿${ayahToday.text}﴾ [${ayahToday.surahClean}: ${ayahToday.ayah}]\n\nالتفسير المختصر: ${ayahToday.tafsir}\nالمصدر: ${ayahToday.tafsirSource}`);
        });
        document.getElementById('modal-ayah-share')?.addEventListener('click', () => {
          WIRD.UI.shareText({
            title: `آية اليوم — ${ayahToday.surahName} (${ayahToday.ayah})`,
            text: `﴿${ayahToday.text}﴾ [${ayahToday.surahClean}: ${ayahToday.ayah}]\n\n${ayahToday.tafsir}\n(${ayahToday.tafsirSource})`
          });
        });
      }
    });
  }

  function openHadithDetailsModal(hadithToday) {
    if (!hadithToday) return;
    const isFav = WIRD.Store.isFavorite('hadiths', hadithToday.id);

    WIRD.UI.openModal({
      title: `حديث اليوم — ${hadithToday.title}`,
      bodyHtml: `
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            <span class="pill pill-success">${WIRD.Arabic.escapeHtml(hadithToday.grade)}</span>
            <span class="pill pill-berry">${WIRD.Arabic.escapeHtml(hadithToday.source)}</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="icon-btn ${isFav ? 'is-favorite' : ''}" id="modal-hadith-fav" title="حفظ في المفضلة" aria-label="حفظ الحديث في المفضلة">
              ${isFav ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart')}
            </button>
            <button type="button" class="icon-btn" id="modal-hadith-copy" title="نسخ الحديث" aria-label="نسخ الحديث">
              ${WIRD.UI.icon('copy')}
            </button>
            <button type="button" class="icon-btn" id="modal-hadith-share" title="مشاركة الحديث" aria-label="مشاركة الحديث">
              ${WIRD.UI.icon('share')}
            </button>
          </div>
        </div>

        <div class="hadith-intro">قال رسول الله ﷺ:</div>
        <p style="margin:0;font-size:1.06rem;line-height:1.95;font-weight:600;color:var(--text-primary);">«${WIRD.Arabic.escapeHtml(hadithToday.text)}»</p>

        <div class="hadith-details-grid">
          <div class="hadith-detail-item"><strong>الراوي:</strong> ${WIRD.Arabic.escapeHtml(hadithToday.narrator)}</div>
          <div class="hadith-detail-item"><strong>المصدر:</strong> ${WIRD.Arabic.escapeHtml(hadithToday.source)} (${WIRD.Arabic.escapeHtml(hadithToday.number)})</div>
          ${hadithToday.book ? `<div class="hadith-detail-item"><strong>الكتاب/الباب:</strong> ${WIRD.Arabic.escapeHtml(hadithToday.book)}</div>` : ''}
        </div>

        ${hadithToday.benefit ? `
          <div class="dhikr-virtue-box">
            <div class="dhikr-virtue-title">${WIRD.UI.icon('spark')} <span>من فوائد الحديث:</span></div>
            <div>${WIRD.Arabic.escapeHtml(hadithToday.benefit)}</div>
          </div>
        ` : ''}
      `,
      actionsHtml: `
        <button type="button" class="btn btn-secondary btn-sm" id="modal-hadith-close">إغلاق</button>
        <button type="button" class="btn btn-primary btn-sm" id="modal-hadith-open-library">مكتبة الأحاديث</button>
      `,
      onMount: () => {
        document.getElementById('modal-hadith-close')?.addEventListener('click', WIRD.UI.closeModal);
        document.getElementById('modal-hadith-open-library')?.addEventListener('click', () => {
          WIRD.UI.closeModal();
          WIRD.Router.navigate('hadith');
        });
        document.getElementById('modal-hadith-fav')?.addEventListener('click', (e) => {
          const { added } = WIRD.Store.toggleFavorite('hadiths', hadithToday.id);
          const btn = e.currentTarget;
          btn.classList.toggle('is-favorite', added);
          btn.innerHTML = added ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart');
          const homeFavBtn = document.getElementById('home-hadith-fav');
          if (homeFavBtn) {
            homeFavBtn.classList.toggle('is-favorite', added);
            homeFavBtn.innerHTML = added ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart');
          }
          syncFavoriteIndicators();
          WIRD.Notify.toast(added ? 'تمت إضافة الحديث إلى المفضلة' : 'تمت إزالة الحديث من المفضلة');
        });
        document.getElementById('modal-hadith-copy')?.addEventListener('click', () => {
          WIRD.UI.copyText(`قال رسول الله ﷺ: «${hadithToday.text}»\nالراوي: ${hadithToday.narrator}\nالمصدر: ${hadithToday.source} (${hadithToday.number}) — ${hadithToday.grade}`);
        });
        document.getElementById('modal-hadith-share')?.addEventListener('click', () => {
          WIRD.UI.shareText({
            title: hadithToday.title,
            text: `قال رسول الله ﷺ: «${hadithToday.text}»\nالراوي: ${hadithToday.narrator}\nالمصدر: ${hadithToday.source} (${hadithToday.number}) — ${hadithToday.grade}`
          });
        });
      }
    });
  }

  function render() {
    const root = document.getElementById('page-home');
    if (!root) return;

    const now = new Date();
    const state = WIRD.Store.getState();
    const todayKey = WIRD.Dates.getLocalDateKey(now);
    const todayLog = state.dailyLogs[todayKey] || { tasbih: 0, adhkarCompleted: 0 };
    const greeting = WIRD.Arabic.getGreetingByHour(now);
    const hijriDate = WIRD.Dates.formatHijriDate(now);
    const gregorianDate = WIRD.Dates.formatGregorianDate(now);

    // Prayer Info
    const pState = WIRD.PrayerStore.getPrayerState();
    const prayerInfo = WIRD.PrayerCalc.getNextPrayerInfo(pState, now);
    const np = prayerInfo.nextPrayer;
    const ap = prayerInfo.afterPrayer;
    const fivePrayers = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    const prayersDoneCount = fivePrayers.filter((k) => WIRD.PrayerStore.isPrayerCompleted(k, todayKey)).length;
    const prayersPct = Math.round((prayersDoneCount / fivePrayers.length) * 100);

    // Tasbih & Goals
    const tasbihGoal = Math.max(1, Number(state.settings.dailyTasbihGoal || 100));
    const goalPct = Math.min(100, Math.round((todayLog.tasbih / tasbihGoal) * 100));

    // Quran Info
    const qState = WIRD.QuranStore ? WIRD.QuranStore.getState() : null;
    const qSummary = qState && WIRD.QuranMotivation ? WIRD.QuranMotivation.getSummary(qState) : null;
    const qLastSurah = qState && WIRD.QURAN_SURAHS ? WIRD.QURAN_SURAHS[Number(qState.lastPosition?.surah || 1) - 1] : null;
    const quranTodayPages = Number(qSummary?.periods?.todayPages || 0);
    const quranGoalPages = Math.max(1, Number(qSummary?.goalPages || 4));
    const quranTodayPct = Math.min(100, Math.round((quranTodayPages / quranGoalPages) * 100));

    // Daily Wird (Morning or Evening based on hour)
    const isMorning = now.getHours() < 15;
    const dailyWirdCat = isMorning ? 'morning' : 'evening';
    const dailyWirdTitle = isMorning ? 'أذكار الصباح' : 'أذكار المساء';
    const wirdItems = (WIRD.ADHKAR_ITEMS || []).filter((d) => d.category === dailyWirdCat);
    const wirdDone = wirdItems.filter((d) => WIRD.Store.getDhikrDoneCount(d.id) >= d.count).length;
    const wirdPct = wirdItems.length ? Math.round((wirdDone / wirdItems.length) * 100) : 0;

    // Ayah & Hadith of the Day
    const ayahToday = getAyahOfTheDay(now);
    const isAyahFav = ayahToday ? WIRD.Store.isFavorite('ayahs', ayahToday.id) : false;
    const audioSt = WIRD.QuranAudio?.getState?.() || {};
    const isAyahPlaying = Boolean(ayahToday && audioSt.globalNo === ayahToday.globalNo && (audioSt.playing || audioSt.loading));

    const hadithToday = WIRD.UI.getHadithOfTheDay();
    const isHadithFav = hadithToday ? WIRD.Store.isFavorite('hadiths', hadithToday.id) : false;

    root.innerHTML = `
      <!-- Compact Serene Welcome Card -->
      <section class="home-welcome-card">
        <svg class="home-welcome-bg" viewBox="0 0 800 220" preserveAspectRatio="xMidYMid slice" fill="none">
          <circle cx="690" cy="30" r="130" fill="#FFFFFF" fill-opacity="0.18"/>
          <circle cx="110" cy="190" r="100" fill="#D9B8A7" fill-opacity="0.22"/>
        </svg>
        <div class="home-welcome-top">
          <div class="home-brand-pill">
            <div class="home-logo-box">
              <img src="./assets/icons/logo.svg" alt="شعار وِرد" />
            </div>
            <div>
              <h1 class="home-greeting">${WIRD.Arabic.escapeHtml(greeting.title)}</h1>
              <p class="home-tagline">${WIRD.Arabic.escapeHtml(greeting.subtitle)}</p>
            </div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm btn-pill" id="home-goto-prayer-top" style="background:rgba(255,253,251,0.18);color:#FFFDFB;border-color:rgba(255,253,251,0.28);">
            <span>${WIRD.Arabic.escapeHtml(prayerInfo.city.name)}</span>
          </button>
        </div>
        <div class="home-dates">
          <span class="date-chip">${WIRD.UI.icon('moon')} <span>${WIRD.Arabic.escapeHtml(hijriDate)}</span></span>
          <span class="date-chip">${WIRD.UI.icon('sun')} <span>${WIRD.Arabic.escapeHtml(gregorianDate)}</span></span>
        </div>
      </section>

      <!-- Serene Mid-Gap Dhikr Strip -->
      <aside class="home-dua-strip" aria-label="دعاء">
        <span class="home-dua-wing" aria-hidden="true">
          <span class="home-dua-line"></span>
          <svg class="home-dua-spark" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2l2.1 6.9L21 11l-6.9 2.1L12 20l-2.1-6.9L3 11l6.9-2.1z"/>
          </svg>
        </span>
        <p class="home-dua-text">«رَبِّ إِنِّي لِمَا أَنزَلْتَ إِلَيَّ مِنْ خَيْرٍ فَقِيرٌ»</p>
        <span class="home-dua-wing home-dua-wing--end" aria-hidden="true">
          <svg class="home-dua-spark" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2l2.1 6.9L21 11l-6.9 2.1L12 20l-2.1-6.9L3 11l6.9-2.1z"/>
          </svg>
          <span class="home-dua-line"></span>
        </span>
      </aside>

      <!-- Prayer Times, Next Prayer & Countdown -->
      <section class="home-prayer-card">
        <img class="home-prayer-card-bg" src="./assets/images/banner-evening.svg" alt="" aria-hidden="true" />
        <div class="home-prayer-card-overlay"></div>
        <div class="home-prayer-card-content">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span class="hero-banner-badge" style="margin:0;">الصلاة القادمة</span>
            <button type="button" class="btn btn-ghost btn-sm" id="home-change-city-btn" style="color:#FFFDFB;padding:4px 10px;background:rgba(255,253,251,0.14);border-radius:999px;font-size:0.78rem;">
              📍 ${WIRD.Arabic.escapeHtml(prayerInfo.city.name)}
            </button>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:10px;">
              <div class="prayer-notif-icon-circle" style="width:42px;height:42px;">
                ${WIRD.UI.icon(np.icon)}
              </div>
              <div>
                <h2 id="home-next-prayer-name" data-prayer-key="${np.key}" style="margin:0;font-size:1.38rem;font-weight:800;line-height:1.2;">
                  ${WIRD.Arabic.escapeHtml(np.fullName)}
                </h2>
                <div style="font-size:0.84rem;opacity:0.92;margin-top:2px;">
                  الوقت: <strong>${WIRD.Arabic.escapeHtml(np.time12)}</strong> ${np.isTomorrow ? '(غداً)' : ''}
                </div>
              </div>
            </div>

            <div class="prayer-countdown-pill">
              <span style="font-size:0.72rem;opacity:0.86;">متبقية</span>
              <strong id="home-prayer-countdown" style="font-size:1.18rem;font-variant-numeric:tabular-nums;direction:ltr;">
                ${WIRD.PrayerCalc.formatCountdown(np.remainingSeconds)}
              </strong>
            </div>
          </div>

          <div class="home-prayer-strip" aria-label="مواقيت الصلوات اليوم">
            ${fivePrayers.map((k) => {
              const meta = (WIRD.PRAYER_META || []).find((m) => m.key === k);
              const isNextToday = !np.isTomorrow && np.key === k;
              return `
                <div class="home-prayer-chip ${isNextToday ? 'is-next' : ''}">
                  <span class="home-prayer-chip-name">${WIRD.Arabic.escapeHtml(meta?.name || k)}</span>
                  <span class="home-prayer-chip-time">${WIRD.Arabic.escapeHtml(prayerInfo.todayCalc?.formatted12?.[k] || '')}</span>
                </div>
              `;
            }).join('')}
          </div>

          <div class="home-prayer-bottom">
            <span>التالية: <strong>${WIRD.Arabic.escapeHtml(ap.name)} ${WIRD.Arabic.escapeHtml(ap.time12)}</strong></span>
            <button type="button" class="btn btn-primary btn-sm" id="home-open-prayer-page">مواقيت الصلاة والأذان</button>
          </div>
        </div>
      </section>

      ${(() => {
        const cfg = WIRD.AdminService?.getCachedConfig?.() || {};
        const maint = cfg.maintenance_mode || {};
        const anns = WIRD.AdminService?.getCachedAnnouncements?.() || [];
        if (!maint.enabled && !anns.length) return '';
        return `
          <div class="home-ann-stack" aria-label="إعلانات الإدارة">
            ${maint.enabled ? `
              <div class="home-ann-banner is-maintenance">
                <div style="flex:1;">
                  <strong style="display:block;font-size:0.9rem;">تنويه صيانة</strong>
                  <span style="font-size:0.82rem;color:var(--text-secondary);">${WIRD.Arabic.escapeHtml(maint.message || 'تجري الآن تحديثات لتحسين الخدمة.')}</span>
                </div>
              </div>
            ` : ''}
            ${anns.map((a) => `
              <div class="home-ann-banner is-${WIRD.Arabic.escapeHtml(a.variant || 'info')}" data-ann-card="${WIRD.Arabic.escapeHtml(a.id)}">
                <div style="flex:1;min-width:0;">
                  <strong style="display:block;font-size:0.9rem;">${WIRD.Arabic.escapeHtml(a.title)}</strong>
                  <p style="margin:3px 0 0;font-size:0.82rem;color:var(--text-secondary);line-height:1.6;">${WIRD.Arabic.escapeHtml(a.body)}</p>
                  ${a.target_route ? `<button type="button" class="btn btn-secondary btn-sm" style="margin-top:8px;" data-ann-route="${WIRD.Arabic.escapeHtml(a.target_route)}">انتقال للقسم</button>` : ''}
                </div>
                <button type="button" class="icon-btn" data-ann-dismiss="${WIRD.Arabic.escapeHtml(a.id)}" aria-label="إخفاء الإعلان" title="إخفاء">✕</button>
              </div>
            `).join('')}
          </div>
        `;
      })()}

      <div class="home-grid">
        <!-- 4-Tile Core Worship Shortcuts -->
        <section>
          <div class="home-section-head">
            <h2 class="section-title" style="font-size:1rem;">الوصول السريع</h2>
            <button type="button" class="btn btn-ghost btn-sm" id="home-open-more">كل الأقسام</button>
          </div>
          <div class="home-quick-grid-4">
            <button type="button" class="shortcut-card" data-home-route="quran">
              <span class="shortcut-icon">${WIRD.UI.icon('book')}</span>
              <span class="shortcut-title">القرآن الكريم</span>
              <span class="shortcut-sub">ص ${WIRD.Arabic.formatNumber(qState?.lastPosition?.page || 1)} • المصحف</span>
            </button>
            <button type="button" class="shortcut-card" data-home-route="adhkar">
              <span class="shortcut-icon">${WIRD.UI.icon('spark')}</span>
              <span class="shortcut-title">الأذكار</span>
              <span class="shortcut-sub">${WIRD.Arabic.formatNumber(wirdDone)} / ${WIRD.Arabic.formatNumber(wirdItems.length)} ${isMorning ? 'الصباح' : 'المساء'}</span>
            </button>
            <button type="button" class="shortcut-card" data-home-route="tasbih">
              <span class="shortcut-icon">${WIRD.UI.icon('tasbihBeads')}</span>
              <span class="shortcut-title">المسبحة</span>
              <span class="shortcut-sub">${WIRD.Arabic.formatNumber(state.tasbih.currentCount)} / ${WIRD.Arabic.formatNumber(state.tasbih.target)}</span>
            </button>
            <button type="button" class="shortcut-card" data-home-route="duas">
              <span class="shortcut-icon">${WIRD.UI.icon('heart')}</span>
              <span class="shortcut-title">الأدعية</span>
              <span class="shortcut-sub">${WIRD.Arabic.formatNumber((WIRD.DUAS_ITEMS || []).length)} دعاءً مأثوراً</span>
            </button>
          </div>
        </section>

        <!-- Concise Daily Wird & Achievements Summary -->
        <section class="card home-summary-card">
          <div class="home-section-head" style="margin-bottom:10px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <h2 class="section-title" style="font-size:1rem;">الورد اليومي والإنجازات</h2>
              ${qSummary ? `
                <button type="button" class="pill pill-berry" id="home-goto-journey" title="رحلتي مع القرآن">
                  ${qSummary.currentLevel.icon} ${WIRD.Arabic.escapeHtml(qSummary.currentLevel.title)}
                </button>
              ` : ''}
            </div>
            <button type="button" class="btn btn-ghost btn-sm" id="home-goto-stats">الإحصائيات</button>
          </div>

          <div class="home-wird-grid">
            <div class="home-wird-tile">
              <div class="home-wird-tile-head">
                <span>القرآن اليوم</span>
                <span>${qSummary ? `${qSummary.khatmahPct}% ختمة` : ''}</span>
              </div>
              <div class="home-wird-tile-val">${WIRD.Arabic.formatNumber(quranTodayPages)} / ${WIRD.Arabic.formatNumber(quranGoalPages)} ص</div>
              <div class="progress-track">
                <div class="progress-fill ${quranTodayPct >= 100 ? 'is-complete' : ''}" style="width:${quranTodayPct}%"></div>
              </div>
              <div class="home-wird-tile-foot">
                <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${WIRD.Arabic.escapeHtml(qLastSurah?.clean || 'الفاتحة')}</span>
                <button type="button" class="home-wird-action-link" id="home-resume-quran">تابع</button>
              </div>
            </div>

            <div class="home-wird-tile">
              <div class="home-wird-tile-head">
                <span>${WIRD.Arabic.escapeHtml(dailyWirdTitle)}</span>
                <span>${wirdPct}%</span>
              </div>
              <div class="home-wird-tile-val">${WIRD.Arabic.formatNumber(wirdDone)} / ${WIRD.Arabic.formatNumber(wirdItems.length)}</div>
              <div class="progress-track">
                <div class="progress-fill ${wirdPct >= 100 ? 'is-complete' : ''}" style="width:${wirdPct}%"></div>
              </div>
              <div class="home-wird-tile-foot">
                <span>ورد الأذكار</span>
                <button type="button" class="home-wird-action-link" id="home-open-daily-wird">ابدأ</button>
              </div>
            </div>

            <div class="home-wird-tile">
              <div class="home-wird-tile-head">
                <span>التسبيح اليومي</span>
                <span>${goalPct}%</span>
              </div>
              <div class="home-wird-tile-val">${WIRD.Arabic.formatNumber(todayLog.tasbih)} / ${WIRD.Arabic.formatNumber(tasbihGoal)}</div>
              <div class="progress-track">
                <div class="progress-fill ${goalPct >= 100 ? 'is-complete' : ''}" style="width:${goalPct}%"></div>
              </div>
              <div class="home-wird-tile-foot">
                <button type="button" class="btn-ghost" id="home-open-tasbih" style="padding:0;font-size:0.73rem;color:var(--text-secondary);font-weight:600;">المسبحة</button>
                <button type="button" class="home-wird-action-link" id="home-quick-tap">+1 تسبيحة</button>
              </div>
            </div>

            <div class="home-wird-tile">
              <div class="home-wird-tile-head">
                <span>إنجاز اليوم</span>
                <span>${prayersPct}%</span>
              </div>
              <div class="home-wird-tile-val">${WIRD.Arabic.formatNumber(prayersDoneCount)} / 5 صلوات</div>
              <div class="progress-track">
                <div class="progress-fill ${prayersPct >= 100 ? 'is-complete' : ''}" style="width:${prayersPct}%"></div>
              </div>
              <div class="home-wird-tile-foot">
                <span>${WIRD.Arabic.formatNumber(todayLog.adhkarCompleted)} ذكر</span>
                <button type="button" class="home-wird-action-link" id="home-goto-tracker">المتابعة</button>
              </div>
            </div>
          </div>
        </section>

        <!-- Concise Daily Ayah & Hadith of the Day -->
        <div class="home-grid-two">
          ${ayahToday ? `
            <section class="card ayah-daily-card home-daily-compact" aria-label="آية اليوم">
              <div class="home-daily-top">
                <div class="home-daily-meta-pills">
                  <span class="pill pill-berry">آية اليوم</span>
                  <span class="pill pill-plum">${WIRD.Arabic.escapeHtml(ayahToday.surahClean || ayahToday.surahName)} • ${WIRD.Arabic.formatNumber(ayahToday.ayah)}</span>
                </div>
                <button type="button" class="icon-btn ${isAyahFav ? 'is-favorite' : ''}" id="home-ayah-fav" style="width:34px;height:34px;" title="حفظ في المفضلة" aria-label="حفظ الآية في المفضلة">
                  ${isAyahFav ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart')}
                </button>
              </div>

              <div class="ayah-daily-verse-frame">
                <p class="ayah-daily-text">﴿${WIRD.Arabic.escapeHtml(ayahToday.text)}﴾</p>
              </div>

              <div class="home-daily-actions">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                  <button type="button" class="btn btn-secondary btn-sm" id="home-ayah-details">التفاصيل والتفسير</button>
                  <button type="button" class="btn ${isAyahPlaying ? 'btn-plum' : 'btn-primary'} btn-sm" id="home-ayah-play-btn">
                    ${isAyahPlaying ? (audioSt.loading ? '⏳ جاري التحميل...' : '⏸ إيقاف') : '▶ استماع'}
                  </button>
                </div>
                <button type="button" class="btn btn-ghost btn-sm" id="home-ayah-open-quran">المصحف</button>
              </div>
            </section>
          ` : ''}

          ${hadithToday ? `
            <section class="card home-daily-compact" aria-label="حديث اليوم">
              <div class="home-daily-top">
                <div class="home-daily-meta-pills">
                  <span class="pill pill-berry">حديث اليوم</span>
                  <span class="pill pill-success">${WIRD.Arabic.escapeHtml(hadithToday.grade)}</span>
                </div>
                <button type="button" class="icon-btn ${isHadithFav ? 'is-favorite' : ''}" id="home-hadith-fav" style="width:34px;height:34px;" title="حفظ في المفضلة" aria-label="حفظ الحديث في المفضلة">
                  ${isHadithFav ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart')}
                </button>
              </div>

              <div>
                <h3 class="home-hadith-title">${WIRD.Arabic.escapeHtml(hadithToday.title)}</h3>
                <p class="home-hadith-excerpt">«${WIRD.Arabic.escapeHtml(hadithToday.text)}»</p>
                <div class="home-daily-source-line" style="margin-top:6px;">
                  ${WIRD.Arabic.escapeHtml(hadithToday.narrator)} • ${WIRD.Arabic.escapeHtml(hadithToday.source)}
                </div>
              </div>

              <div class="home-daily-actions">
                <button type="button" class="btn btn-secondary btn-sm" id="home-hadith-details">التفاصيل والفائدة</button>
                <button type="button" class="btn btn-ghost btn-sm" id="home-goto-hadiths">مكتبة الأحاديث</button>
              </div>
            </section>
          ` : ''}
        </div>
      </div>
    `;

    root.querySelector('#home-goto-prayer-top')?.addEventListener('click', () => WIRD.Router.navigate('prayer'));
    root.querySelector('#home-open-prayer-page')?.addEventListener('click', () => WIRD.Router.navigate('prayer'));
    root.querySelector('#home-change-city-btn')?.addEventListener('click', () => WIRD.Pages.Prayer.openCitySelectorModal());
    root.querySelector('#home-open-more')?.addEventListener('click', () => WIRD.App.openMoreMenuModal());
    root.querySelector('#home-resume-quran')?.addEventListener('click', () => WIRD.Router.navigate('quran', { page: qState?.lastPosition?.page || 1 }));
    root.querySelector('#home-goto-journey')?.addEventListener('click', () => WIRD.Router.navigate('quran-journey'));
    root.querySelector('#home-open-tasbih')?.addEventListener('click', () => WIRD.Router.navigate('tasbih'));
    root.querySelector('#home-open-daily-wird')?.addEventListener('click', () => WIRD.Router.navigate('adhkar', { cat: dailyWirdCat }));
    root.querySelector('#home-goto-hadiths')?.addEventListener('click', () => WIRD.Router.navigate('hadith'));
    root.querySelector('#home-goto-tracker')?.addEventListener('click', () => WIRD.Router.navigate('tracker'));
    root.querySelector('#home-goto-stats')?.addEventListener('click', () => WIRD.Router.navigate('stats'));

    root.querySelectorAll('[data-home-route]').forEach((btn) => {
      btn.addEventListener('click', () => WIRD.Router.navigate(btn.getAttribute('data-home-route')));
    });

    root.querySelectorAll('[data-ann-route]').forEach((btn) => {
      btn.addEventListener('click', () => WIRD.Router.navigate(btn.getAttribute('data-ann-route')));
    });

    root.querySelectorAll('[data-ann-dismiss]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-ann-dismiss');
        WIRD.AdminService?.dismissAnnouncement?.(id);
        root.querySelector(`[data-ann-card="${id}"]`)?.remove();
      });
    });

    root.querySelector('#home-quick-tap')?.addEventListener('click', () => {
      const { targetReachedNow } = WIRD.Store.incrementTasbih();
      WIRD.Notify.vibrate(14);
      if (targetReachedNow) {
        WIRD.Notify.vibrate([25, 40, 45]);
        WIRD.Notify.toast('ما شاء الله! أتممت هدف التسبيح الحالي', 'celebrate');
      }
      render();
    });

    if (ayahToday) {
      root.querySelector('#home-ayah-fav')?.addEventListener('click', (e) => {
        const { added } = WIRD.Store.toggleFavorite('ayahs', ayahToday.id);
        const btn = e.currentTarget;
        btn.classList.toggle('is-favorite', added);
        btn.innerHTML = added ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart');
        syncFavoriteIndicators();
        WIRD.Notify.toast(added ? 'تم حفظ الآية في المفضلة' : 'تمت إزالة الآية من المفضلة');
      });
      root.querySelector('#home-ayah-details')?.addEventListener('click', () => openAyahDetailsModal(ayahToday));
      root.querySelector('#home-ayah-play-btn')?.addEventListener('click', () => toggleAyahAudio(ayahToday));
      root.querySelector('#home-ayah-open-quran')?.addEventListener('click', () => {
        WIRD.Router.navigate('quran', { surah: ayahToday.surah, ayah: ayahToday.ayah });
      });

      if (!ayahAudioUnsub && WIRD.QuranAudio?.subscribe) {
        ayahAudioUnsub = WIRD.QuranAudio.subscribe(() => {
          if (WIRD.Router.getCurrentRoute() !== 'home') return;
          syncAyahPlayButtons();
        });
      }
    }

    if (hadithToday) {
      root.querySelector('#home-hadith-fav')?.addEventListener('click', (e) => {
        const { added } = WIRD.Store.toggleFavorite('hadiths', hadithToday.id);
        const btn = e.currentTarget;
        btn.classList.toggle('is-favorite', added);
        btn.innerHTML = added ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart');
        syncFavoriteIndicators();
        WIRD.Notify.toast(added ? 'تمت إضافة الحديث إلى المفضلة' : 'تمت إزالة الحديث من المفضلة');
      });
      root.querySelector('#home-hadith-details')?.addEventListener('click', () => openHadithDetailsModal(hadithToday));
    }

    startHomePrayerTick();
  }

  WIRD.Pages.Home = { render, getAyahOfTheDay };
})(window);
