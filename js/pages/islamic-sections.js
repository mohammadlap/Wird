/* ==========================================================================
   WIRD | وِرد — Organized Islamic Sections (Duas, Qibla, Tracker, Names,
   Seerah, Library, Hijri Calendar, Fasting, Zakat & Charity)
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  /* ==================== 1. الأدعية (Duas) ==================== */
  let duaCat = 'all';
  let duaQuery = '';

  function renderDuas() {
    const root = document.getElementById('page-duas');
    if (!root) return;
    const tState = WIRD.PrayerStore.getTrackerState();
    const favDuas = tState.favoriteDuas || [];
    const normQ = WIRD.Arabic.normalizeArabic(duaQuery);

    const list = (WIRD.DUAS_ITEMS || []).filter((d) => {
      if (duaCat !== 'all' && d.category !== duaCat) return false;
      if (!normQ) return true;
      return WIRD.Arabic.normalizeArabic(`${d.title} ${d.text} ${d.source}`).includes(normQ);
    });

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('spark')} <span>الأدعية المأثورة</span></h1>
          <p class="section-subtitle">أدعية قرآنية ونبوية صحيحة بتخريجها ومصدرها الموثوق</p>
        </div>
      </section>

      <div class="tabs-scroll" role="tablist">
        ${(WIRD.DUA_CATEGORIES || []).map((c) => `
          <button type="button" class="tab-chip ${c.id === duaCat ? 'active' : ''}" data-dua-cat="${c.id}">${WIRD.Arabic.escapeHtml(c.title)}</button>
        `).join('')}
      </div>

      <div class="search-box" style="margin-bottom:14px;">
        <span class="search-icon">${WIRD.UI.icon('search')}</span>
        <input type="search" id="duas-search-input" class="input-field" aria-label="ابحث في الأدعية" value="${WIRD.Arabic.escapeHtml(duaQuery)}" placeholder="ابحث في الأدعية..." />
      </div>

      <div class="adhkar-list">
        ${list.map((d) => {
          const isFav = favDuas.includes(d.id);
          return `
            <article class="dhikr-card">
              <div class="dhikr-meta-top">
                <span class="pill pill-berry">${WIRD.Arabic.escapeHtml(d.title)}</span>
                <button type="button" class="icon-btn ${isFav ? 'is-favorite' : ''}" data-fav-dua="${d.id}" aria-label="حفظ الدعاء">
                  ${isFav ? WIRD.UI.icon('heartFilled') : WIRD.UI.icon('heart')}
                </button>
              </div>
              <p class="dhikr-arabic-text">${WIRD.Arabic.escapeHtml(d.text)}</p>
              <div class="dhikr-source-row">
                <span>${WIRD.Arabic.escapeHtml(d.source)}</span>
                <span class="pill pill-plum">${WIRD.Arabic.escapeHtml(d.grade)}</span>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-secondary btn-sm" data-copy-dua="${d.id}">${WIRD.UI.icon('copy')} <span>نسخ</span></button>
                <button type="button" class="btn btn-secondary btn-sm" data-share-dua="${d.id}">${WIRD.UI.icon('share')} <span>مشاركة</span></button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;

    root.querySelectorAll('[data-dua-cat]').forEach((b) => b.addEventListener('click', () => {
      duaCat = b.getAttribute('data-dua-cat');
      renderDuas();
    }));

    root.querySelector('#duas-search-input')?.addEventListener('input', (e) => {
      duaQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderDuas();
      const el = document.getElementById('duas-search-input');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} }
    });

    root.querySelectorAll('[data-fav-dua]').forEach((b) => b.addEventListener('click', () => {
      const id = b.getAttribute('data-fav-dua');
      let added = false;
      WIRD.PrayerStore.updateTrackerState((s) => {
        s.favoriteDuas = s.favoriteDuas || [];
        const i = s.favoriteDuas.indexOf(id);
        if (i === -1) { s.favoriteDuas.push(id); added = true; }
        else { s.favoriteDuas.splice(i, 1); added = false; }
      });
      WIRD.Notify.toast(added ? 'تم حفظ الدعاء في المفضلة' : 'تمت الإزالة من المفضلة');
      renderDuas();
    }));

    root.querySelectorAll('[data-copy-dua]').forEach((b) => b.addEventListener('click', () => {
      const d = (WIRD.DUAS_ITEMS || []).find((x) => x.id === b.getAttribute('data-copy-dua'));
      if (d) WIRD.UI.copyText(`${d.text}\n(${d.source})`);
    }));

    root.querySelectorAll('[data-share-dua]').forEach((b) => b.addEventListener('click', () => {
      const d = (WIRD.DUAS_ITEMS || []).find((x) => x.id === b.getAttribute('data-share-dua'));
      if (d) WIRD.UI.shareText({ title: d.title, text: `${d.text}\n(${d.source})` });
    }));
  }

  /* ==================== 2. القبلة (Qibla) ==================== */
  let compassHeading = null;
  let compassActive = false;

  function renderQibla() {
    const root = document.getElementById('page-qibla');
    if (!root) return;

    const pState = WIRD.PrayerStore.getPrayerState();
    const { country, city } = WIRD.CitiesData.findCity(pState.countryCode, pState.cityId);
    const qibla = WIRD.PrayerCalc.calculateQibla(city.lat, city.lng);
    const arrowRotation = compassHeading !== null ? (qibla.bearingDeg - compassHeading) : qibla.bearingDeg;

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('target')} <span>اتجاه القبلة</span></h1>
          <p class="section-subtitle">${WIRD.Arabic.escapeHtml(country.name)} — ${WIRD.Arabic.escapeHtml(city.name)} • المسافة إلى الكعبة المشرفة: ${WIRD.Arabic.formatNumber(qibla.distanceKm)} كم</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="qibla-change-city">تغيير المدينة</button>
      </section>

      <section class="card" style="text-align:center;padding:24px 16px;">
        <div class="qibla-compass-wrap">
          <svg viewBox="0 0 240 240" style="width:220px;height:220px;margin:0 auto;">
            <circle cx="120" cy="120" r="108" fill="var(--bg-surface-muted)" stroke="var(--border-accent)" stroke-width="3" />
            <circle cx="120" cy="120" r="88" fill="none" stroke="var(--border-subtle)" stroke-dasharray="4 6" stroke-width="1.5" />
            <text x="120" y="26" text-anchor="middle" font-size="13" font-weight="800" fill="var(--text-primary)">ش</text>
            <text x="218" y="125" text-anchor="middle" font-size="12" font-weight="700" fill="var(--text-muted)">ق</text>
            <text x="120" y="224" text-anchor="middle" font-size="12" font-weight="700" fill="var(--text-muted)">ج</text>
            <text x="22" y="125" text-anchor="middle" font-size="12" font-weight="700" fill="var(--text-muted)">غ</text>
            <g id="qibla-arrow-group" style="transform-origin:120px 120px;transform:rotate(${arrowRotation}deg);transition:transform 260ms ease;">
              <polygon points="120,34 134,126 120,114 106,126" fill="var(--color-berry)" />
              <polygon points="120,206 130,126 120,114 110,126" fill="var(--color-plum)" opacity="0.4" />
              <circle cx="120" cy="120" r="10" fill="var(--color-plum)" />
              <circle cx="120" cy="120" r="4" fill="#FFFDFB" />
            </g>
          </svg>
        </div>

        <div style="margin-top:14px;">
          <span class="pill pill-berry" style="font-size:0.95rem;padding:7px 16px;">زاوية القبلة من الشمال الحقيقي: ${qibla.bearingDeg}°</span>
          <p style="margin:10px auto 0;max-width:420px;font-size:0.86rem;color:var(--text-secondary);">
            من مدينة <strong>${WIRD.Arabic.escapeHtml(city.name)}</strong> تتجه القبلة نحو الجنوب الشرقي بزاوية <strong>${qibla.bearingDeg}°</strong> مع عقارب الساعة من الشمال الجغرافي.
          </p>
        </div>

        <div style="margin-top:16px;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="qibla-sensor-btn">
            ${compassActive ? 'البوصلة التفاعلية مفعّلة ✓' : 'تفعيل بوصلة الهاتف (إن توفرت)'}
          </button>
        </div>
      </section>
    `;

    root.querySelector('#qibla-change-city')?.addEventListener('click', () => WIRD.Pages.Prayer.openCitySelectorModal());
    root.querySelector('#qibla-sensor-btn')?.addEventListener('click', async () => {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        try {
          const perm = await DeviceOrientationEvent.requestPermission();
          if (perm !== 'granted') {
            WIRD.Notify.toast('لم يُمنح إذن مستشعر البوصلة');
            return;
          }
        } catch (_) {
          WIRD.Notify.toast('تعذر تفعيل مستشعر البوصلة على هذا المتصفح');
          return;
        }
      }
      if (!('ondeviceorientation' in global)) {
        WIRD.Notify.toast('الجهاز الحالي لا يوفر مستشعر بوصلة للمتصفح؛ استخدم زاوية الشمال الموضحة أعلاه');
        return;
      }
      compassActive = true;
      const handler = (ev) => {
        if (WIRD.Router.getCurrentRoute() !== 'qibla') return;
        const heading = typeof ev.webkitCompassHeading === 'number'
          ? ev.webkitCompassHeading
          : (ev.alpha !== null ? (360 - ev.alpha) % 360 : null);
        if (heading !== null) {
          compassHeading = heading;
          const g = document.getElementById('qibla-arrow-group');
          if (g) g.style.transform = `rotate(${qibla.bearingDeg - heading}deg)`;
        }
      };
      global.addEventListener('deviceorientation', handler, true);
      WIRD.Notify.toast('تم تفعيل استماع البوصلة (يتطلب جهازاً مزوداً بمستشعر مغناطيسي)');
      renderQibla();
    });
  }

  /* ==================== 3. متابعة العبادات (Worship Tracker) ==================== */
  let handledFollowUpParam = '';
  function renderTracker() {
    const root = document.getElementById('page-tracker');
    if (!root) return;

    // Answer arriving from a web notification action (service worker).
    const params = WIRD.Router?.getParams?.() || {};
    const paramKey = `${params.followUp || ''}:${params.prayer || ''}:${params.date || ''}`;
    if (params.followUp && params.prayer && params.date && handledFollowUpParam !== paramKey) {
      handledFollowUpParam = paramKey;
      if (params.followUp === 'yes') {
        WIRD.PrayerStore.setPrayerCompleted(params.prayer, params.date, true);
      } else if (params.followUp === 'snooze' && WIRD.AdhanPlayer?.snoozeFollowUp) {
        WIRD.AdhanPlayer.snoozeFollowUp(params.prayer, params.date);
      }
    }

    const todayKey = WIRD.Dates.getLocalDateKey();
    const state = WIRD.Store.getState();
    const qSummary = WIRD.QuranMotivation.getSummary();
    const five = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    const prayersDoneCount = five.filter((k) => WIRD.PrayerStore.isPrayerCompleted(k, todayKey)).length;

    const morningItems = (WIRD.ADHKAR_ITEMS || []).filter((d) => d.category === 'morning');
    const eveningItems = (WIRD.ADHKAR_ITEMS || []).filter((d) => d.category === 'evening');
    const morningDone = morningItems.filter((d) => WIRD.Store.getDhikrDoneCount(d.id) >= d.count).length;
    const eveningDone = eveningItems.filter((d) => WIRD.Store.getDhikrDoneCount(d.id) >= d.count).length;
    const tasbihToday = Number(state.dailyLogs?.[todayKey]?.tasbih || 0);
    const tasbihGoal = Number(state.settings?.dailyTasbihGoal || 100);

    const hearts = WIRD.Hearts ? WIRD.Hearts.getSummary() : null;
    const dailyWird = WIRD.Hearts ? WIRD.Hearts.dailyWirdProgress(todayKey) : null;
    const dailyHeartEarned = WIRD.Hearts ? WIRD.Hearts.hasHeart('daily', 'wird', todayKey) : false;

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('check')} <span>متابعة الأوراد والعبادات اليومية</span></h1>
          <p class="section-subtitle">${WIRD.Arabic.escapeHtml(WIRD.Dates.formatHijriDate())}</p>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="tracker-goto-stats">الإحصائيات التفصيلية</button>
      </section>

      ${hearts ? `
      <section class="card hearts-card" aria-label="قلوب وِرد والمكافآت">
        <div class="hearts-card-head">
          <span class="hearts-big-heart" aria-hidden="true">${WIRD.UI.icon('heartFilled')}</span>
          <div class="hearts-card-main">
            <div class="hearts-count">${WIRD.Arabic.formatNumber(hearts.total)} <small>قلب</small></div>
            <div class="hearts-level">مستواك: <strong>${WIRD.Arabic.escapeHtml(hearts.current.name)}</strong>${hearts.today ? ` • قلوب اليوم: ${WIRD.Arabic.formatNumber(hearts.today)}` : ''}</div>
          </div>
          <span class="pill pill-berry">${WIRD.Arabic.escapeHtml(hearts.current.reward)}</span>
        </div>
        ${hearts.next ? `
          <div class="hearts-progress" role="progressbar" aria-valuemin="0" aria-valuemax="${hearts.next.at}" aria-valuenow="${hearts.total}" aria-label="التقدم نحو المكافأة التالية">
            <span style="width:${hearts.pct}%"></span>
          </div>
          <p class="hearts-next">بقي ${WIRD.Arabic.formatNumber(hearts.remaining)} قلبًا لتصل إلى «${WIRD.Arabic.escapeHtml(hearts.next.name)}» (${WIRD.Arabic.formatNumber(hearts.next.at)} قلبًا) — ${WIRD.Arabic.escapeHtml(hearts.next.reward)}</p>
        ` : '<p class="hearts-next">بلغت أعلى مستوى حاليًا، بارك الله في مداومتك.</p>'}
        <div class="hearts-breakdown">
          <span>الصلوات: ${WIRD.Arabic.formatNumber(hearts.byType.prayer)}</span>
          <span>الأذكار: ${WIRD.Arabic.formatNumber(hearts.byType.dhikr)}</span>
          <span>الورد اليومي: ${WIRD.Arabic.formatNumber(hearts.byType.daily)}</span>
        </div>
        <p class="hearts-note">قلب لكل صلاة تؤديها، ولكل ذكر تتمّه، وقلب إضافي عند إتمام وردك اليومي. هذه القلوب تشجيع خاص بينك وبين ربك، لا منافسة فيها ولا ترتيب.</p>
        ${dailyWird ? `
          <div class="hearts-daily">
            <strong>ورد اليوم ${dailyHeartEarned ? '— أتممته ونلت قلبه ✓' : ''}</strong>
            ${dailyWird.parts.map((part) => `
              <div class="session-row">
                <span>${part.complete ? '✓' : '○'} ${WIRD.Arabic.escapeHtml(part.label)}</span>
                <span class="pill ${part.complete ? 'pill-success' : ''}">${WIRD.Arabic.formatNumber(Math.min(part.done, part.goal))} / ${WIRD.Arabic.formatNumber(part.goal)}</span>
              </div>`).join('')}
          </div>` : ''}
      </section>` : ''}

      <section class="card" style="margin-bottom:16px;">
        <div class="section-header" style="margin-bottom:12px;">
          <h2 class="section-title" style="font-size:1.02rem;">الصلوات الخمس اليوم (${prayersDoneCount} / 5)</h2>
          <span class="pill ${prayersDoneCount === 5 ? 'pill-success' : 'pill-berry'}">${Math.round((prayersDoneCount / 5) * 100)}%</span>
        </div>
        <div class="prayer-rows-list">
          ${five.map((k) => {
            const meta = WIRD.PRAYER_META.find((m) => m.key === k);
            const checked = WIRD.PrayerStore.isPrayerCompleted(k, todayKey);
            return `
              <button type="button" class="prayer-row-item ${checked ? 'is-next' : ''}" data-track-prayer="${k}" style="width:100%;text-align:right;">
                <span style="font-weight:700;">${WIRD.Arabic.escapeHtml(meta?.fullName || k)}</span>
                <span class="pill ${checked ? 'pill-heart' : 'pill-heart-pending'}">${checked
                  ? '<span class="prayer-heart" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></span>أُدّيت<span class="prayer-heart-plus" aria-label="نلت قلبًا">+١</span>'
                  : '<span class="prayer-heart prayer-heart-outline" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg></span>تسجيل الأداء'}</span>
              </button>
            `;
          }).join('')}
        </div>
      </section>

      <div class="home-grid-two">
        <section class="card">
          <h3 style="margin:0 0 8px;font-size:1rem;">ورد القرآن والأذكار</h3>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <div class="session-row">
              <span>قراءة القرآن اليوم</span>
              <button type="button" class="btn btn-secondary btn-sm" id="tr-go-quran">${qSummary.periods.todayPages} / ${qSummary.goalPages} صفحة</button>
            </div>
            <div class="session-row">
              <span>أذكار الصباح</span>
              <button type="button" class="btn btn-secondary btn-sm" id="tr-go-morning">${morningDone} / ${morningItems.length}</button>
            </div>
            <div class="session-row">
              <span>أذكار المساء</span>
              <button type="button" class="btn btn-secondary btn-sm" id="tr-go-evening">${eveningDone} / ${eveningItems.length}</button>
            </div>
            <div class="session-row">
              <span>التسبيح اليومي</span>
              <button type="button" class="btn btn-secondary btn-sm" id="tr-go-tasbih">${tasbihToday} / ${tasbihGoal}</button>
            </div>
          </div>
        </section>

        <section class="card">
          <h3 style="margin:0 0 8px;font-size:1rem;">روابط سريعة</h3>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <button type="button" class="btn btn-primary" id="tr-go-journey">رحلتي مع القرآن</button>
            <button type="button" class="btn btn-secondary" id="tr-go-fasting">متابعة الصيام</button>
            <button type="button" class="btn btn-secondary" id="tr-go-charity">الصدقة والأعمال الخيرية</button>
          </div>
        </section>
      </div>
    `;

    root.querySelectorAll('[data-track-prayer]').forEach((b) => b.addEventListener('click', () => {
      const k = b.getAttribute('data-track-prayer');
      const done = WIRD.PrayerStore.togglePrayerCompleted(k, todayKey);
      WIRD.Notify.vibrate(14);
      if (done) WIRD.Notify.toast('تقبّل الله صلاتك', 'success', 1500);
      renderTracker();
    }));

    root.querySelector('#tracker-goto-stats')?.addEventListener('click', () => WIRD.Router.navigate('stats'));
    root.querySelector('#tr-go-quran')?.addEventListener('click', () => WIRD.Router.navigate('quran'));
    root.querySelector('#tr-go-morning')?.addEventListener('click', () => WIRD.Router.navigate('adhkar', { cat: 'morning' }));
    root.querySelector('#tr-go-evening')?.addEventListener('click', () => WIRD.Router.navigate('adhkar', { cat: 'evening' }));
    root.querySelector('#tr-go-tasbih')?.addEventListener('click', () => WIRD.Router.navigate('tasbih'));
    root.querySelector('#tr-go-journey')?.addEventListener('click', () => WIRD.Router.navigate('quran-journey'));
    root.querySelector('#tr-go-fasting')?.addEventListener('click', () => WIRD.Router.navigate('fasting'));
    root.querySelector('#tr-go-charity')?.addEventListener('click', () => WIRD.Router.navigate('charity'));
  }

  /* ==================== 4. أسماء الله الحسنى (99 Names) ==================== */
  let namesQuery = '';

  function renderNames() {
    const root = document.getElementById('page-names');
    if (!root) return;
    const normQ = WIRD.Arabic.normalizeArabic(namesQuery);
    const items = (WIRD.ALLAH_NAMES || [])
      .map((pair, idx) => ({ num: idx + 1, name: pair[0], meaning: pair[1] }))
      .filter((x) => !normQ || WIRD.Arabic.normalizeArabic(`${x.name} ${x.meaning}`).includes(normQ));

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('spark')} <span>أسماء الله الحسنى</span></h1>
          <p class="section-subtitle">«إِنَّ لِلَّهِ تِسْعَةً وَتِسْعِينَ اسْمًا مِائَةً إِلَّا وَاحِدًا، مَنْ أَحْصَاهَا دَخَلَ الْجَنَّةَ» (البخاري ومسلم)</p>
        </div>
      </section>

      <div class="card-soft" style="margin-bottom:14px;font-size:0.82rem;">
        تنبيه علمي: أصل فضل إحصاء الأسماء التسعة والتسعين ثابت في الصحيحين، أما هذا السرد المرتب فقد ورد في رواية الترمذي وتُفهم معانيه وتُدعى بها تعظيماً لله تعالى.
      </div>

      <div class="search-box" style="margin-bottom:14px;">
        <span class="search-icon">${WIRD.UI.icon('search')}</span>
        <input type="search" id="names-search-inp" class="input-field" aria-label="ابحث باسم من أسماء الله أو معناه" value="${WIRD.Arabic.escapeHtml(namesQuery)}" placeholder="ابحث باسم من أسماء الله أو معناه..." />
      </div>

      <div class="quran-index-grid">
        ${items.map((x) => `
          <article class="card" style="padding:14px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">
              <span class="surah-num-badge" style="width:32px;height:32px;font-size:0.8rem;">${x.num}</span>
              <button type="button" class="icon-btn" style="width:32px;height:32px;" data-copy-name="${x.num}" aria-label="نسخ">${WIRD.UI.icon('copy')}</button>
            </div>
            <h3 style="margin:4px 0;font-family:'Amiri','IBM Plex Sans Arabic',serif;font-size:1.35rem;color:var(--color-berry-dark);">${WIRD.Arabic.escapeHtml(x.name)}</h3>
            <p style="margin:0;font-size:0.83rem;color:var(--text-secondary);">${WIRD.Arabic.escapeHtml(x.meaning)}</p>
          </article>
        `).join('')}
      </div>
    `;

    root.querySelector('#names-search-inp')?.addEventListener('input', (e) => {
      namesQuery = e.target.value;
      const pos = e.target.selectionStart;
      renderNames();
      const el = document.getElementById('names-search-inp');
      if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (_) {} }
    });

    root.querySelectorAll('[data-copy-name]').forEach((b) => b.addEventListener('click', () => {
      const idx = Number(b.getAttribute('data-copy-name')) - 1;
      const item = WIRD.ALLAH_NAMES[idx];
      if (item) WIRD.UI.copyText(`${item[0]} — ${item[1]}`);
    }));
  }

  /* ==================== 5. السيرة النبوية (Seerah) ==================== */
  function renderSeerah() {
    const root = document.getElementById('page-seerah');
    if (!root) return;
    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('book')} <span>السيرة النبوية العطرة</span></h1>
          <p class="section-subtitle">أبرز محطات حياة النبي ﷺ مرتبةً تاريخياً وفق المصادر المعتمدة (الرحيق المختوم)</p>
        </div>
      </section>
      <div class="adhkar-list">
        ${(WIRD.SEERAH_EVENTS || []).map((ev, idx) => `
          <article class="card">
            <div class="dhikr-meta-top">
              <span class="pill pill-berry">${WIRD.Arabic.escapeHtml(ev.era)}</span>
              <span class="pill">${WIRD.Arabic.escapeHtml(ev.date)}</span>
            </div>
            <h2 style="margin:8px 0 6px;font-size:1.08rem;">${idx + 1}. ${WIRD.Arabic.escapeHtml(ev.title)}</h2>
            <p style="margin:0;font-size:0.92rem;color:var(--text-secondary);line-height:1.8;">${WIRD.Arabic.escapeHtml(ev.summary)}</p>
          </article>
        `).join('')}
      </div>
    `;
  }

  /* ==================== 6. المكتبة الإسلامية (Library) ==================== */
  function renderLibrary() {
    const root = document.getElementById('page-library');
    if (!root) return;
    const faithMessages = WIRD.FAITH_MESSAGES || [];
    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('book')} <span>المكتبة الإسلامية الميسرة</span></h1>
          <p class="section-subtitle">خلاصات فقهية وتربوية ورسائل إيمانية موثقة من القرآن الكريم والصحيحين</p>
        </div>
      </section>
      <div class="adhkar-list">
        ${(WIRD.ISLAMIC_LIBRARY || []).map((sec) => `
          <article class="card">
            <h2 style="margin:0 0 6px;font-size:1.08rem;">${WIRD.Arabic.escapeHtml(sec.title)}</h2>
            <div style="font-size:0.8rem;color:var(--color-berry);margin-bottom:10px;font-weight:700;">المصدر: ${WIRD.Arabic.escapeHtml(sec.source)}</div>
            <ul style="margin:0;padding-right:18px;display:flex;flex-direction:column;gap:6px;font-size:0.9rem;color:var(--text-secondary);">
              ${sec.points.map((pt) => `<li>${WIRD.Arabic.escapeHtml(pt)}</li>`).join('')}
            </ul>
          </article>
        `).join('')}
      </div>

      ${faithMessages.length ? `
        <section class="section-header" style="margin-top:20px;">
          <div>
            <h2 class="section-title">${WIRD.UI.icon('spark')} <span>رسائل إيمانية موثقة</span></h2>
            <p class="section-subtitle">إضاءات قرآنية ونبوية تبعث السكينة والثبات</p>
          </div>
        </section>
        <div class="adhkar-list">
          ${faithMessages.map((msg, idx) => `
            <article class="card card-soft">
              <p style="margin:0 0 6px;font-size:1.04rem;font-weight:700;line-height:1.85;color:var(--text-primary);">${WIRD.Arabic.escapeHtml(msg.text)}</p>
              <p style="margin:0 0 10px;font-size:0.88rem;color:var(--text-secondary);line-height:1.7;">${WIRD.Arabic.escapeHtml(msg.note)}</p>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                <span style="font-size:0.78rem;color:var(--color-berry);font-weight:700;">المصدر: ${WIRD.Arabic.escapeHtml(msg.source)}</span>
                <button type="button" class="btn btn-secondary btn-sm" data-copy-faith="${idx}">${WIRD.UI.icon('copy')} <span>نسخ</span></button>
              </div>
            </article>
          `).join('')}
        </div>
      ` : ''}
    `;

    root.querySelectorAll('[data-copy-faith]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const msg = faithMessages[Number(btn.getAttribute('data-copy-faith'))];
        if (msg) WIRD.UI.copyText(`${msg.text}\n${msg.note}\n(${msg.source})`);
      });
    });
  }

  /* ==================== 7. التقويم الهجري (Hijri Calendar) ==================== */
  let calOffsetMonths = 0;

  function getHijriMonthDay(date) {
    try {
      const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
        day: 'numeric',
        month: 'numeric',
        year: 'numeric'
      }).formatToParts(date);
      return {
        day: Number(parts.find((p) => p.type === 'day')?.value || 1),
        month: Number(parts.find((p) => p.type === 'month')?.value || 1),
        year: Number(parts.find((p) => p.type === 'year')?.value || 1448)
      };
    } catch (_) {
      return { day: date.getDate(), month: date.getMonth() + 1, year: 1448 };
    }
  }

  function renderCalendar() {
    const root = document.getElementById('page-calendar');
    if (!root) return;

    const now = new Date();
    const targetMonthDate = new Date(now.getFullYear(), now.getMonth() + calOffsetMonths, 1);
    const y = targetMonthDate.getFullYear();
    const m = targetMonthDate.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const startOffset = targetMonthDate.getDay();
    const todayKey = WIRD.Dates.getLocalDateKey(now);

    const MONTH_NAMES = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    const weekdays = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

    let cells = weekdays.map((w) => `<div class="calendar-weekday">${w}</div>`).join('');
    for (let i = 0; i < startOffset; i++) cells += '<div class="calendar-cell is-empty"></div>';

    const whiteDaysThisMonth = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(y, m, d);
      const key = WIRD.Dates.getLocalDateKey(dt);
      const hInfo = getHijriMonthDay(dt);
      const isWhiteDay = hInfo.day === 13 || hInfo.day === 14 || hInfo.day === 15;
      if (isWhiteDay) whiteDaysThisMonth.push({ greg: `${d} ${MONTH_NAMES[m]}`, hDay: hInfo.day });
      cells += `
        <div class="calendar-cell ${key === todayKey ? 'is-today' : ''} ${isWhiteDay ? 'has-reading' : ''}" title="${WIRD.Arabic.escapeHtml(WIRD.Dates.formatHijriDate(dt))}">
          <span>${d}</span>
          <span class="calendar-cell-pages">${hInfo.day} هـ</span>
        </div>
      `;
    }

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('moon')} <span>التقويم الهجري والميلادي</span></h1>
          <p class="section-subtitle">${WIRD.Arabic.escapeHtml(WIRD.Dates.formatHijriDate(now))} • ${WIRD.Arabic.escapeHtml(WIRD.Dates.formatGregorianDate(now))}</p>
        </div>
      </section>

      <section class="card" style="margin-bottom:16px;">
        <div class="calendar-header-row">
          <button type="button" class="btn btn-secondary btn-sm" id="hcal-prev">الشهر السابق</button>
          <strong>${MONTH_NAMES[m]} ${y} م</strong>
          <button type="button" class="btn btn-secondary btn-sm" id="hcal-next">الشهر التالي</button>
        </div>
        <div class="calendar-grid">${cells}</div>
        <p style="margin:12px 0 0;font-size:0.8rem;color:var(--text-muted);">
          الأيام المظللة بالزهري التوتي توافق الأيام البيض (13 و14 و15 هجري) التي يُسنّ صيامها.
        </p>
      </section>

      <div class="home-grid-two">
        <section class="card">
          <h2 style="margin:0 0 10px;font-size:1rem;">محول التاريخ (ميلادي ← هجري)</h2>
          <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;">
            <input type="date" id="hcal-conv-input" class="input-field" aria-label="التاريخ الميلادي للتحويل" value="${todayKey}" />
          </div>
          <div class="card-soft" id="hcal-conv-result" style="font-weight:700;font-size:0.95rem;">
            ${WIRD.Arabic.escapeHtml(WIRD.Dates.formatHijriDate(now))}
          </div>
        </section>

        <section class="card">
          <h2 style="margin:0 0 10px;font-size:1rem;">المناسبات الفاضلة والأيام البيض</h2>
          <div style="display:flex;flex-direction:column;gap:6px;font-size:0.86rem;">
            ${whiteDaysThisMonth.map((wd) => `<div class="session-row"><span>الأبيض ${wd.hDay} هجري</span><strong>${wd.greg}</strong></div>`).join('')}
          </div>
        </section>
      </div>
    `;

    root.querySelector('#hcal-prev')?.addEventListener('click', () => { calOffsetMonths--; renderCalendar(); });
    root.querySelector('#hcal-next')?.addEventListener('click', () => { calOffsetMonths++; renderCalendar(); });
    root.querySelector('#hcal-conv-input')?.addEventListener('change', (e) => {
      const val = e.target.value;
      const out = document.getElementById('hcal-conv-result');
      if (val && out) {
        const dt = new Date(val + 'T12:00:00');
        out.textContent = `${WIRD.Dates.formatHijriDate(dt)} — (${WIRD.Dates.formatGregorianDate(dt)})`;
      }
    });
  }

  /* ==================== 8. الصيام (Fasting) ==================== */
  function renderFasting() {
    const root = document.getElementById('page-fasting');
    if (!root) return;
    const tState = WIRD.PrayerStore.getTrackerState();
    const todayKey = WIRD.Dates.getLocalDateKey();
    const isTodayFasted = (tState.fastingDates || []).includes(todayKey);

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('moon')} <span>الصيام وسنن النوافل</span></h1>
          <p class="section-subtitle">إجمالي أيام الصيام المسجلة: ${WIRD.Arabic.formatNumber((tState.fastingDates || []).length)} يوماً</p>
        </div>
        <button type="button" class="btn ${isTodayFasted ? 'btn-secondary' : 'btn-primary'} btn-sm" id="fasting-toggle-today">
          ${isTodayFasted ? 'صيام اليوم مسجل ✓ (إلغاء)' : 'تسجيل صيام اليوم'}
        </button>
      </section>

      <section class="card" style="margin-bottom:16px;">
        <h2 style="margin:0 0 10px;font-size:1rem;">أذكار الصائم الثابتة</h2>
        <div class="dhikr-virtue-box">
          <div class="dhikr-virtue-title">عند الإفطار:</div>
          <div>«ذَهَبَ الظَّمَأُ، وَابْتَلَّتِ الْعُرُوقُ، وَثَبَتَ الْأَجْرُ إِنْ شَاءَ اللَّهُ» (رواه أبو داود وحسنه الألباني).</div>
        </div>
      </section>

      <div class="adhkar-list">
        ${(WIRD.FASTING_DAYS_GUIDE || []).map((f) => `
          <article class="card">
            <h3 style="margin:0 0 6px;font-size:1rem;color:var(--color-berry-dark);">${WIRD.Arabic.escapeHtml(f.title)}</h3>
            <p style="margin:0 0 6px;font-size:0.92rem;line-height:1.8;">${WIRD.Arabic.escapeHtml(f.desc)}</p>
            <div style="font-size:0.78rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(f.source)}</div>
          </article>
        `).join('')}
      </div>
    `;

    root.querySelector('#fasting-toggle-today')?.addEventListener('click', () => {
      const added = WIRD.PrayerStore.toggleFastingDate(todayKey);
      WIRD.Notify.toast(added ? 'تقبّل الله صيامك! تم تسجيل صيام اليوم' : 'تم إلغاء تسجيل صيام اليوم', added ? 'success' : 'default');
      renderFasting();
    });
  }

  /* ==================== 9. الزكاة (Zakat Calculator) ==================== */
  function renderZakat() {
    const root = document.getElementById('page-zakat');
    if (!root) return;
    const tState = WIRD.PrayerStore.getTrackerState();
    const prefs = tState.zakatPrefs || { goldGramPrice: 85, currencyLabel: 'USD' };

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('award')} <span>حاسبة الزكاة</span></h1>
          <p class="section-subtitle">حساب زكاة المال والذهب والفضة وعروض التجارة بنسبة 2.5% عند بلوغ النصاب وحولان الحول</p>
        </div>
      </section>

      <section class="card" style="margin-bottom:16px;">
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">
          <div class="input-group">
            <label class="input-label" for="zk-currency">العملة</label>
            <input type="text" id="zk-currency" class="input-field" value="${WIRD.Arabic.escapeHtml(prefs.currencyLabel || 'USD')}" />
          </div>
          <div class="input-group">
            <label class="input-label" for="zk-gold-price">سعر غرام الذهب عيار 24</label>
            <input type="number" step="0.01" min="0" id="zk-gold-price" class="input-field" value="${Number(prefs.goldGramPrice || 85)}" />
          </div>
          <div class="input-group">
            <label class="input-label" for="zk-cash">النقد والمدخرات البنكية</label>
            <input type="number" step="0.01" min="0" id="zk-cash" class="input-field" value="0" />
          </div>
          <div class="input-group">
            <label class="input-label" for="zk-gold-grams">وزن الذهب المدخر (غرام عيار 24)</label>
            <input type="number" step="0.1" min="0" id="zk-gold-grams" class="input-field" value="0" />
          </div>
          <div class="input-group">
            <label class="input-label" for="zk-trade">قيمة عروض التجارة والأسهم</label>
            <input type="number" step="0.01" min="0" id="zk-trade" class="input-field" value="0" />
          </div>
          <div class="input-group">
            <label class="input-label" for="zk-debts">الديون المستحقة عليك (تُخصم)</label>
            <input type="number" step="0.01" min="0" id="zk-debts" class="input-field" value="0" />
          </div>
        </div>
        <div style="margin-top:14px;">
          <button type="button" class="btn btn-primary" id="zk-calc-btn">احسب الزكاة</button>
        </div>
      </section>

      <section class="card" id="zk-result-card">
        <p style="margin:0;color:var(--text-secondary);font-size:0.9rem;">أدخل قيم مدخراتك وسعر غرام الذهب الحالي لحساب النصاب (ما يعادل 85 غراماً من الذهب الخالص) ومقدار الزكاة الواجبة (2.5%).</p>
      </section>
    `;

    const calculate = () => {
      const curr = (document.getElementById('zk-currency')?.value || 'USD').trim();
      const goldPrice = Math.max(0, Number(document.getElementById('zk-gold-price')?.value || 0));
      const cash = Math.max(0, Number(document.getElementById('zk-cash')?.value || 0));
      const goldGrams = Math.max(0, Number(document.getElementById('zk-gold-grams')?.value || 0));
      const trade = Math.max(0, Number(document.getElementById('zk-trade')?.value || 0));
      const debts = Math.max(0, Number(document.getElementById('zk-debts')?.value || 0));

      WIRD.PrayerStore.updateTrackerState((s) => {
        s.zakatPrefs = { goldGramPrice: goldPrice, currencyLabel: curr };
      });

      const nisab = 85 * goldPrice;
      const totalAssets = cash + (goldGrams * goldPrice) + trade;
      const netZakatable = Math.max(0, totalAssets - debts);
      const isDue = netZakatable >= nisab && nisab > 0;
      const zakatAmount = isDue ? netZakatable * 0.025 : 0;

      const out = document.getElementById('zk-result-card');
      if (out) {
        out.innerHTML = `
          <div style="display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;justify-content:space-between;"><span>النصاب الشرعي (85 غرام ذهب):</span><strong>${nisab.toFixed(2)} ${WIRD.Arabic.escapeHtml(curr)}</strong></div>
            <div style="display:flex;justify-content:space-between;"><span>صافي الوعاء الزكوي:</span><strong>${netZakatable.toFixed(2)} ${WIRD.Arabic.escapeHtml(curr)}</strong></div>
            <hr style="border:none;border-top:1px solid var(--border-subtle);width:100%;">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-weight:700;">مقدار الزكاة الواجبة (2.5%):</span>
              <span class="pill ${isDue ? 'pill-success' : ''}" style="font-size:1.05rem;">
                ${isDue ? `${zakatAmount.toFixed(2)} ${WIRD.Arabic.escapeHtml(curr)}` : 'لم يبلغ النصاب بعد'}
              </span>
            </div>
          </div>
        `;
      }
    };

    root.querySelector('#zk-calc-btn')?.addEventListener('click', calculate);
  }

  /* ==================== 10. الصدقة والأعمال الخيرية (Charity) ==================== */
  function renderCharity() {
    const root = document.getElementById('page-charity');
    if (!root) return;
    const todayKey = WIRD.Dates.getLocalDateKey();
    const tState = WIRD.PrayerStore.getTrackerState();
    const doneToday = tState.charityLog?.[todayKey] || [];

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('heartFilled')} <span>الصدقة والأعمال الخيرية</span></h1>
          <p class="section-subtitle">«كُلُّ سُلَامَى مِنَ النَّاسِ عَلَيْهِ صَدَقَةٌ كُلَّ يَوْمٍ تَطْلُعُ فِيهِ الشَّمْسُ» (متفق عليه)</p>
        </div>
        <span class="pill pill-berry">${doneToday.length} / ${(WIRD.CHARITY_DEEDS || []).length} اليوم</span>
      </section>

      <div class="adhkar-list">
        ${(WIRD.CHARITY_DEEDS || []).map((ch) => {
          const done = doneToday.includes(ch.id);
          return `
            <article class="card" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
              <div>
                <h3 style="margin:0 0 4px;font-size:1rem;">${WIRD.Arabic.escapeHtml(ch.title)}</h3>
                <p style="margin:0;font-size:0.82rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(ch.subtitle)}</p>
              </div>
              <button type="button" class="btn btn-sm ${done ? 'btn-primary' : 'btn-secondary'}" data-toggle-charity="${ch.id}">
                ${done ? 'أُنجز اليوم ✓' : 'تسجيل الإنجاز'}
              </button>
            </article>
          `;
        }).join('')}
      </div>
    `;

    root.querySelectorAll('[data-toggle-charity]').forEach((b) => b.addEventListener('click', () => {
      const added = WIRD.PrayerStore.toggleCharityDeed(b.getAttribute('data-toggle-charity'), todayKey);
      if (added) WIRD.Notify.toast('بارك الله في عملك وتقبّل منك', 'success', 1800);
      renderCharity();
    }));
  }

  WIRD.Pages.Duas = { render: renderDuas };
  WIRD.Pages.Qibla = { render: renderQibla };
  WIRD.Pages.Tracker = { render: renderTracker };
  WIRD.Pages.Names = { render: renderNames };
  WIRD.Pages.Seerah = { render: renderSeerah };
  WIRD.Pages.Library = { render: renderLibrary };
  WIRD.Pages.Calendar = { render: renderCalendar };
  WIRD.Pages.Fasting = { render: renderFasting };
  WIRD.Pages.Zakat = { render: renderZakat };
  WIRD.Pages.Charity = { render: renderCharity };
})(window);
