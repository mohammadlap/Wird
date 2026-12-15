/* ==========================================================================
   WIRD | وِرد — Personal Account Page (Profile, Session Status & Sign Out)
   Note: Cloud Sync (Phase 3) & Admin Dashboard (Phase 4) are intentionally separate.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let unsubAuth = null;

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

    const p = authState.profile || {};
    const email = p.email || authState.user?.email || '';
    const displayName = p.display_name || email.split('@')[0] || 'مستخدم وِرد';
    const roleLabel = WIRD.Auth.getRoleLabel(p.role);
    const offline = WIRD.Auth.isOffline();
    const isVerified = Boolean(authState.user?.email_confirmed_at);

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
