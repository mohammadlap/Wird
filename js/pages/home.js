/* ==========================================================================
   WIRD | وِرد — Home Dashboard Page (Organized, Serene & Live Prayer Countdown)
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

  function getDailyFaithMessage() {
    const msgs = WIRD.FAITH_MESSAGES || [];
    if (!msgs.length) return null;
    const now = new Date();
    const seed = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate();
    return msgs[seed % msgs.length];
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

    // Tasbih & Goals
    const activePhrase = WIRD.Store.getPhraseById(state.tasbih.activePhraseId);
    const tasbihGoal = Math.max(1, Number(state.settings.dailyTasbihGoal || 100));
    const goalPct = Math.min(100, Math.round((todayLog.tasbih / tasbihGoal) * 100));

    // Quran Info
    const qState = WIRD.QuranStore ? WIRD.QuranStore.getState() : null;
    const qSummary = qState && WIRD.QuranMotivation ? WIRD.QuranMotivation.getSummary(qState) : null;
    const qLastSurah = qState && WIRD.QURAN_SURAHS ? WIRD.QURAN_SURAHS[Number(qState.lastPosition?.surah || 1) - 1] : null;

    // Hadith, Ayah & Faith Message
    const ayahToday = getAyahOfTheDay(now);
    const isAyahFav = ayahToday ? WIRD.Store.isFavorite('ayahs', ayahToday.id) : false;
    const activeReciterId = WIRD.QuranAudio?.getState?.().reciterId || qState?.reader?.reciterId || 'ar.alafasy';
    const audioSt = WIRD.QuranAudio?.getState?.() || {};
    const isAyahPlaying = Boolean(ayahToday && audioSt.globalNo === ayahToday.globalNo && (audioSt.playing || audioSt.loading));

    const hadithToday = WIRD.UI.getHadithOfTheDay();
    const isHadithFav = hadithToday ? WIRD.Store.isFavorite('hadiths', hadithToday.id) : false;
    const faithMsg = getDailyFaithMessage();

    // Features Store (Quiz & Friday Reminder Summary)
    const fState = WIRD.FeaturesStore ? WIRD.FeaturesStore.getState() : null;
    const fridayWeekKey = WIRD.FeaturesStore ? WIRD.FeaturesStore.getFridayWeekKey(now) : todayKey;
    const fridayDeedsDone = (fState?.friday?.deedsLog?.[fridayWeekKey] || []).length;
    const fridayDeedsTotal = (WIRD.FRIDAY_DEEDS || []).length;
    const isFridayToday = now.getDay() === 5;

    // Daily Wird highlight (Morning or Evening based on hour)
    const isMorning = now.getHours() < 15;
    const dailyWirdCat = isMorning ? 'morning' : 'evening';
    const dailyWirdTitle = isMorning ? 'أذكار الصباح' : 'أذكار المساء';
    const wirdItems = (WIRD.ADHKAR_ITEMS || []).filter((d) => d.category === dailyWirdCat);
    const wirdDone = wirdItems.filter((d) => WIRD.Store.getDhikrDoneCount(d.id) >= d.count).length;

    root.innerHTML = `
      <!-- Welcome Brand Header -->
      <section class="home-welcome-card">
        <svg class="home-welcome-bg" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice" fill="none">
          <circle cx="680" cy="40" r="140" fill="#FFFFFF" fill-opacity="0.18"/>
          <circle cx="120" cy="220" r="110" fill="#D9B8A7" fill-opacity="0.22"/>
        </svg>
        <div class="home-welcome-top">
          <div class="home-brand-pill">
            <div class="home-logo-box">
              <img src="./assets/icons/logo.svg" alt="شعار وِرد" />
            </div>
            <div>
              <h1 class="home-greeting">${WIRD.Arabic.escapeHtml(greeting.title)}</h1>
              <p class="home-tagline">رفيقك اليومي للعبادة والذكر — ${WIRD.Arabic.escapeHtml(greeting.subtitle)}</p>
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

      <!-- Next Prayer Live Card -->
      <section class="home-prayer-card">
        <img class="home-prayer-card-bg" src="./assets/images/banner-evening.svg" alt="" aria-hidden="true" />
        <div class="home-prayer-card-overlay"></div>
        <div class="home-prayer-card-content">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span class="hero-banner-badge" style="margin:0;">الصلاة القادمة</span>
            <button type="button" class="btn btn-ghost btn-sm" id="home-change-city-btn" style="color:#FFFDFB;padding:4px 10px;background:rgba(255,253,251,0.14);border-radius:999px;">
              📍 ${WIRD.Arabic.escapeHtml(prayerInfo.city.name)}
            </button>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;">
            <div style="display:flex;align-items:center;gap:12px;">
              <div class="prayer-notif-icon-circle" style="width:48px;height:48px;">
                ${WIRD.UI.icon(np.icon)}
              </div>
              <div>
                <h2 id="home-next-prayer-name" data-prayer-key="${np.key}" style="margin:0;font-size:1.62rem;font-weight:800;line-height:1.2;">
                  ${WIRD.Arabic.escapeHtml(np.fullName)}
                </h2>
                <div style="font-size:0.9rem;opacity:0.92;margin-top:2px;">
                  الوقت: <strong>${WIRD.Arabic.escapeHtml(np.time12)}</strong> ${np.isTomorrow ? '(غداً)' : ''}
                </div>
              </div>
            </div>

            <div class="prayer-countdown-pill">
              <span style="font-size:0.76rem;opacity:0.86;">متبقية</span>
              <strong id="home-prayer-countdown" style="font-size:1.3rem;font-variant-numeric:tabular-nums;direction:ltr;">
                ${WIRD.PrayerCalc.formatCountdown(np.remainingSeconds)}
              </strong>
            </div>
          </div>

          <div class="home-prayer-bottom">
            <span>الصلاة التي تليها: <strong>${WIRD.Arabic.escapeHtml(ap.name)} ${WIRD.Arabic.escapeHtml(ap.time12)}</strong></span>
            <button type="button" class="btn btn-primary btn-sm" id="home-open-prayer-page">مواقيت الصلاة والأذان</button>
          </div>
        </div>
      </section>

      <div class="home-grid">
        <!-- Quick Quran Continue Card -->
        ${qState && qSummary ? `
          <section class="card card-interactive" style="background:linear-gradient(135deg,var(--bg-surface) 0%,var(--bg-surface-muted) 100%);">
            <div class="section-header" style="margin-bottom:10px;">
              <div>
                <span class="pill pill-berry">${qSummary.currentLevel.icon} ${WIRD.Arabic.escapeHtml(qSummary.currentLevel.title)}</span>
                <h2 class="section-title" style="margin-top:8px;">القرآن الكريم • تابع القراءة</h2>
                <p class="section-subtitle">
                  آخر موضع: <strong>${WIRD.Arabic.escapeHtml(qLastSurah?.name || 'سورة الفاتحة')}</strong> (صفحة ${WIRD.Arabic.formatNumber(qState.lastPosition?.page || 1)} — آية ${WIRD.Arabic.formatNumber(qState.lastPosition?.ayahInSurah || 1)})
                </p>
              </div>
              <span class="pill pill-plum">${qSummary.khatmahPct}% من الختمة</span>
            </div>
            <div class="progress-track" style="margin-bottom:10px;">
              <div class="progress-fill ${qSummary.khatmahPct >= 100 ? 'is-complete' : ''}" style="width:${qSummary.khatmahPct}%"></div>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <div style="font-size:0.82rem;color:var(--text-secondary);">
                المقروء في الختمة: <strong>${WIRD.Arabic.formatNumber(qSummary.currentKhatmahPages)}</strong> / 604 صفحة • اليوم: <strong>${WIRD.Arabic.formatNumber(qSummary.periods.todayPages)}</strong> / ${WIRD.Arabic.formatNumber(qSummary.goalPages)}
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm" id="home-resume-quran">تابع القراءة</button>
                <button type="button" class="btn btn-secondary btn-sm" id="home-goto-journey">رحلتي مع القرآن</button>
              </div>
            </div>
          </section>
        ` : ''}

        <!-- 6-Tile Quick Access Grid -->
        <section>
          <div class="section-header">
            <h2 class="section-title">العبادات والخدمات السريعة</h2>
            <button type="button" class="btn btn-ghost btn-sm" id="home-open-more">كل الأقسام</button>
          </div>
          <div class="home-quick-grid-6">
            <button type="button" class="shortcut-card" data-home-route="quran">
              <span class="shortcut-icon">${WIRD.UI.icon('book')}</span>
              <span class="shortcut-title">القرآن الكريم</span>
              <span class="shortcut-sub">المصحف والتلاوة</span>
            </button>
            <button type="button" class="shortcut-card" data-home-route="tasbih">
              <span class="shortcut-icon">${WIRD.UI.icon('tasbihBeads')}</span>
              <span class="shortcut-title">المسبحة</span>
              <span class="shortcut-sub">${WIRD.Arabic.formatNumber(state.tasbih.currentCount)} / ${WIRD.Arabic.formatNumber(state.tasbih.target)}</span>
            </button>
            <button type="button" class="shortcut-card" data-home-route="calendar">
              <span class="shortcut-icon">${WIRD.UI.icon('moon')}</span>
              <span class="shortcut-title">التقويم الهجري</span>
              <span class="shortcut-sub">والأيام الفاضلة</span>
            </button>
            <button type="button" class="shortcut-card" data-home-route="prayer">
              <span class="shortcut-icon">${WIRD.UI.icon('sun')}</span>
              <span class="shortcut-title">مواقيت الصلاة</span>
              <span class="shortcut-sub">${WIRD.Arabic.escapeHtml(prayerInfo.city.name)}</span>
            </button>
            <button type="button" class="shortcut-card" data-home-route="adhkar">
              <span class="shortcut-icon">${WIRD.UI.icon('spark')}</span>
              <span class="shortcut-title">الأذكار</span>
              <span class="shortcut-sub">10 أقسام موثقة</span>
            </button>
            <button type="button" class="shortcut-card" data-home-route="duas">
              <span class="shortcut-icon">${WIRD.UI.icon('heart')}</span>
              <span class="shortcut-title">الأدعية</span>
              <span class="shortcut-sub">جوامع الدعاء</span>
            </button>
          </div>
        </section>

        <!-- Daily Wird & Quick Tasbih -->
        <div class="home-grid-two">
          <section class="card card-interactive">
            <span class="pill pill-berry">ورد اليوم</span>
            <h2 class="section-title" style="margin-top:8px;">${WIRD.Arabic.escapeHtml(dailyWirdTitle)}</h2>
            <p class="section-subtitle" style="margin-bottom:12px;">أتممت ${wirdDone} من أصل ${wirdItems.length} أذكار في هذا القسم</p>
            <div class="progress-track" style="margin-bottom:12px;">
              <div class="progress-fill ${wirdDone >= wirdItems.length ? 'is-complete' : ''}" style="width:${wirdItems.length ? Math.round((wirdDone / wirdItems.length) * 100) : 0}%"></div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" id="home-open-daily-wird">ابدأ الآن</button>
              <button type="button" class="btn btn-secondary btn-sm" id="home-open-sleep-wird">أذكار النوم</button>
            </div>
          </section>

          <section class="card quick-tasbih-card card-interactive">
            <div style="min-width:0;">
              <span class="pill pill-berry">بطاقة المسبحة</span>
              <div class="quick-tasbih-phrase">${WIRD.Arabic.escapeHtml(activePhrase?.text || 'سبحان الله')}</div>
              <div class="quick-tasbih-meta">
                اليوم: <strong>${WIRD.Arabic.formatNumber(todayLog.tasbih)}</strong> / ${WIRD.Arabic.formatNumber(tasbihGoal)} (${goalPct}%)
              </div>
              <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm" id="home-open-tasbih">فتح المسبحة</button>
                <button type="button" class="btn btn-secondary btn-sm" id="home-quick-tap">+1 تسبيحة</button>
              </div>
            </div>
            <div style="text-align:center;flex-shrink:0;">
              <div style="width:68px;height:68px;border-radius:50%;background:var(--bg-plum-grad);color:#FFFDFB;display:grid;place-items:center;font-size:1.3rem;font-weight:800;box-shadow:var(--shadow-sm);" id="home-tasbih-badge">
                ${WIRD.Arabic.formatNumber(state.tasbih.currentCount)}
              </div>
            </div>
          </section>
        </div>

        <!-- Daily Ayah of the Day -->
        ${ayahToday ? `
          <section class="card ayah-daily-card" aria-label="آية اليوم">
            <div class="section-header" style="margin-bottom:10px;">
              <div>
                <span class="pill pill-berry">آية اليوم</span>
                <h2 class="section-title" style="margin-top:8px;">
                  ${WIRD.Arabic.escapeHtml(ayahToday.surahName)} — الآية ${WIRD.Arabic.formatNumber(ayahToday.ayah)}
                </h2>
              </div>
              <div class="dhikr-secondary-actions">
                <button type="button" class="icon-btn ${isAyahFav ? 'is-favorite' : ''}" id="home-ayah-fav" title="حفظ في المفضلة" aria-label="حفظ الآية في المفضلة">
                  ${isAyahFav ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart')}
                </button>
                <button type="button" class="icon-btn" id="home-ayah-copy" title="نسخ الآية والتفسير" aria-label="نسخ الآية">
                  ${WIRD.UI.icon('copy')}
                </button>
                <button type="button" class="icon-btn" id="home-ayah-share" title="مشاركة الآية" aria-label="مشاركة الآية">
                  ${WIRD.UI.icon('share')}
                </button>
              </div>
            </div>

            <div class="ayah-daily-verse-frame">
              <p class="ayah-daily-text">﴿${WIRD.Arabic.escapeHtml(ayahToday.text)}﴾</p>
            </div>

            <div class="ayah-tafsir-box">
              <div style="font-weight:700;font-size:0.84rem;color:var(--color-plum);margin-bottom:4px;">التفسير المختصر</div>
              <p style="margin:0 0 6px;font-size:0.88rem;line-height:1.85;color:var(--text-secondary);">${WIRD.Arabic.escapeHtml(ayahToday.tafsir)}</p>
              <div style="font-size:0.76rem;color:var(--color-berry);font-weight:700;">المصدر: ${WIRD.Arabic.escapeHtml(ayahToday.tafsirSource)}</div>
            </div>

            <div class="ayah-daily-controls">
              <div class="ayah-audio-controls">
                <button type="button" class="btn ${isAyahPlaying ? 'btn-plum' : 'btn-primary'} btn-sm" id="home-ayah-play-btn">
                  ${isAyahPlaying ? (audioSt.loading ? '⏳ جاري التحميل...' : '⏸ إيقاف التلاوة') : '▶ استماع للتلاوة'}
                </button>
                <select id="home-ayah-reciter" class="select-field select-compact" aria-label="اختيار القارئ">
                  ${(WIRD.QURAN_RECITERS || []).map((r) => `
                    <option value="${r.id}" ${r.id === activeReciterId ? 'selected' : ''}>${WIRD.Arabic.escapeHtml(r.name)}</option>
                  `).join('')}
                </select>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" id="home-ayah-open-quran">فتح في المصحف</button>
            </div>
          </section>
        ` : ''}

        <!-- Hadith of the Day -->
        ${hadithToday ? `
        <section class="card">
          <div class="section-header">
            <div>
              <h2 class="section-title">${WIRD.UI.icon('book')} <span>حديث اليوم</span></h2>
              <p class="section-subtitle">${WIRD.Arabic.escapeHtml(hadithToday.title)}</p>
            </div>
            <span class="pill pill-success">${WIRD.Arabic.escapeHtml(hadithToday.grade)}</span>
          </div>
          <div class="hadith-intro">قال رسول الله ﷺ:</div>
          <p class="hadith-body" style="margin:8px 0 12px;">«${WIRD.Arabic.escapeHtml(hadithToday.text)}»</p>
          <div class="hadith-details-grid">
            <div class="hadith-detail-item"><strong>الراوي:</strong> ${WIRD.Arabic.escapeHtml(hadithToday.narrator)}</div>
            <div class="hadith-detail-item"><strong>المصدر:</strong> ${WIRD.Arabic.escapeHtml(hadithToday.source)} (${WIRD.Arabic.escapeHtml(hadithToday.number)})</div>
          </div>
          <div class="hadith-footer-row" style="margin-top:14px;">
            <div class="dhikr-secondary-actions">
              <button type="button" class="icon-btn ${isHadithFav ? 'is-favorite' : ''}" id="home-hadith-fav" title="حفظ في المفضلة" aria-label="حفظ في المفضلة">
                ${isHadithFav ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart')}
              </button>
              <button type="button" class="icon-btn" id="home-hadith-copy" title="نسخ الحديث" aria-label="نسخ الحديث">
                ${WIRD.UI.icon('copy')}
              </button>
              <button type="button" class="icon-btn" id="home-hadith-share" title="مشاركة الحديث" aria-label="مشاركة الحديث">
                ${WIRD.UI.icon('share')}
              </button>
            </div>
            <button type="button" class="btn btn-plum btn-sm" id="home-goto-hadiths">قراءة المزيد من الأحاديث</button>
          </div>
        </section>` : ''}

        <!-- Islamic Quiz & Friday Weekly Reminder Shortcuts -->
        <div class="home-grid-two">
          <section class="card card-interactive home-feature-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="pill pill-plum">اختبر معلوماتك الإسلامية</span>
              <span style="font-size:0.78rem;color:var(--text-muted);">${WIRD.Arabic.formatNumber((WIRD.QUIZ_QUESTIONS || []).length)} سؤالاً موثقاً</span>
            </div>
            <h2 class="section-title" style="font-size:1.02rem;margin:0 0 6px;">مسابقة القرآن والحديث والسيرة</h2>
            <p class="section-subtitle" style="margin-bottom:12px;">
              ${fState?.quiz?.stats?.roundsPlayed
                ? `أنهيت ${WIRD.Arabic.formatNumber(fState.quiz.stats.roundsPlayed)} جولة • أفضل نتيجة: <strong>${fState.quiz.stats.bestPct}%</strong>`
                : 'اختبارات متنوعة بأربعة خيارات وشرح موثق بالمصدر الشرعي.'}
            </p>
            <button type="button" class="btn btn-plum btn-sm" id="home-open-quiz">ابدأ اختباراً الآن</button>
          </section>

          <section class="card card-interactive home-feature-card ${isFridayToday ? 'is-friday-highlight' : ''}">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
              <span class="pill ${isFridayToday ? 'pill-success' : 'pill-berry'}">
                ${isFridayToday ? 'جمعة مباركة ✨' : 'تذكير يوم الجمعة'}
              </span>
              <span style="font-size:0.78rem;color:var(--text-muted);">
                ${fState?.friday?.enabled ? `مفعّل (${fState.friday.kahfTime})` : 'معطّل'}
              </span>
            </div>
            <h2 class="section-title" style="font-size:1.02rem;margin:0 0 6px;">سورة الكهف والصلاة على النبي ﷺ</h2>
            <p class="section-subtitle" style="margin-bottom:12px;">
              أعمال الجمعة المنجزة: <strong>${WIRD.Arabic.formatNumber(fridayDeedsDone)}</strong> / ${WIRD.Arabic.formatNumber(fridayDeedsTotal)}
            </p>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" id="home-friday-kahf">سورة الكهف</button>
              <button type="button" class="btn btn-secondary btn-sm" id="home-open-friday">أعمال وتذكير الجمعة</button>
            </div>
          </section>
        </div>

        <!-- Verified Faith Message & Daily Achievements Summary -->
        <div class="home-grid-two">
          ${faithMsg ? `
            <section class="card card-soft">
              <span class="pill pill-berry">رسالة إيمانية موثقة</span>
              <p style="margin:10px 0 6px;font-size:1.05rem;font-weight:700;line-height:1.8;">${WIRD.Arabic.escapeHtml(faithMsg.text)}</p>
              <p style="margin:0 0 6px;font-size:0.84rem;color:var(--text-secondary);">${WIRD.Arabic.escapeHtml(faithMsg.note)}</p>
              <div style="font-size:0.78rem;color:var(--color-berry);font-weight:700;">المصدر: ${WIRD.Arabic.escapeHtml(faithMsg.source)}</div>
            </section>
          ` : ''}

          <section class="card">
            <div class="section-header" style="margin-bottom:10px;">
              <h2 class="section-title" style="font-size:1rem;">ملخص الإنجازات اليومية</h2>
              <button type="button" class="btn btn-ghost btn-sm" id="home-goto-tracker">متابعة العبادات</button>
            </div>
            <div class="goal-stats-mini" style="margin-top:0;">
              <div class="mini-stat-box">
                <span class="mini-stat-val">${WIRD.Arabic.formatNumber(todayLog.tasbih)}</span>
                <span class="mini-stat-lbl">تسبيحات اليوم</span>
              </div>
              <div class="mini-stat-box">
                <span class="mini-stat-val">${WIRD.Arabic.formatNumber(todayLog.adhkarCompleted)}</span>
                <span class="mini-stat-lbl">أذكار مكتملة اليوم</span>
              </div>
              <div class="mini-stat-box">
                <span class="mini-stat-val">${WIRD.Arabic.formatNumber(qSummary?.periods?.todayPages || 0)}</span>
                <span class="mini-stat-lbl">صفحات قرآن اليوم</span>
              </div>
              <div class="mini-stat-box">
                <span class="mini-stat-val">${goalPct}%</span>
                <span class="mini-stat-lbl">هدف التسبيح اليومي</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    `;

    root.querySelector('#home-goto-prayer-top')?.addEventListener('click', () => WIRD.Router.navigate('prayer'));
    root.querySelector('#home-open-prayer-page')?.addEventListener('click', () => WIRD.Router.navigate('prayer'));
    root.querySelector('#home-change-city-btn')?.addEventListener('click', () => WIRD.Pages.Prayer.openCitySelectorModal());
    root.querySelector('#home-resume-quran')?.addEventListener('click', () => WIRD.Router.navigate('quran', { page: qState?.lastPosition?.page || 1 }));
    root.querySelector('#home-goto-journey')?.addEventListener('click', () => WIRD.Router.navigate('quran-journey'));
    root.querySelector('#home-open-tasbih')?.addEventListener('click', () => WIRD.Router.navigate('tasbih'));
    root.querySelector('#home-open-daily-wird')?.addEventListener('click', () => WIRD.Router.navigate('adhkar', { cat: dailyWirdCat }));
    root.querySelector('#home-open-sleep-wird')?.addEventListener('click', () => WIRD.Router.navigate('adhkar', { cat: 'sleep' }));
    root.querySelector('#home-goto-hadiths')?.addEventListener('click', () => WIRD.Router.navigate('hadith'));
    root.querySelector('#home-goto-tracker')?.addEventListener('click', () => WIRD.Router.navigate('tracker'));
    root.querySelector('#home-open-more')?.addEventListener('click', () => WIRD.App.openMoreMenuModal());
    root.querySelector('#home-open-quiz')?.addEventListener('click', () => WIRD.Router.navigate('quiz'));
    root.querySelector('#home-open-friday')?.addEventListener('click', () => WIRD.Router.navigate('friday'));
    root.querySelector('#home-friday-kahf')?.addEventListener('click', () => WIRD.Router.navigate('quran', { surah: 18, ayah: 1 }));

    if (ayahToday) {
      root.querySelector('#home-ayah-fav')?.addEventListener('click', () => {
        const { added } = WIRD.Store.toggleFavorite('ayahs', ayahToday.id);
        WIRD.Notify.toast(added ? 'تم حفظ الآية في المفضلة' : 'تمت إزالة الآية من المفضلة');
        WIRD.Router.renderCurrent();
      });
      root.querySelector('#home-ayah-copy')?.addEventListener('click', () => {
        WIRD.UI.copyText(`﴿${ayahToday.text}﴾ [${ayahToday.surahClean}: ${ayahToday.ayah}]\n\nالتفسير المختصر: ${ayahToday.tafsir}\nالمصدر: ${ayahToday.tafsirSource}`);
      });
      root.querySelector('#home-ayah-share')?.addEventListener('click', () => {
        WIRD.UI.shareText({
          title: `آية اليوم — ${ayahToday.surahName} (${ayahToday.ayah})`,
          text: `﴿${ayahToday.text}﴾ [${ayahToday.surahClean}: ${ayahToday.ayah}]\n\n${ayahToday.tafsir}\n(${ayahToday.tafsirSource})`
        });
      });
      root.querySelector('#home-ayah-reciter')?.addEventListener('change', (e) => {
        WIRD.QuranAudio?.setReciter?.(e.target.value);
      });
      root.querySelector('#home-ayah-play-btn')?.addEventListener('click', () => {
        if (!WIRD.QuranAudio) return;
        const st = WIRD.QuranAudio.getState();
        if (st.globalNo === ayahToday.globalNo && (st.playing || st.loading)) {
          WIRD.QuranAudio.stop();
        } else {
          const recId = document.getElementById('home-ayah-reciter')?.value || activeReciterId;
          WIRD.QuranAudio.playGlobalAyah(ayahToday.globalNo, recId);
        }
      });
      root.querySelector('#home-ayah-open-quran')?.addEventListener('click', () => {
        WIRD.Router.navigate('quran', { surah: ayahToday.surah, ayah: ayahToday.ayah });
      });

      if (!ayahAudioUnsub && WIRD.QuranAudio?.subscribe) {
        ayahAudioUnsub = WIRD.QuranAudio.subscribe(() => {
          if (WIRD.Router.getCurrentRoute() !== 'home') return;
          const btn = document.getElementById('home-ayah-play-btn');
          const curAyah = getAyahOfTheDay();
          if (!btn || !curAyah) return;
          const st = WIRD.QuranAudio.getState();
          const playingThis = st.globalNo === curAyah.globalNo && (st.playing || st.loading);
          btn.className = `btn ${playingThis ? 'btn-plum' : 'btn-primary'} btn-sm`;
          btn.textContent = playingThis ? (st.loading ? '⏳ جاري التحميل...' : '⏸ إيقاف التلاوة') : '▶ استماع للتلاوة';
        });
      }
    }

    root.querySelectorAll('[data-home-route]').forEach((btn) => {
      btn.addEventListener('click', () => WIRD.Router.navigate(btn.getAttribute('data-home-route')));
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

    if (hadithToday) {
      root.querySelector('#home-hadith-fav')?.addEventListener('click', () => {
        const { added } = WIRD.Store.toggleFavorite('hadiths', hadithToday.id);
        WIRD.Notify.toast(added ? 'تمت إضافة الحديث إلى المفضلة' : 'تمت إزالة الحديث من المفضلة');
        WIRD.Router.renderCurrent();
      });
      root.querySelector('#home-hadith-copy')?.addEventListener('click', () => {
        WIRD.UI.copyText(`قال رسول الله ﷺ: «${hadithToday.text}»\nالراوي: ${hadithToday.narrator}\nالمصدر: ${hadithToday.source} (${hadithToday.number}) — ${hadithToday.grade}`);
      });
      root.querySelector('#home-hadith-share')?.addEventListener('click', () => {
        WIRD.UI.shareText({
          title: hadithToday.title,
          text: `قال رسول الله ﷺ: «${hadithToday.text}»\nالراوي: ${hadithToday.narrator}\nالمصدر: ${hadithToday.source} (${hadithToday.number}) — ${hadithToday.grade}`
        });
      });
    }

    startHomePrayerTick();
  }

  WIRD.Pages.Home = { render, getAyahOfTheDay };
})(window);
