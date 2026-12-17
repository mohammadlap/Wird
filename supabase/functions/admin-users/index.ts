import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import {
  authorizeAdminAction,
  sanitizeSearchTerm,
  type AdminAction,
  type ProfileRecord,
  type UserRole,
  type UserStatus
} from './rbac.ts';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json; charset=utf-8'
};

function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: CORS_HEADERS });
}

async function getActiveSuperAdminCount(supabaseAdmin: SupabaseClient): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from('profiles')
    .select('id', { count: 'exact', head: true })
    .eq('role', 'super_admin')
    .eq('status', 'active');

  if (error) {
    throw new Error(`Failed checking super_admin count: ${error.message}`);
  }
  return count ?? 0;
}

async function writeAuditLog(
  supabaseAdmin: SupabaseClient,
  params: {
    actor: ProfileRecord;
    action: string;
    target?: ProfileRecord | null;
    details?: Record<string, unknown>;
  }
): Promise<void> {
  const { actor, action, target, details = {} } = params;
  await supabaseAdmin.from('admin_audit_logs').insert({
    actor_id: actor.id,
    actor_email: actor.email,
    actor_role: actor.role,
    action,
    target_user_id: target?.id ?? null,
    target_email: target?.email ?? null,
    details
  });
}

async function handleGetOverview(supabaseAdmin: SupabaseClient) {
  const [
    totalRes,
    activeRes,
    disabledRes,
    adminsRes,
    superAdminsRes,
    feedbackNewRes,
    activityRes
  ] = await Promise.all([
    supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }),
    supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }).eq('status', 'disabled'),
    supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'admin'),
    supabaseAdmin.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'super_admin'),
    supabaseAdmin.from('user_feedback').select('id', { count: 'exact', head: true }).eq('status', 'new'),
    supabaseAdmin
      .from('user_activity_summary')
      .select('total_tasbih, total_pages_read, completed_khatmahs, platform')
  ]);

  let totalTasbih = 0;
  let totalPagesRead = 0;
  let totalKhatmahs = 0;
  let webUsers = 0;
  let androidUsers = 0;

  for (const row of activityRes.data ?? []) {
    totalTasbih += Number(row.total_tasbih ?? 0);
    totalPagesRead += Number(row.total_pages_read ?? 0);
    totalKhatmahs += Number(row.completed_khatmahs ?? 0);
    if (row.platform === 'android') androidUsers += 1;
    else webUsers += 1;
  }

  return jsonResponse({
    overview: {
      totalUsers: totalRes.count ?? 0,
      activeUsers: activeRes.count ?? 0,
      disabledUsers: disabledRes.count ?? 0,
      adminsCount: adminsRes.count ?? 0,
      superAdminsCount: superAdminsRes.count ?? 0,
      openFeedbackCount: feedbackNewRes.count ?? 0,
      webUsers,
      androidUsers,
      totalTasbih,
      totalPagesRead,
      totalKhatmahs
    }
  });
}

