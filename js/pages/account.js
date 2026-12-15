/* ==========================================================================
   WIRD | وِرد — Personal Account Page (Profile, Session Status & Sign Out)
   Note: Cloud Sync (Phase 3) & Admin Dashboard (Phase 4) are intentionally separate.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let unsubAuth = null;
  let unsubSync = null;

  function formatSyncTime(iso) {
    if (!iso) return 'لم تتم بعد';
    try {
      return new Date(iso).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' });
    } catch (_) {
      return iso;
    }
  }

  function getSyncBadgeInfo(syncSt, offline) {
    if (!syncSt) return { label: 'جاهز للمزامنة', cls: 'pill-plum' };
    if (syncSt.syncing) return { label: 'جاري المزامنة...', cls: 'pill-plum' };
    if (syncSt.conflictPending) return { label: 'يتطلب اختيار الدمج', cls: 'pill-rose' };
    if (syncSt.status === 'error') return { label: 'تعذرت المزامنة', cls: 'pill-rose' };
    if (offline && syncSt.pendingChanges) return { label: 'معلّق حتى عودة الإنترنت', cls: 'pill-gold' };
    if (syncSt.pendingChanges) return { label: 'بانتظار الحفظ السحابي', cls: 'pill-gold' };
    if (syncSt.lastSyncedAt) return { label: 'متزامن بالكامل', cls: 'pill-success' };
    return { label: 'بانتظار أول مزامنة', cls: 'pill-plum' };
  }

  function getInitial(name, email) {
    const src = String(name || email || 'و').trim();
    return src.charAt(0).toUpperCase();
  }

  function render() {
    const root = document.getElementById('page-account');
    if (!root) return;

    const authState = WIRD.Auth?.getState?.();
    if (!authState || authState.status !== 'authenticated') {
      WIRD.Pages.AuthGate?.render?.();
      return;
    }

    if (!unsubAuth && WIRD.Auth?.subscribe) {
      unsubAuth = WIRD.Auth.subscribe(() => {
        if (WIRD.Router?.getCurrentRoute?.() === 'account') {
          render();
        }
      });
    }
    if (!unsubSync && WIRD.CloudSync?.subscribe) {
      unsubSync = WIRD.CloudSync.subscribe(() => {
        if (WIRD.Router?.getCurrentRoute?.() === 'account') {
          render();
        }
      });
    }

    const p = authState.profile || {};
    const email = p.email || authState.user?.email || '';
    const displayName = p.display_name || email.split('@')[0] || 'مستخدم وِرد';
    const roleLabel = WIRD.Auth.getRoleLabel(p.role);
    const offline = WIRD.Auth.isOffline();
    const isVerified = Boolean(authState.user?.email_confirmed_at);
    const syncSt = WIRD.CloudSync?.getStatus?.() || null;
    const syncBadge = getSyncBadgeInfo(syncSt, offline);
    const backup = WIRD.CloudSync?.getPreSyncBackup?.() || null;

    root.innerHTML = `
      <section class="section-header">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('star')} <span>الحساب الشخصي</span></h1>
          <p class="section-subtitle">إدارة بياناتك الشخصية وحالة الجلسة على هذا الجهاز</p>
        </div>
      </section>

      <div class="settings-list">
        <!-- Profile Overview Card -->
        <section class="card account-hero-card">
          <div class="account-avatar-circle" aria-hidden="true">
            ${p.avatar_url
              ? `<img src="${WIRD.Arabic.escapeHtml(p.avatar_url)}" alt="${WIRD.Arabic.escapeHtml(displayName)}" />`
              : `<span>${WIRD.Arabic.escapeHtml(getInitial(displayName, email))}</span>`}
          </div>
          <div style="flex:1;min-width:0;">
            <h2 style="margin:0;font-size:1.18rem;font-weight:800;color:var(--text-primary);overflow-wrap:anywhere;">
              ${WIRD.Arabic.escapeHtml(displayName)}
            </h2>
            <p style="margin:2px 0 0;font-size:0.86rem;color:var(--text-secondary);overflow-wrap:anywhere;" dir="ltr">
              ${WIRD.Arabic.escapeHtml(email)}
            </p>
            <div class="account-meta-badges">
              <span class="pill pill-plum">الدور: ${WIRD.Arabic.escapeHtml(roleLabel)}</span>
              ${isVerified ? '<span class="pill pill-success">بريد مفعّل</span>' : ''}
              <span class="pill ${offline ? 'pill-gold' : 'pill-rose'}">
                ${offline ? 'وضع عدم الاتصال (جلسة محفوظة)' : 'متصل وموثّق'}
              </span>
            </div>
          </div>
        </section>

        ${offline ? `
          <div class="auth-alert is-info" style="margin-bottom:0;">
            أنت تتصفح التطبيق حالياً دون اتصال بالإنترنت باستخدام جلستك المحفوظة؛ تعمل جميع الميزات المحلية بشكل طبيعي، وسيتم التحقق من حالة الحساب تلقائياً بمجرد عودة الاتصال.
          </div>
        ` : `
          <div class="setting-row">
            <div class="setting-info">
              <h4>التحقق من حالة الحساب</h4>
              <p>تحديث بيانات الملف الشخصي والتحقق الفوري من الصلاحيات عبر الخادم</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="account-refresh-btn">تحديث الجلسة</button>
          </div>
        `}

        <!-- Admin Dashboard Shortcut (Admins & Super Admins Only) -->
        ${WIRD.Auth?.isAdmin?.() ? `
          <div class="setting-row" style="border-color:var(--border-accent);background:var(--bg-soft-grad);">
            <div class="setting-info">
              <h4>لوحة الإدارة والتحكم</h4>
              <p>إدارة المستخدمين والأدوار، الإعلانات، البلاغات، وسجل الرقابة</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="account-open-admin-btn">فتح لوحة الإدارة</button>
          </div>
        ` : ''}

        <!-- Cloud Sync Status Card -->
        <section class="card">
          <div class="section-header" style="margin-bottom:10px;">
            <div>
              <h3 style="margin:0;font-size:1rem;">المزامنة السحابية بين أجهزتك</h3>
              <p style="margin:4px 0 0;font-size:0.82rem;color:var(--text-muted);">
                آخر مزامنة: ${WIRD.Arabic.escapeHtml(formatSyncTime(syncSt?.lastSyncedAt))}
              </p>
            </div>
            <span class="pill ${syncBadge.cls}">${WIRD.Arabic.escapeHtml(syncBadge.label)}</span>
          </div>
          <p style="margin:0 0 12px;font-size:0.84rem;color:var(--text-secondary);line-height:1.7;">
            تُحفظ أورادك، موضع قراءة القرآن، الاستماع، الختمات، مواقيت الصلاة، ومتابعة العبادات محلياً أولاً وتُزامن تلقائياً مع حسابك دون فقدان أي بيانات.
            ${backup?.savedAt ? `<br><span style="color:var(--text-muted);font-size:0.78rem;">آخر نسخة احتياطية أمان: ${WIRD.Arabic.escapeHtml(formatSyncTime(backup.savedAt))}</span>` : ''}
            ${syncSt?.lastError ? `<br><span style="color:var(--danger);font-size:0.78rem;">ملاحظة: ${WIRD.Arabic.escapeHtml(syncSt.lastError)}</span>` : ''}
          </p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
            ${syncSt?.conflictPending ? `<button type="button" class="btn btn-primary btn-sm" id="account-resolve-conflict-btn">حل التعارض والدمج</button>` : ''}
            <button type="button" class="btn btn-primary btn-sm" id="account-sync-now-btn" ${offline || syncSt?.syncing ? 'disabled' : ''}>
              ${syncSt?.syncing ? 'جاري المزامنة...' : 'مزامنة الآن'}
            </button>
          </div>
        </section>

        <!-- Edit Display Name -->
        <section class="card">
          <h3 style="margin:0 0 12px;font-size:1rem;">تعديل الاسم الظاهر</h3>
          <form class="auth-form" id="account-name-form">
            <div class="input-group">
              <label class="input-label" for="account-display-name">الاسم</label>
              <input
                type="text"
                id="account-display-name"
                class="input-field"
                maxlength="120"
                required
                value="${WIRD.Arabic.escapeHtml(p.display_name || '')}"
                placeholder="أدخل اسمك الكريم"
              />
            </div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary btn-sm" ${offline ? 'disabled' : ''}>حفظ الاسم</button>
            </div>
          </form>
        </section>

        <!-- Update Password -->
        <section class="card">
          <h3 style="margin:0 0 6px;font-size:1rem;">تحديث كلمة المرور</h3>
          <p style="margin:0 0 12px;font-size:0.82rem;color:var(--text-muted);">
            يمكنك تعيين أو تحديث كلمة مرور لحسابك عندما تكون متصلاً بالإنترنت.
          </p>
          <form class="auth-form" id="account-password-form">
            <div class="input-group">
              <label class="input-label" for="account-new-pwd">كلمة المرور الجديدة</label>
              <input type="password" id="account-new-pwd" class="input-field" minlength="6" required autocomplete="new-password" placeholder="6 أحرف على الأقل" />
            </div>
            <div class="input-group">
              <label class="input-label" for="account-new-pwd2">تأكيد كلمة المرور الجديدة</label>
              <input type="password" id="account-new-pwd2" class="input-field" minlength="6" required autocomplete="new-password" placeholder="أعد إدخال كلمة المرور" />
            </div>
            <div style="display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary btn-sm" ${offline ? 'disabled' : ''}>تحديث كلمة المرور</button>
            </div>
          </form>
        </section>

        <!-- Support & Feedback Card -->
        <section class="card">
          <h3 style="margin:0 0 6px;font-size:1rem;">التواصل والملاحظات</h3>
          <p style="margin:0 0 12px;font-size:0.82rem;color:var(--text-muted);">
            أرسل اقتراحاً أو بلاغاً عن مشكلة تقنية ليصل مباشرة لفريق إدارة وِرد.
          </p>
          <form class="auth-form" id="account-feedback-form">
            <div class="input-group">
              <label class="input-label" for="fb-category">التصنيف</label>
              <select id="fb-category" class="select-field">
                <option value="suggestion">اقتراح تطوير</option>
                <option value="bug">مشكلة تقنية</option>
                <option value="content">ملاحظة على المحتوى</option>
                <option value="account">الحساب والمزامنة</option>
                <option value="other">أخرى</option>
              </select>
            </div>
            <div class="input-group">
              <label class="input-label" for="fb-subject">العنوان</label>
              <input type="text" id="fb-subject" class="input-field" maxlength="180" required placeholder="ملخص مختصر للرسالة" />
            </div>
            <div class="input-group">
              <label class="input-label" for="fb-message">التفاصيل</label>
              <textarea id="fb-message" class="input-field" rows="3" maxlength="3000" required placeholder="اشرح ملاحظتك أو اقتراحك بوضوح..."></textarea>
            </div>
            <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" id="account-my-feedback-btn" ${offline ? 'disabled' : ''}>رسائلي السابقة</button>
              <button type="submit" class="btn btn-primary btn-sm" ${offline ? 'disabled' : ''}>إرسال الملاحظة</button>
            </div>
          </form>
        </section>

        <!-- Sign Out -->
        <div class="setting-row">
          <div class="setting-info">
            <h4>تسجيل الخروج</h4>
            <p>تبقى أورادك وقراءاتك الحالية محفوظة على هذا الجهاز دون حذف</p>
          </div>
          <button type="button" class="btn btn-danger btn-sm" id="account-signout-btn">تسجيل الخروج</button>
        </div>
      </div>
    `;

    root.querySelector('#account-refresh-btn')?.addEventListener('click', async () => {
      const ok = await WIRD.Auth.verifySessionNow({ quiet: false });
      if (ok) WIRD.Notify.toast('تم تحديث بيانات الحساب والتحقق من الجلسة', 'success');
    });

    root.querySelector('#account-open-admin-btn')?.addEventListener('click', () => {
      WIRD.Router.navigate('admin');
    });

    root.querySelector('#account-feedback-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await WIRD.AdminService.submitFeedback({
          category: document.getElementById('fb-category')?.value || 'suggestion',
          subject: document.getElementById('fb-subject')?.value || '',
          message: document.getElementById('fb-message')?.value || ''
        });
        WIRD.Notify.toast('تم إرسال رسالتك إلى الإدارة بنجاح، جزاك الله خيراً', 'success');
        e.target.reset();
      } catch (err) {
        WIRD.Notify.toast(err?.message || 'تعذر إرسال الرسالة', 'warning');
      }
    });

    root.querySelector('#account-my-feedback-btn')?.addEventListener('click', async () => {
      try {
        const items = await WIRD.AdminService.listMyFeedback();
        const stLabels = { new: 'جديد', in_review: 'قيد المراجعة', resolved: 'تم الحل', closed: 'مغلق' };
        WIRD.UI.openModal({
          title: 'رسائلي السابقة للإدارة',
          bodyHtml: !items.length
            ? '<p style="margin:0;color:var(--text-muted);">لم تقم بإرسال أي ملاحظات بعد.</p>'
            : `<div style="display:grid;gap:10px;max-height:55vh;overflow:auto;">${items.map((f) => `
                <div style="padding:10px 12px;border-radius:var(--radius-md);background:var(--bg-surface-muted);">
                  <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
                    <strong style="font-size:0.9rem;">${WIRD.Arabic.escapeHtml(f.subject)}</strong>
                    <span class="pill pill-plum">${WIRD.Arabic.escapeHtml(stLabels[f.status] || f.status)}</span>
                  </div>
                  <p style="margin:6px 0 0;font-size:0.82rem;color:var(--text-secondary);">${WIRD.Arabic.escapeHtml(f.message)}</p>
                  ${f.admin_note ? `<div style="margin-top:8px;padding:8px;border-radius:var(--radius-sm);background:var(--bg-soft-grad);font-size:0.8rem;"><strong>رد الإدارة:</strong> ${WIRD.Arabic.escapeHtml(f.admin_note)}</div>` : ''}
                </div>
              `).join('')}</div>`,
          actionsHtml: '<button type="button" class="btn btn-secondary btn-sm" id="close-my-fb-modal">إغلاق</button>',
          onMount: () => document.getElementById('close-my-fb-modal')?.addEventListener('click', WIRD.UI.closeModal)
        });
      } catch (err) {
        WIRD.Notify.toast(err?.message || 'تعذر تحميل الرسائل', 'warning');
      }
    });

    root.querySelector('#account-resolve-conflict-btn')?.addEventListener('click', () => {
      WIRD.CloudSync?.showConflictModal?.();
    });

    root.querySelector('#account-sync-now-btn')?.addEventListener('click', async () => {
      if (!WIRD.CloudSync?.syncNow) return;
      const res = await WIRD.CloudSync.syncNow({ interactive: true });
      if (res?.ok && (res.action === 'noop' || res.action === 'pushed' || res.action === 'pulled')) {
        WIRD.Notify.toast('بياناتك محدثة ومتزامنة مع السحابة', 'success');
      }
    });

    root.querySelector('#account-name-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const val = document.getElementById('account-display-name')?.value || '';
      const res = await WIRD.Auth.updateDisplayName(val);
      if (res.ok) {
        WIRD.Notify.toast('تم تحديث الاسم بنجاح', 'success');
        render();
      } else {
        WIRD.Notify.toast(res.error || 'تعذر تحديث الاسم', 'warning');
      }
    });

    root.querySelector('#account-password-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const p1 = document.getElementById('account-new-pwd')?.value || '';
      const p2 = document.getElementById('account-new-pwd2')?.value || '';
      if (p1 !== p2) {
        WIRD.Notify.toast('كلمتا المرور غير متطابقتين', 'warning');
        return;
      }
      const res = await WIRD.Auth.updatePassword(p1);
      if (res.ok) {
        WIRD.Notify.toast(res.message, 'success');
        e.target.reset();
      } else {
        WIRD.Notify.toast(res.error || 'تعذر تحديث كلمة المرور', 'warning');
      }
    });

    root.querySelector('#account-signout-btn')?.addEventListener('click', () => {
      WIRD.UI.confirmModal({
        title: 'تأكيد تسجيل الخروج',
        message: 'هل تريد تسجيل الخروج من هذا الحساب؟ ستبقى بياناتك المحلية الحالية محفوظة على جهازك.',
        confirmLabel: 'تسجيل الخروج',
        danger: true,
        onConfirm: async () => {
          await WIRD.Auth.signOut();
          WIRD.Notify.toast('تم تسجيل الخروج');
        }
      });
    });
  }

  WIRD.Pages.Account = { render };
})(window);
