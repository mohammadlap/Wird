/* ==========================================================================
   WIRD | وِرد — Toasts, Haptics & Optional Reminders
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  function toast(message, variant = 'default', duration = 2600) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    // Limit concurrent toasts
    while (container.children.length >= 3) {
      container.removeChild(container.firstElementChild);
    }

    const el = document.createElement('div');
    el.className = `toast ${variant === 'success' ? 'toast-success' : ''} ${variant === 'celebrate' ? 'toast-celebrate' : ''}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `<span>${WIRD.Arabic.escapeHtml(message)}</span>`;
    container.appendChild(el);

    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(-8px)';
      el.style.transition = 'all 200ms ease';
      setTimeout(() => el.remove(), 220);
    }, duration);
  }

  function vibrate(pattern = 14) {
    try {
      const state = WIRD.Store.getState();
      if (!state.settings.vibration) return;
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch (_) {
      // Safe no-op if unsupported
    }
  }

  async function showSystemNotification({ title, body = '', tag, url = './index.html', actions = null, data = null } = {}) {
    if (WIRD.Native?.isNative?.()) {
      return WIRD.Native.showImmediateNotification({ title, body, url });
    }
    if (!('Notification' in global) || Notification.permission !== 'granted') return false;
    const options = {
      body,
      icon: './assets/icons/icon-192.png',
      badge: './assets/icons/icon-96.png',
      dir: 'rtl',
      lang: 'ar',
      data: { url, ...(data || {}) }
    };
    if (Array.isArray(actions) && actions.length) options.actions = actions;
    if (tag) options.tag = tag;

    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const readyReg = reg?.active
          ? reg
          : reg
            ? await Promise.race([
                navigator.serviceWorker.ready,
                new Promise((resolve) => setTimeout(() => resolve(null), 1500))
              ])
            : null;
        if (readyReg && typeof readyReg.showNotification === 'function') {
          await readyReg.showNotification(title, options);
          return true;
        }
      }
    } catch (_) {
      // Fallback below when Service Worker registration is unavailable
    }

    try {
      new Notification(title, options);
      return true;
    } catch (_) {
      return false;
    }
  }

  function checkDueReminders() {
    try {
      const state = WIRD.Store.getState();
      const rem = state.settings?.reminders;
      if (!rem || !rem.enabled) return;

      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const currentHM = `${hh}:${mm}`;
      const todayKey = WIRD.Dates.getLocalDateKey(now);

      const slots = [
        { key: 'morning', time: rem.morningTime, title: 'تذكير أذكار الصباح', body: 'لا تنسَ قراءة أذكار الصباح في تطبيق وِرد' },
        { key: 'evening', time: rem.eveningTime, title: 'تذكير أذكار المساء', body: 'حان وقت أذكار المساء لحفظك وطمأنينتك' },
        { key: 'sleep', time: rem.sleepTime, title: 'تذكير أذكار النوم', body: 'اختم يومك بأذكار النوم والاستغفار' }
      ];

      for (const slot of slots) {
        if (slot.time === currentHM && rem.lastFired?.[slot.key] !== todayKey) {
          WIRD.Store.updateState((s) => {
            s.settings.reminders.lastFired = s.settings.reminders.lastFired || {};
            s.settings.reminders.lastFired[slot.key] = todayKey;
          });
          toast(`${slot.title}: ${slot.body}`, 'celebrate', 5000);
          showSystemNotification({
            title: slot.title,
            body: slot.body,
            tag: `wird_adhkar_${slot.key}_${todayKey}`,
            url: './index.html#adhkar'
          });
        }
      }
    } catch (_) {
      // Ignore reminder check errors
    }
  }

  function showFridayAlertCard({ slotKey = 'kahf', isPreview = false } = {}) {
    const isKahf = slotKey !== 'salawat';
    const title = isKahf
      ? 'تذكير يوم الجمعة — سورة الكهف'
      : 'تذكير يوم الجمعة — الصلاة على النبي ﷺ والدعاء';
    const bodyText = isKahf
      ? '«مَنْ قَرَأَ سُورَةَ الْكَهْفِ فِي يَوْمِ الْجُمُعَةِ، أَضَاءَ لَهُ مِنَ النُّورِ مَا بَيْنَ الْجُمُعَتَيْنِ» (الحاكم وصححه الألباني).'
      : '«فَأَكْثِرُوا عَلَيَّ مِنَ الصَّلَاةِ فِيهِ، فَإِنَّ صَلَاتَكُمْ مَعْرُوضَةٌ عَلَيَّ» (أبو داود 1047) — ولا تنسَ تحري ساعة الإجابة بعد العصر.';

    vibrate([20, 40, 20]);
    if (WIRD.UI?.openModal) {
      WIRD.UI.openModal({
        title: isPreview ? 'معاينة تذكير يوم الجمعة' : 'تذكير يوم الجمعة المبارك',
        bodyHtml: `
          <div class="prayer-notif-preview">
            <div class="prayer-notif-top">
              <div style="display:flex;align-items:center;gap:8px;">
                <img src="./assets/icons/logo.svg" alt="WIRD" width="24" height="24" />
                <strong style="font-size:0.95rem;">وِرد | WIRD</strong>
              </div>
              <span class="pill" style="background:rgba(255,253,251,0.18);color:#FFFDFB;border-color:rgba(255,253,251,0.28);">
                يوم الجمعة
              </span>
            </div>
            <div style="font-size:1.12rem;font-weight:800;margin:6px 0 4px;">${WIRD.Arabic.escapeHtml(title)}</div>
            <div style="font-size:0.88rem;line-height:1.75;opacity:0.95;">${WIRD.Arabic.escapeHtml(bodyText)}</div>
          </div>
        `,
        actionsHtml: `
          ${isKahf
            ? `<button type="button" class="btn btn-primary" id="friday-alert-kahf">قراءة سورة الكهف</button>`
            : `<button type="button" class="btn btn-primary" id="friday-alert-tasbih">فتح المسبحة</button>`}
          <button type="button" class="btn btn-secondary" id="friday-alert-page">أعمال الجمعة</button>
          <button type="button" class="btn btn-ghost" id="friday-alert-close">إغلاق</button>
        `,
        onMount: () => {
          document.getElementById('friday-alert-kahf')?.addEventListener('click', () => {
            WIRD.UI.closeModal();
            WIRD.Router?.navigate('quran', { surah: 18, ayah: 1 });
          });
          document.getElementById('friday-alert-tasbih')?.addEventListener('click', () => {
            WIRD.UI.closeModal();
            WIRD.Router?.navigate('tasbih');
          });
          document.getElementById('friday-alert-page')?.addEventListener('click', () => {
            WIRD.UI.closeModal();
            WIRD.Router?.navigate('friday');
          });
          document.getElementById('friday-alert-close')?.addEventListener('click', WIRD.UI.closeModal);
        }
      });
    } else {
      toast(`${title}`, 'celebrate', 5000);
    }

    showSystemNotification({
      title,
      body: bodyText,
      tag: `wird_friday_${slotKey}_${WIRD.Dates.getLocalDateKey()}`,
      url: isKahf ? './index.html#quran?surah=18&ayah=1' : './index.html#friday'
    });
  }

  function checkDueFridayReminders(now = new Date()) {
    try {
      if (now.getDay() !== 5) return false; // Fires only on Friday
      const fs = WIRD.FeaturesStore?.getState?.();
      const fr = fs?.friday;
      if (!fr || !fr.enabled) return false;

      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const currentHM = `${hh}:${mm}`;
      const todayKey = WIRD.Dates.getLocalDateKey(now);

      const slots = [
        { key: 'kahf', time: fr.kahfTime || '09:00' },
        { key: 'salawat', time: fr.salawatTime || '16:00' }
      ].sort((a, b) => a.time.localeCompare(b.time));

      const dueSlots = slots.filter((slot) => currentHM >= slot.time && fr.lastFired?.[slot.key] !== todayKey);
      if (!dueSlots.length) return false;

      const latestDue = dueSlots[dueSlots.length - 1];
      WIRD.FeaturesStore.updateState((s) => {
        s.friday.lastFired = s.friday.lastFired || {};
        for (const ds of dueSlots) {
          s.friday.lastFired[ds.key] = todayKey;
        }
      });
      showFridayAlertCard({ slotKey: latestDue.key, isPreview: false });
      return true;
    } catch (_) {
      return false;
    }
  }

  // Web/PWA fallback for salawat & dhikr reminders: fires while the app
  // or PWA window is open (native Android schedules these in the system).
  function checkDueSalawat(now = new Date()) {
    try {
      if (WIRD.Native?.isNative?.()) return false;
      const pState = WIRD.PrayerStore?.getPrayerState?.();
      const salawat = pState?.notifications?.salawat;
      if (!salawat?.enabled || !WIRD.Native?.salawatSlots) return false;
      const slots = WIRD.Native.salawatSlots(salawat);
      const minsNow = now.getHours() * 60 + now.getMinutes();
      if (!slots.includes(minsNow)) return false;
      const slotKey = `${WIRD.Dates.getLocalDateKey(now)}_${minsNow}`;
      if (salawat.lastFiredSlot === slotKey) return false;
      WIRD.PrayerStore.updatePrayerState((s) => {
        s.notifications.salawat.lastFiredSlot = slotKey;
      }, { skipSync: true });
      const phrases = WIRD.Native.SALAWAT_PHRASES || [];
      const phrase = phrases[Math.floor(minsNow / Math.max(1, salawat.intervalMinutes || 60)) % phrases.length]
        || { title: 'اللهم صلِّ على محمد ﷺ', body: 'ألا بذكر الله تطمئن القلوب' };
      toast(`${phrase.title} — ${phrase.body}`, 'celebrate', 5000);
      showSystemNotification({
        title: `وِرد | ${phrase.title}`,
        body: phrase.body,
        tag: `wird_salawat_${slotKey}`,
        url: './index.html#tasbih'
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  WIRD.Notify = {
    toast,
    vibrate,
    showSystemNotification,
    checkDueReminders,
    checkDueFridayReminders,
    checkDueSalawat,
    showFridayAlertCard
  };
})(window);
