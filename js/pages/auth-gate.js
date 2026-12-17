/* ==========================================================================
   WIRD | وِرد — Auth Gate Page (Sign In, Sign Up, Email Confirmation,
   Password Recovery & Google OAuth UI)
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  WIRD.Pages = WIRD.Pages || {};

  let activeTab = 'login'; // 'login' | 'signup' | 'forgot'
  let busy = false;
  let noticeMsg = '';
  let noticeKind = 'info'; // 'info' | 'success' | 'error'
  let showPassword = false;
  let unsubAuth = null;

  const GOOGLE_SVG =
    '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"/><path fill="#4285F4" d="M21.4 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.5-2.2 3.2l3.4 2.6c2-1.8 2.8-4.6 2.8-8.1z"/><path fill="#FBBC05" d="M6.4 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3L3 7.1C2.4 8.6 2 10.2 2 12s.4 3.4 1 4.9l3.4-2.6z"/><path fill="#34A853" d="M12 21.8c2.6 0 4.9-.9 6.5-2.4l-3.4-2.6c-.9.6-2 .9-3.1.9-2.4 0-4.4-1.6-5.1-3.8L3.5 16.5c1.6 3.1 4.8 5.3 8.5 5.3z"/></svg>';

  const EYE_SVG =
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';

  function renderLoadingCard() {
    return `
      <div class="auth-gate-card">
        <div class="auth-brand-hero">
          <div class="auth-brand-logo"><img src="./assets/icons/logo.svg" alt="شعار وِرد" /></div>
          <h1 class="auth-brand-title">وِرد | WIRD</h1>
          <p class="auth-brand-subtitle">جاري التحقق من جلستك وحفظ أمان حسابك...</p>
        </div>
        <div class="auth-alert is-info" style="text-align:center;margin-bottom:0;">
          ⏳ لحظات من فضلك...
        </div>
      </div>
    `;
  }

  function renderConfirmationView(authState) {
    const email = authState.pendingEmail || '';
    return `
      <div class="auth-alert is-info">
        <strong>تفعيل البريد الإلكتروني مطلوب</strong><br />
        تم إرسال رابط التفعيل إلى: <strong>${WIRD.Arabic.escapeHtml(email || 'بريدك الإلكتروني')}</strong>.<br />
        يرجى فتح الرسالة والضغط على رابط التأكيد، ثم العودة لتسجيل الدخول.
      </div>
      <div class="auth-form">
        <button type="button" class="btn btn-primary auth-submit-btn" id="auth-back-to-login-btn" ${busy ? 'disabled' : ''}>
          تم التأكيد — تسجيل الدخول الآن
        </button>
        <button type="button" class="btn btn-secondary auth-submit-btn" id="auth-resend-btn" ${busy ? 'disabled' : ''}>
          ${busy ? 'جاري الإرسال...' : 'إعادة إرسال رابط التفعيل'}
        </button>
        <button type="button" class="auth-link-btn" id="auth-switch-other-btn" style="text-align:center;margin-top:4px;">
          استخدام بريد إلكتروني آخر
        </button>
        ${renderGuestEntry()}
      </div>
    `;
  }

  function renderDisabledView(authState) {
    return `
      <div class="auth-alert is-error">
        <strong>الحساب غير نشط</strong><br />
        ${WIRD.Arabic.escapeHtml(authState.disabledReason || 'تم تعطيل هذا الحساب من قِبل الإدارة.')}
      </div>
      <div class="auth-form">
        <button type="button" class="btn btn-primary auth-submit-btn" id="auth-switch-other-btn">
          تسجيل الدخول بحساب آخر
        </button>
      </div>
    `;
  }

  function renderRecoveryView() {
    const inputType = showPassword ? 'text' : 'password';
    return `
      <div class="auth-alert is-info">
        أدخل كلمة المرور الجديدة لحسابك ثم اضغط حفظ للدخول مباشرةً.
      </div>
      <form class="auth-form" id="auth-recovery-form">
        <div class="input-group">
          <label class="input-label" for="auth-rec-pwd">كلمة المرور الجديدة</label>
          <div class="auth-password-wrap">
            <input type="${inputType}" id="auth-rec-pwd" class="input-field" minlength="6" required autocomplete="new-password" placeholder="6 أحرف على الأقل" />
            <button type="button" class="auth-eye-btn" data-toggle-pwd aria-label="إظهار أو إخفاء كلمة المرور">${EYE_SVG}</button>
          </div>
        </div>
        ${WIRD.UI.passwordStrengthHtml('auth-rec-strength')}
        <div class="input-group">
          <label class="input-label" for="auth-rec-pwd2">تأكيد كلمة المرور الجديدة</label>
          <div class="auth-password-wrap">
            <input type="${inputType}" id="auth-rec-pwd2" class="input-field" minlength="6" required autocomplete="new-password" placeholder="أعد كتابة كلمة المرور" />
            <button type="button" class="auth-eye-btn" data-toggle-pwd aria-label="إظهار أو إخفاء كلمة المرور">${EYE_SVG}</button>
          </div>
        </div>
        <button type="submit" class="btn btn-primary auth-submit-btn" ${busy ? 'disabled' : ''}>
          ${busy ? 'جاري الحفظ...' : 'حفظ كلمة المرور الجديدة'}
        </button>
      </form>
    `;
  }

  function renderForgotView() {
    return `
      <div class="auth-alert is-info" style="margin-bottom:14px;">
        أدخل بريدك الإلكتروني المسجّل وسنرسل لك رابطاً آمناً لإعادة تعيين كلمة المرور.
      </div>
      <form class="auth-form" id="auth-forgot-form">
        <div class="input-group">
          <label class="input-label" for="auth-forgot-email">البريد الإلكتروني</label>
          <input type="email" inputmode="email" autocapitalize="none" spellcheck="false" id="auth-forgot-email" class="input-field" required autocomplete="email" placeholder="example@email.com" dir="ltr" />
        </div>
        <button type="submit" class="btn btn-primary auth-submit-btn" ${busy ? 'disabled' : ''}>
          ${busy ? 'جاري الإرسال...' : 'إرسال رابط الاستعادة'}
        </button>
        <button type="button" class="auth-link-btn" id="auth-forgot-back-btn" style="text-align:center;margin-top:4px;">
          العودة إلى تسجيل الدخول
        </button>
      </form>
    `;
  }

  function renderLoginOrSignupView() {
    const inputType = showPassword ? 'text' : 'password';
    const isSignup = activeTab === 'signup';

    return `
      <div class="auth-mode-tabs" role="tablist" aria-label="تسجيل الدخول أو إنشاء حساب">
        <button type="button" role="tab" aria-selected="${!isSignup}" class="auth-mode-tab ${!isSignup ? 'is-active' : ''}" data-auth-tab="login">تسجيل الدخول</button>
        <button type="button" role="tab" aria-selected="${isSignup}" class="auth-mode-tab ${isSignup ? 'is-active' : ''}" data-auth-tab="signup">إنشاء حساب</button>
      </div>

      <button type="button" class="auth-google-btn" id="auth-google-btn" ${busy ? 'disabled' : ''}>
        ${GOOGLE_SVG}
        <span>${isSignup ? 'التسجيل عبر Google' : 'المتابعة باستخدام Google'}</span>
      </button>

      <div class="auth-divider">أو عبر البريد الإلكتروني</div>

      ${isSignup ? `
        <form class="auth-form" id="auth-signup-form">
          <div class="input-group">
            <label class="input-label" for="auth-signup-name">الاسم الكريم</label>
            <input type="text" id="auth-signup-name" class="input-field" maxlength="120" required autocomplete="name" placeholder="مثال: محمد الشيخ" />
          </div>
          <div class="input-group">
            <label class="input-label" for="auth-signup-email">البريد الإلكتروني</label>
            <input type="email" inputmode="email" autocapitalize="none" spellcheck="false" id="auth-signup-email" class="input-field" required autocomplete="email" placeholder="name@example.com" dir="ltr" />
          </div>
          <div class="input-group">
            <label class="input-label" for="auth-signup-pwd">كلمة المرور</label>
            <div class="auth-password-wrap">
              <input type="${inputType}" id="auth-signup-pwd" class="input-field" minlength="6" required autocomplete="new-password" placeholder="6 أحرف على الأقل" />
              <button type="button" class="auth-eye-btn" data-toggle-pwd aria-label="إظهار أو إخفاء كلمة المرور">${EYE_SVG}</button>
            </div>
          </div>
          ${WIRD.UI.passwordStrengthHtml('auth-signup-strength')}
          <div class="input-group">
            <label class="input-label" for="auth-signup-pwd2">تأكيد كلمة المرور</label>
            <div class="auth-password-wrap">
              <input type="${inputType}" id="auth-signup-pwd2" class="input-field" minlength="6" required autocomplete="new-password" placeholder="أعد إدخال كلمة المرور" />
              <button type="button" class="auth-eye-btn" data-toggle-pwd aria-label="إظهار أو إخفاء كلمة المرور">${EYE_SVG}</button>
            </div>
          </div>
          <button type="submit" class="btn btn-primary auth-submit-btn" ${busy ? 'disabled' : ''}>
            ${busy ? 'جاري إنشاء الحساب...' : 'إنشاء الحساب'}
          </button>
        </form>
      ` : `
        <form class="auth-form" id="auth-login-form">
          <div class="input-group">
            <label class="input-label" for="auth-login-email">البريد الإلكتروني</label>
            <input type="email" inputmode="email" autocapitalize="none" spellcheck="false" id="auth-login-email" class="input-field" required autocomplete="email" placeholder="name@example.com" dir="ltr" />
          </div>
          <div class="input-group">
            <label class="input-label" for="auth-login-pwd">كلمة المرور</label>
            <div class="auth-password-wrap">
              <input type="${inputType}" id="auth-login-pwd" class="input-field" required autocomplete="current-password" placeholder="أدخل كلمة المرور" />
              <button type="button" class="auth-eye-btn" data-toggle-pwd aria-label="إظهار أو إخفاء كلمة المرور">${EYE_SVG}</button>
            </div>
          </div>
          <div class="auth-inline-row">
            <button type="button" class="auth-link-btn" id="auth-goto-forgot-btn">نسيت كلمة المرور؟</button>
          </div>
          <button type="submit" class="btn btn-primary auth-submit-btn" ${busy ? 'disabled' : ''}>
            ${busy ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول'}
          </button>
        </form>
      `}
    `;
  }

  function renderGuestEntry() {
    return `
      <button type="button" class="auth-guest-btn" id="auth-guest-btn" ${busy ? 'disabled' : ''}>
        المتابعة كضيف دون حساب
      </button>
      <p class="auth-guest-note">استخدم المسبحة والأذكار وكل أقسام التطبيق فوراً. بياناتك تبقى على هذا الجهاز، ويمكنك تسجيل الدخول لاحقاً للمزامنة دون فقدانها.</p>
    `;
  }

  function render() {
    const root = document.getElementById('auth-gate-root');
    if (!root) return;

    const authState = WIRD.Auth?.getState?.() || { status: 'loading' };
    const canEnter = authState.status === 'authenticated' || authState.status === 'guest';

    document.body.classList.toggle('is-auth-locked', !canEnter);
    root.hidden = canEnter;

    if (canEnter) {
      root.innerHTML = '';
      return;
    }

    if (!unsubAuth && WIRD.Auth?.subscribe) {
      unsubAuth = WIRD.Auth.subscribe(() => {
        render();
      });
    }

    if (authState.status === 'loading') {
      root.innerHTML = renderLoadingCard();
      return;
    }

    const theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const effectiveAlert = noticeMsg || authState.error || authState.infoMessage || '';
    const effectiveKind = noticeMsg
      ? noticeKind
      : authState.error
        ? 'error'
        : authState.infoMessage
          ? 'success'
          : 'info';

    let innerHtml = '';
    if (authState.status === 'awaiting_confirmation') {
      innerHtml = renderConfirmationView(authState);
    } else if (authState.status === 'disabled') {
      innerHtml = renderDisabledView(authState);
    } else if (authState.status === 'recovery') {
      innerHtml = renderRecoveryView();
    } else if (activeTab === 'forgot') {
      innerHtml = renderForgotView();
    } else {
      innerHtml = renderLoginOrSignupView();
    }

    root.innerHTML = `
      <div class="auth-gate-topbar">
        <span class="pill pill-rose">بوابة الدخول الآمنة</span>
        <button type="button" class="btn btn-secondary btn-sm btn-pill" id="auth-theme-toggle-btn">
          ${WIRD.UI.icon(theme === 'dark' ? 'sun' : 'moon')}
          <span>${theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}</span>
        </button>
      </div>

      <section class="auth-gate-card" aria-label="تسجيل الدخول إلى تطبيق وِرد">
        <div class="auth-brand-hero">
          <div class="auth-brand-logo"><img src="./assets/icons/logo.svg" alt="شعار وِرد" /></div>
          <h1 class="auth-brand-title">وِرد | WIRD</h1>
          <p class="auth-brand-subtitle">طريقك إلى الطمأنينة — ابدأ فوراً كضيف أو سجل دخولك للمزامنة، مع حفظ بياناتك محلياً والعمل دون إنترنت</p>
          <div class="auth-feature-chips" aria-label="مزايا التطبيق">
            <span class="auth-feature-chip">مسبحة ذكية</span>
            <span class="auth-feature-chip">أذكار يومية</span>
            <span class="auth-feature-chip">يعمل دون إنترنت</span>
          </div>
        </div>

        ${effectiveAlert && authState.status !== 'awaiting_confirmation' && authState.status !== 'disabled' ? `
          <div class="auth-alert is-${effectiveKind}" role="alert">${WIRD.Arabic.escapeHtml(effectiveAlert)}</div>
        ` : ''}

        ${innerHtml}

        ${authState.status === 'unauthenticated' && activeTab !== 'forgot' ? renderGuestEntry() : ''}

        <p class="auth-footnote">
          بياناتك وأورادك الحالية المحفوظة على هذا الجهاز تبقى محفوظة بالكامل دون حذف.
        </p>
        <div class="auth-legal-links">
          <button type="button" data-legal-open="privacy">الخصوصية</button>
          <button type="button" data-legal-open="terms">شروط الاستخدام</button>
        </div>
      </section>
    `;

    bindEvents(root);
  }

  function bindEvents(root) {
    root.querySelector('#auth-guest-btn')?.addEventListener('click', () => {
      noticeMsg = '';
      const res = WIRD.Auth.enterAsGuest();
      if (res?.ok) {
        WIRD.Notify?.toast?.('أهلاً بك في وِرد. بياناتك محفوظة على هذا الجهاز، وسجل الدخول متى شئت للمزامنة.', 'success', 4200);
        WIRD.Router?.navigate?.('home');
      }
      render();
    });

    root.querySelectorAll('[data-legal-open]').forEach((btn) => {
      btn.addEventListener('click', () => WIRD.UI.openLegalModal(btn.getAttribute('data-legal-open')));
    });

    WIRD.UI.bindPasswordStrength(
      root.querySelector('#auth-signup-pwd'),
      root.querySelector('#auth-signup-strength')
    );
    WIRD.UI.bindPasswordStrength(
      root.querySelector('#auth-rec-pwd'),
      root.querySelector('#auth-rec-strength')
    );

    root.querySelector('#auth-theme-toggle-btn')?.addEventListener('click', () => {
      const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
      WIRD.App?.applyTheme?.(current === 'dark' ? 'light' : 'dark');
      render();
    });

    root.querySelectorAll('[data-auth-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.getAttribute('data-auth-tab');
        noticeMsg = '';
        WIRD.Auth.clearPendingStatus();
        render();
      });
    });

    root.querySelectorAll('[data-toggle-pwd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        // Toggle in place so typed values are not lost by a re-render.
        showPassword = !showPassword;
        root.querySelectorAll('.auth-password-wrap .input-field').forEach((input) => {
          input.type = showPassword ? 'text' : 'password';
        });
      });
    });

    root.querySelector('#auth-goto-forgot-btn')?.addEventListener('click', () => {
      activeTab = 'forgot';
      noticeMsg = '';
      render();
    });

    root.querySelector('#auth-forgot-back-btn')?.addEventListener('click', () => {
      activeTab = 'login';
      noticeMsg = '';
      render();
    });

    root.querySelector('#auth-google-btn')?.addEventListener('click', async () => {
      busy = true;
      noticeMsg = '';
      render();
      const res = await WIRD.Auth.signInWithGoogle();
      busy = false;
      if (!res.ok) {
        noticeMsg = res.error;
        noticeKind = 'error';
      }
      render();
    });

    root.querySelector('#auth-login-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('auth-login-email')?.value || '';
      const password = document.getElementById('auth-login-pwd')?.value || '';
      busy = true;
      noticeMsg = '';
      render();
      const res = await WIRD.Auth.signInWithPassword({ email, password });
      busy = false;
      if (!res.ok && !res.needsEmailConfirmation) {
        noticeMsg = res.error || '';
        noticeKind = 'error';
      }
      render();
    });

    root.querySelector('#auth-signup-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fullName = document.getElementById('auth-signup-name')?.value || '';
      const email = document.getElementById('auth-signup-email')?.value || '';
      const password = document.getElementById('auth-signup-pwd')?.value || '';
      const password2 = document.getElementById('auth-signup-pwd2')?.value || '';

      if (password !== password2) {
        noticeMsg = 'كلمتا المرور غير متطابقتين.';
        noticeKind = 'error';
        render();
        return;
      }

      busy = true;
      noticeMsg = '';
      render();
      const res = await WIRD.Auth.signUp({ fullName, email, password });
      busy = false;
      if (!res.ok) {
        noticeMsg = res.error;
        noticeKind = 'error';
      } else if (res.message) {
        noticeMsg = res.message;
        noticeKind = 'success';
      }
      render();
    });

    root.querySelector('#auth-forgot-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = document.getElementById('auth-forgot-email')?.value || '';
      busy = true;
      noticeMsg = '';
      render();
      const res = await WIRD.Auth.sendPasswordReset(email);
      busy = false;
      if (res.ok) {
        noticeMsg = res.message;
        noticeKind = 'success';
        activeTab = 'login';
      } else {
        noticeMsg = res.error;
        noticeKind = 'error';
      }
      render();
    });

    root.querySelector('#auth-recovery-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const p1 = document.getElementById('auth-rec-pwd')?.value || '';
      const p2 = document.getElementById('auth-rec-pwd2')?.value || '';
      if (p1 !== p2) {
        noticeMsg = 'كلمتا المرور غير متطابقتين.';
        noticeKind = 'error';
        render();
        return;
      }
      busy = true;
      noticeMsg = '';
      render();
      const res = await WIRD.Auth.updatePassword(p1);
      busy = false;
      if (res.ok) {
        WIRD.Notify?.toast?.(res.message, 'success');
      } else {
        noticeMsg = res.error;
        noticeKind = 'error';
        render();
      }
    });

    root.querySelector('#auth-resend-btn')?.addEventListener('click', async () => {
      busy = true;
      noticeMsg = '';
      render();
      const res = await WIRD.Auth.resendConfirmationEmail();
      busy = false;
      if (res.ok) {
        WIRD.Notify?.toast?.(res.message, 'success');
      } else {
        noticeMsg = res.error;
        noticeKind = 'error';
      }
      render();
    });

    root.querySelector('#auth-back-to-login-btn')?.addEventListener('click', () => {
      activeTab = 'login';
      noticeMsg = '';
      WIRD.Auth.clearPendingStatus();
      render();
    });

    root.querySelector('#auth-switch-other-btn')?.addEventListener('click', async () => {
      activeTab = 'login';
      noticeMsg = '';
      await WIRD.Auth.signOut();
      render();
    });
  }

  WIRD.Pages.AuthGate = { render };
})(window);
