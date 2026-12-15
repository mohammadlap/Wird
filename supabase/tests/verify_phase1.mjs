import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const ROOT = process.cwd();
const MIGRATION_PATH = path.join(ROOT, 'supabase', 'migrations', '20261215231000_wird_accounts_rbac.sql');
const RBAC_TS_PATH = path.join(ROOT, 'supabase', 'functions', 'admin-users', 'rbac.ts');
const EDGE_FN_PATH = path.join(ROOT, 'supabase', 'functions', 'admin-users', 'index.ts');
const SQL_TEST_PATH = path.join(ROOT, 'supabase', 'tests', 'rbac_security_test.sql');

const { authorizeAdminAction, sanitizeSearchTerm } = await import(`file://${RBAC_TS_PATH.replace(/\\/g, '/')}`);

// ---------------------------------------------------------------------------
// 1. Verify Edge Function RBAC Policy Matrix (authorizeAdminAction)
// ---------------------------------------------------------------------------
const user1 = { id: 'u1', email: 'u1@wird.app', role: 'user', status: 'active' };
const user2 = { id: 'u2', email: 'u2@wird.app', role: 'user', status: 'active' };
const disabledAdmin = { id: 'a0', email: 'a0@wird.app', role: 'admin', status: 'disabled' };
const admin1 = { id: 'a1', email: 'a1@wird.app', role: 'admin', status: 'active' };
const admin2 = { id: 'a2', email: 'a2@wird.app', role: 'admin', status: 'active' };
const super1 = { id: 's1', email: 's1@wird.app', role: 'super_admin', status: 'active' };
const super2 = { id: 's2', email: 's2@wird.app', role: 'super_admin', status: 'active' };

// Unauthenticated & disabled callers
assert.equal(authorizeAdminAction({ actor: null, action: 'list_users' }).status, 401);
assert.equal(authorizeAdminAction({ actor: disabledAdmin, action: 'list_users' }).status, 403);
assert.equal(authorizeAdminAction({ actor: user1, action: 'list_users' }).status, 403);
assert.equal(authorizeAdminAction({ actor: user1, action: 'delete_user', target: user2 }).status, 403);

// Self-targeting forbidden
assert.equal(authorizeAdminAction({ actor: admin1, action: 'delete_user', target: admin1 }).status, 400);
assert.equal(authorizeAdminAction({ actor: super1, action: 'update_role', target: super1, nextRole: 'user', activeSuperAdminCount: 2 }).status, 400);
assert.equal(authorizeAdminAction({ actor: super1, action: 'set_status', target: super1, nextStatus: 'disabled', activeSuperAdminCount: 2 }).status, 400);

// Admin capabilities & strict scope isolation:
// - CAN list, overview, disable/enable `user`, delete `user`
// - CANNOT touch `admin` or `super_admin`, CANNOT update_role
assert.equal(authorizeAdminAction({ actor: admin1, action: 'get_overview' }).allowed, true);
assert.equal(authorizeAdminAction({ actor: admin1, action: 'list_users' }).allowed, true);
assert.equal(authorizeAdminAction({ actor: admin1, action: 'set_status', target: user1, nextStatus: 'disabled' }).allowed, true);
assert.equal(authorizeAdminAction({ actor: admin1, action: 'delete_user', target: user1 }).allowed, true);

assert.equal(authorizeAdminAction({ actor: admin1, action: 'set_status', target: admin2, nextStatus: 'disabled' }).status, 403);
assert.equal(authorizeAdminAction({ actor: admin1, action: 'delete_user', target: admin2 }).status, 403);
assert.equal(authorizeAdminAction({ actor: admin1, action: 'set_status', target: super1, nextStatus: 'disabled', activeSuperAdminCount: 2 }).status, 403);
assert.equal(authorizeAdminAction({ actor: admin1, action: 'delete_user', target: super1, activeSuperAdminCount: 2 }).status, 403);
assert.equal(authorizeAdminAction({ actor: admin1, action: 'update_role', target: user1, nextRole: 'admin' }).status, 403);

// Super Admin capabilities + last super_admin protection:
assert.equal(authorizeAdminAction({ actor: super1, action: 'update_role', target: user1, nextRole: 'admin', activeSuperAdminCount: 1 }).allowed, true);
assert.equal(authorizeAdminAction({ actor: super1, action: 'update_role', target: admin1, nextRole: 'super_admin', activeSuperAdminCount: 1 }).allowed, true);
assert.equal(authorizeAdminAction({ actor: super1, action: 'delete_user', target: admin1, activeSuperAdminCount: 1 }).allowed, true);
assert.equal(authorizeAdminAction({ actor: super1, action: 'delete_user', target: user1, activeSuperAdminCount: 1 }).allowed, true);

