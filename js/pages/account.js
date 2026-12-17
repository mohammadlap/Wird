/* ==========================================================================
   WIRD | وِرد — Personal Account Page (Matched Reference UI)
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

  function getSyncSummary(syncSt, offline) {
    if (!syncSt) return { short: 'جاهزة', stripText: 'جاهزة للمزامنة', stripCls: 'is-synced' };
    if (syncSt.syncing) return { short: 'جارية...', stripText: 'جاري المزامنة الآن...', stripCls: 'is-pending' };
    if (syncSt.conflictPending) return { short: 'يتطلب دمجاً', stripText: 'يوجد تعارض يحتاج لاختيارك', stripCls: 'is-warn' };
    if (syncSt.status === 'error') {
      return {
        short: 'تعذرت',
        stripText: `آخر مزامنة: ${formatSyncTime(syncSt.lastSyncedAt)} (تعذرت المزامنة)`,
        stripCls: 'is-warn'
      };
    }
    if (offline && syncSt.pendingChanges) {
      return { short: 'معلّقة', stripText: 'بانتظار عودة الاتصال للمزامنة', stripCls: 'is-pending' };
    }
    if (syncSt.pendingChanges) {
      return { short: 'تغييرات معلّقة', stripText: `آخر مزامنة: ${formatSyncTime(syncSt.lastSyncedAt)} (تغييرات معلّقة)`, stripCls: 'is-pending' };
    }
    if (syncSt.lastSyncedAt) {
      return { short: 'متزامنة', stripText: `آخر مزامنة: ${formatSyncTime(syncSt.lastSyncedAt)}`, stripCls: 'is-synced' };
    }
    return { short: 'غير مكتملة', stripText: 'آخر مزامنة: لم تتم بعد', stripCls: 'is-pending' };
  }

  function getInitial(name, email) {
    const src = String(name || email || 'و').trim();
    return src.charAt(0).toUpperCase();
  }

  function openEditNameModal(currentName) {
    WIRD.UI.openModal({
      title: 'تعديل الاسم الظاهر',
      bodyHtml: `
        <form class="auth-form" id="account-name-form">
          <div class="input-group">
            <label class="input-label" for="account-display-name">الاسم الظاهر</label>
            <input
              type="text"
              id="account-display-name"
              class="input-field"
              maxlength="120"
              required
              value="${WIRD.Arabic.escapeHtml(currentName || '')}"
              placeholder="أدخل اسمك الكريم"
            />
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-secondary btn-sm" id="account-name-cancel">إلغاء</button>
            <button type="submit" class="btn btn-primary btn-sm">حفظ الاسم</button>
          </div>
        </form>
      `,
      onMount: () => {
        document.getElementById('account-name-cancel')?.addEventListener('click', WIRD.UI.closeModal);
        document.getElementById('account-name-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const val = document.getElementById('account-display-name')?.value || '';
          const res = await WIRD.Auth.updateDisplayName(val);
          if (res.ok) {
            WIRD.UI.closeModal();
            WIRD.Notify.toast('تم تحديث الاسم بنجاح', 'success');
            render();
          } else {
            WIRD.Notify.toast(res.error || 'تعذر تحديث الاسم', 'warning');
          }
        });
      }
    });
  }

  function openUpdatePasswordModal() {
    WIRD.UI.openModal({
      title: 'تحديث كلمة المرور',
      bodyHtml: `
        <p style="margin:0 0 10px;font-size:0.84rem;color:var(--text-muted);">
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
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-secondary btn-sm" id="account-pwd-cancel">إلغاء</button>
            <button type="submit" class="btn btn-primary btn-sm">تحديث كلمة المرور</button>
          </div>
        </form>
      `,
      onMount: () => {
        document.getElementById('account-pwd-cancel')?.addEventListener('click', WIRD.UI.closeModal);
        document.getElementById('account-password-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const p1 = document.getElementById('account-new-pwd')?.value || '';
          const p2 = document.getElementById('account-new-pwd2')?.value || '';
          if (p1 !== p2) {
            WIRD.Notify.toast('كلمتا المرور غير متطابقتين', 'warning');
            return;
          }
          const res = await WIRD.Auth.updatePassword(p1);
          if (res.ok) {
            WIRD.UI.closeModal();
            WIRD.Notify.toast(res.message, 'success');
          } else {
            WIRD.Notify.toast(res.error || 'تعذر تحديث كلمة المرور', 'warning');
          }
        });
      }
    });
  }

  function openFeedbackModal(offline) {
    WIRD.UI.openModal({
      title: 'التواصل والملاحظات',
      bodyHtml: `
        <p style="margin:0 0 10px;font-size:0.84rem;color:var(--text-muted);">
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
      `,
      onMount: () => {
        document.getElementById('account-feedback-form')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          try {
            await WIRD.AdminService.submitFeedback({
              category: document.getElementById('fb-category')?.value || 'suggestion',
              subject: document.getElementById('fb-subject')?.value || '',
              message: document.getElementById('fb-message')?.value || ''
            });
            WIRD.UI.closeModal();
            WIRD.Notify.toast('تم إرسال رسالتك إلى الإدارة بنجاح، جزاك الله خيراً', 'success');
          } catch (err) {
            WIRD.Notify.toast(err?.message || 'تعذر إرسال الرسالة', 'warning');
          }
        });

        document.getElementById('account-my-feedback-btn')?.addEventListener('click', async () => {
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
      }
    });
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
    const syncInfo = getSyncSummary(syncSt, offline);

    root.innerHTML = `
      <section class="section-header" style="margin-bottom:14px;">
        <div>
          <h1 class="section-title">${WIRD.UI.icon('star')} <span>الحساب الشخصي</span></h1>
        </div>
      </section>

      <div class="acc-stack">
        <!-- Hero Profile Card -->
        <section class="acc-hero-card">
          <div class="acc-hero-top">
            <div class="acc-avatar-wrap">
              <div class="acc-avatar-circle" aria-hidden="true">
                ${p.avatar_url
                  ? `<img src="${WIRD.Arabic.escapeHtml(p.avatar_url)}" alt="${WIRD.Arabic.escapeHtml(displayName)}" />`
                  : `<span>${WIRD.Arabic.escapeHtml(getInitial(displayName, email))}</span>`}
              </div>
              <span class="acc-avatar-badge" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
              </span>
            </div>
            <div class="acc-hero-info">
              <h2>${WIRD.Arabic.escapeHtml(displayName)}</h2>
              <p class="acc-hero-email" dir="ltr">${WIRD.Arabic.escapeHtml(email)}</p>
              <div class="account-meta-badges">
                <span class="pill pill-berry">الدور: ${WIRD.Arabic.escapeHtml(roleLabel)}</span>
                ${isVerified ? '<span class="pill pill-success">✓ بريد مفعّل</span>' : ''}
                <span class="pill ${offline ? 'pill-gold' : 'pill-success'}">
                  ${offline ? 'دون اتصال' : '● متصل وموثّق'}
                </span>
              </div>
            </div>
          </div>

          <div class="acc-meta-strip">
            <div>الحالة: <strong>${p.status === 'disabled' ? 'معطّل' : 'نشط'}</strong></div>
            <div>المزامنة: <strong>${WIRD.Arabic.escapeHtml(syncInfo.short)}</strong></div>
            <div>الجلسة: <strong>${offline ? 'محفوظة' : 'صالحة'}</strong></div>
          </div>
        </section>

        ${offline ? `
          <div class="auth-alert is-info" style="margin-bottom:0;">
            أنت تتصفح التطبيق حالياً دون اتصال بالإنترنت باستخدام جلستك المحفوظة؛ تعمل جميع الميزات المحلية بشكل طبيعي.
          </div>
        ` : ''}

        <!-- Admin Dashboard Shortcut (Admins & Super Admins Only) -->
        ${WIRD.Auth?.isAdmin?.() ? `
          <section class="acc-feature-card">
            <div class="acc-feature-head">
              <div class="acc-feature-ico" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              </div>
              <div>
                <h3>لوحة الإدارة والتحكم</h3>
                <p>إدارة المستخدمين والأدوار، الإعلانات، البلاغات، وسجل الرقابة</p>
              </div>
            </div>
            <button type="button" class="acc-cta-plum" id="account-open-admin-btn">
              <span>فتح لوحة الإدارة</span>
              <span aria-hidden="true">‹</span>
            </button>
          </section>
        ` : ''}

        <!-- Cloud Sync Status Card -->
        <section class="acc-feature-card">
          <div class="acc-feature-head">
            <div class="acc-feature-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>
            </div>
            <div>
              <h3>المزامنة السحابية بين أجهزتك</h3>
              <p>تُحفظ أورادك، موضع قراءة القرآن، الاستماع، الختمات، ومواقيت الصلاة محلياً وتُزامن مع حسابك تلقائياً.</p>
            </div>
          </div>

          <div class="acc-sync-strip ${syncInfo.stripCls}">
            <span>${WIRD.Arabic.escapeHtml(syncInfo.stripText)}</span>
          </div>

          ${syncSt?.conflictPending ? `
            <button type="button" class="btn btn-secondary btn-sm" id="account-resolve-conflict-btn">حل التعارض والدمج</button>
          ` : ''}

          <button type="button" class="acc-cta-plum" id="account-sync-now-btn" ${offline || syncSt?.syncing ? 'disabled' : ''}>
            <span>${syncSt?.syncing ? 'جاري المزامنة...' : 'مزامنة الآن'}</span>
          </button>
        </section>

        <!-- Account & Security Grouped Card -->
        <h3 class="acc-group-title">إدارة الحساب والأمان</h3>
        <section class="acc-group-card">
          <button type="button" class="acc-list-row" id="account-edit-name-row" ${offline ? 'disabled' : ''}>
            <span class="acc-list-row-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
            </span>
            <span class="acc-list-row-copy">
              <strong>تعديل الاسم الظاهر</strong>
              <small dir="ltr" style="text-align:right;">${WIRD.Arabic.escapeHtml(displayName)}</small>
            </span>
            <span class="acc-list-chevron" aria-hidden="true">‹</span>
          </button>

          <button type="button" class="acc-list-row" id="account-edit-pwd-row" ${offline ? 'disabled' : ''}>
            <span class="acc-list-row-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>
            </span>
            <span class="acc-list-row-copy">
              <strong>تحديث كلمة المرور</strong>
              <small>أمان الحساب</small>
            </span>
            <span class="acc-list-chevron" aria-hidden="true">‹</span>
          </button>

          <button type="button" class="acc-list-row" id="account-refresh-btn" ${offline ? 'disabled' : ''}>
            <span class="acc-list-row-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
            </span>
            <span class="acc-list-row-copy">
              <strong>التحقق من حالة الجلسة</strong>
              <small>تحديث بيانات الجلسة الحالية</small>
            </span>
            <span class="pill ${offline ? 'pill-gold' : 'pill-success'}" style="font-size:0.72rem;">${offline ? 'محفوظة' : 'نشطة'}</span>
            <span class="acc-list-chevron" aria-hidden="true">‹</span>
          </button>
        </section>

        <!-- Support & Feedback Grouped Card -->
        <h3 class="acc-group-title">الدعم والملاحظات</h3>
        <section class="acc-group-card">
          <button type="button" class="acc-list-row" id="account-open-feedback-row">
            <span class="acc-list-row-ico" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            </span>
            <span class="acc-list-row-copy">
              <strong>التواصل والملاحظات</strong>
              <small>أرسل اقتراحاً أو بلاغاً عن مشكلة تقنية لفريق إدارة وِرد</small>
            </span>
            <span class="acc-list-chevron" aria-hidden="true">‹</span>
          </button>
        </section>

        <!-- Sign Out -->
        <button type="button" class="acc-signout-bar" id="account-signout-btn">
          <span>تسجيل الخروج</span>
        </button>
      </div>
    `;

    root.querySelector('#account-open-admin-btn')?.addEventListener('click', () => {
      WIRD.Router.navigate('admin');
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

    root.querySelector('#account-edit-name-row')?.addEventListener('click', () => {
      if (offline) return;
      openEditNameModal(p.display_name || displayName);
    });

    root.querySelector('#account-edit-pwd-row')?.addEventListener('click', () => {
      if (offline) return;
      openUpdatePasswordModal();
    });

    root.querySelector('#account-refresh-btn')?.addEventListener('click', async () => {
      const ok = await WIRD.Auth.verifySessionNow({ quiet: false });
      if (ok) WIRD.Notify.toast('تم تحديث بيانات الحساب والتحقق من الجلسة', 'success');
    });

    root.querySelector('#account-open-feedback-row')?.addEventListener('click', () => {
      openFeedbackModal(offline);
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
