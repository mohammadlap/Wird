/* ==========================================================================
   WIRD | وِرد — Offline-First PWA Service Worker
   Precaches all app shell assets on install, uses Network-First with fast
   cache fallback when online so updates appear cleanly and offline mode works
   for every page and asset.
   ========================================================================== */

const CACHE_VERSION = 'wird-cache-v1.5.3';
const FONT_CACHE = 'wird-fonts-v1';
const ADHAN_CACHE = 'wird-adhan-audio-v1';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './offline.html',
  './404.html',
  './manifest.json',
  './css/tokens.css',
  './css/layout.css',
  './css/components.css',
  './css/pages.css',
  './css/quran.css',
  './css/prayer.css',
  './css/features.css',
  './css/auth.css',
  './data/tasbih-data.js',
  './data/adhkar-data.js',
  './data/hadiths-data.js',
  './data/quran-data.js',
  './data/cities-data.js',
  './data/islamic-data.js',
  './data/ayah-daily-data.js',
  './data/quiz-friday-data.js',
  './js/vendor/supabase.min.js',
  './js/core/arabic.js',
  './js/core/hijri.js',
  './js/core/supabase-config.js',
  './js/core/auth.js',
  './js/core/notifications.js',
  './js/core/storage.js',
  './js/core/quran-storage.js',
  './js/core/quran-motivation.js',
  './js/core/prayer-calc.js',
  './js/core/prayer-storage.js',
  './js/core/features-storage.js',
  './js/core/cloud-sync.js',
  './js/core/admin-service.js',
  './js/core/native-bridge.js',
  './js/core/router.js',
  './js/components/ui.js',
  './js/components/theme-toggle.js',
  './js/components/reminders.js',
  './js/components/quran-audio.js',
  './js/components/quran-listen-audio.js',
  './js/components/adhan-player.js',
  './js/pages/home.js',
  './js/pages/quran-listen.js',
  './js/pages/quran.js',
  './js/pages/quran-journey.js',
  './js/pages/prayer.js',
  './js/pages/islamic-sections.js',
  './js/pages/quiz.js',
  './js/pages/friday.js',
  './js/pages/tasbih.js',
  './js/pages/adhkar.js',
  './js/pages/hadith.js',
  './js/pages/favorites.js',
  './js/pages/stats.js',
  './js/pages/search.js',
  './js/pages/settings.js',
  './js/pages/auth-gate.js',
  './js/pages/account.js',
  './js/pages/admin.js',
  './js/app.js',
  './assets/icons/logo.svg',
  './assets/icons/icon.svg',
  './assets/icons/icon-72.png',
  './assets/icons/icon-96.png',
  './assets/icons/icon-128.png',
  './assets/icons/icon-144.png',
  './assets/icons/icon-152.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-384.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './assets/images/banner-morning.svg',
  './assets/images/banner-evening.svg',
  './assets/images/banner-night.svg',
  './assets/images/banner-mosque.svg',
  './assets/images/banner-hadith.svg',
  './assets/images/banner-tasbih.svg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.all(
          APP_SHELL_ASSETS.map((asset) =>
            cache.add(new Request(asset, { cache: 'no-cache' }))
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== CACHE_VERSION && k !== FONT_CACHE && k !== ADHAN_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SYNC_PRAYER_SCHEDULE') {
    self.prayerScheduleSnapshot = event.data.payload;
  }
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'وِرد | تنبيه الصلاة',
    body: 'حان الآن موعد الصلاة — تقبّل الله طاعتكم',
    url: './index.html#prayer'
  };
  try {
    if (event.data) {
      const data = event.data.json();
      payload = { ...payload, ...data };
    }
  } catch (_) {
    if (event.data) payload.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: './assets/icons/icon-192.png',
      badge: './assets/icons/icon-96.png',
      dir: 'rtl',
      lang: 'ar',
      data: { url: payload.url || './index.html#prayer' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification?.data?.url || './index.html#prayer';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && targetUrl) {
            try { client.navigate(targetUrl); } catch (_) {}
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Cache Google Fonts stylesheets & font files gracefully with stale-while-revalidate
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const fetchPromise = fetch(req)
          .then((res) => {
            if (res && res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || fetchPromise;
      })
    );
    return;
  }

  // Cache downloaded Adhan MP3 files cleanly for offline playback
  if (url.origin === 'https://cdn.aladhan.com') {
    event.respondWith(
      caches.open(ADHAN_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        return fetch(req);
      })
    );
    return;
  }

  // Only intercept same-origin requests
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first with cached app shell fallback for offline mode
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_VERSION).then((c) => c.put('./index.html', copy));
          }
          return res;
        })
        .catch(async () => {
          const cachedShell = await caches.match('./index.html');
          if (cachedShell) return cachedShell;
          return caches.match('./offline.html');
        })
    );
    return;
  }

  // Same-origin static assets: revalidate with server when online (prevents stale HTTP cache),
  // instant Cache fallback when offline.
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;
  let networkReq = req;
  try {
    networkReq = new Request(req, { cache: 'no-cache' });
  } catch (_) {
    networkReq = req;
  }

  event.respondWith(
    fetch(networkReq)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(async () => {
        const cached = await caches.match(req, { ignoreSearch: true });
        if (cached) return cached;
        return caches.match('./offline.html');
      })
  );
});