// When 2 active super_admins exist, super1 may demote/disable/delete super2:
assert.equal(authorizeAdminAction({ actor: super1, action: 'update_role', target: super2, nextRole: 'admin', activeSuperAdminCount: 2 }).allowed, true);
assert.equal(authorizeAdminAction({ actor: super1, action: 'set_status', target: super2, nextStatus: 'disabled', activeSuperAdminCount: 2 }).allowed, true);
assert.equal(authorizeAdminAction({ actor: super1, action: 'delete_user', target: super2, activeSuperAdminCount: 2 }).allowed, true);

// When ONLY 1 active super_admin exists:
const demoteLastAsAdmin = authorizeAdminAction({ actor: admin1, action: 'update_role', target: super1, nextRole: 'admin', activeSuperAdminCount: 1 });
assert.equal(demoteLastAsAdmin.status, 403);
const demoteLastAsSuper = authorizeAdminAction({ actor: super2, action: 'update_role', target: super1, nextRole: 'user', activeSuperAdminCount: 1 });
assert.equal(demoteLastAsSuper.status, 409);
assert.equal(demoteLastAsSuper.code, 'LAST_SUPER_ADMIN_PROTECTED');
const disableLastAsSuper = authorizeAdminAction({ actor: super2, action: 'set_status', target: super1, nextStatus: 'disabled', activeSuperAdminCount: 1 });
assert.equal(disableLastAsSuper.status, 409);
const deleteLastAsSuper = authorizeAdminAction({ actor: super2, action: 'delete_user', target: super1, activeSuperAdminCount: 1 });
assert.equal(deleteLastAsSuper.status, 409);

assert.equal(sanitizeSearchTerm('  ahmad_%(),  '), 'ahmad');

// ---------------------------------------------------------------------------
// 2. Static Security & Architecture Audit on SQL & Edge Function Files
// ---------------------------------------------------------------------------
const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
const fnCode = fs.readFileSync(EDGE_FN_PATH, 'utf8');
const sqlTest = fs.readFileSync(SQL_TEST_PATH, 'utf8');

const expectedTables = [
  'public.profiles',
  'public.user_sync_snapshots',
  'public.user_activity_summary',
  'public.app_announcements',
  'public.user_feedback',
  'public.app_config',
  'public.admin_audit_logs'
];

for (const tbl of expectedTables) {
  assert.ok(sql.includes(`create table if not exists ${tbl}`), `Missing table ${tbl}`);
  assert.ok(sql.includes(`alter table ${tbl} enable row level security;`), `RLS not enabled on ${tbl}`);
}

// Single source of truth: no role stored in app_metadata or user_metadata
assert.equal(/app_metadata.*role/i.test(sql), false, 'SQL must not write role to app_metadata');
assert.equal(/app_metadata.*role/i.test(fnCode), false, 'Edge Function must not write role to app_metadata');
assert.equal(/raw_user_meta_data\s*->>\s*['"]role['"]/i.test(sql), false, 'Must not read role from user_metadata');

// No deprecated auth.role(), no SECURITY DEFINER in public schema, tamper-proof audit logs
assert.equal(/\bauth\.role\s*\(/i.test(sql), false, 'Must not use deprecated auth.role()');
assert.equal(/create\s+(?:or\s+replace\s+)?function\s+public\.[\s\S]*?security\s+definer/i.test(sql), false, 'No SECURITY DEFINER functions in public schema');
assert.equal(/grant\s+(?:select,\s*)?insert[^;]*public\.admin_audit_logs\s+to\s+authenticated/i.test(sql), false, 'Audit logs must not allow authenticated INSERT');
assert.ok(sql.includes('security invoker'), 'Profile guard trigger must use SECURITY INVOKER');
assert.ok(sql.includes('LAST_SUPER_ADMIN_PROTECTED'), 'Last super_admin trigger protection present');
assert.ok(sql.includes('pg_advisory_xact_lock'), 'Advisory lock guards concurrent super_admin updates/deletes');

// Confirm zero hardcoded secret tokens in supabase/ files
const secretPatterns = [
  /sb_secret_[A-Za-z0-9_-]{10,}/,
  /sbp_[A-Za-z0-9]{15,}/,
  /GOCSPX-[A-Za-z0-9_-]{10,}/,
  /eyJhbGciOi[A-Za-z0-9._-]{20,}/
];
for (const content of [sql, fnCode, sqlTest]) {
  for (const pat of secretPatterns) {
    assert.equal(pat.test(content), false, `Secret pattern ${pat} detected!`);
  }
}

console.log('ALL PHASE 1 RBAC POLICY MATRIX & SQL SECURITY AUDIT TESTS PASSED!');