async function handleListUsers(supabaseAdmin: SupabaseClient, body: Record<string, unknown>) {
  const page = Math.max(1, Number(body.page) || 1);
  const pageSize = Math.min(25, Math.max(1, Number(body.pageSize) || 20));
  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const cleanQuery = sanitizeSearchTerm(body.query);
  const roleFilter = String(body.role ?? 'all');
  const statusFilter = String(body.status ?? 'all');

  let q = supabaseAdmin
    .from('profiles')
    .select(
      'id, email, display_name, avatar_url, role, status, disabled_reason, disabled_at, last_seen_at, created_at, updated_at',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(from, to);

  if (['user', 'admin', 'super_admin'].includes(roleFilter)) {
    q = q.eq('role', roleFilter);
  }
  if (['active', 'disabled'].includes(statusFilter)) {
    q = q.eq('status', statusFilter);
  }
  if (cleanQuery) {
    q = q.or(`email.ilike.%${cleanQuery}%,display_name.ilike.%${cleanQuery}%`);
  }

  const { data: profiles, count, error } = await q;
  if (error) {
    return jsonResponse({ error: error.message }, 400);
  }

  const rows = profiles ?? [];
  const ids = rows.map((r) => r.id);

  const summaryMap = new Map<string, Record<string, unknown>>();
  if (ids.length > 0) {
    const { data: summaries } = await supabaseAdmin
      .from('user_activity_summary')
      .select('user_id, total_tasbih, total_pages_read, completed_khatmahs, platform, country_code, city_id, updated_at')
      .in('user_id', ids);

    for (const s of summaries ?? []) {
      summaryMap.set(s.user_id, s);
    }
  }

  const authMetaMap = new Map<string, { emailConfirmedAt: string | null; lastSignInAt: string | null; provider: string }>();
  await Promise.all(
    rows.map(async (r) => {
      try {
        const { data } = await supabaseAdmin.auth.admin.getUserById(r.id);
        const u = data?.user;
        if (u) {
          authMetaMap.set(r.id, {
            emailConfirmedAt: u.email_confirmed_at ?? null,
            lastSignInAt: u.last_sign_in_at ?? null,
            provider: String(u.app_metadata?.provider ?? 'email')
          });
        }
      } catch (_) {
        // Non-fatal metadata lookup fallback
      }
    })
  );

  const users = rows.map((r) => ({
    ...r,
    activity: summaryMap.get(r.id) ?? null,
    auth: authMetaMap.get(r.id) ?? { emailConfirmedAt: null, lastSignInAt: null, provider: 'email' }
  }));

  return jsonResponse({
    users,
    total: count ?? users.length,
    page,
    pageSize
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
      return jsonResponse({ error: 'Server environment is misconfigured.' }, 500);
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Missing Authorization token.', code: 'UNAUTHORIZED' }, 401);
    }
    const token = authHeader.slice('Bearer '.length).trim();

    // 1. Verify JWT integrity cleanly against Supabase Auth server
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } }
    });
    const {
      data: { user: authUser },
      error: authErr
    } = await userClient.auth.getUser(token);

    if (authErr || !authUser) {
      return jsonResponse({ error: 'Invalid or expired session.', code: 'UNAUTHORIZED' }, 401);
    }

    // 2. Initialize privileged server-only client (never exposed to frontend)
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const { data: actorProfile, error: actorErr } = await supabaseAdmin
      .from('profiles')
      .select('id, email, role, status')
      .eq('id', authUser.id)
      .maybeSingle();

    if (actorErr || !actorProfile) {
      return jsonResponse({ error: 'Caller profile not found.', code: 'UNAUTHORIZED' }, 401);
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const action = String(body.action ?? '') as AdminAction;

    // Pre-check read-only actions
    if (action === 'get_overview' || action === 'list_users') {
      const check = authorizeAdminAction({
        actor: actorProfile as ProfileRecord,
        action
      });
      if (!check.allowed) {
        return jsonResponse({ error: check.error, code: check.code }, check.status);
      }
      if (action === 'get_overview') {
        return await handleGetOverview(supabaseAdmin);
      }
      return await handleListUsers(supabaseAdmin, body);
    }

    // Mutating actions require targetUserId
    const targetUserId = String(body.targetUserId ?? '').trim();
    if (!targetUserId) {
      return jsonResponse({ error: 'targetUserId is required.', code: 'INVALID_INPUT' }, 400);
    }

    const { data: targetProfile } = await supabaseAdmin
      .from('profiles')
      .select('id, email, role, status')
      .eq('id', targetUserId)
      .maybeSingle();

    const activeSuperAdminCount = await getActiveSuperAdminCount(supabaseAdmin);
    const nextRole = body.role ? (String(body.role) as UserRole) : undefined;
    const nextStatus = body.status ? (String(body.status) as UserStatus) : undefined;

    const decision = authorizeAdminAction({
      actor: actorProfile as ProfileRecord,
      action,
      target: (targetProfile as ProfileRecord | null) ?? null,
      nextRole,
      nextStatus,
      activeSuperAdminCount
    });

    if (!decision.allowed) {
      return jsonResponse({ error: decision.error, code: decision.code }, decision.status);
    }

    const target = targetProfile as ProfileRecord;
    const actor = actorProfile as ProfileRecord;

    if (action === 'update_role') {
      const { error: updErr } = await supabaseAdmin
        .from('profiles')
        .update({ role: nextRole })
        .eq('id', target.id);

      if (updErr) {
        return jsonResponse({ error: updErr.message, code: 'ROLE_UPDATE_FAILED' }, 409);
      }

      await writeAuditLog(supabaseAdmin, {
        actor,
        action: 'update_role',
        target,
        details: { previous_role: target.role, new_role: nextRole }
      });

      return jsonResponse({ ok: true, userId: target.id, role: nextRole });
    }

    if (action === 'set_status') {
      const reason = String(body.reason ?? '').trim().slice(0, 300) || null;
      const banDuration = nextStatus === 'disabled' ? '876000h' : 'none';

      const { error: authBanErr } = await supabaseAdmin.auth.admin.updateUserById(target.id, {
        ban_duration: banDuration
      });
      if (authBanErr) {
        return jsonResponse({ error: authBanErr.message, code: 'AUTH_BAN_FAILED' }, 500);
      }

      const { error: statusErr } = await supabaseAdmin
        .from('profiles')
        .update({
          status: nextStatus,
          disabled_reason: nextStatus === 'disabled' ? reason : null,
          disabled_at: nextStatus === 'disabled' ? new Date().toISOString() : null,
          disabled_by: nextStatus === 'disabled' ? actor.id : null
        })
        .eq('id', target.id);

      if (statusErr) {
        // Roll back Auth ban state cleanly if DB trigger rejected (e.g. last super_admin)
        await supabaseAdmin.auth.admin.updateUserById(target.id, {
          ban_duration: target.status === 'disabled' ? '876000h' : 'none'
        });
        return jsonResponse({ error: statusErr.message, code: 'STATUS_UPDATE_FAILED' }, 409);
      }

      await writeAuditLog(supabaseAdmin, {
        actor,
        action: nextStatus === 'disabled' ? 'disable_user' : 'enable_user',
        target,
        details: { previous_status: target.status, new_status: nextStatus, reason }
      });

      return jsonResponse({ ok: true, userId: target.id, status: nextStatus });
    }

    if (action === 'delete_user') {
      const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(target.id);
      if (delErr) {
        return jsonResponse({ error: delErr.message, code: 'DELETE_USER_FAILED' }, 409);
      }

      await writeAuditLog(supabaseAdmin, {
        actor,
        action: 'delete_user',
        target,
        details: { deleted_role: target.role, deleted_status: target.status }
      });

      return jsonResponse({ ok: true, deletedUserId: target.id });
    }

    return jsonResponse({ error: 'Unsupported action.', code: 'UNKNOWN_ACTION' }, 400);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    return jsonResponse({ error: message }, 500);
  }
});
