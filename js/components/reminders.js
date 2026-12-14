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
    if (WIRD.Notify.checkDueFridayReminders) WIRD.Notify.checkDueFridayReminders();
    if (WIRD.QuranStore?.checkDueQuranReminder) WIRD.QuranStore.checkDueQuranReminder();
    intervalId = setInterval(() => {
      WIRD.Notify.checkDueReminders();
      if (WIRD.Notify.checkDueFridayReminders) WIRD.Notify.checkDueFridayReminders();
      if (WIRD.QuranStore?.checkDueQuranReminder) WIRD.QuranStore.checkDueQuranReminder();
    }, 30000);
  }

  async function requestNotificationPermission() {
    if (!('Notification' in global)) {
      WIRD.Notify.toast('المتصفح لا يدعم إشعارات النظام، سيعمل التنبيه داخل التطبيق');
      return 'unsupported';
    }
    if (Notification.permission === 'granted') {
      return 'granted';
    }
    try {
      const perm = await Notification.requestPermission();
      return perm;
    } catch (_) {
      return 'denied';
    }
  }

  WIRD.Reminders = {
    start,
    requestNotificationPermission
  };
})(window);
