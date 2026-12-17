/* ==========================================================================
   WIRD | وِرد — Public Supabase Client Configuration (Web & Capacitor)
   NOTE: Contains ONLY the public Project URL and public Publishable Key.
   NEVER place service_role, sb_secret_, or OAuth secrets in client files.
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const SUPABASE_URL = 'https://unqcntxparpolotlzsuw.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_buEKVkxlEHE4UP7J3eKfPw_laDYE0th';
  const NATIVE_REDIRECT_URL = 'com.mohammadlap.wird://auth/callback';

  const memoryStore = new Map();
  const safeStorage = {
    getItem(key) {
      try {
        return global.localStorage ? global.localStorage.getItem(key) : memoryStore.get(key) ?? null;
      } catch (_) {
        return memoryStore.get(key) ?? null;
      }
    },
    setItem(key, value) {
      memoryStore.set(key, String(value));
      try {
        if (global.localStorage) global.localStorage.setItem(key, String(value));
      } catch (_) {}
    },
    removeItem(key) {
      memoryStore.delete(key);
      try {
        if (global.localStorage) global.localStorage.removeItem(key);
      } catch (_) {}
    }
  };

  let clientInstance = null;

  function getSupabaseClient() {
    if (clientInstance) return clientInstance;
    const sdk = global.supabase;
    if (!sdk || typeof sdk.createClient !== 'function') {
      return null;
    }

    clientInstance = sdk.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'wird_supabase_auth',
        storage: safeStorage
      }
    });

    return clientInstance;
  }

  WIRD.SUPABASE_CONFIG = {
    url: SUPABASE_URL,
    publishableKey: SUPABASE_PUBLISHABLE_KEY,
    nativeRedirectUrl: NATIVE_REDIRECT_URL
  };
  WIRD.getSupabaseClient = getSupabaseClient;
})(window);
