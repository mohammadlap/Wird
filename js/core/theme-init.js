/* Apply the saved theme before first paint (loaded synchronously in <head>,
   replacing the former inline script so a strict CSP stays possible). */
(function () {
  'use strict';
  try {
    var raw = localStorage.getItem('wird_app_state');
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.theme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        var m = document.querySelector('meta[name="theme-color"]');
        if (m) m.setAttribute('content', '#2A212F');
      }
    }
  } catch (_) {}
})();
