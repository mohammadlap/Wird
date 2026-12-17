/* ==========================================================================
   WIRD | وِرد — Prayer Times, Syrian Cities, Adhan Studio & Notifications Page
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let liveTimer = null;
  let audioUnsub = null;
  let cachedStatusMap = {};

  async function refreshOfflineCacheStatus() {
    for (const m of WIRD.ADHAN_MUEZZINS || []) {
      cachedStatusMap[m.id] = await WIRD.AdhanPlayer.isCachedOffline(m.id);
    }
    if (WIRD.Router.getCurrentRoute() === 'prayer') {
      const badgeEl = document.getElementById('adhan-offline-status-pill');
      const pState = WIRD.PrayerStore.getPrayerState();
      const activeId = pState.adhan?.muezzinId || 'alafasy_a9';
      if (badgeEl) {
        const isCached = cachedStatusMap[activeId];
        badgeEl.textContent = isCached ? 'متاح دون إنترنت ✓' : 'يتطلب تنزيل للاستماع دون إنترنت';
        badgeEl.className = `pill ${isCached ? 'pill-success' : ''}`;
      }
      const dlBtn = document.getElementById('adhan-download-btn');
      if (dlBtn) {
        const m = WIRD.AdhanPlayer.getMuezzin(activeId);
        if (m?.isBuiltIn) {
          dlBtn.style.display = 'none';
        } else {
          dlBtn.style.display = 'inline-flex';
          dlBtn.textContent = cachedStatusMap[activeId] ? 'إعادة تنزيل الأذان' : 'تنزيل للاستماع دون إنترنت';
        }
      }
    }
  }

  function openCitySelectorModal() {
    const pState = WIRD.PrayerStore.getPrayerState();
    let tempCountry = pState.countryCode || 'SY';

    const buildBody = (cntCode) => {
      const country = WIRD.CitiesData.findCountry(cntCode);
      return `
        <div class="input-group">
          <label class="input-label" for="city-modal-country">الدولة</label>
          <select id="city-modal-country" class="select-field">
            ${(WIRD.COUNTRIES || []).map((c) => `
              <option value="${c.code}" ${c.code === cntCode ? 'selected' : ''}>${WIRD.Arabic.escapeHtml(c.name)}</option>
            `).join('')}
          </select>
        </div>
        <div class="input-group">
          <label class="input-label">اختر المدينة</label>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px;max-height:260px;overflow-y:auto;padding:2px;">
            ${country.cities.map((ct) => `
              <button type="button" class="btn ${ct.id === pState.cityId && country.code === pState.countryCode ? 'btn-primary' : 'btn-secondary'} btn-sm" data-pick-city="${country.code}:${ct.id}">
                ${WIRD.Arabic.escapeHtml(ct.name)}
              </button>
            `).join('')}
          </div>
        </div>
      `;
    };

    WIRD.UI.openModal({
      title: 'اختيار الدولة والمدينة',
      bodyHtml: buildBody(tempCountry),
      actionsHtml: `<button type="button" class="btn btn-secondary" id="city-modal-close">إغلاق</button>`,
      onMount: () => {
        const bindCityPickers = () => {
          document.getElementById('city-modal-country')?.addEventListener('change', (e) => {
            tempCountry = e.target.value;
            const body = document.getElementById('modal-body');
            if (body) {
              body.innerHTML = buildBody(tempCountry);
              bindCityPickers();
            }
          });
          document.querySelectorAll('[data-pick-city]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const [cCode, cId] = btn.getAttribute('data-pick-city').split(':');
              const updated = WIRD.PrayerStore.setCity(cCode, cId);
              const { country, city } = WIRD.CitiesData.findCity(updated.countryCode, updated.cityId);
              WIRD.UI.closeModal();
              WIRD.Notify.toast(`تم ضبط المدينة على ${city.name} (${country.name})`, 'success');
              WIRD.Router.renderCurrent();
            });
          });
        };
        bindCityPickers();
        document.getElementById('city-modal-close')?.addEventListener('click', WIRD.UI.closeModal);
      }
    });
  }

  function startCountdownTick() {
    if (liveTimer) clearInterval(liveTimer);
    liveTimer = setInterval(() => {
      if (WIRD.Router.getCurrentRoute() !== 'prayer') {
        clearInterval(liveTimer);
        liveTimer = null;
        return;
      }
      const pState = WIRD.PrayerStore.getPrayerState();
      const info = WIRD.PrayerCalc.getNextPrayerInfo(pState, new Date());
      const cdEl = document.getElementById('prayer-live-countdown');
      if (cdEl) {
        cdEl.textContent = WIRD.PrayerCalc.formatCountdown(info.nextPrayer.remainingSeconds);
      }
      // If date rolled over at midnight or prayer changed, re-render full table
      const curNameEl = document.getElementById('prayer-hero-name');
      if (curNameEl && curNameEl.dataset.prayerKey !== info.nextPrayer.key) {
        render();
      }
    }, 1000);
  }

  function render() {
    const root = document.getElementById('page-prayer');
    if (!root) return;

    const pState = WIRD.PrayerStore.getPrayerState();
    const now = new Date();
    const info = WIRD.PrayerCalc.getNextPrayerInfo(pState, now);
    const { country, city, todayCalc, nextPrayer, afterPrayer } = info;
    const notif = pState.notifications;
    const notifDiag = WIRD.Reminders.getNotificationDiagnostic();
    const adhanCfg = pState.adhan;
    const audioPlayback = WIRD.AdhanPlayer.getState();

    // Upcoming 7 days schedule
    const upcomingDays = [];
    for (let i = 0; i < 7; i++) {
      const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      const dayCalc = WIRD.PrayerCalc.calculateDayTimes({
        date: dt,
        lat: city.lat,
        lng: city.lng,
        timeZone: country.timezone,
        fallbackOffset: country.defaultOffsetHours,
        methodId: pState.methodId,
        asrMethodId: pState.asrMethodId
      });
      upcomingDays.push({
        label: i === 0 ? 'اليوم' : i === 1 ? 'غداً' : WIRD.Dates.formatArabicShortDate(dayCalc.dateKey),
        hijri: WIRD.Dates.formatHijriDate(dt),
        times: dayCalc.formatted12
      });
    }

    const activeMuezzin = WIRD.AdhanPlayer.getMuezzin(adhanCfg.muezzinId);
    const volPct = Math.round((Number(adhanCfg.volume ?? 0.85)) * 100);

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('sun')} <span>مواقيت الصلاة والأذان</span></h1>
          <p class="section-subtitle">${WIRD.Arabic.escapeHtml(country.name)} — ${WIRD.Arabic.escapeHtml(city.name)} (${city.lat.toFixed(2)}°N, ${city.lng.toFixed(2)}°E)</p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="prayer-change-city-btn">تغيير المدينة</button>
      </section>

      <!-- Next Prayer Hero Banner -->
      <section class="hero-banner prayer-hero-card" style="min-height:185px;">
        <img class="hero-banner-img" src="./assets/images/banner-evening.svg" alt="" />
        <div class="hero-banner-overlay"></div>
        <div class="hero-banner-content">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span class="hero-banner-badge">الصلاة القادمة • ${WIRD.Arabic.escapeHtml(city.name)}</span>
            <span class="hero-banner-badge">${WIRD.Arabic.escapeHtml(WIRD.Dates.formatHijriDate(now))}</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;margin-top:6px;">
            <div>
              <h2 class="hero-banner-title" id="prayer-hero-name" data-prayer-key="${nextPrayer.key}" style="font-size:1.75rem;">
                ${WIRD.Arabic.escapeHtml(nextPrayer.fullName)}
              </h2>
              <p class="hero-banner-sub" style="font-size:0.94rem;">
                الموعد: <strong>${WIRD.Arabic.escapeHtml(nextPrayer.time12)}</strong> ${nextPrayer.isTomorrow ? '(غداً)' : ''} • تليها ${WIRD.Arabic.escapeHtml(afterPrayer.name)} ${WIRD.Arabic.escapeHtml(afterPrayer.time12)}
              </p>
            </div>
            <div class="prayer-countdown-pill">
              <span style="font-size:0.78rem;opacity:0.86;">الوقت المتبقي</span>
              <strong id="prayer-live-countdown" style="font-size:1.35rem;font-variant-numeric:tabular-nums;direction:ltr;">
                ${WIRD.PrayerCalc.formatCountdown(nextPrayer.remainingSeconds)}
              </strong>
            </div>
          </div>
        </div>
      </section>

      <!-- Today's Prayers Cards with Individual Notify & Adhan Switches -->
      <section class="card" style="margin-bottom:16px;">
        <div class="section-header" style="margin-bottom:12px;">
          <div>
            <h2 class="section-title" style="font-size:1.02rem;">مواقيت اليوم — ${WIRD.Arabic.escapeHtml(city.name)}</h2>
            <p class="section-subtitle">${WIRD.Arabic.escapeHtml(todayCalc.method.name)} • ${WIRD.Arabic.escapeHtml(todayCalc.asrMethod.name)}</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="prayer-goto-qibla">اتجاه القبلة</button>
        </div>

        <div class="prayer-rows-list">
          ${WIRD.PRAYER_META.map((pm) => {
            const isNext = pm.key === nextPrayer.key;
            const timeStr = todayCalc.formatted12[pm.key];
            const pConf = notif.prayers?.[pm.key] || { notify: false, adhan: false };
            return `
              <div class="prayer-row-item ${isNext ? 'is-next' : ''}">
                <div style="display:flex;align-items:center;gap:10px;">
                  <span class="kpi-icon" style="width:34px;height:34px;">${WIRD.UI.icon(pm.icon)}</span>
                  <div>
                    <div style="font-weight:700;font-size:0.96rem;">
                      ${WIRD.Arabic.escapeHtml(pm.fullName)}
                      ${isNext ? '<span class="pill pill-berry" style="font-size:0.7rem;padding:2px 8px;margin-right:6px;">القادمة</span>' : ''}
                    </div>
                    <div style="font-size:0.86rem;font-weight:700;color:var(--color-berry);">${WIRD.Arabic.escapeHtml(timeStr)}</div>
                  </div>
                </div>
                ${pm.isReferenceOnly ? `
                  <span class="pill" style="font-size:0.74rem;">وقت الشروق</span>
                ` : `
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-sm ${pConf.notify ? 'btn-primary' : 'btn-secondary'}" data-toggle-p-notify="${pm.key}" title="تفعيل/تعطيل إشعار الصلاة">
                      <span>${pConf.notify ? '🔔 تنبيه' : '🔕 صامت'}</span>
                    </button>
                    <button type="button" class="btn btn-sm ${pConf.adhan ? 'btn-plum' : 'btn-secondary'}" data-toggle-p-adhan="${pm.key}" title="تفعيل/تعطيل الأذان لهذه الصلاة">
                      <span>${pConf.adhan ? '🔊 أذان' : '🔇 بلا أذان'}</span>
                    </button>
                  </div>
                `}
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Adhan Audio Studio & Offline Download -->
      <section class="card" style="margin-bottom:16px;">
        <div class="section-header" style="margin-bottom:10px;">
          <div>
            <h2 class="section-title" style="font-size:1.02rem;">الأذان الكامل واختيار المؤذن</h2>
            <p class="section-subtitle">${WIRD.Arabic.escapeHtml(activeMuezzin?.desc || '')}</p>
          </div>
          <span class="pill" id="adhan-offline-status-pill">جاري التحقق...</span>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:14px;">
          <div class="input-group">
            <label class="input-label" for="prayer-muezzin-select">المؤذن المفضل</label>
            <select id="prayer-muezzin-select" class="select-field">
              ${(WIRD.ADHAN_MUEZZINS || []).map((m) => `
                <option value="${m.id}" ${m.id === adhanCfg.muezzinId ? 'selected' : ''}>${WIRD.Arabic.escapeHtml(m.name)}</option>
              `).join('')}
            </select>
          </div>
          <div class="input-group">
            <label class="input-label" for="prayer-volume-range">مستوى الصوت (${volPct}%)</label>
            <input type="range" id="prayer-volume-range" min="0" max="100" value="${volPct}" style="accent-color:var(--color-berry);margin-top:8px;" />
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
          <button type="button" class="btn btn-primary btn-sm" id="adhan-test-play-btn">
            ${audioPlayback.playing ? '⏹ إيقاف الأذان' : '▶ تجربة الأذان كاملاً'}
          </button>
          <button type="button" class="btn btn-secondary btn-sm" id="adhan-download-btn">تنزيل للاستماع دون إنترنت</button>
          <button type="button" class="btn btn-secondary btn-sm" id="prayer-test-notif-btn">معاينة الإشعار والصوت</button>
        </div>
      </section>

      <!-- Notification & Calculation Settings -->
      <section class="card" style="margin-bottom:16px;">
        <h2 class="section-title" style="font-size:1.02rem;margin-bottom:12px;">إعدادات التنبيهات وطريقة الحساب</h2>
        <div class="settings-list">
          <div class="setting-row">
            <div class="setting-info">
              <h4>تفعيل جميع إشعارات الصلاة</h4>
              <p>تعطيل هذا الخيار يوقف جميع تنبيهات الصلوات المسبقة وعند دخول الوقت</p>
            </div>
            <label class="switch">
              <input type="checkbox" id="p-master-notif" ${notif.masterEnabled ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </label>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <h4>الاهتزاز عند التنبيه</h4>
              <p>اهتزاز خفيف عند دعم الجهاز والمتصفح</p>
            </div>
            <label class="switch">
              <input type="checkbox" id="p-vib-notif" ${notif.vibration ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </label>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <h4>إشعار مثبت بالصلاة القادمة</h4>
              <p>يبقى في شريط إشعارات الهاتف يعرض الصلاة القادمة والوقت المتبقي لها</p>
            </div>
            <label class="switch" aria-label="تفعيل الإشعار المثبت">
              <input type="checkbox" id="p-pinned-notif" ${notif.pinnedEnabled !== false ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </label>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <h4>تذكيرات الصلاة على النبي ﷺ وذكر الله</h4>
              <p>إشعارات دورية كل ${notif.salawat?.intervalMinutes || 60} دقيقة نهاراً، وتُضبط فترتها من الإعدادات</p>
            </div>
            <label class="switch" aria-label="تفعيل تذكيرات الذكر">
              <input type="checkbox" id="p-salawat-notif" ${notif.salawat?.enabled ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </label>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-top:4px;">
            <div class="input-group">
              <label class="input-label" for="p-pre-mins">التنبيه قبل دخول الصلاة</label>
              <select id="p-pre-mins" class="select-field">
                <option value="0" ${Number(notif.preMinutes) === 0 ? 'selected' : ''}>إيقاف التنبيه المسبق</option>
                <option value="5" ${Number(notif.preMinutes) === 5 ? 'selected' : ''}>قبل الصلاة بـ 5 دقائق</option>
                <option value="10" ${Number(notif.preMinutes) === 10 ? 'selected' : ''}>قبل الصلاة بـ 10 دقائق</option>
                <option value="15" ${Number(notif.preMinutes) === 15 ? 'selected' : ''}>قبل الصلاة بـ 15 دقيقة</option>
              </select>
            </div>

            <div class="input-group">
              <label class="input-label" for="p-sound-mode">نوع التنبيه الصوتي</label>
              <select id="p-sound-mode" class="select-field">
                <option value="adhan" ${notif.soundMode === 'adhan' ? 'selected' : ''}>تشغيل الأذان الكامل</option>
                <option value="chime" ${notif.soundMode === 'chime' ? 'selected' : ''}>تنبيه صوتي عادي هادئ</option>
                <option value="silent" ${notif.soundMode === 'silent' ? 'selected' : ''}>إشعار صامت (بلا صوت)</option>
              </select>
            </div>

            <div class="input-group">
              <label class="input-label" for="p-calc-method">طريقة حساب المواقيت</label>
              <select id="p-calc-method" class="select-field">
                ${(WIRD.CALC_METHODS || []).map((m) => `
                  <option value="${m.id}" ${m.id === pState.methodId ? 'selected' : ''}>${WIRD.Arabic.escapeHtml(m.name)}</option>
                `).join('')}
              </select>
            </div>

            <div class="input-group">
              <label class="input-label" for="p-asr-method">مذهب حساب صلاة العصر</label>
              <select id="p-asr-method" class="select-field">
                ${(WIRD.ASR_METHODS || []).map((a) => `
                  <option value="${a.id}" ${a.id === pState.asrMethodId ? 'selected' : ''}>${WIRD.Arabic.escapeHtml(a.name)}</option>
                `).join('')}
              </select>
            </div>
          </div>
        </div>

        <div class="card-soft" style="margin-top:14px;font-size:0.82rem;line-height:1.8;">
          <strong>توضيح تقني مهم حول الإشعارات والأذان في الخلفية:</strong>
          <ul style="margin:4px 0 0;padding-right:18px;color:var(--text-secondary);">
            <li>تُحسب المواقيت محلياً وفق المعادلات الفلكية لإحداثيات المدينة المختارة والمنطقة الزمنية (<code>${WIRD.Arabic.escapeHtml(country.timezone)}</code>) دون أي اتصال بالإنترنت.</li>
            ${WIRD.Native?.isNative?.()
              ? `<li>يعمل التطبيق بصفته تطبيق أندرويد رسمياً؛ وتُجدوَل مواقيت أسبوعين مقدماً بمنبّهات دقيقة لتصلك حتى عند إغلاق التطبيق أو قفل الشاشة، وتتجدد عند فتح التطبيق وإعادة تشغيل الهاتف.</li>
                 <li>عند دخول الوقت يُشغَّل الأذان الكامل بصوت المؤذن المختار حتى والتطبيق مغلق، مع زر إيقاف في الإشعار. ويبقى الإشعار المثبت يعرض الصلاة القادمة والعدّاد المتبقي.</li>
                 <li>إن تأخر الأذان على هاتفك فغالباً السبب إذن «المنبهات والتذكيرات» أو تحسين البطارية؛ تجد أزرار إصلاحهما في الإعدادات ← الإشعارات والأذان.</li>`
              : `<li>أثناء فتح التطبيق أو إبقاء نافذة PWA نشطة، تُرسل تنبيهات الدخول والتنبيه المسبق وتُشغّل التلاوة/الأذان تلقائياً.</li>
                 <li>عند إغلاق التطبيق نهائياً، لا تسمح متصفحات الويب (Android/iOS/Desktop) لملفات JavaScript بتشغيل الأذان الصوتي الكامل تلقائياً في الخلفية لأسباب تتعلق بسياسات النظام، بينما يظل <code>Service Worker</code> جاهزاً لاستقبال إشعارات <strong>Web Push</strong> عند ربط خادم إشعارات مخصص مستقبلاً أو عبر تطبيق Android أصلي.</li>`}
          </ul>
          <div style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span class="pill ${notifDiag.pillClass}">${WIRD.Arabic.escapeHtml(notifDiag.label)}</span>
            <button type="button" class="btn btn-secondary btn-sm" id="p-req-os-notif">${WIRD.Native?.isNative?.() ? 'تفعيل أذونات إشعارات الهاتف' : 'تفعيل إذن إشعارات المتصفح والنظام'}</button>
          </div>
          <div style="margin-top:6px;font-size:0.78rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(notifDiag.hint)}</div>
        </div>
      </section>

      <!-- Upcoming 7 Days Timetable -->
      <section class="card">
        <h2 class="section-title" style="font-size:1.02rem;margin-bottom:12px;">جدول الأيام السبعة القادمة — ${WIRD.Arabic.escapeHtml(city.name)}</h2>
        <div style="overflow-x:auto;">
          <table class="prayer-schedule-table">
            <thead>
              <tr>
                <th>اليوم</th>
                <th>الفجر</th>
                <th>الشروق</th>
                <th>الظهر</th>
                <th>العصر</th>
                <th>المغرب</th>
                <th>العشاء</th>
              </tr>
            </thead>
            <tbody>
              ${upcomingDays.map((row) => `
                <tr>
                  <td>
                    <strong>${WIRD.Arabic.escapeHtml(row.label)}</strong>
                    <div style="font-size:0.72rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(row.hijri)}</div>
                  </td>
                  <td>${WIRD.Arabic.escapeHtml(row.times.fajr)}</td>
                  <td>${WIRD.Arabic.escapeHtml(row.times.sunrise)}</td>
                  <td>${WIRD.Arabic.escapeHtml(row.times.dhuhr)}</td>
                  <td>${WIRD.Arabic.escapeHtml(row.times.asr)}</td>
                  <td>${WIRD.Arabic.escapeHtml(row.times.maghrib)}</td>
                  <td>${WIRD.Arabic.escapeHtml(row.times.isha)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;

    bindEvents(root);
    startCountdownTick();
    refreshOfflineCacheStatus();
  }

  function bindEvents(root) {
    root.querySelector('#prayer-change-city-btn')?.addEventListener('click', openCitySelectorModal);
    root.querySelector('#prayer-goto-qibla')?.addEventListener('click', () => WIRD.Router.navigate('qibla'));

    root.querySelectorAll('[data-toggle-p-notify]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-toggle-p-notify');
        WIRD.PrayerStore.updatePrayerState((s) => {
          s.notifications.prayers[key].notify = !s.notifications.prayers[key].notify;
        });
        render();
      });
    });

    root.querySelectorAll('[data-toggle-p-adhan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-toggle-p-adhan');
        WIRD.PrayerStore.updatePrayerState((s) => {
          s.notifications.prayers[key].adhan = !s.notifications.prayers[key].adhan;
        });
        render();
      });
    });

    root.querySelector('#prayer-muezzin-select')?.addEventListener('change', (e) => {
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.adhan.muezzinId = e.target.value;
      });
      WIRD.AdhanPlayer.stop();
      render();
    });

    root.querySelector('#prayer-volume-range')?.addEventListener('input', (e) => {
      const pct = Number(e.target.value || 85);
      WIRD.AdhanPlayer.setVolume(pct / 100);
      const lbl = root.querySelector('label[for="prayer-volume-range"]');
      if (lbl) lbl.textContent = `مستوى الصوت (${pct}%)`;
    });

    root.querySelector('#adhan-test-play-btn')?.addEventListener('click', async () => {
      const st = WIRD.AdhanPlayer.getState();
      if (st.playing || st.loading) {
        WIRD.AdhanPlayer.stop();
        render();
      } else {
        await WIRD.AdhanPlayer.playAdhan(null, 'تجربة الأذان');
        render();
      }
    });

    root.querySelector('#adhan-download-btn')?.addEventListener('click', async () => {
      const pState = WIRD.PrayerStore.getPrayerState();
      await WIRD.AdhanPlayer.downloadForOffline(pState.adhan.muezzinId);
      refreshOfflineCacheStatus();
    });

    root.querySelector('#prayer-test-notif-btn')?.addEventListener('click', async () => {
      const perm = await WIRD.Reminders.requestNotificationPermission();
      WIRD.AdhanPlayer.testAlertPreview();
      if (perm !== 'granted') {
        WIRD.Reminders.notifyPermissionStatus(perm);
      }
      render();
    });

    root.querySelector('#p-master-notif')?.addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      let perm = 'granted';
      if (enabled) perm = await WIRD.Reminders.requestNotificationPermission();
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.notifications.masterEnabled = enabled;
      });
      if (!enabled) {
        WIRD.Notify.toast('تم تعطيل جميع إشعارات الصلاة');
      } else {
        WIRD.Reminders.notifyPermissionStatus(perm, 'تم تفعيل التنبيهات داخل التطبيق', 'تم تفعيل إشعارات الصلاة والنظام بنجاح');
      }
      render();
    });

    root.querySelector('#p-pinned-notif')?.addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      WIRD.PrayerStore.updatePrayerState((s) => { s.notifications.pinnedEnabled = enabled; });
      if (enabled) await WIRD.Reminders.requestNotificationPermission();
      WIRD.Native?.scheduleSync?.();
      render();
    });

    root.querySelector('#p-salawat-notif')?.addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      WIRD.PrayerStore.updatePrayerState((s) => { s.notifications.salawat.enabled = enabled; });
      if (enabled) await WIRD.Reminders.requestNotificationPermission();
      WIRD.Native?.scheduleSync?.();
      render();
    });

    root.querySelector('#p-vib-notif')?.addEventListener('change', (e) => {
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.notifications.vibration = e.target.checked;
      });
      if (e.target.checked) WIRD.Notify.vibrate(25);
    });

    root.querySelector('#p-pre-mins')?.addEventListener('change', (e) => {
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.notifications.preMinutes = Number(e.target.value);
      });
      WIRD.Notify.toast('تم حفظ مدة التنبيه المسبق', 'success');
    });

    root.querySelector('#p-sound-mode')?.addEventListener('change', (e) => {
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.notifications.soundMode = e.target.value;
      });
      WIRD.Notify.toast('تم حفظ نوع التنبيه الصوتي', 'success');
    });

    root.querySelector('#p-calc-method')?.addEventListener('change', (e) => {
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.methodId = e.target.value;
      });
      WIRD.Notify.toast('تم تحديث طريقة حساب المواقيت', 'success');
      render();
    });

    root.querySelector('#p-asr-method')?.addEventListener('change', (e) => {
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.asrMethodId = e.target.value;
      });
      WIRD.Notify.toast('تم تحديث مذهب العصر', 'success');
      render();
    });

    root.querySelector('#p-req-os-notif')?.addEventListener('click', async () => {
      const perm = await WIRD.Reminders.requestNotificationPermission();
      WIRD.Reminders.notifyPermissionStatus(perm, '', 'تم منح إذن إشعارات المتصفح بنجاح');
      render();
    });

    if (!audioUnsub) {
      audioUnsub = WIRD.AdhanPlayer.subscribe(() => {
        if (WIRD.Router.getCurrentRoute() === 'prayer') {
          const btn = document.getElementById('adhan-test-play-btn');
          const st = WIRD.AdhanPlayer.getState();
          if (btn) {
            btn.textContent = st.playing ? '⏹ إيقاف الأذان' : st.loading ? 'جاري التحميل...' : '▶ تجربة الأذان كاملاً';
          }
        }
      });
    }
  }

  WIRD.Pages.Prayer = { render, openCitySelectorModal };
})(window);
