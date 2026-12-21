/* ==========================================================================
   WIRD | وِرد — Settings, Preferences, Reminders & Verified Sources Page
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};
  const APP_VERSION = '1.5.4';

  function notifDiagHtml() {
    const native = WIRD.Native?.isNative?.();
    if (!native) {
      return `<div style="margin-top:10px;padding:10px 12px;border:1px dashed var(--border);border-radius:12px;font-size:0.78rem;color:var(--text-muted);line-height:1.9;">
        تشخيص الإشعارات: هذا التشغيل ليس تطبيق أندرويد (متصفح/PWA)، فإشعارات الأذان والمثبت لا تعمل هنا. افتح تطبيق وِرد المثبت على الهاتف. إصدار التطبيق: ${APP_VERSION}
      </div>`;
    }
    const st = WIRD.Native.getNativeStatus ? WIRD.Native.getNativeStatus() : {};
    const fmt = (ms) => ms > 0 ? new Date(ms).toLocaleString('ar-SY') : 'لا يوجد';
    const yn = (v) => v ? 'نعم ✓' : 'لا ✗';
    return `<div id="notif-diag-box" style="margin-top:10px;padding:10px 12px;border:1px dashed var(--border);border-radius:12px;font-size:0.78rem;color:var(--text-muted);line-height:1.9;">
      <strong style="color:var(--text);">تشخيص الإشعارات</strong> — إصدار التطبيق: ${APP_VERSION}<br>
      إضافة الإشعارات الأصلية: ${yn(st.hasWirdNotify)} • إذن الإشعارات: ${WIRD.Arabic.escapeHtml(st.display || '؟')} • إشعارات الهاتف مفعلة: ${yn(st.notificationsEnabled)}<br>
      المنبهات الدقيقة: ${WIRD.Arabic.escapeHtml(st.exactAlarm || '؟')} • تحسين البطارية يعيق التطبيق: ${yn(st.batteryOptimized)} • صوت الأذان جاهز: ${yn(st.adhanAudioReady)}<br>
      منبهات مجدولة: ${Number(st.scheduledCount || 0)} • المنبه التالي: ${fmt(Number(st.nextAlarmAt || 0))} • آخر مزامنة: ${fmt(Number(st.lastSyncAt || 0))}<br>
      قناة الأذان: ${st.channelImportance === undefined ? '؟' : Number(st.channelImportance) >= 4 ? 'عالية ✓' : 'منخفضة/صامتة ✗'} • عدم الإزعاج: ${st.dndFilter === undefined ? '؟' : Number(st.dndFilter) > 1 ? 'مفعّل وقد يحجب الصوت' : 'غير مفعّل'} • صوت المنبه: ${st.alarmVolume === undefined ? '؟' : `${Number(st.alarmVolume)}/${Number(st.alarmVolumeMax || 0)}${Number(st.alarmVolume) === 0 ? ' (صامت!)' : ''}`} • ملف الأذان: ${WIRD.Arabic.escapeHtml(st.adhanAudioState || '؟')}${st.lastAdhanAt ? `<br>آخر تشغيل أذان: ${fmt(Number(st.lastAdhanAt))} • ${st.lastAdhanOk ? 'نجح ✓' : 'فشل ✗'}${st.lastAdhanSource ? ` (${WIRD.Arabic.escapeHtml(st.lastAdhanSource)})` : ''}${st.lastAdhanError ? ` — ${WIRD.Arabic.escapeHtml(st.lastAdhanError)}` : ''}` : ''}
      ${st.lastSyncError ? `<br><span style="color:#c0392b;">آخر خطأ: ${WIRD.Arabic.escapeHtml(st.lastSyncError)}</span>` : ''}
    </div>`;
  }

  // Actionable guidance when a device setting would block the adhan.
  function adhanGuidanceHtml() {
    if (!WIRD.Native?.isNative?.()) return '';
    const st = WIRD.Native.getNativeStatus ? WIRD.Native.getNativeStatus() : {};
    const issues = [];
    if (st.display !== 'granted' || st.notificationsEnabled === false) {
      issues.push({ text: 'إذن الإشعارات غير مفعّل، فلن يصلك الأذان.', action: 'perm', label: 'تفعيل الإشعارات' });
    }
    if (st.exactAlarm && st.exactAlarm !== 'granted') {
      issues.push({ text: 'إذن المنبهات الدقيقة غير مفعّل؛ قد يتأخر الأذان دقائق على بعض الهواتف.', action: 'exact', label: 'إذن المنبهات الدقيقة' });
    }
    if (st.batteryOptimized) {
      issues.push({ text: 'تحسين البطارية يعيق وِرد؛ بعض الشركات (شاومي/هواوي/أوبو وغيرها) توقف التطبيق بالخلفية. اجعل وِرد «غير مقيد» واسمح له بالعمل بالخلفية والبدء التلقائي إن وجد الخيار.', action: 'battery', label: 'استثناء البطارية' });
    }
    if (st.channelImportance !== undefined && Number(st.channelImportance) < 4) {
      issues.push({ text: 'قناة إشعارات الأذان مضبوطة على أهمية منخفضة أو صامتة من إعدادات الهاتف، فلن يُسمع الأذان.', action: 'channel', label: 'إعدادات قناة الأذان' });
    }
    if (st.channelSoundEnabled === false) {
      issues.push({ text: 'صوت قناة الأذان معطّل من إعدادات الهاتف، فلن يُسمع الأذان حتى لو وصل الإشعار.', action: 'channel', label: 'إعدادات قناة الأذان' });
    }
    if (st.alarmVolume !== undefined && Number(st.alarmVolume) === 0) {
      issues.push({ text: 'مستوى صوت المنبه في الهاتف صفر؛ ارفعه من أزرار الصوت أو إعدادات الصوت.', action: 'app-settings', label: 'إعدادات الهاتف' });
    }
    if (st.dndFilter !== undefined && Number(st.dndFilter) > 1) {
      issues.push({ text: 'وضع عدم الإزعاج مفعّل وقد يحجب صوت الأذان؛ اسمح لوِرد أو لقناة الأذان بتجاوزه من إعدادات عدم الإزعاج.', action: 'channel', label: 'إعدادات قناة الأذان' });
    }
    if (st.adhanAudioState === 'failed') {
      issues.push({ text: 'تعذّر تنزيل ملف أذان المؤذن المختار؛ سيُشغَّل التنبيه المدمج بدلًا منه حتى ينجح التنزيل عند الاتصال بالإنترنت وفتح التطبيق.', action: '', label: '' });
    }
    if (!issues.length) {
      return `<div style="margin-top:10px;padding:10px 12px;border:1px solid rgba(46,160,90,0.35);border-radius:12px;font-size:0.8rem;line-height:1.9;">فحص الأذان: لا موانع ظاهرة على هذا الجهاز ✓ جرّب زر «تجربة الأذان» للتأكد من سماع الصوت فعليًا. إن أوقفت التطبيق قسرًا من إعدادات الهاتف فلن يعمل أي منبه حتى تفتحه من جديد، وهذا قيد من نظام أندرويد.</div>`;
    }
    return `<div style="margin-top:10px;padding:10px 12px;border:1px solid rgba(192,57,43,0.4);border-radius:12px;font-size:0.8rem;line-height:1.9;">
      <strong>فحص الأذان: وجدنا ما قد يمنع وصوله</strong>
      ${issues.map((i) => `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;margin-top:6px;"><span>${WIRD.Arabic.escapeHtml(i.text)}</span>${i.action ? `<button type="button" class="btn btn-secondary btn-sm" data-adhan-guidance="${i.action}">${WIRD.Arabic.escapeHtml(i.label)}</button>` : ''}</div>`).join('')}
    </div>`;
  }

  function render() {
    const root = document.getElementById('page-settings');
    if (!root) return;

    const state = WIRD.Store.getState();
    const isDark = state.theme === 'dark';
    const rem = state.settings.reminders || {};
    const supportsVibrate = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
    const pState = WIRD.PrayerStore ? WIRD.PrayerStore.getPrayerState() : null;
    const pCityObj = pState ? WIRD.CitiesData.findCity(pState.countryCode, pState.cityId) : null;
    const notifDiag = WIRD.Reminders.getNotificationDiagnostic();

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('settings')} <span>الإعدادات</span></h1>
          <p class="section-subtitle">تخصيص المظهر والتنبيهات والأهداف وإدارة بياناتك المحلية</p>
        </div>
      </section>

      <div class="settings-list">
        <!-- Account Shortcut -->
        ${WIRD.Auth?.canEnterApp?.() ? (() => {
          const authSt = WIRD.Auth.getState();
          const prof = authSt.profile || {};
          const isGuest = authSt.status === 'guest';
          const accName = isGuest ? 'بياناتك على هذا الجهاز فقط' : prof.display_name || prof.email || authSt.user?.email || 'حسابي';
          const syncSt = WIRD.CloudSync?.getStatus?.();
          const syncNote = syncSt?.pendingChanges
            ? 'بانتظار المزامنة'
            : syncSt?.lastSyncedAt
              ? 'متزامن سحابياً'
              : 'مزامنة سحابية';
          return `
            <div class="setting-row">
              ${WIRD.Auth.getDisplayAvatarUrl?.() ? `<img class="identity-avatar-img" src="${WIRD.Arabic.escapeHtml(WIRD.Auth.getDisplayAvatarUrl())}" alt="الصورة الشخصية" />` : ''}
              <div class="setting-info">
                <h4>${isGuest ? 'أنت ضيف' : `الحساب الشخصي (${WIRD.Arabic.escapeHtml(WIRD.Auth.getRoleLabel(prof.role))})`}</h4>
                <p>${WIRD.Arabic.escapeHtml(accName)}${isGuest ? ' • سجل الدخول للمزامنة متى شئت' : ` • ${WIRD.Auth.isOffline() ? 'وضع عدم الاتصال' : 'متصل وموثّق'} • ${WIRD.Arabic.escapeHtml(syncNote)}`}</p>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                ${WIRD.Auth.isAdmin?.() ? `<button type="button" class="btn btn-primary btn-sm" id="settings-open-admin-btn">لوحة الإدارة</button>` : ''}
                <button type="button" class="btn btn-secondary btn-sm" id="settings-open-account-btn">${isGuest ? 'تسجيل الدخول' : 'إدارة الحساب'}</button>
              </div>
            </div>
          `;
        })() : ''}

        <!-- Theme Mode -->
        <div class="setting-row">
          <div class="setting-info">
            <h4>الوضع الليلي (Dark Mode)</h4>
            <p>مريح للعين في الإضاءة المنخفضة مع حفظ اختيارك تلقائياً</p>
          </div>
          ${WIRD.ThemeToggle ? WIRD.ThemeToggle.markup(128, 56) : ''}
        </div>

        <!-- Haptic Vibration -->
        <div class="setting-row">
          <div class="setting-info">
            <h4>الاهتزاز عند التسبيح والذكر</h4>
            <p>${supportsVibrate ? 'اهتزاز لطيف عند الضغط (يعمل على الأجهزة الداعمة)' : 'الاهتزاز مفعّل في الإعدادات (يظهر أثره على الهواتف الداعمة)'}</p>
          </div>
          <label class="switch" aria-label="تفعيل الاهتزاز">
            <input type="checkbox" id="setting-vibration" ${state.settings.vibration ? 'checked' : ''} />
            <span class="switch-slider"></span>
          </label>
        </div>

        <!-- Prayer & Adhan Settings Shortcut Card -->
        ${pState && pCityObj ? `
          <section class="card">
            <div class="section-header" style="margin-bottom:10px;">
              <div>
                <h3 style="margin:0;font-size:1rem;">إعدادات الصلاة والأذان</h3>
                <p style="margin:2px 0 0;font-size:0.8rem;color:var(--text-muted);">
                  المدينة: <strong>${WIRD.Arabic.escapeHtml(pCityObj.country.name)} — ${WIRD.Arabic.escapeHtml(pCityObj.city.name)}</strong> • طريقة الحساب: ${WIRD.Arabic.escapeHtml((WIRD.CALC_METHODS.find(m => m.id === pState.methodId) || WIRD.CALC_METHODS[0]).shortName)}
                </p>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="settings-open-prayer-btn">إعدادات الصلاة الكاملة</button>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" id="settings-change-city-btn">تغيير الدولة والمدينة</button>
              <button type="button" class="btn btn-secondary btn-sm" id="settings-test-prayer-notif">اختبار إشعار الصلاة</button>
            </div>
          </section>
        ` : ''}

        <!-- Notifications & Adhan -->
        ${pState ? (() => {
          const notif = pState.notifications || {};
          const salawat = notif.salawat || {};
          const native = WIRD.Native?.isNative?.();
          const nStatus = native && WIRD.Native.getNativeStatus ? WIRD.Native.getNativeStatus() : null;
          return `
          <section class="card" id="settings-notifications-card">
            <h3 style="margin:0 0 4px;font-size:1rem;">الإشعارات والأذان <span style="font-size:0.72rem;color:var(--text-muted);">إصدار ${APP_VERSION}</span></h3>
            <p style="margin:0 0 12px;font-size:0.8rem;color:var(--text-muted);">
              ${native
                ? 'تصلك الإشعارات من نظام أندرويد حتى عند إغلاق التطبيق، وتُجدوَل مواقيت أسبوعين مقدماً وتتجدد عند فتح التطبيق.'
                : 'في المتصفح تصل التذكيرات أثناء فتح التطبيق؛ الإشعارات الكاملة مع الأذان والإشعار المثبت تعمل في تطبيق أندرويد.'}
            </p>
            ${notifDiagHtml()}
            ${adhanGuidanceHtml()}
            <div style="height:12px;"></div>
            <div class="settings-list">
              <div class="setting-row">
                <div class="setting-info">
                  <h4>إشعارات الأذان عند كل صلاة</h4>
                  <p>إشعار عند دخول وقت كل صلاة من الصلوات الخمس${Number(notif.preMinutes) > 0 ? ` وتنبيه قبلها بـ ${notif.preMinutes} دقائق` : ''}</p>
                </div>
                <label class="switch" aria-label="تفعيل إشعارات الأذان">
                  <input type="checkbox" id="notif-master" ${notif.masterEnabled ? 'checked' : ''} />
                  <span class="switch-slider"></span>
                </label>
              </div>
              <div class="setting-row">
                <div class="setting-info">
                  <h4>صوت الأذان الكامل</h4>
                  <p>${native ? 'يُشغَّل الأذان بصوت المؤذن المختار عند دخول الوقت، مع زر إيقاف في الإشعار' : 'يُشغَّل الأذان داخل التطبيق عند دخول الوقت'}</p>
                </div>
                <label class="switch" aria-label="تفعيل صوت الأذان">
                  <input type="checkbox" id="notif-adhan-sound" ${notif.soundMode === 'adhan' ? 'checked' : ''} />
                  <span class="switch-slider"></span>
                </label>
              </div>
              <div class="setting-row">
                <div class="setting-info">
                  <h4>إشعار مثبت بالصلاة القادمة</h4>
                  <p>يبقى في شريط الإشعارات يعرض الصلاة القادمة وعدّاد الوقت المتبقي لها دون صوت</p>
                </div>
                <label class="switch" aria-label="تفعيل الإشعار المثبت">
                  <input type="checkbox" id="notif-pinned" ${notif.pinnedEnabled !== false ? 'checked' : ''} />
                  <span class="switch-slider"></span>
                </label>
              </div>
              <div class="setting-row">
                <div class="setting-info">
                  <h4>تذكيرات الصلاة على النبي ﷺ وذكر الله</h4>
                  <p>إشعارات دورية بعبارات متنوعة بين الساعة ${salawat.startHour ?? 7} صباحاً و${salawat.endHour ?? 22} مساءً، وتتوقف ليلاً</p>
                </div>
                <label class="switch" aria-label="تفعيل تذكيرات الصلاة على النبي">
                  <input type="checkbox" id="notif-salawat" ${salawat.enabled ? 'checked' : ''} />
                  <span class="switch-slider"></span>
                </label>
              </div>
              <div class="input-group">
                <label class="input-label" for="notif-salawat-interval">كل كم تصل تذكيرات الذكر؟</label>
                <select id="notif-salawat-interval" class="select-field">
                  <option value="30" ${Number(salawat.intervalMinutes) === 30 ? 'selected' : ''}>كل 30 دقيقة</option>
                  <option value="60" ${Number(salawat.intervalMinutes || 60) === 60 ? 'selected' : ''}>كل ساعة</option>
                  <option value="120" ${Number(salawat.intervalMinutes) === 120 ? 'selected' : ''}>كل ساعتين</option>
                </select>
              </div>
              <div class="setting-row">
                <div class="setting-info">
                  <h4>سؤال متابعة الصلاة «هل صليت؟»</h4>
                  <p>إشعار تفاعلي بعد كل صلاة: «نعم، صليت» يسجّلها في متابعة الأوراد ويمنحك قلبًا، و«ذكّرني لاحقًا» يؤجل التذكير</p>
                </div>
                <label class="switch" aria-label="تفعيل سؤال متابعة الصلاة">
                  <input type="checkbox" id="notif-followup" ${(notif.followUp?.enabled !== false) ? 'checked' : ''} />
                  <span class="switch-slider"></span>
                </label>
              </div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px;">
                <div class="input-group">
                  <label class="input-label" for="notif-followup-delay">متى يصلك السؤال بعد دخول الوقت؟</label>
                  <select id="notif-followup-delay" class="select-field">
                    ${[15, 30, 45, 60].map((m) => `<option value="${m}" ${Number(notif.followUp?.delayMinutes ?? 30) === m ? 'selected' : ''}>بعد ${m} دقيقة</option>`).join('')}
                  </select>
                </div>
                <div class="input-group">
                  <label class="input-label" for="notif-followup-snooze">عند «ذكّرني لاحقًا» أعد التذكير بعد</label>
                  <select id="notif-followup-snooze" class="select-field">
                    ${[10, 15, 30, 45, 60].map((m) => `<option value="${m}" ${Number(notif.followUp?.snoozeMinutes ?? 30) === m ? 'selected' : ''}>${m} دقيقة</option>`).join('')}
                  </select>
                </div>
              </div>
            </div>
            <div style="margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
              <span class="pill ${notifDiag.pillClass}">${WIRD.Arabic.escapeHtml(notifDiag.label)}</span>
              <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;">
                <button type="button" class="btn btn-secondary btn-sm" id="notif-test-btn">تجربة إشعار</button>
                <button type="button" class="btn btn-secondary btn-sm" id="notif-test-adhan-btn">تجربة الأذان</button>
              </div>
            </div>
            <div style="margin-top:6px;font-size:0.78rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(notifDiag.hint)}</div>
            ${native ? `
            <div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px;">
              <button type="button" class="btn btn-primary btn-sm" id="notif-perm-btn">تفعيل إذن الإشعارات</button>
              <button type="button" class="btn btn-secondary btn-sm" id="notif-exact-btn">إذن المنبهات الدقيقة${nStatus && nStatus.exactAlarm === 'granted' ? ' ✓' : ''}</button>
              <button type="button" class="btn btn-secondary btn-sm" id="notif-battery-btn">استثناء من تحسين البطارية</button>
              <button type="button" class="btn btn-ghost btn-sm" id="notif-app-settings-btn">إعدادات إشعارات الهاتف</button>
            </div>` : ''}
          </section>`;
        })() : ''}

        <!-- Home Screen Widget -->
        <section class="card" id="settings-widget-card">
          <h3 style="margin:0 0 4px;font-size:1rem;">ويدجت الشاشة الرئيسية</h3>
          <p style="margin:0 0 10px;font-size:0.82rem;color:var(--text-muted);line-height:1.9;">
            ويدجت مستقل عن الإشعار المثبت يعرض الصلاة القادمة وعدّاد الوقت المتبقي وذكرًا أو حديثًا يوميًا، ويعمل دون إنترنت من آخر مواقيت محفوظة.
            ${WIRD.Native?.isNative?.()
              ? 'اضغط الزر التالي إن دعم هاتفك الإضافة المباشرة، أو: اضغط مطولًا على مكان فارغ في الشاشة الرئيسية ← الويدجت/الأدوات ← وِرد ← اسحبه إلى الشاشة، ثم كبّره أو صغّره بسحب حوافه.'
              : 'الويدجت متاح في تطبيق أندرويد: من الشاشة الرئيسية اضغط مطولًا على مكان فارغ ← الويدجت/الأدوات ← وِرد ← اسحبه إلى الشاشة.'}
          </p>
          ${WIRD.Native?.isNative?.() ? '<button type="button" class="btn btn-primary btn-sm" id="widget-pin-btn">إضافة الويدجت إلى الشاشة الرئيسية</button>' : ''}
        </section>

        <!-- Daily Goals -->
        <section class="card">
          <h3 style="margin:0 0 12px;font-size:1rem;">الأهداف اليومية</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">
            <div class="input-group">
              <label class="input-label" for="setting-tasbih-goal">هدف التسبيح اليومي</label>
              <input type="number" min="1" max="100000" id="setting-tasbih-goal" class="input-field" value="${Number(state.settings.dailyTasbihGoal || 100)}" />
            </div>
            <div class="input-group">
              <label class="input-label" for="setting-adhkar-goal">هدف الأذكار اليومي</label>
              <input type="number" min="1" max="200" id="setting-adhkar-goal" class="input-field" value="${Number(state.settings.dailyAdhkarGoal || 10)}" />
            </div>
          </div>
          <div style="margin-top:12px;display:flex;justify-content:flex-end;">
            <button type="button" class="btn btn-primary btn-sm" id="save-goals-btn">حفظ الأهداف اليومية</button>
          </div>
        </section>

        <!-- Optional Reminders -->
        <section class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;">
            <div>
              <h3 style="margin:0;font-size:1rem;">التذكيرات الاختيارية للأذكار</h3>
              <p style="margin:2px 0 0;font-size:0.8rem;color:var(--text-muted);">تنبيه لطيف داخل التطبيق وإشعار المتصفح عند فتح التطبيق في الوقت المحدد</p>
            </div>
            <label class="switch" aria-label="تفعيل التذكيرات">
              <input type="checkbox" id="setting-reminders-enabled" ${rem.enabled ? 'checked' : ''} />
              <span class="switch-slider"></span>
            </label>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
            <div class="input-group">
              <label class="input-label" for="rem-morning">أذكار الصباح</label>
              <input type="time" id="rem-morning" class="input-field" value="${WIRD.Arabic.escapeHtml(rem.morningTime || '06:30')}" />
            </div>
            <div class="input-group">
              <label class="input-label" for="rem-evening">أذكار المساء</label>
              <input type="time" id="rem-evening" class="input-field" value="${WIRD.Arabic.escapeHtml(rem.eveningTime || '17:30')}" />
            </div>
            <div class="input-group">
              <label class="input-label" for="rem-sleep">أذكار النوم</label>
              <input type="time" id="rem-sleep" class="input-field" value="${WIRD.Arabic.escapeHtml(rem.sleepTime || '22:30')}" />
            </div>
          </div>
          <div style="margin-top:10px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span class="pill ${notifDiag.pillClass}">${WIRD.Arabic.escapeHtml(notifDiag.label)}</span>
            <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;">
              <button type="button" class="btn btn-secondary btn-sm" id="test-reminder-btn">اختبار التنبيه</button>
              <button type="button" class="btn btn-primary btn-sm" id="save-reminders-btn">حفظ مواعيد التذكير</button>
            </div>
          </div>
          <div style="margin-top:6px;font-size:0.78rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(notifDiag.hint)}</div>
        </section>

        <!-- Weekly Friday Reminder Quick Link -->
        <div class="setting-row">
          <div class="setting-info">
            <h4>تذكير يوم الجمعة الأسبوعي</h4>
            <p>ضبط أوقات التذكير بسورة الكهف والصلاة على النبي ﷺ ومتابعة سنن الجمعة</p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="settings-open-friday-btn">إعدادات الجمعة</button>
        </div>

        <!-- Local Backup Export / Import -->
        <section class="card">
          <div class="section-header" style="margin-bottom:10px;">
            <div>
              <h3 style="margin:0;font-size:1rem;">نسخة احتياطية من بياناتك</h3>
              <p style="margin:2px 0 0;font-size:0.8rem;color:var(--text-muted);">صدّر أورادك وتقدمك وإعداداتك في ملف تحتفظ به، أو استورد نسخة سابقة. مهم خصوصاً في وضع الضيف حيث البيانات على الجهاز فقط.</p>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button type="button" class="btn btn-primary btn-sm" id="export-backup-btn">تصدير نسخة احتياطية</button>
            <button type="button" class="btn btn-secondary btn-sm" id="import-backup-btn">استيراد نسخة</button>
            <input type="file" id="import-backup-file" accept="application/json,.json" class="sr-only" aria-label="اختر ملف النسخة الاحتياطية" />
          </div>
        </section>

        <!-- Reset Statistics -->
        <div class="setting-row">
          <div class="setting-info">
            <h4>إعادة ضبط الإحصائيات</h4>
            <p>تصفير عداد التسبيحات الإجمالي واليومي وسجل الأيام السابقة</p>
          </div>
          <button type="button" class="btn btn-danger btn-sm" id="reset-all-stats-btn">إعادة الضبط</button>
        </div>

        <!-- About App & Verified Sources -->
        <section class="card">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
            <div style="width:46px;height:46px;border-radius:14px;background:var(--bg-header-grad);display:grid;place-items:center;padding:7px;flex-shrink:0;">
              <img src="./assets/icons/logo.svg" alt="شعار وِرد" />
            </div>
            <div>
              <h3 style="margin:0;font-size:1.06rem;">عن تطبيق وِرد | WIRD</h3>
              <p style="margin:2px 0 0;font-size:0.82rem;color:var(--text-muted);">منصة المسبحة الذكية والأذكار والأحاديث الصحيحة — يعمل دون إنترنت بعد تسجيل الدخول والتثبيت</p>
            </div>
          </div>
          <div class="card-soft" style="font-size:0.86rem;line-height:1.8;">
            <strong>مصادر المحتوى المعتمدة:</strong>
            <ul style="margin:6px 0 0;padding-right:18px;color:var(--text-secondary);">
              <li>القرآن الكريم كاملاً بالرسم العثماني (114 سورة، 6,236 آية، 604 صفحات) وفق مصحف المدينة المنورة، مع تلاوات صوتية عبر شبكة Quran Cloud / Islamic Network، والتفسير الميسر الصادر عن مجمع الملك فهد لطباعة المصحف الشريف.</li>
              <li>الصحيحان: صحيح البخاري وصحيح مسلم.</li>
              <li>السنن الأربعة والمسانيد المعتمدة: سنن أبي داود، جامع الترمذي، سنن النسائي، سنن ابن ماجه، ومسند الإمام أحمد.</li>
              <li>كتاب «حصن المسلم من أذكار الكتاب والسنة» مع تدقيق درجات الأحاديث والاقتصار على الصحيح والحسن الثابت.</li>
            </ul>
          </div>
          <div style="margin-top:12px;">
            <strong style="display:block;font-size:0.86rem;margin-bottom:8px;">التواصل مع المطور (محمد الشيخ):</strong>
            <div style="display:flex;flex-wrap:wrap;gap:8px;">
              <a href="https://wa.me/963944349692" target="_blank" rel="noopener noreferrer" class="footer-dev-link">WhatsApp (+963944349692)</a>
              <a href="https://www.facebook.com/share/1FCMNySYag/" target="_blank" rel="noopener noreferrer" class="footer-dev-link">Facebook</a>
              <a href="https://www.instagram.com/mh_m.d6" target="_blank" rel="noopener noreferrer" class="footer-dev-link">Instagram (@mh_m.d6)</a>
            </div>
          </div>
          <div class="auth-legal-links" style="justify-content:flex-start;margin-top:12px;">
            <button type="button" data-legal-open="privacy">الخصوصية</button>
            <button type="button" data-legal-open="terms">شروط الاستخدام</button>
          </div>
        </section>
      </div>
    `;

    WIRD.ThemeToggle?.mountAll?.(root);
    root.querySelector('#settings-open-account-btn')?.addEventListener('click', () => WIRD.Router.navigate('account'));
    root.querySelector('#settings-open-admin-btn')?.addEventListener('click', () => WIRD.Router.navigate('admin'));
    root.querySelector('#settings-open-prayer-btn')?.addEventListener('click', () => WIRD.Router.navigate('prayer'));
    root.querySelector('#settings-open-friday-btn')?.addEventListener('click', () => WIRD.Router.navigate('friday'));
    root.querySelector('#settings-change-city-btn')?.addEventListener('click', () => WIRD.Pages.Prayer.openCitySelectorModal());
    root.querySelector('#settings-test-prayer-notif')?.addEventListener('click', () => WIRD.AdhanPlayer.testAlertPreview());

    // Notifications & adhan card
    const ensurePermThenRender = async () => {
      const perm = await WIRD.Reminders.requestNotificationPermission();
      WIRD.Native?.scheduleSync?.();
      if (perm !== 'granted') WIRD.Reminders.notifyPermissionStatus(perm);
      render();
      return perm;
    };
    root.querySelector('#notif-master')?.addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      WIRD.PrayerStore.updatePrayerState((s) => { s.notifications.masterEnabled = enabled; });
      if (enabled) await ensurePermThenRender();
      else { WIRD.Notify.toast('تم إيقاف إشعارات الأذان'); render(); }
    });
    root.querySelector('#notif-adhan-sound')?.addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.notifications.soundMode = enabled ? 'adhan' : 'chime';
      });
      WIRD.Notify.toast(enabled ? 'سيُشغَّل الأذان الكامل عند دخول الوقت' : 'سيُشغَّل تنبيه صوتي هادئ بدل الأذان الكامل', 'success');
      if (enabled) await ensurePermThenRender(); else render();
    });
    root.querySelector('#notif-pinned')?.addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      WIRD.PrayerStore.updatePrayerState((s) => { s.notifications.pinnedEnabled = enabled; });
      if (enabled) await ensurePermThenRender();
      else { WIRD.Notify.toast('تم إخفاء الإشعار المثبت'); render(); }
    });
    root.querySelector('#notif-salawat')?.addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      WIRD.PrayerStore.updatePrayerState((s) => { s.notifications.salawat.enabled = enabled; });
      if (enabled) await ensurePermThenRender();
      else { WIRD.Notify.toast('تم إيقاف تذكيرات الصلاة على النبي والذكر'); render(); }
    });
    root.querySelector('#notif-salawat-interval')?.addEventListener('change', (e) => {
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.notifications.salawat.intervalMinutes = Number(e.target.value);
      });
      WIRD.Notify.toast('تم حفظ فترة تذكيرات الذكر', 'success');
    });
    root.querySelector('#notif-test-btn')?.addEventListener('click', async () => {
      const perm = await WIRD.Reminders.requestNotificationPermission();
      if (perm !== 'granted') { WIRD.Reminders.notifyPermissionStatus(perm); render(); return; }
      if (WIRD.Native?.isNative?.()) {
        const res = await WIRD.Native.testNotification('reminder');
        const ok = res === true || res?.ok;
        WIRD.Notify.toast(ok ? 'أُرسل إشعار تجريبي، اسحب شريط الإشعارات لرؤيته' : `تعذر إرسال الإشعار التجريبي: ${res?.error || 'سبب غير معروف'}`, ok ? 'success' : 'warning', 6000);
      } else {
        await WIRD.Notify.showSystemNotification({
          title: 'وِرد | اللهم صلِّ على محمد ﷺ',
          body: 'تجربة إشعار: ألا بذكر الله تطمئن القلوب',
          tag: 'wird_test',
          url: './index.html#tasbih'
        });
      }
      render();
    });
    root.querySelector('#notif-followup')?.addEventListener('change', async (e) => {
      const enabled = e.target.checked;
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.notifications.followUp = s.notifications.followUp || {};
        s.notifications.followUp.enabled = enabled;
      });
      if (enabled) await ensurePermThenRender();
      else { WIRD.Notify.toast('تم إيقاف سؤال متابعة الصلاة'); render(); }
    });
    root.querySelector('#notif-followup-delay')?.addEventListener('change', (e) => {
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.notifications.followUp = s.notifications.followUp || {};
        s.notifications.followUp.delayMinutes = Number(e.target.value);
      });
      WIRD.Notify.toast('تم حفظ توقيت سؤال المتابعة', 'success');
    });
    root.querySelector('#notif-followup-snooze')?.addEventListener('change', (e) => {
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.notifications.followUp = s.notifications.followUp || {};
        s.notifications.followUp.snoozeMinutes = Number(e.target.value);
      });
      WIRD.Notify.toast('تم حفظ مدة التأجيل', 'success');
    });
    root.querySelectorAll('[data-adhan-guidance]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const action = btn.getAttribute('data-adhan-guidance');
        if (action === 'perm') await ensurePermThenRender();
        else if (action === 'exact') await WIRD.Native?.openExactAlarmSettings?.();
        else if (action === 'battery') await WIRD.Native?.openBatterySettings?.();
        else if (action === 'channel') await WIRD.Native?.openChannelSettings?.('adhan');
        else await WIRD.Native?.openAppSettings?.();
      });
    });
    root.querySelector('#widget-pin-btn')?.addEventListener('click', async () => {
      const res = await WIRD.Native.requestPinWidget();
      if (res.ok) {
        WIRD.Notify.toast('وافق على إضافة الويدجت في نافذة النظام، ثم عد إلى الشاشة الرئيسية', 'success', 5000);
      } else {
        WIRD.Notify.toast(
          res.supported === false
            ? 'هاتفك لا يدعم الإضافة المباشرة: اضغط مطولًا على الشاشة الرئيسية ← الويدجت ← وِرد واسحبه إلى الشاشة'
            : `تعذرت إضافة الويدجت: ${res.error || 'سبب غير معروف'}`,
          'warning', 6500);
      }
    });
    root.querySelector('#notif-test-adhan-btn')?.addEventListener('click', async () => {
      const perm = await WIRD.Reminders.requestNotificationPermission();
      if (perm !== 'granted') { WIRD.Reminders.notifyPermissionStatus(perm); render(); return; }
      if (WIRD.Native?.isNative?.()) {
        WIRD.Notify.toast('جارٍ اختبار الأذان والتحقق من تشغيل الصوت فعليًا…', 'default', 3000);
        const res = await WIRD.Native.testAdhan();
        WIRD.Notify.toast(
          res.ok
            ? `الأذان يعمل ويُسمع الآن${res.source === 'bundled' ? ' (بالنغمة المدمجة لأن ملف المؤذن غير جاهز بعد)' : ''}، ويمكنك إيقافه من الإشعار`
            : `لم يبدأ صوت الأذان: ${res.error || 'سبب غير معروف'} — راجع فحص الأذان أعلاه`,
          res.ok ? 'success' : 'warning', 7000);
        render();
      } else {
        const res = await WIRD.AdhanPlayer.playAdhan(null, 'تجربة الأذان');
        if (res && res.ok === false) {
          WIRD.Notify.toast('لم يبدأ الصوت؛ تحقق من مستوى الصوت واسمح بتشغيل الصوت في المتصفح', 'warning', 5000);
        }
      }
    });
    root.querySelector('#notif-perm-btn')?.addEventListener('click', async () => {
      const perm = await ensurePermThenRender();
      if (perm === 'denied') {
        WIRD.Notify.toast('الإذن مرفوض من الهاتف، سأفتح إعدادات إشعارات وِرد لتفعيله يدوياً', 'warning', 5000);
        await WIRD.Native?.openAppSettings?.();
      }
    });
    // Refresh live diagnostics once native status returns.
    if (WIRD.Native?.isNative?.() && WIRD.Native.refreshPermissionState) {
      WIRD.Native.refreshPermissionState().then(() => {
        const box = root.querySelector('#notif-diag-box');
        if (box) box.outerHTML = notifDiagHtml();
      }).catch(() => {});
    }
    root.querySelector('#notif-exact-btn')?.addEventListener('click', async () => {
      await WIRD.Native?.openExactAlarmSettings?.();
      WIRD.Notify.toast('فعّل «السماح بضبط المنبهات والتذكيرات» لوِرد ثم عد إلى التطبيق', 'default', 4200);
    });
    root.querySelector('#notif-battery-btn')?.addEventListener('click', async () => {
      await WIRD.Native?.openBatterySettings?.();
      WIRD.Notify.toast('اختر وِرد واجعله «غير مقيد» حتى لا تؤخر البطارية الأذان', 'default', 4200);
    });
    root.querySelector('#notif-app-settings-btn')?.addEventListener('click', async () => {
      await WIRD.Native?.openAppSettings?.();
    });

    root.querySelector('#setting-dark-mode')?.addEventListener('change', (e) => {
      const nextTheme = e.target.checked ? 'dark' : 'light';
      WIRD.App.applyTheme(nextTheme);
      WIRD.Notify.toast(nextTheme === 'dark' ? 'تم تفعيل الوضع الليلي' : 'تم تفعيل الوضع الفاتح');
    });

    root.querySelector('#setting-vibration')?.addEventListener('change', (e) => {
      const enabled = e.target.checked;
      WIRD.Store.updateState((s) => {
        s.settings.vibration = enabled;
      });
      if (enabled) WIRD.Notify.vibrate(20);
      WIRD.Notify.toast(enabled ? 'تم تفعيل الاهتزاز' : 'تم إيقاف الاهتزاز');
    });

    root.querySelector('#save-goals-btn')?.addEventListener('click', () => {
      const tasbihVal = Math.max(1, parseInt(document.getElementById('setting-tasbih-goal')?.value, 10) || 100);
      const adhkarVal = Math.max(1, parseInt(document.getElementById('setting-adhkar-goal')?.value, 10) || 10);
      WIRD.Store.updateState((s) => {
        s.settings.dailyTasbihGoal = tasbihVal;
        s.settings.dailyAdhkarGoal = adhkarVal;
      });
      WIRD.Notify.toast('تم حفظ الأهداف اليومية بنجاح', 'success');
    });

    const saveReminders = async () => {
      const enabled = !!document.getElementById('setting-reminders-enabled')?.checked;
      const morningTime = document.getElementById('rem-morning')?.value || '06:30';
      const eveningTime = document.getElementById('rem-evening')?.value || '17:30';
      const sleepTime = document.getElementById('rem-sleep')?.value || '22:30';

      let perm = 'granted';
      if (enabled) {
        perm = await WIRD.Reminders.requestNotificationPermission();
      }
      WIRD.Store.updateState((s) => {
        s.settings.reminders.enabled = enabled;
        s.settings.reminders.morningTime = morningTime;
        s.settings.reminders.eveningTime = eveningTime;
        s.settings.reminders.sleepTime = sleepTime;
      });
      WIRD.Native?.scheduleSync?.();
      if (!enabled) {
        WIRD.Notify.toast('تم حفظ الإعدادات وإيقاف التذكيرات', 'success');
      } else {
        WIRD.Reminders.notifyPermissionStatus(perm, 'تم حفظ التذكيرات داخل التطبيق', 'تم حفظ وتفعيل التذكيرات وإشعارات المتصفح');
      }
      render();
    };

    root.querySelector('#setting-reminders-enabled')?.addEventListener('change', saveReminders);
    root.querySelector('#save-reminders-btn')?.addEventListener('click', saveReminders);

    root.querySelector('#test-reminder-btn')?.addEventListener('click', async () => {
      const perm = await WIRD.Reminders.requestNotificationPermission();
      if (perm === 'granted') {
        WIRD.Notify.toast('تذكير تجريبي: ألا بذكر الله تطمئن القلوب', 'celebrate', 3400);
        await WIRD.Notify.showSystemNotification({
          title: 'وِرد | تذكير الأذكار',
          body: 'ألا بذكر الله تطمئن القلوب',
          tag: 'wird_adhkar_test',
          url: './index.html#adhkar'
        });
      } else {
        WIRD.Reminders.notifyPermissionStatus(perm, 'تذكير داخل التطبيق فقط');
      }
      render();
    });

    root.querySelectorAll('[data-legal-open]').forEach((btn) => {
      btn.addEventListener('click', () => WIRD.UI.openLegalModal(btn.getAttribute('data-legal-open')));
    });

    root.querySelector('#export-backup-btn')?.addEventListener('click', () => {
      try {
        const payload = {
          app: 'wird',
          kind: 'wird-backup',
          version: 1,
          exportedAt: new Date().toISOString(),
          bundle: WIRD.CloudSync.collectLocalBundle()
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `wird-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        WIRD.Notify.toast('تم تصدير نسختك الاحتياطية، احتفظ بها في مكان آمن', 'success');
      } catch (_) {
        WIRD.Notify.toast('تعذر تصدير النسخة الاحتياطية على هذا الجهاز', 'warning');
      }
    });

    const importFile = root.querySelector('#import-backup-file');
    root.querySelector('#import-backup-btn')?.addEventListener('click', () => importFile?.click());
    importFile?.addEventListener('change', async () => {
      const file = importFile.files?.[0];
      importFile.value = '';
      if (!file) return;
      let bundle = null;
      try {
        const parsed = JSON.parse(await file.text());
        bundle = parsed?.kind === 'wird-backup' ? parsed.bundle : parsed;
      } catch (_) {}
      const valid = bundle && typeof bundle === 'object' &&
        ['app_state', 'quran_state', 'prayer_state', 'tracker_state', 'features_state', 'profile_avatar']
          .some((k) => bundle[k] && typeof bundle[k] === 'object');
      if (!valid) {
        WIRD.Notify.toast('هذا الملف ليس نسخة احتياطية صالحة من وِرد', 'warning');
        return;
      }
      WIRD.UI.confirmModal({
        title: 'استيراد النسخة الاحتياطية',
        message: 'سيحل محتوى النسخة المستوردة محل بياناتك الحالية على هذا الجهاز. سنحفظ نسخة احتياطية محلية من بياناتك الحالية قبل الاستيراد. هل تتابع؟',
        confirmLabel: 'استيراد واستبدال',
        danger: true,
        onConfirm: () => {
          WIRD.CloudSync.savePreSyncBackup?.('before_backup_import', WIRD.Auth?.getState?.()?.user?.id || null);
          WIRD.CloudSync.applyBundle(bundle);
          WIRD.CloudSync.markDirty?.('backup-import');
          WIRD.Notify.toast('تم استيراد نسختك الاحتياطية بنجاح', 'success');
          render();
        }
      });
    });

    root.querySelector('#reset-all-stats-btn')?.addEventListener('click', () => {
      WIRD.UI.confirmModal({
        title: 'تأكيد إعادة ضبط الإحصائيات',
        message: 'سيتم تصفير إجمالي التسبيحات وسجل الأيام السابقة وتقدم أذكار اليوم، مع بقاء المفضلة والإعدادات والتسبيحات المخصصة. هل أنت متأكد؟',
        confirmLabel: 'نعم، إعادة الضبط',
        danger: true,
        onConfirm: () => {
          WIRD.Store.resetAllStats();
          WIRD.Notify.toast('تمت إعادة ضبط الإحصائيات');
          render();
        }
      });
    });
  }

  WIRD.Pages.Settings = { render };
})(window);
