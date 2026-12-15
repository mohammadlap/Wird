/* ==========================================================================
   WIRD | وِرد — Application Bootstrap, Theme, Navigation & PWA Handling
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const DAILY_DUA_STORAGE_KEY = 'wird_daily_dua_reminder_date';
  let deferredInstallPrompt = null;
  let dailyDuaDismissedDateMemory = '';
  let dailyDuaEventsBound = false;

  function getSavedDailyDuaDate() {
    try {
      const val = global.localStorage.getItem(DAILY_DUA_STORAGE_KEY);
      if (val) return val;
    } catch (_) {
      // Ignore storage access restrictions
    }
    return dailyDuaDismissedDateMemory;
  }

  function saveDailyDuaDate(dateKey, opts = {}) {
    dailyDuaDismissedDateMemory = dateKey;
    try {
      if (dateKey) global.localStorage.setItem(DAILY_DUA_STORAGE_KEY, dateKey);
      else global.localStorage.removeItem(DAILY_DUA_STORAGE_KEY);
    } catch (_) {
      // Safe fallback in memory
    }
    if (!opts.skipSync && WIRD.CloudSync?.markDirty) {
      WIRD.CloudSync.markDirty('dailyDua');
    }
  }

  function closeDailyDuaReminder() {
    const backdrop = document.getElementById('daily-dua-backdrop');
    if (!backdrop || !backdrop.classList.contains('open')) return;
    const todayKey = WIRD.Dates.getLocalDateKey(new Date());
    saveDailyDuaDate(todayKey);
    backdrop.classList.remove('open');
    backdrop.setAttribute('aria-hidden', 'true');
  }

  function openDailyDuaReminderIfNeeded() {
    if (WIRD.Auth && !WIRD.Auth.canEnterApp()) return;
    const backdrop = document.getElementById('daily-dua-backdrop');
    if (!backdrop) return;

    if (!dailyDuaEventsBound) {
      dailyDuaEventsBound = true;
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeDailyDuaReminder();
      });
      document.getElementById('daily-dua-close-x')?.addEventListener('click', closeDailyDuaReminder);
      document.getElementById('daily-dua-start-btn')?.addEventListener('click', closeDailyDuaReminder);
    }

    const todayKey = WIRD.Dates.getLocalDateKey(new Date());
    if (getSavedDailyDuaDate() === todayKey) return;

    const globalModal = document.getElementById('modal-backdrop');
    if (globalModal?.classList.contains('open')) return;

    backdrop.classList.add('open');
    backdrop.setAttribute('aria-hidden', 'false');
  }

  function applyTheme(theme, opts = {}) {
    const clean = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', clean);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', clean === 'dark' ? '#2A212F' : '#B65D7A');
    }
    if (!opts.skipStore) {
      WIRD.Store.updateState((s) => {
        s.theme = clean;
      }, { skipSync: Boolean(opts.skipSync) });
    }
    WIRD.Native?.syncStatusBar?.(clean);
    syncThemeIcons(clean);
  }

  function syncThemeIcons(theme) {
    const iconName = theme === 'dark' ? 'sun' : 'moon';
    const label = theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الليلي';
    document.querySelectorAll('[data-theme-toggle-btn]').forEach((btn) => {
      const iconHost = btn.querySelector('[data-theme-icon]');
      const textHost = btn.querySelector('[data-theme-label]');
      if (iconHost) iconHost.innerHTML = WIRD.UI.icon(iconName);
      if (textHost) textHost.textContent = label;
    });
  }

  function openMoreMenuModal() {
    WIRD.UI.openModal({
      title: 'أقسام منصة وِرد',
      bodyHtml: `
        <div class="more-section-group">
          <h3 class="more-section-heading">العبادات اليومية</h3>
          <div class="more-menu-grid-3">
            <button type="button" class="more-menu-tile" data-more-route="quran">${WIRD.UI.icon('book')}<span>القرآن الكريم</span></button>
            <button type="button" class="more-menu-tile" data-more-route="tasbih">${WIRD.UI.icon('tasbihBeads')}<span>المسبحة</span></button>
            <button type="button" class="more-menu-tile" data-more-route="adhkar">${WIRD.UI.icon('spark')}<span>الأذكار</span></button>
            <button type="button" class="more-menu-tile" data-more-route="duas">${WIRD.UI.icon('heart')}<span>الأدعية</span></button>
            <button type="button" class="more-menu-tile" data-more-route="prayer">${WIRD.UI.icon('sun')}<span>مواقيت الصلاة</span></button>
            <button type="button" class="more-menu-tile" data-more-route="qibla">${WIRD.UI.icon('target')}<span>القبلة</span></button>
            <button type="button" class="more-menu-tile" data-more-route="tracker">${WIRD.UI.icon('check')}<span>متابعة العبادات</span></button>
            <button type="button" class="more-menu-tile" data-more-route="quran-journey">${WIRD.UI.icon('award')}<span>رحلتي مع القرآن</span></button>
          </div>
        </div>

        <div class="more-section-group">
          <h3 class="more-section-heading">القرآن والعلم الشرعي</h3>
          <div class="more-menu-grid-3">
            <button type="button" class="more-menu-tile" data-more-route="hadith">${WIRD.UI.icon('book')}<span>الأحاديث النبوية</span></button>
            <button type="button" class="more-menu-tile" data-more-route="names">${WIRD.UI.icon('spark')}<span>أسماء الله الحسنى</span></button>
            <button type="button" class="more-menu-tile" data-more-route="seerah">${WIRD.UI.icon('star')}<span>السيرة النبوية</span></button>
            <button type="button" class="more-menu-tile" data-more-route="library">${WIRD.UI.icon('book')}<span>المكتبة الإسلامية</span></button>
            <button type="button" class="more-menu-tile" data-more-route="quiz">${WIRD.UI.icon('award')}<span>اختبر معلوماتك</span></button>
          </div>
        </div>

        <div class="more-section-group">
          <h3 class="more-section-heading">المناسبات والأعمال</h3>
          <div class="more-menu-grid-3">
            <button type="button" class="more-menu-tile" data-more-route="friday">${WIRD.UI.icon('sun')}<span>تذكير الجمعة</span></button>
            <button type="button" class="more-menu-tile" data-more-route="calendar">${WIRD.UI.icon('moon')}<span>التقويم الهجري</span></button>
            <button type="button" class="more-menu-tile" data-more-route="fasting">${WIRD.UI.icon('moon')}<span>الصيام</span></button>
            <button type="button" class="more-menu-tile" data-more-route="zakat">${WIRD.UI.icon('award')}<span>الزكاة</span></button>
            <button type="button" class="more-menu-tile" data-more-route="charity">${WIRD.UI.icon('heartFilled')}<span>الصدقة والخير</span></button>
          </div>
        </div>

        <div class="more-section-group" style="margin-bottom:0;">
          <h3 class="more-section-heading">التفضيلات والأدوات</h3>
          <div class="more-menu-grid-3">
            <button type="button" class="more-menu-tile" data-more-route="account">${WIRD.UI.icon('star')}<span>الحساب الشخصي</span></button>
            ${WIRD.Auth?.isAdmin?.() ? `<button type="button" class="more-menu-tile" data-more-route="admin">${WIRD.UI.icon('settings')}<span>لوحة الإدارة</span></button>` : ''}
            <button type="button" class="more-menu-tile" data-more-route="stats">${WIRD.UI.icon('chart')}<span>الإحصائيات</span></button>
            <button type="button" class="more-menu-tile" data-more-route="favorites">${WIRD.UI.icon('heartFilled')}<span>المفضلة</span></button>
            <button type="button" class="more-menu-tile" data-more-route="search">${WIRD.UI.icon('search')}<span>البحث الشامل</span></button>
            <button type="button" class="more-menu-tile" data-more-route="settings">${WIRD.UI.icon('settings')}<span>الإعدادات</span></button>
          </div>
        </div>
      `,
      actionsHtml: `<button type="button" class="btn btn-secondary" id="close-more-modal">إغلاق</button>`,
      onMount: () => {
        document.getElementById('close-more-modal')?.addEventListener('click', WIRD.UI.closeModal);
        document.querySelectorAll('[data-more-route]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const target = btn.getAttribute('data-more-route');
            WIRD.UI.closeModal();
            WIRD.Router.navigate(target);
          });
        });
      }
    });
  }

  function bindNavigation() {
    document.querySelectorAll('[data-nav-route]').forEach((el) => {
      el.addEventListener('click', () => {
        const route = el.getAttribute('data-nav-route');
        if (route === 'more') {
          openMoreMenuModal();
        } else {
          WIRD.Router.navigate(route);
        }
      });
    });

    document.getElementById('header-search-btn')?.addEventListener('click', () => WIRD.Router.navigate('search'));
    document.getElementById('header-fav-btn')?.addEventListener('click', () => WIRD.Router.navigate('favorites'));
    document.getElementById('header-account-btn')?.addEventListener('click', () => WIRD.Router.navigate('account'));
    document.getElementById('header-settings-btn')?.addEventListener('click', () => WIRD.Router.navigate('settings'));
    document.getElementById('desktop-search-btn')?.addEventListener('click', () => WIRD.Router.navigate('search'));
    document.getElementById('desktop-account-btn')?.addEventListener('click', () => WIRD.Router.navigate('account'));

    document.querySelectorAll('[data-theme-toggle-btn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        applyTheme(current === 'dark' ? 'light' : 'dark');
      });
    });

    // Modal backdrop close on click outside or Escape
    const backdrop = document.getElementById('modal-backdrop');
    backdrop?.addEventListener('click', (e) => {
      if (e.target === backdrop) WIRD.UI.closeModal();
    });
    document.getElementById('modal-close-x')?.addEventListener('click', WIRD.UI.closeModal);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const dailyBackdrop = document.getElementById('daily-dua-backdrop');
        if (dailyBackdrop?.classList.contains('open')) {
          closeDailyDuaReminder();
          return;
        }
        WIRD.UI.closeModal();
      }
    });
  }

  function setupPWA() {
    if (WIRD.Native?.isNative?.()) return;
    if ('serviceWorker' in navigator && /^https?:$/.test(global.location.protocol)) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let refreshingForUpdate = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController && !refreshingForUpdate) {
          refreshingForUpdate = true;
          global.location.reload();
        }
      });

      navigator.serviceWorker
        .register('./service-worker.js', { updateViaCache: 'none' })
        .then((reg) => {
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              reg.update().catch(() => {});
            }
          });
        })
        .catch((err) => console.warn('[WIRD SW] Registration failed:', err));
    }

    const installBar = document.getElementById('pwa-install-bar');
    const installBtn = document.getElementById('pwa-install-btn');
    const dismissBtn = document.getElementById('pwa-dismiss-btn');

    global.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredInstallPrompt = e;
      if (installBar) installBar.classList.add('visible');
    });

    installBtn?.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      const result = await deferredInstallPrompt.userChoice;
      if (result?.outcome === 'accepted') {
        WIRD.Notify.toast('جزاك الله خيراً، تم تثبيت تطبيق وِرد بنجاح', 'success');
      }
      deferredInstallPrompt = null;
      installBar?.classList.remove('visible');
    });

    dismissBtn?.addEventListener('click', () => {
      installBar?.classList.remove('visible');
    });

    global.addEventListener('appinstalled', () => {
      installBar?.classList.remove('visible');
      deferredInstallPrompt = null;
    });
  }

  function syncAccountBadge() {
    const authSt = WIRD.Auth?.getState?.();
    const isAuthed = authSt?.status === 'authenticated';
    const offline = WIRD.Auth?.isOffline?.() || false;
    const p = authSt?.profile || {};
    const label = p.display_name || (p.email ? p.email.split('@')[0] : '') || 'حسابي';

    const desktopBtn = document.getElementById('desktop-account-btn');
    if (desktopBtn) {
      desktopBtn.style.display = isAuthed ? 'inline-flex' : 'none';
      const labelNode = document.getElementById('desktop-account-label');
      const dotNode = document.getElementById('desktop-account-dot');
      if (labelNode) labelNode.textContent = label;
      if (dotNode) dotNode.classList.toggle('is-offline', offline);
    }

    const mobileBtn = document.getElementById('header-account-btn');
    if (mobileBtn) {
      mobileBtn.style.display = isAuthed ? 'grid' : 'none';
    }

    const adminSidebarBtn = document.getElementById('sidebar-admin-btn');
    if (adminSidebarBtn) {
      adminSidebarBtn.style.display = isAuthed && WIRD.Auth?.isAdmin?.() ? 'flex' : 'none';
    }
  }

  let servicesStarted = false;
  function startAuthenticatedServices() {
    if (servicesStarted) return;
    servicesStarted = true;
    WIRD.Reminders.start();
    if (WIRD.AdhanPlayer?.startAlertLoop) WIRD.AdhanPlayer.startAlertLoop();
  }

  function init() {
    const state = WIRD.Store.getState();
    applyTheme(state.theme || 'light', { skipStore: true, skipSync: true });
    bindNavigation();
    setupPWA();
    WIRD.Native?.init?.();
    WIRD.CloudSync?.init?.();

    let wasAuthed = false;
    if (WIRD.Auth?.subscribe) {
      WIRD.Auth.subscribe((authSt) => {
        const nowAuthed = authSt?.status === 'authenticated';
        WIRD.Pages.AuthGate?.render?.();
        syncAccountBadge();

        if (nowAuthed && !wasAuthed) {
          wasAuthed = true;
          startAuthenticatedServices();
          WIRD.Router.renderCurrent();
          openDailyDuaReminderIfNeeded();
          WIRD.CloudSync?.syncOnLogin?.();
          WIRD.AdminService?.refreshPublicOperationalData?.().then(() => {
            if (WIRD.Router?.getCurrentRoute?.() === 'home') {
              WIRD.Router.renderCurrent();
            }
          }).catch(() => {});
        } else if (!nowAuthed) {
          wasAuthed = false;
          WIRD.CloudSync?.resetSessionRuntime?.();
          WIRD.UI?.closeModal?.();
          closeDailyDuaReminder();
          const container = document.getElementById('app-view');
          if (container) container.innerHTML = '';
        }
      });
    }

    WIRD.Pages.AuthGate?.render?.();
    WIRD.Router.init();
    WIRD.Auth?.init?.();

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        openDailyDuaReminderIfNeeded();
      }
    });
  }

  WIRD.App = {
    init,
    applyTheme,
    openMoreMenuModal,
    openDailyDuaReminderIfNeeded,
    closeDailyDuaReminder,
    getDailyDuaDate: getSavedDailyDuaDate,
    setDailyDuaDateFromCloud: (dateKey) => saveDailyDuaDate(dateKey, { skipSync: true })
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
