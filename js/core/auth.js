/* ==========================================================================
   WIRD | وِرد — Authentication, Session Persistence, Google OAuth PKCE &
   Offline Re-entry Verification (Phase 2 — Without Cloud Data Sync)
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const AUTH_CACHE_KEY = 'wird_auth_cache';
  const GUEST_MODE_KEY = 'wird_guest_mode';
  const PROFILE_AVATAR_KEY = 'wird_profile_avatar';
  const ONLINE_RECHECK_MIN_MS = 60 * 1000;
  const LAST_SEEN_PING_MS = 5 * 60 * 1000;

  const listeners = new Set();
  let initialized = false;
  let deepLinkBound = false;
  let lastSeenPingAt = 0;
  let verifyInFlight = null;

  const state = {
    status: 'loading', // 'loading' | 'guest' | 'unauthenticated' | 'awaiting_confirmation' | 'recovery' | 'disabled' | 'authenticated'
    user: null,
    profile: null,
    session: null,
    offlineMode: false,
    pendingEmail: '',
    infoMessage: '',
    error: '',
    disabledReason: '',
    lastVerifiedAt: 0
  };

  function emit() {
    const snap = getState();
    for (const fn of listeners) {
      try {
        fn(snap);
      } catch (_) {}
    }
  }

  function getState() {
    return {
      status: state.status,
      user: state.user,
      profile: state.profile ? { ...state.profile } : null,
      session: state.session,
      offlineMode: state.offlineMode,
      pendingEmail: state.pendingEmail,
      infoMessage: state.infoMessage,
      error: state.error,
      disabledReason: state.disabledReason,
      lastVerifiedAt: state.lastVerifiedAt,
      guest: state.status === 'guest'
    };
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function isAuthenticated() {
    return state.status === 'authenticated';
  }

  function isGuest() {
    return state.status === 'guest';
  }

  // Guests may use the full local app; account-only actions must check
  // isAuthenticated() instead of canEnterApp().
  function canEnterApp() {
    return isAuthenticated() || isGuest();
  }

  function readGuestFlag() {
    try {
      return global.localStorage?.getItem(GUEST_MODE_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  function writeGuestFlag(enabled) {
    try {
      if (enabled) global.localStorage?.setItem(GUEST_MODE_KEY, '1');
      else global.localStorage?.removeItem(GUEST_MODE_KEY);
    } catch (_) {}
  }

  function enterAsGuest() {
    if (isAuthenticated()) return { ok: true };
    if (state.status === 'disabled' || state.status === 'recovery') {
      return { ok: false, error: 'أكمل الخطوة الحالية أولاً.' };
    }
    writeGuestFlag(true);
    state.user = null;
    state.profile = null;
    state.session = null;
    state.offlineMode = false;
    state.error = '';
    state.status = 'guest';
    emit();
    return { ok: true };
  }

  function exitGuestToSignIn() {
    writeGuestFlag(false);
    if (isGuest()) {
      state.status = 'unauthenticated';
      state.error = '';
      emit();
    }
    return { ok: true };
  }

  // When there is no account session, a remembered guest choice re-enters
  // the local app instead of showing the gate again.
  function applyGuestOrUnauthenticated() {
    if (['awaiting_confirmation', 'recovery', 'disabled'].includes(state.status)) return false;
    state.user = null;
    state.profile = null;
    state.session = null;
    state.offlineMode = false;
    state.status = readGuestFlag() ? 'guest' : 'unauthenticated';
    return isGuest();
  }

  function isOffline() {
    return state.offlineMode || (typeof navigator !== 'undefined' && navigator.onLine === false);
  }

  function readAuthCache() {
    try {
      const raw = global.localStorage?.getItem(AUTH_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.userId) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  }

  function writeAuthCache(profile, user) {
    if (!profile?.id) return;
    const payload = {
      userId: profile.id,
      email: profile.email || user?.email || '',
      displayName: profile.display_name || '',
      avatarUrl: profile.avatar_url || null,
      role: profile.role || 'user',
      status: profile.status || 'active',
      disabledReason: profile.disabled_reason || null,
      emailConfirmedAt: user?.email_confirmed_at || null,
      lastVerifiedAt: Date.now()
    };
    try {
      global.localStorage?.setItem(AUTH_CACHE_KEY, JSON.stringify(payload));
    } catch (_) {}
  }

  function clearAuthCache() {
    try {
      global.localStorage?.removeItem(AUTH_CACHE_KEY);
    } catch (_) {}
  }

  function isNative() {
    return Boolean(WIRD.Native?.isNative?.());
  }

  function getWebRedirectUrl() {
    const loc = global.location;
    if (!loc || !/^https?:$/.test(loc.protocol)) {
      return WIRD.SUPABASE_CONFIG?.nativeRedirectUrl || '';
    }
    return `${loc.origin}${loc.pathname}`;
  }

  function getRedirectUrl(flow = '') {
    const base = isNative() ? WIRD.SUPABASE_CONFIG.nativeRedirectUrl : getWebRedirectUrl();
    if (!flow || !base) return base;
    try {
      const u = new URL(base);
      u.searchParams.set('flow', flow);
      return u.toString();
    } catch (_) {
      const sep = base.includes('?') ? '&' : '?';
      return `${base}${sep}flow=${encodeURIComponent(flow)}`;
    }
  }

  function isPkceVerifierMissing(err) {
    const code = String(err?.code || '').toLowerCase();
    const name = String(err?.name || '');
    const msg = String(err?.message || err?.error_description || '').toLowerCase();
    return (
      name === 'AuthPKCECodeVerifierMissingError' ||
      code.includes('pkce_code_verifier_not_found') ||
      msg.includes('code verifier')
    );
  }

  function isNetworkError(err) {
    if (!err) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
    const name = String(err.name || '');
    const msg = String(err.message || err.error_description || '').toLowerCase();
    return (
      name === 'AuthRetryableFetchError' ||
      msg.includes('failed to fetch') ||
      msg.includes('network') ||
      msg.includes('load failed') ||
      msg.includes('fetch') ||
      msg.includes('timeout') ||
      err.status === 0
    );
  }

  function isEmailNotConfirmedError(err) {
    const code = String(err?.code || '').toLowerCase();
    const msg = String(err?.message || '').toLowerCase();
    return code.includes('email_not_confirmed') || msg.includes('email not confirmed');
  }

  function isBannedOrDisabledError(err) {
    const code = String(err?.code || '').toLowerCase();
    const msg = String(err?.message || '').toLowerCase();
    return code.includes('user_banned') || msg.includes('banned') || msg.includes('disabled');
  }

  function mapAuthError(err) {
    if (!err) return 'حدث خطأ غير متوقع، يرجى المحاولة مرة أخرى.';
    if (isNetworkError(err)) {
      return 'تعذر الاتصال بالخادم حالياً؛ يرجى التحقق من اتصال الإنترنت.';
    }
    const code = String(err.code || '').toLowerCase();
    const msg = String(err.message || err.error_description || '').toLowerCase();

    if (isEmailNotConfirmedError(err)) {
      return 'لم يتم تأكيد بريدك الإلكتروني بعد. افتح رسالة التفعيل المرسلة لبريدك أو أعد إرسالها.';
    }
    if (isBannedOrDisabledError(err)) {
      return 'تم تعطيل هذا الحساب من قِبل الإدارة.';
    }
    if (isPkceVerifierMissing(err)) {
      return 'تم فتح رابط التحقق في متصفح أو جلسة مختلفة عن التي بدأ منها الطلب. إذا كنت قد أكدت بريدك فيمكنك تسجيل الدخول الآن بالبريد وكلمة المرور.';
    }
    if (code.includes('invalid_credentials') || msg.includes('invalid login credentials')) {
      return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
    }
    if (code.includes('user_already_exists') || msg.includes('already registered')) {
      return 'هذا البريد الإلكتروني مسجّل بالفعل. يمكنك تسجيل الدخول أو استعادة كلمة المرور.';
    }
    if (msg.includes('password should be at least') || code.includes('weak_password')) {
      return 'كلمة المرور ضعيفة أو قصيرة؛ يجب أن تكون 6 أحرف على الأقل.';
    }
    if (code.includes('over_request_limit') || code.includes('over_email_send_rate_limit') || msg.includes('rate limit') || err.status === 429) {
      return 'تم إرسال عدة طلبات متتالية. يرجى الانتظار قليلاً ثم المحاولة.';
    }
    if (msg.includes('unsupported provider') || msg.includes('provider is not enabled')) {
      return 'تسجيل الدخول عبر Google غير مفعّل بعد في إعدادات Supabase Authentication.';
    }
    if (msg.includes('same_password') || msg.includes('different from the old password')) {
      return 'يجب أن تختلف كلمة المرور الجديدة عن كلمة المرور الحالية.';
    }
    return err.message || 'تعذر إتمام العملية، يرجى المحاولة مرة أخرى.';
  }

  function applyCachedOfflineSession(cache, session = null) {
    if (!cache || cache.status === 'disabled') return false;
    state.status = 'authenticated';
    state.user = session?.user || {
      id: cache.userId,
      email: cache.email,
      email_confirmed_at: cache.emailConfirmedAt
    };
    state.profile = {
      id: cache.userId,
      email: cache.email,
      display_name: cache.displayName || '',
      avatar_url: cache.avatarUrl || null,
      role: cache.role || 'user',
      status: cache.status || 'active',
      disabled_reason: null
    };
    state.session = session;
    state.offlineMode = true;
    state.error = '';
    state.disabledReason = '';
    state.lastVerifiedAt = Number(cache.lastVerifiedAt || 0);
    return true;
  }

  async function forceLocalSignOut(nextStatus = 'unauthenticated', message = '') {
    const client = WIRD.getSupabaseClient();
    clearAuthCache();
    state.user = null;
    state.profile = null;
    state.session = null;
    state.offlineMode = false;
    state.status = nextStatus;
    state.disabledReason = nextStatus === 'disabled' ? message : '';
    state.error = message || '';
    if (client) {
      try {
        await client.auth.signOut({ scope: 'local' });
      } catch (_) {}
    }
    emit();
  }

  async function fetchActiveProfile(client, authUser) {
    const { data: profile, error } = await client
      .from('profiles')
      .select('id, email, display_name, avatar_url, role, status, disabled_reason')
      .eq('id', authUser.id)
      .maybeSingle();

    if (error) {
      return { profile: null, error };
    }
    return { profile, error: null };
  }

  async function touchLastSeen(client, userId) {
    const now = Date.now();
    if (now - lastSeenPingAt < LAST_SEEN_PING_MS) return;
    lastSeenPingAt = now;
    try {
      await client
        .from('profiles')
        .update({ last_seen_at: new Date(now).toISOString() })
        .eq('id', userId);
    } catch (_) {}
  }

  async function verifySessionNow({ quiet = false } = {}) {
    if (verifyInFlight) return verifyInFlight;

    verifyInFlight = (async () => {
      const client = WIRD.getSupabaseClient();
      if (!client) {
        if (!applyGuestOrUnauthenticated()) {
          state.error = 'تعذر تحميل وحدة الاتصال بـ Supabase.';
        }
        emit();
        return isGuest();
      }

      const cached = readAuthCache();
      let sessionRes = null;
      try {
        sessionRes = await client.auth.getSession();
      } catch (_) {}

      const localSession = sessionRes?.data?.session || null;

      // Offline fast-path for returning authenticated users
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (localSession?.user && cached && cached.userId === localSession.user.id && cached.status === 'active') {
          applyCachedOfflineSession(cached, localSession);
          emit();
          return true;
        }
        if (!localSession && cached && cached.status === 'active') {
          applyCachedOfflineSession(cached, null);
          emit();
          return true;
        }
        if (state.status === 'loading') {
          applyGuestOrUnauthenticated();
          emit();
        }
        return isGuest();
      }

      if (!localSession) {
        clearAuthCache();
        const enteredAsGuest = applyGuestOrUnauthenticated();
        emit();
        return enteredAsGuest;
      }

      // Online validation against Auth server & profiles table
      let userRes;
      try {
        userRes = await client.auth.getUser();
      } catch (err) {
        if (isNetworkError(err) && cached && cached.status === 'active') {
          applyCachedOfflineSession(cached, localSession);
          emit();
          return true;
        }
        userRes = { data: { user: null }, error: err };
      }

      if (userRes.error) {
        if (isNetworkError(userRes.error) && cached && cached.status === 'active') {
          applyCachedOfflineSession(cached, localSession);
          emit();
          return true;
        }
        const msg = isBannedOrDisabledError(userRes.error)
          ? 'تم تعطيل هذا الحساب من قِبل الإدارة.'
          : 'انتهت صلاحية الجلسة أو لم يعد الحساب متاحاً، يرجى تسجيل الدخول مجدداً.';
        await forceLocalSignOut(isBannedOrDisabledError(userRes.error) ? 'disabled' : 'unauthenticated', msg);
        if (!quiet && WIRD.Notify) WIRD.Notify.toast(msg, 'warning', 3800);
        return false;
      }

      const authUser = userRes.data?.user;
      if (!authUser) {
        await forceLocalSignOut('unauthenticated');
        return false;
      }

      // Enforce Confirm Email check (never enter without confirmed email)
      if (!authUser.email_confirmed_at) {
        state.pendingEmail = authUser.email || '';
        await forceLocalSignOut(
          'awaiting_confirmation',
          'يرجى تأكيد بريدك الإلكتروني عبر الرابط المرسل قبل متابعة استخدام التطبيق.'
        );
        return false;
      }

      const { profile, error: profErr } = await fetchActiveProfile(client, authUser);
      if (profErr) {
        if (isNetworkError(profErr) && cached && cached.userId === authUser.id && cached.status === 'active') {
          applyCachedOfflineSession(cached, localSession);
          emit();
          return true;
        }
        // Keep user informed without dropping valid session on transient DB errors
        if (cached && cached.userId === authUser.id && cached.status === 'active') {
          applyCachedOfflineSession(cached, localSession);
          emit();
          return true;
        }
        await forceLocalSignOut('unauthenticated', 'تعذر التحقق من ملف الحساب حالياً.');
        return false;
      }

      if (!profile || profile.status === 'disabled') {
        const reason =
          profile?.disabled_reason || 'تم تعطيل هذا الحساب أو لم يعد نشطاً. يرجى التواصل مع الإدارة.';
        await forceLocalSignOut('disabled', reason);
        if (!quiet && WIRD.Notify) WIRD.Notify.toast(reason, 'warning', 4200);
        return false;
      }

      state.user = authUser;
      state.profile = profile;
      state.session = localSession;
      state.offlineMode = false;
      state.error = '';
      state.disabledReason = '';
      state.lastVerifiedAt = Date.now();
      if (state.status !== 'recovery') {
        state.status = 'authenticated';
      }
      writeGuestFlag(false);
      writeAuthCache(profile, authUser);
      touchLastSeen(client, authUser.id);
      emit();
      return true;
    })().finally(() => {
      verifyInFlight = null;
    });

    return verifyInFlight;
  }

  async function handleIncomingUrl(rawUrl) {
    const client = WIRD.getSupabaseClient();
    if (!client || !rawUrl) return false;

    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl);
    } catch (_) {
      return false;
    }

    const searchParams = parsedUrl.searchParams;
    const rawHash = parsedUrl.hash ? parsedUrl.hash.replace(/^#/, '') : '';
    const isAuthHash = /(access_token=|refresh_token=|error_description=|type=recovery|type=signup)/.test(rawHash);
    const hashParams = isAuthHash ? new URLSearchParams(rawHash) : null;

    const errDesc = searchParams.get('error_description') || hashParams?.get('error_description') || '';
    const errCode = searchParams.get('error') || hashParams?.get('error') || '';
    const authCode = searchParams.get('code') || '';
    const tokenHash = searchParams.get('token_hash') || '';
    const flowType = searchParams.get('type') || hashParams?.get('type') || '';
    const flowHint = searchParams.get('flow') || flowType || '';

    // Close Capacitor in-app Chrome Custom Tab if returning from Google OAuth
    if (isNative() && (authCode || tokenHash || errDesc || errCode || isAuthHash)) {
      try {
        await global.Capacitor?.Plugins?.Browser?.close?.();
      } catch (_) {}
    }

    if (errDesc || errCode) {
      state.infoMessage = '';
      state.error = mapAuthError({ code: errCode, message: decodeURIComponent(errDesc || errCode) });
      state.status = 'unauthenticated';
      cleanAuthParamsFromWebUrl();
      emit();
      return false;
    }

    if (tokenHash && flowType) {
      try {
        const { error: otpErr } = await client.auth.verifyOtp({ token_hash: tokenHash, type: flowType });
        cleanAuthParamsFromWebUrl();
        if (otpErr) {
          state.infoMessage = '';
          state.error = mapAuthError(otpErr);
          state.status = 'unauthenticated';
          emit();
          return false;
        }
        if (flowType === 'recovery') {
          state.error = '';
          state.infoMessage = '';
          state.status = 'recovery';
          emit();
          return true;
        }
        await verifySessionNow({ quiet: false });
        return true;
      } catch (err) {
        cleanAuthParamsFromWebUrl();
        state.infoMessage = '';
        state.error = mapAuthError(err);
        state.status = 'unauthenticated';
        emit();
        return false;
      }
    }

    if (authCode) {
      try {
        const { data: sessData } = await client.auth.getSession();
        if (!sessData?.session) {
          const { error: exErr } = await client.auth.exchangeCodeForSession(authCode);
          if (exErr) {
            cleanAuthParamsFromWebUrl();
            if (isPkceVerifierMissing(exErr)) {
              if (flowHint === 'recovery') {
                state.infoMessage = '';
                state.error = 'لأسباب أمنية يجب فتح رابط استعادة كلمة المرور في نفس المتصفح الذي طلبته منه. يرجى طلب رابط جديد وفتحه في نفس المتصفح.';
              } else if (flowHint === 'oauth') {
                state.infoMessage = '';
                state.error = 'تعذر إكمال التحقق عبر Google لأن الجلسة بدأت في متصفح أو نافذة مختلفة؛ يرجى المحاولة مرة أخرى.';
              } else {
                // Server already confirmed the email before redirecting here with ?code=
                state.error = '';
                state.infoMessage = 'تم تأكيد بريدك الإلكتروني بنجاح! يمكنك الآن تسجيل الدخول ببريدك وكلمة المرور.';
              }
              state.status = 'unauthenticated';
              emit();
              return false;
            }
            state.infoMessage = '';
            state.error = mapAuthError(exErr);
            state.status = 'unauthenticated';
            emit();
            return false;
          }
        }
      } catch (err) {
        cleanAuthParamsFromWebUrl();
        if (isPkceVerifierMissing(err)) {
          if (flowHint === 'recovery') {
            state.infoMessage = '';
            state.error = 'لأسباب أمنية يجب فتح رابط استعادة كلمة المرور في نفس المتصفح الذي طلبته منه. يرجى طلب رابط جديد وفتحه في نفس المتصفح.';
          } else if (flowHint === 'oauth') {
            state.infoMessage = '';
            state.error = 'تعذر إكمال التحقق عبر Google لأن الجلسة بدأت في متصفح أو نافذة مختلفة؛ يرجى المحاولة مرة أخرى.';
          } else {
            state.error = '';
            state.infoMessage = 'تم تأكيد بريدك الإلكتروني بنجاح! يمكنك الآن تسجيل الدخول ببريدك وكلمة المرور.';
          }
          state.status = 'unauthenticated';
          emit();
          return false;
        }
        state.infoMessage = '';
        state.error = mapAuthError(err);
        state.status = 'unauthenticated';
        emit();
        return false;
      }

      cleanAuthParamsFromWebUrl();
      if (flowHint === 'recovery' || flowType === 'recovery') {
        state.error = '';
        state.infoMessage = '';
        state.status = 'recovery';
        emit();
        return true;
      }
      await verifySessionNow({ quiet: false });
      return true;
    }

    if (flowType === 'recovery') {
      state.error = '';
      state.infoMessage = '';
      state.status = 'recovery';
      cleanAuthParamsFromWebUrl();
      emit();
      return true;
    }

    return false;
  }

  function cleanAuthParamsFromWebUrl() {
    if (isNative() || !global.history?.replaceState || !global.location) return;
    try {
      const u = new URL(global.location.href);
      ['code', 'error', 'error_code', 'error_description', 'type', 'flow', 'token_hash'].forEach((k) => u.searchParams.delete(k));
      if (u.hash && /(access_token=|refresh_token=|error_description=|type=recovery|type=signup)/.test(u.hash)) {
        u.hash = '#home';
      }
      global.history.replaceState({}, '', u.pathname + (u.search ? u.search : '') + (u.hash || '#home'));
    } catch (_) {}
  }

  function bindNativeDeepLinks() {
    if (deepLinkBound || !isNative()) return;
    deepLinkBound = true;
    const AppPlugin = global.Capacitor?.Plugins?.App;
    if (AppPlugin && typeof AppPlugin.addListener === 'function') {
      AppPlugin.addListener('appUrlOpen', async (event) => {
        if (event?.url && String(event.url).startsWith('com.mohammadlap.wird://auth/callback')) {
          await handleIncomingUrl(event.url);
        }
      });
    }
  }

  async function init() {
    if (initialized) return verifySessionNow({ quiet: true });
    initialized = true;

    const client = WIRD.getSupabaseClient();
    if (!client) {
      if (!applyGuestOrUnauthenticated()) {
        state.error = 'تعذر تحميل مكتبة المصادقة، يرجى إعادة تحميل الصفحة.';
      }
      emit();
      return isGuest();
    }

    bindNativeDeepLinks();

    client.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        state.session = session || null;
        state.user = session?.user || null;
        state.status = 'recovery';
        state.error = '';
        emit();
        return;
      }

      if (event === 'SIGNED_OUT') {
        clearAuthCache();
        state.user = null;
        state.profile = null;
        state.session = null;
        state.offlineMode = false;
        if (!['awaiting_confirmation', 'disabled'].includes(state.status)) {
          state.status = readGuestFlag() ? 'guest' : 'unauthenticated';
        }
        emit();
        return;
      }

      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        if (state.status !== 'recovery') {
          if (
            event === 'SIGNED_IN' &&
            state.status === 'authenticated' &&
            state.user?.id &&
            state.user.id === session?.user?.id &&
            Date.now() - state.lastVerifiedAt < 4000
          ) {
            return;
          }
          // Defer outside GoTrue internal lock callback to prevent getSession()/getUser() deadlocks
          setTimeout(() => {
            verifySessionNow({ quiet: true });
          }, 0);
        }
      }
    });

    if (typeof global.addEventListener === 'function') {
      global.addEventListener('online', () => {
        if (isAuthenticated()) {
          verifySessionNow({ quiet: false });
        }
      });
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && isAuthenticated()) {
          const stale = Date.now() - state.lastVerifiedAt > ONLINE_RECHECK_MIN_MS;
          if (state.offlineMode || stale) {
            verifySessionNow({ quiet: false });
          }
        }
      });
    }

    // Handle initial launch URL (?code=... / error / recovery) on web
    if (global.location?.href && (global.location.search || /(access_token=|type=recovery|error_description=)/.test(global.location.hash || ''))) {
      await handleIncomingUrl(global.location.href);
    }

    // Also inspect native launch URL if app cold-started from deep link
    if (isNative()) {
      try {
        const launch = await global.Capacitor?.Plugins?.App?.getLaunchUrl?.();
        if (launch?.url) {
          await handleIncomingUrl(launch.url);
        }
      } catch (_) {}
    }

    if (state.status === 'recovery') return true;

    // If cached session exists & online check hangs briefly, avoid blocking offline launch indefinitely
    const cached = readAuthCache();
    if (cached && cached.status === 'active') {
      const verifyPromise = verifySessionNow({ quiet: true });
      const timeoutPromise = new Promise((resolve) =>
        setTimeout(() => resolve('timeout'), 4500)
      );
      const outcome = await Promise.race([verifyPromise, timeoutPromise]);
      if (outcome === 'timeout' && state.status === 'loading') {
        applyCachedOfflineSession(cached, null);
        emit();
        return true;
      }
      return Boolean(outcome);
    }

    return await verifySessionNow({ quiet: true });
  }

  async function signUp({ fullName, email, password }) {
    const client = WIRD.getSupabaseClient();
    if (!client) return { ok: false, error: 'خدمة المصادقة غير جاهزة.' };

    const cleanName = String(fullName || '').trim().slice(0, 120);
    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');

    if (!cleanName) return { ok: false, error: 'يرجى إدخال الاسم الكريم.' };
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' };
    }
    if (rawPassword.length < 6) {
      return { ok: false, error: 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.' };
    }

    const { data, error } = await client.auth.signUp({
      email: cleanEmail,
      password: rawPassword,
      options: {
        data: { full_name: cleanName },
        emailRedirectTo: getRedirectUrl('signup')
      }
    });

    if (error) {
      return { ok: false, error: mapAuthError(error) };
    }

    // Supabase obfuscates duplicate confirmed signups by returning empty identities[]
    if (Array.isArray(data?.user?.identities) && data.user.identities.length === 0) {
      return {
        ok: false,
        error: 'هذا البريد الإلكتروني مسجّل مسبقاً؛ يرجى تسجيل الدخول أو استخدام استعادة كلمة المرور.'
      };
    }

    if (!data?.session) {
      state.pendingEmail = cleanEmail;
      state.status = 'awaiting_confirmation';
      state.error = '';
      emit();
      return {
        ok: true,
        needsEmailConfirmation: true,
        message: 'تم إنشاء الحساب بنجاح. يرجى فتح رابط التأكيد المرسل إلى بريدك الإلكتروني ثم تسجيل الدخول.'
      };
    }

    await verifySessionNow({ quiet: false });
    return { ok: true, needsEmailConfirmation: false };
  }

  async function signInWithPassword({ email, password }) {
    const client = WIRD.getSupabaseClient();
    if (!client) return { ok: false, error: 'خدمة المصادقة غير جاهزة.' };

    const cleanEmail = String(email || '').trim().toLowerCase();
    const rawPassword = String(password || '');
    if (!cleanEmail || !rawPassword) {
      return { ok: false, error: 'يرجى إدخال البريد الإلكتروني وكلمة المرور.' };
    }
    state.infoMessage = '';

    const { data, error } = await client.auth.signInWithPassword({
      email: cleanEmail,
      password: rawPassword
    });

    if (error) {
      if (isEmailNotConfirmedError(error)) {
        state.pendingEmail = cleanEmail;
        state.status = 'awaiting_confirmation';
        state.error = mapAuthError(error);
        emit();
        return { ok: false, needsEmailConfirmation: true, error: state.error };
      }
      return { ok: false, error: mapAuthError(error) };
    }

    if (!data?.user?.email_confirmed_at) {
      state.pendingEmail = cleanEmail;
      await forceLocalSignOut(
        'awaiting_confirmation',
        'يرجى تأكيد بريدك الإلكتروني قبل تسجيل الدخول.'
      );
      return { ok: false, needsEmailConfirmation: true, error: state.error };
    }

    const ok = await verifySessionNow({ quiet: false });
    if (!ok) {
      return { ok: false, error: state.error || state.disabledReason || 'تعذر إكمال تسجيل الدخول.' };
    }
    return { ok: true };
  }

  async function resendConfirmationEmail(emailOverride = '') {
    const client = WIRD.getSupabaseClient();
    const targetEmail = String(emailOverride || state.pendingEmail || '').trim().toLowerCase();
    if (!client || !targetEmail) {
      return { ok: false, error: 'يرجى إدخال البريد الإلكتروني لإعادة إرسال رابط التفعيل.' };
    }

    const { error } = await client.auth.resend({
      type: 'signup',
      email: targetEmail,
      options: { emailRedirectTo: getRedirectUrl('signup') }
    });

    if (error) return { ok: false, error: mapAuthError(error) };
    return { ok: true, message: `تم إرسال رابط التفعيل إلى ${targetEmail}` };
  }

  async function signInWithGoogle() {
    const client = WIRD.getSupabaseClient();
    if (!client) return { ok: false, error: 'خدمة المصادقة غير جاهزة.' };

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { ok: false, error: 'يتطلب تسجيل الدخول عبر Google اتصالاً بالإنترنت.' };
    }

    if (typeof global.fetch === 'function' && WIRD.SUPABASE_CONFIG?.url && WIRD.SUPABASE_CONFIG?.publishableKey) {
      try {
        const cfgRes = await global.fetch(`${WIRD.SUPABASE_CONFIG.url}/auth/v1/settings`, {
          headers: { apikey: WIRD.SUPABASE_CONFIG.publishableKey }
        });
        if (cfgRes.ok) {
          const cfgJson = await cfgRes.json().catch(() => null);
          if (cfgJson?.external && cfgJson.external.google === false) {
            return {
              ok: false,
              error: 'تسجيل الدخول عبر Google غير مفعّل بعد في إعدادات Supabase Authentication (يلزم إدخال Client ID وClient Secret).'
            };
          }
        }
      } catch (_) {}
    }

    const native = isNative();
    if (native) bindNativeDeepLinks();
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: getRedirectUrl('oauth'),
        skipBrowserRedirect: native,
        queryParams: { prompt: 'select_account' }
      }
    });

    if (error) return { ok: false, error: mapAuthError(error) };
    if (native && !data?.url) {
      return { ok: false, error: 'لم يتم استلام رابط تسجيل الدخول من Google.' };
    }

    if (native && data?.url) {
      const BrowserPlugin = global.Capacitor?.Plugins?.Browser;
      if (BrowserPlugin && typeof BrowserPlugin.open === 'function') {
        try {
          await BrowserPlugin.open({ url: data.url, presentationStyle: 'popover' });
          return { ok: true };
        } catch (err) {
          return { ok: false, error: mapAuthError(err) };
        }
      }
      global.location.href = data.url;
    }

    return { ok: true };
  }

  async function sendPasswordReset(email) {
    const client = WIRD.getSupabaseClient();
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!client) return { ok: false, error: 'خدمة المصادقة غير جاهزة.' };
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'يرجى إدخال بريد إلكتروني صحيح.' };
    }

    const { error } = await client.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: getRedirectUrl('recovery')
    });
    if (error) return { ok: false, error: mapAuthError(error) };
    return {
      ok: true,
      message: 'إذا كان البريد مسجلاً لدينا، ستصلك رسالة تحتوي على رابط إعادة تعيين كلمة المرور.'
    };
  }

  async function updatePassword(newPassword) {
    const client = WIRD.getSupabaseClient();
    const pwd = String(newPassword || '');
    if (!client) return { ok: false, error: 'خدمة المصادقة غير جاهزة.' };
    if (pwd.length < 6) {
      return { ok: false, error: 'يجب أن تتكون كلمة المرور الجديدة من 6 أحرف على الأقل.' };
    }

    const { error } = await client.auth.updateUser({ password: pwd });
    if (error) return { ok: false, error: mapAuthError(error) };

    if (state.status === 'recovery') {
      state.status = 'loading';
      await verifySessionNow({ quiet: true });
    }
    return { ok: true, message: 'تم تحديث كلمة المرور بنجاح.' };
  }

  // ---- Profile picture -------------------------------------------------
  // A user-set picture is stored locally as a small data URL (guest and
  // signed-in alike). For signed-in users it is also written to the
  // existing profiles.avatar_url column (text, update granted to the
  // owner), so it follows the account to other devices with no schema
  // change. Until a user sets their own, the Google/OAuth avatar that the
  // signup trigger copied into profiles.avatar_url is shown.
  function isAvatarDataUrl(value) {
    return typeof value === 'string' &&
      /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(value) &&
      value.length <= 200000;
  }

  function readLocalAvatarRecord() {
    try {
      const raw = global.localStorage?.getItem(PROFILE_AVATAR_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !isAvatarDataUrl(parsed.dataUrl)) return null;
      return {
        dataUrl: parsed.dataUrl,
        ownerId: parsed.ownerId || null,
        fallbackUrl: typeof parsed.fallbackUrl === 'string' ? parsed.fallbackUrl : null,
        updatedAt: parsed.updatedAt || null
      };
    } catch (_) {
      return null;
    }
  }

  function writeLocalAvatarRecord(record) {
    try {
      if (record) global.localStorage?.setItem(PROFILE_AVATAR_KEY, JSON.stringify(record));
      else global.localStorage?.removeItem(PROFILE_AVATAR_KEY);
      return true;
    } catch (_) {
      return false;
    }
  }

  function getOAuthAvatarUrl() {
    const meta = state.user?.user_metadata || {};
    const url = meta.avatar_url || meta.picture || '';
    return typeof url === 'string' && /^https:\/\//.test(url) ? url : null;
  }

  function getCustomAvatarUrl() {
    const record = readLocalAvatarRecord();
    const userId = state.profile?.id || state.user?.id || null;
    if (record && (!record.ownerId || !userId || record.ownerId === userId)) {
      return record.dataUrl;
    }
    // Set on another device and synced through profiles.avatar_url.
    if (isAvatarDataUrl(state.profile?.avatar_url)) return state.profile.avatar_url;
    return null;
  }

  function hasCustomAvatar() {
    return Boolean(getCustomAvatarUrl());
  }

  function getDisplayAvatarUrl() {
    return getCustomAvatarUrl() || state.profile?.avatar_url || getOAuthAvatarUrl() || null;
  }

  function getLocalAvatarRecord() {
    return readLocalAvatarRecord();
  }

  // Used by backup import / cloud bundle apply; local only, no remote write.
  function applyLocalAvatarRecord(record) {
    if (!record || !isAvatarDataUrl(record.dataUrl)) {
      writeLocalAvatarRecord(null);
    } else {
      writeLocalAvatarRecord({
        dataUrl: record.dataUrl,
        ownerId: record.ownerId || state.profile?.id || state.user?.id || null,
        fallbackUrl: typeof record.fallbackUrl === 'string' ? record.fallbackUrl : null,
        updatedAt: record.updatedAt || new Date().toISOString()
      });
    }
    emit();
  }

  async function syncAvatarToProfile(avatarUrl) {
    const client = WIRD.getSupabaseClient();
    if (!client || !state.profile?.id) return { synced: false };
    if (isOffline()) return { synced: false, offline: true };
    const { data, error } = await client
      .from('profiles')
      .update({ avatar_url: avatarUrl })
      .eq('id', state.profile.id)
      .select('id, email, display_name, avatar_url, role, status, disabled_reason')
      .single();
    if (error) return { synced: false, error };
    state.profile = data;
    writeAuthCache(data, state.user);
    return { synced: true };
  }

  async function setProfileAvatar(dataUrl) {
    if (!isAvatarDataUrl(dataUrl)) {
      return { ok: false, error: 'الصورة غير صالحة، جرّب صورة أخرى.' };
    }
    const previous = readLocalAvatarRecord();
    const remoteAvatar = state.profile?.avatar_url || '';
    const fallbackUrl = previous?.fallbackUrl ||
      (/^https:\/\//.test(remoteAvatar) ? remoteAvatar : getOAuthAvatarUrl());
    const record = {
      dataUrl,
      ownerId: state.profile?.id || state.user?.id || null,
      fallbackUrl: fallbackUrl || null,
      updatedAt: new Date().toISOString()
    };
    if (!writeLocalAvatarRecord(record)) {
      return { ok: false, error: 'تعذر حفظ الصورة على هذا الجهاز، قد تكون مساحة التخزين ممتلئة.' };
    }
    let synced = false;
    let syncError = null;
    if (isAuthenticated()) {
      const res = await syncAvatarToProfile(dataUrl);
      synced = res.synced;
      syncError = res.error || null;
      if (!synced && state.profile) {
        // Keep the picture visible locally even if the account write failed.
        state.profile = { ...state.profile, avatar_url: dataUrl };
      }
    }
    emit();
    return { ok: true, synced, syncError };
  }

  async function removeProfileAvatar() {
    const previous = readLocalAvatarRecord();
    writeLocalAvatarRecord(null);
    const fallbackUrl = getOAuthAvatarUrl() || previous?.fallbackUrl || null;
    let synced = false;
    if (isAuthenticated()) {
      const res = await syncAvatarToProfile(fallbackUrl);
      synced = res.synced;
      if (!synced && state.profile) {
        state.profile = { ...state.profile, avatar_url: fallbackUrl };
      }
    }
    emit();
    return { ok: true, synced, fallbackUrl };
  }


  async function updateDisplayName(displayName) {
    const client = WIRD.getSupabaseClient();
    const clean = String(displayName || '').trim().slice(0, 120);
    if (!client || !state.profile?.id) return { ok: false, error: 'يرجى تسجيل الدخول أولاً.' };
    if (!clean) return { ok: false, error: 'يرجى إدخال اسم صالح.' };
    if (isOffline()) return { ok: false, error: 'يتطلب تعديل الاسم اتصالاً بالإنترنت.' };

    const { data, error } = await client
      .from('profiles')
      .update({ display_name: clean })
      .eq('id', state.profile.id)
      .select('id, email, display_name, avatar_url, role, status, disabled_reason')
      .single();

    if (error) return { ok: false, error: mapAuthError(error) };

    state.profile = data;
    writeAuthCache(data, state.user);
    emit();
    return { ok: true, profile: data };
  }

  async function signOut() {
    const client = WIRD.getSupabaseClient();
    writeGuestFlag(false);
    clearAuthCache();
    state.user = null;
    state.profile = null;
    state.session = null;
    state.offlineMode = false;
    state.pendingEmail = '';
    state.infoMessage = '';
    state.disabledReason = '';
    state.error = '';
    state.status = 'unauthenticated';

    if (client) {
      try {
        await client.auth.signOut({ scope: isOffline() ? 'local' : 'global' });
      } catch (_) {
        try {
          await client.auth.signOut({ scope: 'local' });
        } catch (_) {}
      }
    }
    emit();
    return { ok: true };
  }

  function clearPendingStatus() {
    state.error = '';
    state.infoMessage = '';
    state.disabledReason = '';
    if (state.status !== 'authenticated') {
      state.status = readGuestFlag() && state.status !== 'disabled' && state.status !== 'recovery'
        ? 'guest'
        : 'unauthenticated';
    }
    emit();
  }

  function getRoleLabel(role = state.profile?.role) {
    if (role === 'super_admin') return 'مشرف أعلى';
    if (role === 'admin') return 'مشرف';
    return 'مستخدم';
  }

  WIRD.Auth = {
    init,
    getState,
    subscribe,
    canEnterApp,
    isAuthenticated,
    isGuest,
    enterAsGuest,
    exitGuestToSignIn,
    isOffline,
    isAdmin: () => state.profile?.role === 'admin' || state.profile?.role === 'super_admin',
    isSuperAdmin: () => state.profile?.role === 'super_admin',
    getRoleLabel,
    signUp,
    signInWithPassword,
    resendConfirmationEmail,
    signInWithGoogle,
    sendPasswordReset,
    updatePassword,
    updateDisplayName,
    getDisplayAvatarUrl,
    hasCustomAvatar,
    getLocalAvatarRecord,
    applyLocalAvatarRecord,
    setProfileAvatar,
    removeProfileAvatar,
    verifySessionNow,
    signOut,
    clearPendingStatus,
    handleIncomingUrl,
    mapAuthError
  };
})(window);
