/* ==========================================================================
   WIRD | وِرد — Admin & Operational Services Client
   Calls Edge Function `admin-users` (privileged actions) and RLS-protected tables
   (`app_announcements`, `user_feedback`, `app_config`, `admin_audit_logs`).
   ========================================================================== */

(function (global) {
  'use strict';

  const WIRD = (global.WIRD = global.WIRD || {});

  const ANNOUNCEMENTS_CACHE_KEY = 'wird_announcements_cache';
  const CONFIG_CACHE_KEY = 'wird_app_config_cache';
  const DISMISSED_ANN_KEY = 'wird_dismissed_announcements';

  let cachedPublicAnnouncements = [];
  let cachedConfig = {
    maintenance_mode: { enabled: false, message: '' },
    min_supported_version: { web: '1.3.0', android: '1.3.0' }
  };
  let publicLoadedAt = 0;

  function loadJsonCache(key, fallback) {
    try {
      const raw = global.localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function saveJsonCache(key, value) {
    try {
      global.localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      // Non-fatal fallback
    }
  }

  function getDismissedIds() {
    const arr = loadJsonCache(DISMISSED_ANN_KEY, []);
    return Array.isArray(arr) ? arr : [];
  }

  function dismissAnnouncement(id) {
    if (!id) return;
    const next = Array.from(new Set([...getDismissedIds(), String(id)])).slice(-40);
    saveJsonCache(DISMISSED_ANN_KEY, next);
  }

  function mapServerError(rawCode, fallbackMsg) {
    switch (String(rawCode || '')) {
      case 'UNAUTHORIZED':
        return 'انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول';
      case 'ACCOUNT_DISABLED':
        return 'تم تعطيل هذا الحساب ولا يملك صلاحية الوصول';
      case 'FORBIDDEN_ROLE':
        return 'هذا الإجراء مخصص للمشرفين فقط';
      case 'SUPER_ADMIN_ONLY':
        return 'تغيير الأدوار أو حذف المشرفين متاح للمشرف الأعلى فقط';
      case 'ADMIN_USER_SCOPE_ONLY':
        return 'صلاحيات المشرف تقتصر على إدارة المستخدمين العاديين فقط';
      case 'SELF_TARGET_FORBIDDEN':
        return 'لا يمكنك تعديل دورك أو تعطيل أو حذف حسابك الحالي من هنا';
      case 'LAST_SUPER_ADMIN_PROTECTED':
        return 'محمي: لا يمكن خفض رتبة أو تعطيل أو حذف آخر مشرف أعلى نشط في النظام';
      case 'TARGET_NOT_FOUND':
        return 'لم يتم العثور على الحساب المستهدف';
      default:
        return fallbackMsg || 'تعذر تنفيذ العملية عبر الخادم';
    }
  }

  async function invokeAdminUsers(payload) {
    const client = WIRD.SupabaseConfig?.getClient?.();
    if (!client) throw new Error('تعذر الاتصال بخدمة الحسابات');
    if (WIRD.Auth?.isOffline?.()) {
      throw new Error('يتطلب هذا الإجراء اتصالاً نشطاً بالإنترنت');
    }

    const { data: sessData } = await client.auth.getSession();
    const token = sessData?.session?.access_token;
    if (!token) throw new Error('الجلسة غير متوفرة، أعد تسجيل الدخول');

    const { data, error } = await client.functions.invoke('admin-users', {
      body: payload,
      headers: { Authorization: `Bearer ${token}` }
    });

    if (error) {
      let bodyJson = null;
      if (error.context && typeof error.context.json === 'function') {
        bodyJson = await error.context.json().catch(() => null);
      }
      const errMsg = mapServerError(bodyJson?.code, bodyJson?.error || error.message);
      const err = new Error(errMsg);
      err.code = bodyJson?.code || error.code;
      throw err;
    }

    if (data?.error) {
      const err = new Error(mapServerError(data.code, data.error));
      err.code = data.code;
      throw err;
    }

    return data;
  }

  // ---- Privileged Edge Function Actions ----

  function getOverview() {
    return invokeAdminUsers({ action: 'get_overview' });
  }

  function listUsers({ page = 1, pageSize = 15, query = '', role = 'all', status = 'all' } = {}) {
    return invokeAdminUsers({
      action: 'list_users',
      page,
      pageSize,
      query,
      role,
      status
    });
  }

  function updateUserRole(targetUserId, role) {
    return invokeAdminUsers({
      action: 'update_role',
      targetUserId,
      role
    });
  }

  function setUserStatus(targetUserId, status, reason = '') {
    return invokeAdminUsers({
      action: 'set_status',
      targetUserId,
      status,
      reason
    });
  }

  function deleteUser(targetUserId) {
    return invokeAdminUsers({
      action: 'delete_user',
      targetUserId
    });
  }

  // ---- Public Announcements & Config (for all users, cached offline-gracefully) ----

  async function refreshPublicOperationalData({ force = false } = {}) {
    const now = Date.now();
    if (!force && publicLoadedAt && now - publicLoadedAt < 60000) {
      return { announcements: cachedPublicAnnouncements, config: cachedConfig };
    }

    const client = WIRD.SupabaseConfig?.getClient?.();
    if (!client || WIRD.Auth?.isOffline?.()) {
      cachedPublicAnnouncements = loadJsonCache(ANNOUNCEMENTS_CACHE_KEY, cachedPublicAnnouncements);
      cachedConfig = loadJsonCache(CONFIG_CACHE_KEY, cachedConfig);
      return { announcements: cachedPublicAnnouncements, config: cachedConfig };
    }

    try {
      const isoNow = new Date().toISOString();
      const [annRes, cfgRes] = await Promise.all([
        client
          .from('app_announcements')
          .select('id, title, body, variant, target_route, is_active, starts_at, ends_at')
          .eq('is_active', true)
          .lte('starts_at', isoNow)
          .order('starts_at', { ascending: false })
          .limit(10),
        client.from('app_config').select('key, value')
      ]);

      if (!annRes.error && Array.isArray(annRes.data)) {
        const activeList = annRes.data.filter((a) => !a.ends_at || Date.parse(a.ends_at) >= now);
        cachedPublicAnnouncements = activeList;
        saveJsonCache(ANNOUNCEMENTS_CACHE_KEY, activeList);
      }

      if (!cfgRes.error && Array.isArray(cfgRes.data)) {
        const nextCfg = { ...cachedConfig };
        for (const row of cfgRes.data) {
          if (row.key && row.value) nextCfg[row.key] = row.value;
        }
        cachedConfig = nextCfg;
        saveJsonCache(CONFIG_CACHE_KEY, nextCfg);
      }
      publicLoadedAt = now;
    } catch (_) {
      cachedPublicAnnouncements = loadJsonCache(ANNOUNCEMENTS_CACHE_KEY, cachedPublicAnnouncements);
      cachedConfig = loadJsonCache(CONFIG_CACHE_KEY, cachedConfig);
    }

    return { announcements: cachedPublicAnnouncements, config: cachedConfig };
  }

  function getCachedAnnouncements() {
    if (!cachedPublicAnnouncements.length) {
      cachedPublicAnnouncements = loadJsonCache(ANNOUNCEMENTS_CACHE_KEY, []);
    }
    const dismissed = new Set(getDismissedIds());
    const now = Date.now();
    return (cachedPublicAnnouncements || []).filter(
      (a) => a.is_active !== false && (!a.ends_at || Date.parse(a.ends_at) >= now) && !dismissed.has(String(a.id))
    );
  }

  function getCachedConfig() {
    const stored = loadJsonCache(CONFIG_CACHE_KEY, null);
    return stored && typeof stored === 'object' ? { ...cachedConfig, ...stored } : cachedConfig;
  }

  // ---- Admin Announcements CRUD ----

  async function adminListAnnouncements() {
    const client = WIRD.SupabaseConfig?.getClient?.();
    if (!client) throw new Error('عميل الاتصال غير متاح');
    const { data, error } = await client
      .from('app_announcements')
      .select('id, title, body, variant, target_route, is_active, starts_at, ends_at, created_by, created_at, updated_at')
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw new Error(error.message);
    return data || [];
  }

  async function createAnnouncement({ title, body, variant = 'info', targetRoute = '', isActive = true, endsAt = null }) {
    const client = WIRD.SupabaseConfig?.getClient?.();
    const actorId = WIRD.Auth?.getState?.()?.user?.id || null;
    if (!client || !actorId) throw new Error('يجب تسجيل الدخول كمشرف');

    const { data, error } = await client
      .from('app_announcements')
      .insert({
        title: String(title || '').trim(),
        body: String(body || '').trim(),
        variant,
        target_route: String(targetRoute || '').trim() || null,
        is_active: Boolean(isActive),
        starts_at: new Date().toISOString(),
        ends_at: endsAt || null,
        created_by: actorId
      })
      .select()
      .single();

    if (error) throw new Error(error.message);
    await refreshPublicOperationalData({ force: true });
    return data;
  }

  async function updateAnnouncement(id, patch) {
    const client = WIRD.SupabaseConfig?.getClient?.();
    if (!client) throw new Error('عميل الاتصال غير متاح');
    const clean = {};
    if (patch.title !== undefined) clean.title = String(patch.title).trim();
    if (patch.body !== undefined) clean.body = String(patch.body).trim();
    if (patch.variant !== undefined) clean.variant = patch.variant;
    if (patch.target_route !== undefined) clean.target_route = patch.target_route ? String(patch.target_route).trim() : null;
    if (patch.is_active !== undefined) clean.is_active = Boolean(patch.is_active);
    if (patch.ends_at !== undefined) clean.ends_at = patch.ends_at || null;

    const { data, error } = await client
      .from('app_announcements')
      .update(clean)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new Error(error.message);
    await refreshPublicOperationalData({ force: true });
    return data;
  }

  async function deleteAnnouncement(id) {
    const client = WIRD.SupabaseConfig?.getClient?.();
    if (!client) throw new Error('عميل الاتصال غير متاح');
    const { error } = await client.from('app_announcements').delete().eq('id', id);
    if (error) throw new Error(error.message);
    await refreshPublicOperationalData({ force: true });
    return true;
  }

  // ---- User Feedback (Self & Admin Inbox) ----

  async function submitFeedback({ category = 'suggestion', subject, message }) {
    const client = WIRD.SupabaseConfig?.getClient?.();
    const userId = WIRD.Auth?.getState?.()?.user?.id;
    if (!client || !userId) throw new Error('يجب تسجيل الدخول لإرسال ملاحظتك');
    if (WIRD.Auth?.isOffline?.()) throw new Error('يتطلب إرسال الملاحظة اتصالاً بالإنترنت');

    const cleanSubject = String(subject || '').trim();
    const cleanMsg = String(message || '').trim();
    if (!cleanSubject || !cleanMsg) throw new Error('يرجى كتابة العنوان والتفاصيل');

    const { data, error } = await client
      .from('user_feedback')
      .insert({
        user_id: userId,
        category,
        subject: cleanSubject.slice(0, 180),
        message: cleanMsg.slice(0, 3000),
        status: 'new',
        admin_note: null,
        handled_by: null
      })
      .select()
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async function listMyFeedback() {
    const client = WIRD.SupabaseConfig?.getClient?.();
    const userId = WIRD.Auth?.getState?.()?.user?.id;
    if (!client || !userId || WIRD.Auth?.isOffline?.()) return [];
    const { data, error } = await client
      .from('user_feedback')
      .select('id, category, subject, message, status, admin_note, created_at, updated_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error) throw new Error(error.message);
    return data || [];
  }

  async function adminListFeedback({ status = 'all' } = {}) {
    const client = WIRD.SupabaseConfig?.getClient?.();
    if (!client) throw new Error('عميل الاتصال غير متاح');

    let q = client
      .from('user_feedback')
      .select('id, user_id, category, subject, message, status, admin_note, handled_by, created_at, updated_at')
      .order('created_at', { ascending: false })
      .limit(60);

    if (['new', 'in_review', 'resolved', 'closed'].includes(status)) {
      q = q.eq('status', status);
    }

    const { data: items, error } = await q;
    if (error) throw new Error(error.message);

    const rows = items || [];
    const userIds = Array.from(new Set(rows.map((r) => r.user_id).filter(Boolean)));
    const profileMap = new Map();
    if (userIds.length > 0) {
      const { data: profs } = await client
        .from('profiles')
        .select('id, email, display_name')
        .in('id', userIds);
      for (const p of profs || []) {
        profileMap.set(p.id, p);
      }
    }

    return rows.map((r) => ({
      ...r,
      sender: profileMap.get(r.user_id) || null
    }));
  }

  async function updateFeedback(id, { status, adminNote }) {
    const client = WIRD.SupabaseConfig?.getClient?.();
    const actorId = WIRD.Auth?.getState?.()?.user?.id || null;
    if (!client || !actorId) throw new Error('يجب تسجيل الدخول كمشرف');

    // Column-level grant restricts authenticated UPDATE to (status, admin_note, handled_by, updated_at)
    const { data, error } = await client
      .from('user_feedback')
      .update({
        status,
        admin_note: String(adminNote || '').trim() || null,
        handled_by: actorId
      })
      .eq('id', id)
      .select('id, user_id, category, subject, message, status, admin_note, handled_by, created_at, updated_at')
      .single();

    if (error) throw new Error(error.message);
    return data;
  }

  async function deleteFeedback(id) {
    const client = WIRD.SupabaseConfig?.getClient?.();
    if (!client) throw new Error('عميل الاتصال غير متاح');
    const { error } = await client.from('user_feedback').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return true;
  }

  // ---- App Config (Super Admin write) & Audit Logs (Admin read) ----

  async function updateAppConfig(key, value) {
    const client = WIRD.SupabaseConfig?.getClient?.();
    const actorId = WIRD.Auth?.getState?.()?.user?.id || null;
    if (!client || !actorId) throw new Error('يجب تسجيل الدخول');

    const { data, error } = await client
      .from('app_config')
      .upsert(
        {
          key,
          value,
          updated_by: actorId
        },
        { onConflict: 'key' }
      )
      .select()
      .single();

    if (error) throw new Error(error.message);
    await refreshPublicOperationalData({ force: true });
    return data;
  }

  async function listAuditLogs({ limit = 40 } = {}) {
    const client = WIRD.SupabaseConfig?.getClient?.();
    if (!client) throw new Error('عميل الاتصال غير متاح');
    const { data, error } = await client
      .from('admin_audit_logs')
      .select('id, actor_id, actor_email, actor_role, action, target_user_id, target_email, details, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw new Error(error.message);
    return data || [];
  }

  WIRD.AdminService = {
    getOverview,
    listUsers,
    updateUserRole,
    setUserStatus,
    deleteUser,
    refreshPublicOperationalData,
    getCachedAnnouncements,
    getCachedConfig,
    dismissAnnouncement,
    adminListAnnouncements,
    createAnnouncement,
    updateAnnouncement,
    deleteAnnouncement,
    submitFeedback,
    listMyFeedback,
    adminListFeedback,
    updateFeedback,
    deleteFeedback,
    updateAppConfig,
    listAuditLogs
  };
})(window);
