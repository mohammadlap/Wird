/* ==========================================================================
   WIRD | وِرد — Optional In-App & Browser Reminder Loop
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  let intervalId = null;

  function start() {
    if (intervalId) clearInterval(intervalId);
    WIRD.Notify.checkDueReminders();
    if (WIRD.Notify.checkDueSalawat) WIRD.Notify.checkDueSalawat();
    if (WIRD.Notify.checkDueFridayReminders) WIRD.Notify.checkDueFridayReminders();
    if (WIRD.QuranStore?.checkDueQuranReminder) WIRD.QuranStore.checkDueQuranReminder();
    intervalId = setInterval(() => {
      WIRD.Notify.checkDueReminders();
      if (WIRD.Notify.checkDueSalawat) WIRD.Notify.checkDueSalawat();
      if (WIRD.Notify.checkDueFridayReminders) WIRD.Notify.checkDueFridayReminders();
      if (WIRD.QuranStore?.checkDueQuranReminder) WIRD.QuranStore.checkDueQuranReminder();
    }, 30000);
  }

  function isIosDevice() {
    const ua = global.navigator?.userAgent || '';
    return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
  }

  function isStandaloneMode() {
    return Boolean(
      global.matchMedia?.('(display-mode: standalone)')?.matches ||
      global.navigator?.standalone === true
    );
  }

  function getNotificationDiagnostic() {
    if (WIRD.Native?.isNative?.()) {
      const perm = WIRD.Native.getPermissionStatus();
      if (perm === 'granted') {
        const st = WIRD.Native.getNativeStatus ? WIRD.Native.getNativeStatus() : {};
        if (st.exactAlarm && st.exactAlarm !== 'granted') {
          return {
            status: 'granted-inexact',
            pillClass: 'pill-berry',
            label: 'الإشعارات مفعّلة — يلزم إذن المنبهات الدقيقة',
            hint: 'بدون إذن «المنبهات والتذكيرات» قد يؤخر أندرويد الأذان دقائق. اضغط زر «إذن المنبهات الدقيقة» وفعّله لوِرد.'
          };
        }
        return {
          status: 'granted',
          pillClass: 'pill-success',
          label: 'إشعارات التطبيق مفعّلة ✓',
          hint: 'تمت جدولة الأذان والتذكيرات في نظام أندرويد لتصلك حتى عند إغلاق التطبيق. إن تأخرت على هاتفك، استثنِ وِرد من تحسين البطارية.'
        };
      }
      if (perm === 'denied') {
        return {
          status: 'denied',
          pillClass: '',
          label: 'إذن الإشعارات مرفوض من الهاتف',
          hint: 'افتح إعدادات الهاتف ← التطبيقات ← وِرد ← الإشعارات وفعّل السماح بالإشعارات لتصلك تنبيهات الصلاة والأذكار.'
        };
      }
      return {
        status: 'default',
        pillClass: 'pill-berry',
        label: 'بانتظار السماح بالإشعارات',
        hint: 'اضغط زر تفعيل الإشعارات ثم اختر «سماح / Allow» لتفعيل تنبيهات الصلاة والأذكار في الخلفية.'
      };
    }

    if (!global.isSecureContext) {
      return {
        status: 'insecure',
        pillClass: '',
        label: 'يتطلب اتصالاً آمناً (HTTPS)',
        hint: 'تعمل إشعارات النظام على رابط HTTPS أو عند تثبيت التطبيق.'
      };
    }
    if (!('Notification' in global)) {
      if (isIosDevice() && !isStandaloneMode()) {
        return {
          status: 'unsupported-ios',
          pillClass: '',
          label: 'يلزم التثبيت على الشاشة الرئيسية (iOS)',
          hint: 'على iPhone وiPad: اضغط زر المشاركة في Safari ثم «إضافة إلى الشاشة الرئيسية»، ثم افتح التطبيق من الأيقونة لتفعيل الإشعارات.'
        };
      }
      return {
        status: 'unsupported',
        pillClass: '',
        label: 'غير مدعوم في هذا المتصفح',
        hint: 'المتصفحات المدمجة داخل التطبيقات (مثل تيليغرام وإنستغرام وواتساب) لا تدعم الإشعارات؛ افتح الرابط في Chrome أو ثبت التطبيق.'
      };
    }

    const perm = Notification.permission;
    if (perm === 'granted') {
      return {
        status: 'granted',
        pillClass: 'pill-success',
        label: 'إشعارات المتصفح مفعّلة ✓',
        hint: 'تصل إشعارات النظام للصلاة والأذكار ما دام التطبيق أو نافذة PWA نشطة.'
      };
    }
    if (perm === 'denied') {
      return {
        status: 'denied',
        pillClass: '',
        label: 'الإذن محظور في المتصفح',
        hint: 'تم حظر الإشعارات في إعدادات المتصفح: اضغط أيقونة القفل/الإعدادات بجانب رابط الموقع ← الأذونات ← الإشعارات ← سماح، ثم أعد المحاولة.'
      };
    }
    return {
      status: 'default',
      pillClass: 'pill-berry',
      label: 'بانتظار السماح بالإشعارات',
      hint: 'اضغط زر تفعيل الإشعارات ثم اختر «سماح / Allow» في نافذة المتصفح.'
    };
  }

  async function requestNotificationPermission() {
    if (WIRD.Native?.isNative?.()) {
      return WIRD.Native.requestPermissions({ promptExactAlarm: true });
    }
    if (!global.isSecureContext || !('Notification' in global)) {
      return 'unsupported';
    }
    if (Notification.permission === 'granted') {
      return 'granted';
    }
    if (Notification.permission === 'denied') {
      return 'denied';
    }
    try {
      const perm = await new Promise((resolve) => {
        const res = Notification.requestPermission((cbPerm) => resolve(cbPerm));
        if (res && typeof res.then === 'function') {
          res.then(resolve, () => resolve('denied'));
        }
      });
      return perm || Notification.permission || 'default';
    } catch (_) {
      return Notification.permission || 'denied';
    }
  }

  function notifyPermissionStatus(perm, inAppPrefix = '', grantedMessage = 'تم تفعيل إشعارات المتصفح والنظام بنجاح') {
    const diag = getNotificationDiagnostic();
    if (perm === 'granted') {
      WIRD.Notify.toast(grantedMessage, 'success');
      return true;
    }
    const msg = inAppPrefix ? `${inAppPrefix} — ${diag.hint}` : diag.hint;
    WIRD.Notify.toast(msg, 'default', 5000);
    return false;
  }

  WIRD.Reminders = {
    start,
    requestNotificationPermission,
    getNotificationDiagnostic,
    notifyPermissionStatus
  };
})(window);
