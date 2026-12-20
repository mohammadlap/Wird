/* ==========================================================================
   WIRD | وِرد — Application Bootstrap, Theme, Navigation & PWA Handling
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const DAILY_DUA_STORAGE_KEY = 'wird_daily_dua_reminder_date';
  let deferredInstallPrompt = null;
  let dailyDuaDismissedDateMemory = '';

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
    const label = theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي';
    document.querySelectorAll('[data-theme-toggle-btn]').forEach((btn) => {
      const iconHost = btn.querySelector('[data-theme-icon]');
      if (iconHost) iconHost.innerHTML = WIRD.UI.icon(iconName);
    });
    document.querySelectorAll('[data-theme-label]').forEach((textHost) => {
      textHost.textContent = label;
    });
    // Playful stickman pills stay in sync wherever they are mounted.
    WIRD.ThemeToggle?.mountAll?.();
    WIRD.ThemeToggle?.syncAll?.(theme);
    const darkSwitch = document.getElementById('setting-dark-mode');
    if (darkSwitch) darkSwitch.checked = theme === 'dark';
  }

  function openMoreMenuModal() {
    const isAdmin = Boolean(WIRD.Auth?.isAdmin?.());
    const isGuest = Boolean(WIRD.Auth?.isGuest?.());
    const sections = [
      {
        id: 'daily',
        title: 'العبادات اليومية',
        badge: 'الأكثر استخداماً',
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
        items: [
          { route: 'adhkar', title: 'الأذكار', sub: 'أذكار الصباح والمساء', icon: 'spark', tone: 'gold' },
          { route: 'duas', title: 'الأدعية', sub: 'أدعية مأثورة', icon: 'heart', tone: 'rose' },
          { route: 'qibla', title: 'القبلة', sub: 'تحديد الاتجاه', icon: 'target', tone: 'gold' },
          { route: 'prayer', title: 'مواقيت الصلاة', sub: 'تنبيهات الأذان', icon: 'sun', tone: 'plum' },
          { route: 'quran-journey', title: 'رحلتي مع القرآن', sub: 'حفظ ومراجعة', icon: 'award', tone: 'gold' },
        ]
      },
      {
        id: 'knowledge',
        title: 'القرآن والعلم الشرعي',
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>`,
        items: [
          { route: 'seerah', title: 'السيرة النبوية', sub: 'محطات السيرة', icon: 'star', tone: 'gold' },
          { route: 'names', title: 'أسماء الله الحسنى', sub: 'معانٍ وتدبر', icon: 'spark', tone: 'gold' },
          { route: 'hadith', title: 'الأحاديث النبوية', sub: 'متون صحيحة', icon: 'book', tone: 'plum' },
          { route: 'library', title: 'المكتبة الإسلامية', sub: 'كتب ومقالات', icon: 'book', tone: 'plum' },
          { route: 'quiz', title: 'اختبر معلوماتك', sub: 'تحديات شرعية', icon: 'award', tone: 'gold' }
        ]
      },
      {
        id: 'occasions',
        title: 'المناسبات والأعمال',
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`,
        items: [
          { route: 'fasting', title: 'الصيام', sub: 'نوافل وأيام بيض', icon: 'moon', tone: 'gold' },
          { route: 'calendar', title: 'التقويم الهجري', sub: 'التاريخ والمناسبات', icon: 'moon', tone: 'plum' },
          { route: 'friday', title: 'تذكير الجمعة', sub: 'سنن الجمعة', icon: 'sun', tone: 'gold' },
          { route: 'charity', title: 'الصدقة والخير', sub: 'أبواب الخير', icon: 'heartFilled', tone: 'rose' },
          { route: 'zakat', title: 'الزكاة', sub: 'حساب الزكاة', icon: 'award', tone: 'mint' }
        ]
      },
      {
        id: 'tools',
        title: 'التفضيلات والأدوات',
        icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
        items: [
          ...(isAdmin ? [{ route: 'admin', title: 'لوحة الإدارة', sub: 'إدارة المنصة', icon: 'settings', tone: 'gold' }] : []),
          { route: 'account', title: isGuest ? 'تسجيل الدخول' : 'الحساب الشخصي', sub: isGuest ? 'للمزامنة بين أجهزتك' : 'الملف والمزامنة', icon: 'star', tone: 'rose', avatar: true },
          { route: 'favorites', title: 'المفضلة', sub: 'أذكارك وأحاديثك المحفوظة', icon: 'heart', tone: 'rose' },
          { route: 'stats', title: 'الإحصائيات', sub: 'تتبع الإنجاز', icon: 'chart', tone: 'plum' },
          { route: 'settings', title: 'الإعدادات', sub: 'تخصيص التطبيق', icon: 'settings', tone: 'gold' },
          { route: 'search', title: 'البحث الشامل', sub: 'ابحث في المحتوى', icon: 'search', tone: 'plum' }
        ]
      }
    ];

    const totalItemsCount = sections.reduce((sum, sec) => sum + sec.items.length, 0);

    WIRD.UI.openModal({
      title: 'أقسام منصة وِرد',
      dialogClass: 'modal-dialog--more-sheet',
      initialFocus: 'none',
      bodyHtml: `
        <div class="wird-sheet-hero">
          <svg class="wird-sheet-pattern" viewBox="0 0 400 120" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
            <circle cx="340" cy="20" r="78" stroke="#FFFFFF" stroke-opacity="0.09" stroke-width="1.2"/>
            <circle cx="340" cy="20" r="52" stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="1.2"/>
            <circle cx="65" cy="30" r="64" stroke="#FFFFFF" stroke-opacity="0.08" stroke-width="1.2"/>
            <path d="M0 92 Q200 126 400 92 L400 120 L0 120 Z" fill="var(--sheet-bg, var(--bg-surface))"/>
            <path d="M0 92 Q200 126 400 92" stroke="#E0B879" stroke-width="2" stroke-opacity="0.85" fill="none"/>
          </svg>
          <button type="button" class="wird-sheet-close-x" id="more-sheet-close-x" aria-label="إغلاق">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
          <div class="wird-sheet-hero-text">
            <h2>أقسام منصة وِرد</h2>
            <span class="wird-sheet-count-pill">${WIRD.Arabic.formatNumber(totalItemsCount)} قسماً وعبادة</span>
          </div>
          <div class="wird-sheet-rosette" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 1.5l2.6 4.7 5.3-.5-1.9 5 3.8 3.8-4.7 2.6.5 5.3-5-1.9-3.8 3.8-2.6-4.7-5.3.5 1.9-5-3.8-3.8 4.7-2.6-.5-5.3 5 1.9z"/></svg>
          </div>
        </div>

        <div class="wird-sheet-content">
          <div class="wird-sheet-search-wrap">
            <span class="wird-sheet-search-icon" aria-hidden="true">${WIRD.UI.icon('search')}</span>
            <input type="search" id="more-sheet-search" autocomplete="off" enterkeyhint="search" class="wird-sheet-search-input" placeholder="ابحث عن قسم أو عبادة..." aria-label="ابحث عن قسم أو عبادة" />
          </div>

          <div id="more-sheet-sections">
            ${sections.map((sec) => `
              <div class="wird-sheet-section" data-sheet-section="${sec.id}">
                <div class="wird-sheet-section-head">
                  <div class="wird-sheet-section-title">
                    <span class="wird-sheet-section-ico">${sec.icon}</span>
                    <h3>${sec.title}</h3>
                  </div>
                  ${sec.badge ? `<span class="wird-sheet-badge">${sec.badge}</span>` : ''}
                </div>
                <div class="wird-sheet-grid-2">
                  ${sec.items.map((item) => `
                    <button type="button" class="wird-sheet-tile" data-more-route="${item.route}" data-search-text="${WIRD.Arabic.escapeHtml(item.title + ' ' + item.sub)}">
                      <span class="wird-sheet-tile-ico is-${item.tone}">${item.avatar && WIRD.Auth?.getDisplayAvatarUrl?.() ? `<img class="wird-sheet-tile-avatar" src="${WIRD.Arabic.escapeHtml(WIRD.Auth.getDisplayAvatarUrl())}" alt="" />` : WIRD.UI.icon(item.icon)}</span>
                      <span class="wird-sheet-tile-copy">
                        <strong>${item.title}</strong>
                        <small>${item.sub}</small>
                      </span>
                    </button>
                  `).join('')}
                </div>
              </div>
            `).join('')}
            <p class="wird-sheet-empty" id="more-sheet-empty" style="display:none;">لا توجد أقسام مطابقة لبحثك.</p>
          </div>
        </div>
      `,
      actionsHtml: `<button type="button" class="btn btn-primary wird-sheet-footer-close" id="close-more-modal">إغلاق</button>`,
      onMount: () => {
        document.getElementById('close-more-modal')?.addEventListener('click', WIRD.UI.closeModal);
        document.getElementById('more-sheet-close-x')?.addEventListener('click', WIRD.UI.closeModal);

        document.querySelectorAll('#more-sheet-sections [data-more-route]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const target = btn.getAttribute('data-more-route');
            WIRD.UI.closeModal();
            WIRD.Router.navigate(target);
          });
        });

        const searchEl = document.getElementById('more-sheet-search');
        searchEl?.addEventListener('input', () => {
          const q = String(searchEl.value || '').trim().toLowerCase();
          let anyVisible = false;
          document.querySelectorAll('#more-sheet-sections .wird-sheet-section').forEach((secEl) => {
            let secVisible = 0;
            secEl.querySelectorAll('.wird-sheet-tile').forEach((tile) => {
              const hay = (tile.getAttribute('data-search-text') || '').toLowerCase();
              const match = !q || hay.includes(q);
              tile.style.display = match ? 'flex' : 'none';
              if (match) secVisible += 1;
            });
            secEl.style.display = secVisible > 0 ? 'block' : 'none';
            if (secVisible > 0) anyVisible = true;
          });
          const emptyEl = document.getElementById('more-sheet-empty');
          if (emptyEl) emptyEl.style.display = anyVisible ? 'none' : 'block';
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
      // Respect a recent dismissal instead of nagging on every visit.
      let dismissedAt = 0;
      try { dismissedAt = Number(global.localStorage.getItem('wird_pwa_install_dismissed_at') || 0); } catch (_) {}
      const dismissedRecently = dismissedAt && Date.now() - dismissedAt < 14 * 24 * 60 * 60 * 1000;
      if (installBar && !dismissedRecently) installBar.classList.add('visible');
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
      try { global.localStorage.setItem('wird_pwa_install_dismissed_at', String(Date.now())); } catch (_) {}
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
    const isGuest = authSt?.status === 'guest';
    const offline = WIRD.Auth?.isOffline?.() || false;
    const p = authSt?.profile || {};
    const label = isGuest ? 'ضيف — تسجيل الدخول' : p.display_name || (p.email ? p.email.split('@')[0] : '') || 'حسابي';

    const desktopBtn = document.getElementById('desktop-account-btn');
    if (desktopBtn) {
      desktopBtn.style.display = isAuthed || isGuest ? 'inline-flex' : 'none';
      const labelNode = document.getElementById('desktop-account-label');
      const dotNode = document.getElementById('desktop-account-dot');
      if (labelNode) labelNode.textContent = label;
      if (dotNode) dotNode.classList.toggle('is-offline', offline);
    }

    const mobileBtn = document.getElementById('header-account-btn');
    if (mobileBtn) {
      mobileBtn.style.display = isAuthed || isGuest ? 'grid' : 'none';
    }

    const avatarUrl = (isAuthed || isGuest) ? (WIRD.Auth?.getDisplayAvatarUrl?.() || null) : null;
    for (const imgId of ['header-account-avatar', 'desktop-account-avatar']) {
      const img = document.getElementById(imgId);
      if (!img) continue;
      if (avatarUrl) {
        if (img.getAttribute('src') !== avatarUrl) img.src = avatarUrl;
        img.hidden = false;
      } else {
        img.removeAttribute('src');
        img.hidden = true;
      }
    }
    const headerIcon = document.getElementById('header-account-icon');
    if (headerIcon) headerIcon.style.display = avatarUrl ? 'none' : '';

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
    WIRD.ThemeToggle?.mountAll?.();
    applyTheme(state.theme || 'light', { skipStore: true, skipSync: true });
    bindNavigation();
    setupPWA();
    WIRD.Native?.init?.();
    WIRD.CloudSync?.init?.();

    let wasAuthed = false;
    let wasEntered = false;
    if (WIRD.Auth?.subscribe) {
      WIRD.Auth.subscribe((authSt) => {
        const nowAuthed = authSt?.status === 'authenticated';
        const nowEntered = nowAuthed || authSt?.status === 'guest';
        WIRD.Pages.AuthGate?.render?.();
        syncAccountBadge();

        if (nowEntered && !wasEntered) {
          startAuthenticatedServices();
          WIRD.Router.renderCurrent();
          WIRD.AdminService?.refreshPublicOperationalData?.().then(() => {
            if (WIRD.Router?.getCurrentRoute?.() === 'home') {
              WIRD.Router.renderCurrent();
            }
          }).catch(() => {});
        }
        if (nowAuthed && !wasAuthed) {
          // Guest data is already local; syncOnLogin merges/uploads it safely.
          WIRD.Router.renderCurrent();
          WIRD.CloudSync?.syncOnLogin?.();
        } else if (!nowEntered) {
          WIRD.CloudSync?.resetSessionRuntime?.();
          WIRD.UI?.closeModal?.();
          const container = document.getElementById('app-view');
          if (container) container.innerHTML = '';
        }
        wasAuthed = nowAuthed;
        wasEntered = nowEntered;
      });
    }

    WIRD.Pages.AuthGate?.render?.();
    WIRD.Router.init();
    WIRD.Auth?.init?.();

  }

  WIRD.App = {
    init,
    applyTheme,
    openMoreMenuModal,
    getDailyDuaDate: getSavedDailyDuaDate,
    setDailyDuaDateFromCloud: (dateKey) => saveDailyDuaDate(dateKey, { skipSync: true })
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
