/* ==========================================================================
   WIRD | وِرد — Weekly Friday Reminder & Sunnah Deeds Checklist Page
   Reminders for Surah Al-Kahf & Salawat upon the Prophet (SAW) with
   real PWA/Notification support and transparent background limitations.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  function render() {
    const root = document.getElementById('page-friday');
    if (!root) return;

    const now = new Date();
    const isFriday = now.getDay() === 5;
    const daysLeft = (5 - now.getDay() + 7) % 7;
    const weekKey = WIRD.FeaturesStore.getFridayWeekKey(now);
    const fState = WIRD.FeaturesStore.getState();
    const fr = fState.friday || {};
    const deeds = WIRD.FRIDAY_DEEDS || [];
    const doneList = fr.deedsLog?.[weekKey] || [];
    const doneCount = deeds.filter((d) => doneList.includes(d.id)).length;
    const pct = deeds.length ? Math.round((doneCount / deeds.length) * 100) : 0;

    const notifDiag = WIRD.Reminders.getNotificationDiagnostic();

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('sun')} <span>تذكير وأعمال يوم الجمعة</span></h1>
          <p class="section-subtitle">تذكير أسبوعي اختياري لقراءة سورة الكهف والإكثار من الصلاة على النبي ﷺ</p>
        </div>
        <span class="pill ${isFriday ? 'pill-success' : 'pill-berry'}">
          ${isFriday ? 'جمعة مباركة اليوم' : `باقي ${WIRD.Arabic.formatNumber(daysLeft)} ${daysLeft === 1 ? 'يوم' : 'أيام'} للجمعة`}
        </span>
      </section>

      <!-- Hero Banner Actions -->
      <section class="card" style="background:var(--bg-plum-grad);color:#FFFDFB;margin-bottom:14px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <span class="hero-banner-badge" style="margin:0 0 8px;">أسبوع جمعة ${WIRD.Arabic.escapeHtml(weekKey)}</span>
            <h2 style="margin:0 0 4px;font-size:1.25rem;">من سنن يوم الجمعة العظيمة</h2>
            <p style="margin:0;font-size:0.86rem;opacity:0.9;">قراءة سورة الكهف، الإكثار من الصلاة على النبي ﷺ، وتحري ساعة الإجابة بعد العصر.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="friday-open-kahf-btn">قراءة سورة الكهف</button>
            <button type="button" class="btn btn-secondary btn-sm" id="friday-open-tasbih-btn">الصلاة على النبي ﷺ</button>
          </div>
        </div>
      </section>

      <!-- Weekly Reminder Settings -->
      <section class="card" style="margin-bottom:14px;">
        <div class="setting-row" style="border:none;padding:0 0 12px;margin-bottom:12px;border-bottom:1px solid var(--border-subtle);">
          <div class="setting-info">
            <h3 style="margin:0;font-size:1rem;">تفعيل تذكير يوم الجمعة الأسبوعي</h3>
            <p>يرسل تنبيهاً في يوم الجمعة حسب الأوقات المحددة أدناه مع حفظ اختيارك</p>
          </div>
          <label class="switch" aria-label="تفعيل تذكير يوم الجمعة">
            <input type="checkbox" id="friday-enabled-toggle" ${fr.enabled ? 'checked' : ''} />
            <span class="switch-slider"></span>
          </label>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;">
          <div class="input-group" style="margin:0;">
            <label class="input-label" for="friday-kahf-time">وقت تذكير سورة الكهف (صباحاً)</label>
            <input type="time" id="friday-kahf-time" class="input-field" value="${WIRD.Arabic.escapeHtml(fr.kahfTime || '09:00')}" />
          </div>
          <div class="input-group" style="margin:0;">
            <label class="input-label" for="friday-salawat-time">وقت تذكير الصلاة على النبي ﷺ والدعاء</label>
            <input type="time" id="friday-salawat-time" class="input-field" value="${WIRD.Arabic.escapeHtml(fr.salawatTime || '16:00')}" />
          </div>
        </div>

        <div style="margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <span class="pill ${notifDiag.pillClass}">${WIRD.Arabic.escapeHtml(notifDiag.label)}</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${notifDiag.status !== 'granted'
              ? `<button type="button" class="btn btn-secondary btn-sm" id="friday-req-notif-btn">تفعيل إشعارات المتصفح</button>`
              : ''}
            <button type="button" class="btn btn-primary btn-sm" id="friday-save-btn">حفظ مواعيد الجمعة</button>
          </div>
        </div>
        <div style="margin-top:6px;font-size:0.78rem;color:var(--text-muted);">${WIRD.Arabic.escapeHtml(notifDiag.hint)}</div>

        <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;padding-top:12px;border-top:1px solid var(--border-subtle);">
          <button type="button" class="btn btn-secondary btn-sm" id="friday-preview-kahf">معاينة تذكير سورة الكهف</button>
          <button type="button" class="btn btn-secondary btn-sm" id="friday-preview-salawat">معاينة تذكير الصلاة على النبي ﷺ</button>
        </div>

        <div class="card-soft" style="margin-top:12px;font-size:0.82rem;line-height:1.75;color:var(--text-secondary);">
          ${WIRD.Native?.isNative?.()
            ? '<strong>تنبيهات نظام أندرويد:</strong> تُجدوَل تنبيهات يوم الجمعة أسبوعياً عبر منبّهات النظام لتصلك في الموعد المحدد حتى عند إغلاق التطبيق.'
            : '<strong>ملاحظة تقنية حول إشعارات PWA:</strong> يعمل التنبيه وإشعار النظام تلقائياً عندما يكون التطبيق أو التبويب مفتوحاً يوم الجمعة عند حلول الوقت المحدد (دون تكرار لنفس اليوم). أما وصول إشعارات الجمعة والتطبيق مغلق تماماً على الهاتف فيخضع لقيود المتصفح ويتطلب خدمة دفع (Web Push Server) أو تطبيقاً أصلياً.'}
        </div>
      </section>

      <!-- Weekly Sunnah Deeds Checklist -->
      <section class="card" style="margin-bottom:14px;">
        <div class="section-header" style="margin-bottom:10px;">
          <div>
            <h2 class="section-title" style="font-size:1.05rem;">قائمة متابعة أعمال يوم الجمعة</h2>
            <p class="section-subtitle">أنجزت ${WIRD.Arabic.formatNumber(doneCount)} من أصل ${WIRD.Arabic.formatNumber(deeds.length)} (${pct}%)</p>
          </div>
          <span class="pill ${pct === 100 ? 'pill-success' : 'pill-berry'}">${pct}%</span>
        </div>

        <div class="progress-track" style="margin-bottom:14px;">
          <div class="progress-fill ${pct >= 100 ? 'is-complete' : ''}" style="width:${pct}%"></div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          ${deeds.map((d) => {
            const checked = doneList.includes(d.id);
            return `
              <div class="friday-deed-row ${checked ? 'is-done' : ''}">
                <div style="display:flex;gap:12px;align-items:flex-start;flex:1;">
                  <button type="button" class="friday-check-btn" data-friday-deed="${d.id}" aria-label="${WIRD.Arabic.escapeHtml(d.title)}" aria-pressed="${checked}">
                    ✓
                  </button>
                  <div style="min-width:0;flex:1;">
                    <div style="font-weight:700;font-size:0.95rem;color:var(--text-primary);">${WIRD.Arabic.escapeHtml(d.title)}</div>
                    <p style="margin:4px 0;font-size:0.84rem;line-height:1.7;color:var(--text-secondary);">${WIRD.Arabic.escapeHtml(d.desc)}</p>
                    <div style="font-size:0.75rem;color:var(--color-berry);font-weight:700;">المصدر: ${WIRD.Arabic.escapeHtml(d.source)}</div>
                  </div>
                </div>
                ${d.actionRoute ? `
                  <button type="button" class="btn btn-secondary btn-sm" data-friday-nav="${d.actionRoute}" data-friday-surah="${d.actionParams?.surah || ''}">
                    ${WIRD.Arabic.escapeHtml(d.actionLabel || 'فتح')}
                  </button>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- Authenticated Friday Evidence -->
      ${WIRD.FRIDAY_EVIDENCE ? `
        <section class="card card-soft">
          <h2 class="section-title" style="font-size:1rem;margin-bottom:10px;">الأدلة الثابتة لفضل يوم الجمعة</h2>
          <div style="display:flex;flex-direction:column;gap:10px;font-size:0.86rem;line-height:1.8;">
            <div>
              <strong>${WIRD.Arabic.escapeHtml(WIRD.FRIDAY_EVIDENCE.kahfHadith.title)}:</strong>
              «${WIRD.Arabic.escapeHtml(WIRD.FRIDAY_EVIDENCE.kahfHadith.text)}»
              <div style="color:var(--color-berry);font-weight:700;font-size:0.76rem;">${WIRD.Arabic.escapeHtml(WIRD.FRIDAY_EVIDENCE.kahfHadith.source)}</div>
            </div>
            <div>
              <strong>${WIRD.Arabic.escapeHtml(WIRD.FRIDAY_EVIDENCE.salawatHadith.title)}:</strong>
              «${WIRD.Arabic.escapeHtml(WIRD.FRIDAY_EVIDENCE.salawatHadith.text)}»
              <div style="color:var(--color-berry);font-weight:700;font-size:0.76rem;">${WIRD.Arabic.escapeHtml(WIRD.FRIDAY_EVIDENCE.salawatHadith.source)}</div>
            </div>
          </div>
        </section>
      ` : ''}
    `;

    root.querySelector('#friday-open-kahf-btn')?.addEventListener('click', () => {
      WIRD.Router.navigate('quran', { surah: 18, ayah: 1 });
    });

    root.querySelector('#friday-open-tasbih-btn')?.addEventListener('click', () => {
      WIRD.Router.navigate('tasbih');
    });

    root.querySelector('#friday-req-notif-btn')?.addEventListener('click', async () => {
      const perm = await WIRD.Reminders.requestNotificationPermission();
      WIRD.Reminders.notifyPermissionStatus(perm, '', 'تم منح إذن إشعارات المتصفح بنجاح');
      render();
    });

    const saveSettings = async () => {
      const enabled = !!document.getElementById('friday-enabled-toggle')?.checked;
      const kahfTime = document.getElementById('friday-kahf-time')?.value || '09:00';
      const salawatTime = document.getElementById('friday-salawat-time')?.value || '16:00';
      if (enabled) {
        await WIRD.Reminders.requestNotificationPermission();
      }
      WIRD.FeaturesStore.updateFridaySettings({ enabled, kahfTime, salawatTime });
      WIRD.Native?.scheduleSync?.();
      WIRD.Notify.toast(enabled ? 'تم حفظ وتفعيل تذكير يوم الجمعة' : 'تم إيقاف تذكير يوم الجمعة', 'success');
      render();
    };

    root.querySelector('#friday-enabled-toggle')?.addEventListener('change', saveSettings);
    root.querySelector('#friday-save-btn')?.addEventListener('click', saveSettings);

    root.querySelector('#friday-preview-kahf')?.addEventListener('click', () => {
      WIRD.Notify.showFridayAlertCard({ slotKey: 'kahf', isPreview: true });
    });

    root.querySelector('#friday-preview-salawat')?.addEventListener('click', () => {
      WIRD.Notify.showFridayAlertCard({ slotKey: 'salawat', isPreview: true });
    });

    root.querySelectorAll('[data-friday-deed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const deedId = btn.getAttribute('data-friday-deed');
        const checked = WIRD.FeaturesStore.toggleFridayDeed(deedId, weekKey);
        WIRD.Notify.vibrate(14);
        if (checked) WIRD.Notify.toast('أُنجز العمل، تقبّل الله طاعتك');
        render();
      });
    });

    root.querySelectorAll('[data-friday-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const route = btn.getAttribute('data-friday-nav');
        const surah = btn.getAttribute('data-friday-surah');
        if (surah) WIRD.Router.navigate(route, { surah: Number(surah), ayah: 1 });
        else WIRD.Router.navigate(route);
      });
    });
  }

  WIRD.Pages.Friday = { render };
})(window);
