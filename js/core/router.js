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

  /* ---- Glassy Tab Bar: sliding notch + raised icon bubble ----
     The bubble rests on the route's bottom tab; routes that live in the
     More sheet rest it on "More" (their group), so it never gets stuck.
     Opening the More sheet does not move it; closing returns to the
     current route's tab because it never left. */
  const BOTTOM_TAB_ROUTES = ['home', 'quran', 'tasbih', 'favorites'];
  let tabBarX = null;
  let tabBarTarget = null;
  let tabBarAnimFrame = null;
  let tabBarResizeBound = false;

  function tabBarElements() {
    return {
      nav: document.querySelector('.bottom-nav'),
      glass: document.querySelector('.bottom-nav-glass'),
      bubble: document.getElementById('bottom-nav-bubble')
    };
  }

  function setTabBarX(x) {
    const { nav, glass, bubble } = tabBarElements();
    if (!nav || !bubble) return;
    tabBarX = x;
    bubble.style.transform = `translate3d(${x}px, 0, 0)`;
    if (glass) {
      const w = nav.clientWidth;
      const h = nav.clientHeight;
      const dip = 30;
      const half = 42;
      glass.style.clipPath =
        `path('M 0 0 L ${x - half} 0 C ${x - 30} 0 ${x - 30} ${dip} ${x} ${dip} ` +
        `C ${x + 30} ${dip} ${x + 30} 0 ${x + half} 0 L ${w} 0 L ${w} ${h} L 0 ${h} Z')`;
    }
  }

  function setBubbleIcon(button, pop) {
    const { bubble } = tabBarElements();
    const slot = bubble?.querySelector('.bottom-nav-bubble-icon');
    const svg = button?.querySelector('svg');
    if (!slot || !svg) return;
    slot.innerHTML = '';
    slot.appendChild(svg.cloneNode(true));
    if (pop) {
      slot.classList.remove('is-popping');
      void slot.offsetWidth;
      slot.classList.add('is-popping');
    }
  }

  function updateTabBar(routeName) {
    const target = BOTTOM_TAB_ROUTES.includes(routeName) ? routeName : 'more';
    const { nav } = tabBarElements();
    const button = document.querySelector(`.bottom-nav-item[data-nav-route="${target}"]`);
    if (!nav || !button || getComputedStyle(nav).display === 'none') return '';

    if (!tabBarResizeBound) {
      tabBarResizeBound = true;
      global.addEventListener('resize', () => {
        if (tabBarTarget) {
          const btn = document.querySelector(`.bottom-nav-item[data-nav-route="${tabBarTarget}"]`);
          const { nav: n } = tabBarElements();
          if (btn && n && getComputedStyle(n).display !== 'none') {
            const r = btn.getBoundingClientRect();
            setTabBarX(r.left + r.width / 2 - n.getBoundingClientRect().left);
          }
        }
      });
    }

    const navRect = nav.getBoundingClientRect();
    const btnRect = button.getBoundingClientRect();
    const targetX = btnRect.left + btnRect.width / 2 - navRect.left;
    const reduced = global.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (tabBarX === null || reduced || target === tabBarTarget) {
      if (tabBarAnimFrame) cancelAnimationFrame(tabBarAnimFrame);
      tabBarAnimFrame = null;
      const changed = target !== tabBarTarget;
      tabBarTarget = target;
      setTabBarX(targetX);
      if (changed) setBubbleIcon(button, false);
      return '';
    }

    const fromX = tabBarX;
    const direction = targetX < fromX ? 'left' : 'right';
    tabBarTarget = target;
    if (tabBarAnimFrame) cancelAnimationFrame(tabBarAnimFrame);
    const duration = 520;
    const start = performance.now();
    let swapped = false;
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      setTabBarX(fromX + (targetX - fromX) * eased);
      if (!swapped && t >= 0.45) {
        swapped = true;
        setBubbleIcon(button, true);
      }
      if (t < 1) {
        tabBarAnimFrame = requestAnimationFrame(step);
      } else {
        tabBarAnimFrame = null;
        setTabBarX(targetX);
        if (!swapped) setBubbleIcon(button, true);
      }
    };
    tabBarAnimFrame = requestAnimationFrame(step);
    return direction;
  }

  function syncNavUI(routeName) {
    const labelEl = document.getElementById('header-page-label');
    const desktopTitleEl = document.getElementById('desktop-page-title');
    const routeTitle = ROUTES[routeName]?.title || 'وِرد';
    if (labelEl) labelEl.textContent = routeTitle;
    if (desktopTitleEl) desktopTitleEl.textContent = routeTitle;

    document.title = routeName === 'home' ? 'وِرد | WIRD — المسبحة الذكية والأذكار الإسلامية' : `${routeTitle} | وِرد`;
    document.querySelectorAll('[data-nav-route]').forEach((el) => {
      const target = el.getAttribute('data-nav-route');
      const isMoreMatch =
        target === 'more' &&
        !['home', 'quran', 'tasbih', 'favorites'].includes(routeName);
      const isActive = target === routeName || isMoreMatch;
      el.classList.toggle('active', isActive);
      if (target === routeName) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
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

    return updateTabBar(routeName);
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

    const slideDirection = syncNavUI(routeName);
    container.innerHTML = '';
    const wrapper = document.createElement('div');
    wrapper.className = 'page-view' + (slideDirection ? ` page-enter-from-${slideDirection}` : '');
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
