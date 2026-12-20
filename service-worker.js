/* ==========================================================================
   WIRD | وِرد — Offline-First PWA Service Worker
   The production build injects the precache list (every dist asset, lazy
   route bundles included) and a content-derived cache version below.
   Navigations are network-first; fingerprinted static assets are
   cache-first with background revalidation for unhashed files.
   ========================================================================== */

const CACHE_VERSION = '__WIRD_CACHE_VERSION__'.startsWith('__')
  ? 'wird-cache-dev'
  : '__WIRD_CACHE_VERSION__';
const FONT_CACHE = 'wird-fonts-v1';
const ADHAN_CACHE = 'wird-adhan-audio-v1';

// Injected by scripts/build.mjs from the real dist contents. When the repo
// root is served directly (no build), fall back to the minimal shell and
// let the fetch handler runtime-cache everything else on first use.
const APP_SHELL_ASSETS = /*__WIRD_PRECACHE__*/ null;
const PRECACHE_ASSETS = APP_SHELL_ASSETS || [
  './',
  './index.html',
  './offline.html',
  './404.html',
  './manifest.json'
];
const CRITICAL_ASSETS = ['./', './index.html', './offline.html', './manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      // One missing non-critical asset must not sink the whole install;
      // the app shell itself is required for offline use.
      const results = await Promise.allSettled(
        PRECACHE_ASSETS.map((asset) => cache.add(new Request(asset, { cache: 'no-cache' })))
      );
      const failedCritical = PRECACHE_ASSETS.filter(
        (asset, i) => CRITICAL_ASSETS.includes(asset) && results[i].status === 'rejected'
      );
      if (failedCritical.length) {
        throw new Error(`Critical precache failed: ${failedCritical.join(', ')}`);
      }
      await self.skipWaiting();
    })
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
  const data = event.notification?.data || {};
  let targetUrl = data.url || './index.html#prayer';
  // Prayer follow-up actions («نعم، صليت» / «ذكّرني لاحقًا»): hand the
  // answer to the app via the tracker route; it records it idempotently.
  if (data.followUp && (event.action === 'prayed-yes' || event.action === 'prayed-snooze')) {
    const q = new URLSearchParams({
      followUp: event.action === 'prayed-yes' ? 'yes' : 'snooze',
      prayer: data.followUp.prayerKey || '',
      date: data.followUp.dateKey || ''
    });
    targetUrl = `./index.html#tracker?${q.toString()}`;
  }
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
        const res = await fetch(req);
        if (res && (res.ok || res.type === 'opaque')) {
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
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

  // Same-origin static assets: cache-first (CSS/JS/data filenames are
  // content-fingerprinted in production), revalidating in the background
  // so unhashed assets (images, icons) still refresh.
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;
  event.respondWith(
    caches.open(CACHE_VERSION).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        })
        .catch(() => null);
      if (cached) {
        event.waitUntil(network.catch(() => {}));
        return cached;
      }
      const res = await network;
      if (res) return res;
      // Never answer a script/style/image request with HTML: that masks
      // the real failure behind a MIME error.
      return new Response('', { status: 504, statusText: 'Offline asset unavailable' });
    })
  );
});
