/* ==========================================================================
   WIRD | وِرد — Hash-Based SPA Router
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const ROUTES = {
    home: { title: 'الرئيسية', render: () => WIRD.Pages.Home.render() },
    quran: { title: 'القرآن الكريم', render: () => WIRD.Pages.Quran.render() },
    'quran-journey': { title: 'رحلتي مع القرآن', render: () => WIRD.Pages.QuranJourney.render() },
    tasbih: { title: 'المسبحة الإلكترونية', render: () => WIRD.Pages.Tasbih.render() },
    adhkar: { title: 'مكتبة الأذكار', render: () => WIRD.Pages.Adhkar.render() },
    duas: { title: 'الأدعية المأثورة', render: () => WIRD.Pages.Duas.render() },
    prayer: { title: 'مواقيت الصلاة', render: () => WIRD.Pages.Prayer.render() },
    qibla: { title: 'اتجاه القبلة', render: () => WIRD.Pages.Qibla.render() },
    tracker: { title: 'متابعة العبادات', render: () => WIRD.Pages.Tracker.render() },
    hadith: { title: 'الأحاديث النبوية', render: () => WIRD.Pages.Hadith.render() },
    names: { title: 'أسماء الله الحسنى', render: () => WIRD.Pages.Names.render() },
    seerah: { title: 'السيرة النبوية', render: () => WIRD.Pages.Seerah.render() },
    library: { title: 'المكتبة الإسلامية', render: () => WIRD.Pages.Library.render() },
    quiz: { title: 'اختبر معلوماتك الإسلامية', render: () => WIRD.Pages.Quiz.render() },
    calendar: { title: 'التقويم الهجري', render: () => WIRD.Pages.Calendar.render() },
    fasting: { title: 'الصيام', render: () => WIRD.Pages.Fasting.render() },
    friday: { title: 'تذكير يوم الجمعة', render: () => WIRD.Pages.Friday.render() },
    zakat: { title: 'الزكاة', render: () => WIRD.Pages.Zakat.render() },
    charity: { title: 'الصدقة والأعمال الخيرية', render: () => WIRD.Pages.Charity.render() },
    favorites: { title: 'المفضلة', render: () => WIRD.Pages.Favorites.render() },
    stats: { title: 'الإحصائيات والإنجازات', render: () => WIRD.Pages.Stats.render() },
    search: { title: 'البحث الشامل', render: () => WIRD.Pages.Search.render() },
    settings: { title: 'الإعدادات', render: () => WIRD.Pages.Settings.render() },
    account: { title: 'الحساب الشخصي', render: () => WIRD.Pages.Account.render() },
    admin: { title: 'لوحة الإدارة', render: () => WIRD.Pages.Admin.render() }
  };

  let currentRoute = 'home';
  let currentParams = {};

  function parseHash() {
    const raw = (global.location.hash || '#home').replace(/^#/, '');
    const [pagePart, queryPart] = raw.split('?');
    const routeName = ROUTES[pagePart] ? pagePart : 'home';
    const params = {};
    if (queryPart) {
      const usp = new URLSearchParams(queryPart);
      usp.forEach((v, k) => {
        params[k] = v;
      });
    }
    return { routeName, params };
  }

  function navigate(routeName, params = {}) {
    if (WIRD.Auth && !WIRD.Auth.canEnterApp()) {
      WIRD.Pages.AuthGate?.render?.();
      return;
    }
    const cleanRoute = ROUTES[routeName] ? routeName : 'home';
    const qs = new URLSearchParams(params).toString();
    const targetHash = qs ? `#${cleanRoute}?${qs}` : `#${cleanRoute}`;
    if (global.location.hash !== targetHash) {
      global.location.hash = targetHash;
    } else {
      renderCurrent();
    }
  }

  function syncNavUI(routeName) {
    const labelEl = document.getElementById('header-page-label');
    const desktopTitleEl = document.getElementById('desktop-page-title');
    const routeTitle = ROUTES[routeName]?.title || 'وِرد';
    if (labelEl) labelEl.textContent = routeTitle;
    if (desktopTitleEl) desktopTitleEl.textContent = routeTitle;

    document.querySelectorAll('[data-nav-route]').forEach((el) => {
      const target = el.getAttribute('data-nav-route');
      const isMoreMatch =
        target === 'more' &&
        !['home', 'quran', 'tasbih', 'favorites'].includes(routeName);
      el.classList.toggle('active', target === routeName || isMoreMatch);
    });

    // Update favorite indicator dot & sidebar badge count
    const state = WIRD.Store.getState();
    const favCount =
      (state.favorites.adhkar?.length || 0) +
      (state.favorites.hadiths?.length || 0) +
      (state.favorites.ayahs?.length || 0);
    const headerFavBtn = document.getElementById('header-fav-btn');
    if (headerFavBtn) headerFavBtn.classList.toggle('has-items', favCount > 0);
    const sidebarFavBadge = document.getElementById('sidebar-fav-count');
    if (sidebarFavBadge) {
      sidebarFavBadge.textContent = favCount > 0 ? String(favCount) : '';
      sidebarFavBadge.style.display = favCount > 0 ? 'inline-block' : 'none';
    }
  }

  function renderCurrent() {
    const { routeName, params } = parseHash();
    currentRoute = routeName;
    currentParams = params;
    const container = document.getElementById('app-view');
    if (!container) return;

    if (WIRD.Auth && !WIRD.Auth.canEnterApp()) {
      container.innerHTML = '';
      WIRD.Pages.AuthGate?.render?.();
      return;
    }

    syncNavUI(routeName);
    container.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'page-view';
    wrapper.id = `page-${routeName}`;
    container.appendChild(wrapper);

    ROUTES[routeName].render();
    global.scrollTo({ top: 0, behavior: 'auto' });
  }

  function init() {
    global.addEventListener('hashchange', renderCurrent);
    renderCurrent();
  }

  WIRD.Router = {
    init,
    navigate,
    renderCurrent,
    getCurrentRoute: () => currentRoute,
    getParams: () => currentParams
  };
})(window);
