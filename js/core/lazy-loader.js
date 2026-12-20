/* ==========================================================================
   WIRD | وِرد — Lazy script loader for route bundles
   Scripts stay in the Service Worker precache, so a bundle that was not
   needed at startup still loads offline on first visit to its route.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});
  const pending = new Map();
  const loaded = new Set();

  function loadScript(src) {
    if (loaded.has(src)) return Promise.resolve();
    if (pending.has(src)) return pending.get(src);

    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = false;
      script.dataset.lazySrc = src;
      script.addEventListener('load', () => {
        loaded.add(src);
        pending.delete(src);
        resolve();
      }, { once: true });
      script.addEventListener('error', () => {
        pending.delete(src);
        script.remove();
        reject(new Error(`Failed to load ${src}`));
      }, { once: true });
      document.body.appendChild(script);
    });

    pending.set(src, promise);
    return promise;
  }

  // Sequential on purpose: page modules register on WIRD.Pages and may rely
  // on data modules having run first.
  async function loadScripts(sources) {
    for (const src of sources || []) {
      await loadScript(src);
    }
  }

  WIRD.Lazy = {
    loadScript,
    loadScripts,
    isLoaded: (src) => loaded.has(src)
  };
})(window);
