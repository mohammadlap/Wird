/* ==========================================================================
   WIRD | وِرد — Shared UI Helpers, Modals, Share/Copy & SVG Icons
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const ICONS = {
    heart: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
    heartFilled: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
    copy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    share: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>',
    check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    undo: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/></svg>',
    refresh: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
    target: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>',
    plus: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    chevronDown: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
    spark: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>',
    sun: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>',
    moon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>',
    star: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    book: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>',
    search: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    trash: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
    chart: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    settings: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    tap: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v0"/><path d="M14 10V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>',
    tasbihBeads: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="2"/><circle cx="17.5" cy="7.5" r="2"/><circle cx="19" cy="13" r="2"/><circle cx="15.5" cy="18" r="2"/><circle cx="8.5" cy="18" r="2"/><circle cx="5" cy="13" r="2"/><circle cx="6.5" cy="7.5" r="2"/><path d="M12 19v3"/></svg>',
    award: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></svg>'
  };

  function icon(name) {
    return ICONS[name] || '';
  }

  let modalReturnFocus = null;
  let modalKeyHandler = null;

  function openModal({ title, bodyHtml, actionsHtml = '', onMount = null, dialogClass = '', initialFocus = 'input' }) {
    const backdrop = document.getElementById('modal-backdrop');
    const dialogEl = backdrop?.querySelector('.modal-dialog');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    const actionsEl = document.getElementById('modal-actions');
    if (!backdrop || !titleEl || !bodyEl || !actionsEl) return;

    if (dialogEl) {
      dialogEl.className = dialogClass ? `modal-dialog ${dialogClass}` : 'modal-dialog';
    }
    titleEl.textContent = title || '';
    bodyEl.innerHTML = bodyHtml || '';
    actionsEl.innerHTML = actionsHtml || '';
    if (!backdrop.classList.contains('open')) {
      modalReturnFocus = document.activeElement;
    }
    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    if (typeof onMount === 'function') {
      onMount(backdrop);
    }

    // Move focus into the dialog and keep Tab inside it (focus trap).
    const focusables = () =>
      Array.from(
        backdrop.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
    if (!backdrop.contains(document.activeElement)) {
      if (initialFocus === 'none') {
        // Focus the dialog itself (never a text field), so mobile
        // keyboards stay closed until the user taps a field.
        if (dialogEl) {
          dialogEl.setAttribute('tabindex', '-1');
          dialogEl.focus?.({ preventScroll: true });
        }
      } else {
        const firstInput = backdrop.querySelector('.modal-body input, .modal-body select, .modal-body textarea');
        (firstInput || focusables()[0])?.focus?.();
      }
    }
    if (modalKeyHandler) document.removeEventListener('keydown', modalKeyHandler, true);
    modalKeyHandler = (e) => {
      if (e.key !== 'Tab' || !backdrop.classList.contains('open')) return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', modalKeyHandler, true);
  }

  function closeModal() {
    const backdrop = document.getElementById('modal-backdrop');
    if (!backdrop) return;
    const wasOpen = backdrop.classList.contains('open');
    const dialogEl = backdrop.querySelector('.modal-dialog');
    if (dialogEl) dialogEl.className = 'modal-dialog';
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (modalKeyHandler) {
      document.removeEventListener('keydown', modalKeyHandler, true);
      modalKeyHandler = null;
    }
    if (wasOpen && modalReturnFocus && document.contains(modalReturnFocus)) {
      modalReturnFocus.focus?.();
    }
    modalReturnFocus = null;
  }

  function confirmModal({ title, message, confirmLabel = 'تأكيد', danger = false, onConfirm }) {
    openModal({
      title,
      bodyHtml: `<p style="margin:0;color:var(--text-secondary);font-size:0.95rem;">${WIRD.Arabic.escapeHtml(message)}</p>`,
      actionsHtml: `
        <button type="button" class="btn btn-secondary" id="modal-cancel-btn">إلغاء</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="modal-confirm-btn">${WIRD.Arabic.escapeHtml(confirmLabel)}</button>
      `,
      onMount: () => {
        document.getElementById('modal-cancel-btn')?.addEventListener('click', closeModal);
        document.getElementById('modal-confirm-btn')?.addEventListener('click', () => {
          closeModal();
          if (typeof onConfirm === 'function') onConfirm();
        });
      }
    });
  }

  async function copyText(text, successMsg = 'تم النسخ إلى الحافظة') {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        WIRD.Notify.toast(successMsg, 'success');
        return true;
      }
    } catch (_) {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      WIRD.Notify.toast(successMsg, 'success');
      return true;
    } catch (_) {
      WIRD.Notify.toast('تعذر النسخ، يمكنك تحديد النص يدوياً');
      return false;
    }
  }

  async function shareText({ title, text }) {
    const sharePayload = {
      title: title || 'وِرد | WIRD',
      text: `${text}\n\n— تطبيق وِرد | طريقك إلى الطمأنينة`
    };
    if (navigator.share) {
      try {
        await navigator.share(sharePayload);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyText(sharePayload.text, 'تم نسخ النص للمشاركة');
  }

  function getHadithOfTheDay() {
    const list = WIRD.HADITH_ITEMS || [];
    if (!list.length) return null;
    const now = new Date();
    const daySeed =
      now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate();
    return list[daySeed % list.length];
  }

  function renderProgressRingSVG(percent, size = 72, strokeWidth = 7) {
    const pct = Math.max(0, Math.min(100, percent));
    const r = (size - strokeWidth) / 2;
    const circ = 2 * Math.PI * r;
    const offset = circ - (pct / 100) * circ;
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg);flex-shrink:0;">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--border-subtle)" stroke-width="${strokeWidth}" />
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--color-berry)" stroke-width="${strokeWidth}" stroke-linecap="round"
          stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" />
      </svg>
    `;
  }


  function openLegalModal(initialTab = 'privacy') {
    let tab = initialTab === 'terms' ? 'terms' : 'privacy';
    const privacyHtml = `
      <div class="legal-copy">
        <p>وِرد مصمم ليعمل أولاً على جهازك. هذه الصفحة تشرح ببساطة ما يحدث لبياناتك فعلياً في التطبيق.</p>
        <h3>الحساب والبيانات المحلية</h3>
        <p>استخدام التطبيق يتطلب إنشاء حساب أو تسجيل الدخول عبر Google. وتبقى نسخة من بياناتك على هذا الجهاز، في تخزين المتصفح المحلي وقاعدة بيانات المتصفح الداخلية، وتشمل تقدم الأذكار والتسبيح والمفضلة وموضع قراءة القرآن والختمات وإعدادات الصلاة والتذكيرات والمظهر. لا تُرفع هذه البيانات إلى حساب، وحذف بيانات المتصفح أو التطبيق قد يمسحها؛ لذلك يتيح التطبيق تصدير نسخة احتياطية من الإعدادات.</p>
        <h3>الحساب والمزامنة</h3>
        <p>إذا أنشأت حساباً أو سجلت الدخول، تُدار المصادقة عبر Supabase. نحفظ في ملف الحساب بريدك الإلكتروني واسمك الظاهر وصورة حسابك إن توفرت أو عيّنتها بنفسك (تُضغط على جهازك قبل الحفظ والمزامنة، ويمكنك إزالتها في أي وقت) ودور الحساب وحالته وآخر ظهور. وتُزامن نسخة من بيانات التطبيق المذكورة أعلاه مع حسابك لتعمل بين أجهزتك، مع نسخة احتياطية محلية قبل أي دمج أو استبدال عند التعارض.</p>
        <p>إذا أرسلت ملاحظة من صفحة الحساب، تُحفظ رسالتك وتصنيفها ورد الإدارة عليها ليتسنى متابعتها.</p>
        <h3>تسجيل الدخول عبر Google</h3>
        <p>عند اختيار Google تتم المصادقة لدى Google عبر Supabase، ولا يصل التطبيق إلى كلمة مرور Google ولا يخزنها. يصلنا من عملية الدخول ما يلزم لإنشاء الجلسة وملف الحساب، مثل البريد والاسم والصورة إن أتاحها حسابك.</p>
        <h3>خدمات خارجية عند الحاجة</h3>
        <p>قد يتصل التطبيق بخدمات خارجية فقط لتشغيل ميزة تطلبها: خطوط Google Fonts، وملفات صوت القرآن والأذان من مزوديها، وSupabase للحساب والمزامنة. طلب هذه الملفات يمر عبر شبكتك كأي طلب ويب عادي.</p>
        <h3>الإشعارات والموقع</h3>
        <p>إشعارات التذكير والأذان اختيارية وتحتاج إذنك من المتصفح أو الجهاز. مواقيت الصلاة تُحسب من المدينة التي تختارها داخل التطبيق.</p>
        <h3>تحكمك</h3>
        <p>يمكنك تسجيل الخروج في أي وقت، أو إعادة ضبط الإحصائيات من الإعدادات، أو حذف بيانات التطبيق من إعدادات متصفحك أو جهازك. تسجيل الخروج لا يحذف بياناتك المحلية ولا نسختك السحابية.</p>
      </div>`;
    const termsHtml = `
      <div class="legal-copy">
        <p>باستخدامك وِرد فأنت توافق على هذه الشروط البسيطة.</p>
        <h3>طبيعة التطبيق</h3>
        <p>وِرد أداة مساعدة على الذكر والعبادة وتنظيمها. المحتوى الشرعي ومواقيت الصلاة والتقويم اجتهادات ووسائل مساعدة قد تختلف بحسب المدينة وطريقة الحساب والمذهب؛ تحقق مما يلزمك من مصادرك الموثوقة، خاصة في مواقيت الصلاة والصيام والزكاة.</p>
        <h3>حسابك وبياناتك</h3>
        <p>أنت مسؤول عن حماية بريدك وكلمة مرورك وجهازك. بياناتك المحلية محفوظة على جهازك أيضاً، فاحتفظ بنسخة احتياطية إن كانت مهمة لك. وعند تسجيل الدخول قد يعرض التطبيق دمج بيانات الجهاز مع نسخة الحساب أو استعادتها، ويحفظ نسخة احتياطية محلية قبل الدمج أو الاستبدال.</p>
        <h3>الاستخدام المقبول</h3>
        <p>لا تستخدم التطبيق أو حسابك للإضرار بالخدمة أو بالمستخدمين، أو لمحاولة الوصول إلى حسابات أو بيانات غيرك، أو لإرسال رسائل مسيئة عبر نموذج الملاحظات. قد تُعطّل الإدارة حساباً يخالف ذلك.</p>
        <h3>التوفر</h3>
        <p>قد تتوقف المزامنة أو الصوتيات أو تسجيل الدخول مؤقتاً عند انقطاع الشبكة أو تعطل مزود خارجي، وتبقى الميزات المحلية متاحة قدر الإمكان. قد تتغير الميزات والمحتوى مع تطوير التطبيق.</p>
      </div>`;
    const renderLegal = () => {
      openModal({
        title: tab === 'privacy' ? 'الخصوصية' : 'شروط الاستخدام',
        dialogClass: 'modal-dialog--legal',
        bodyHtml: `
          <div class="legal-tabs" role="tablist" aria-label="الخصوصية وشروط الاستخدام">
            <button type="button" role="tab" aria-selected="${tab === 'privacy'}" class="legal-tab ${tab === 'privacy' ? 'is-active' : ''}" data-legal-tab="privacy">الخصوصية</button>
            <button type="button" role="tab" aria-selected="${tab === 'terms'}" class="legal-tab ${tab === 'terms' ? 'is-active' : ''}" data-legal-tab="terms">شروط الاستخدام</button>
          </div>
          ${tab === 'privacy' ? privacyHtml : termsHtml}
        `,
        actionsHtml: '<button type="button" class="btn btn-primary" id="legal-close-btn">فهمت، شكراً</button>',
        onMount: () => {
          document.getElementById('legal-close-btn')?.addEventListener('click', closeModal);
          document.querySelectorAll('[data-legal-tab]').forEach((btn) => {
            btn.addEventListener('click', () => {
              tab = btn.getAttribute('data-legal-tab');
              renderLegal();
            });
          });
        }
      });
    };
    renderLegal();
  }

  // Advisory only: the account minimum stays 6 characters.
  function passwordStrength(password) {
    const pwd = String(password || '');
    if (!pwd) return { score: 0, label: 'أدخل كلمة مرور من 6 أحرف على الأقل', hint: 'الأطول أفضل؛ جرّب عبارة تتذكرها ولا تستخدمها في مكان آخر.' };
    let score = 0;
    if (pwd.length >= 6) score += 1;
    if (pwd.length >= 10) score += 1;
    if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) score += 1;
    if (/\d/.test(pwd)) score += 1;
    if (/[^\p{L}\p{N}\s]/u.test(pwd)) score += 1;
    if (pwd.length >= 14) score += 1;
    if (/^(.)\1+$/.test(pwd) || /^(123456|password|qwerty|abcdef)/i.test(pwd)) score = Math.min(score, 1);
    score = pwd.length < 6 ? 0 : Math.min(4, Math.max(1, Math.round(score * 4 / 6)));
    const labels = ['قصيرة جداً', 'ضعيفة', 'مقبولة', 'جيدة', 'قوية'];
    const hints = [
      'أضف أحرفاً حتى تبلغ 6 على الأقل.',
      'أطِلها أو امزج أحرفاً وأرقاماً.',
      'أطول قليلاً أو رمز واحد يجعلها أفضل.',
      'قوية بما يكفي؛ لا تعيد استخدامها في حساب آخر.',
      'ممتازة؛ احتفظ بها في مكان آمن.'
    ];
    return { score, label: labels[score], hint: hints[score] };
  }

  function bindPasswordStrength(input, meterRoot) {
    if (!input || !meterRoot) return;
    const bar = meterRoot.querySelector('.pwd-strength-bar');
    const label = meterRoot.querySelector('.pwd-strength-label');
    const hint = meterRoot.querySelector('.pwd-strength-hint');
    const update = () => {
      const res = passwordStrength(input.value);
      meterRoot.dataset.score = String(res.score);
      if (bar) bar.style.width = `${res.score * 25}%`;
      if (label) label.textContent = input.value ? `قوة كلمة المرور: ${res.label}` : 'قوة كلمة المرور';
      if (hint) hint.textContent = res.hint;
      meterRoot.setAttribute('aria-valuenow', String(res.score));
    };
    input.addEventListener('input', update);
    update();
  }

  function passwordStrengthHtml(id) {
    return `
      <div class="pwd-strength" id="${id}" role="meter" aria-label="قوة كلمة المرور" aria-valuemin="0" aria-valuemax="4" aria-valuenow="0" data-score="0">
        <div class="pwd-strength-track"><span class="pwd-strength-bar"></span></div>
        <div class="pwd-strength-meta">
          <strong class="pwd-strength-label">قوة كلمة المرور</strong>
          <span class="pwd-strength-hint">الأطول أفضل؛ جرّب عبارة تتذكرها ولا تستخدمها في مكان آخر.</span>
        </div>
      </div>`;
  }

  WIRD.UI = {
    icon,
    openModal,
    closeModal,
    confirmModal,
    copyText,
    shareText,
    getHadithOfTheDay,
    renderProgressRingSVG,
    openLegalModal,
    passwordStrength,
    passwordStrengthHtml,
    bindPasswordStrength
  };
})(window);
