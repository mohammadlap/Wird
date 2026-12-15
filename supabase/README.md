# WIRD | وِرد — Supabase Backend Setup (Phase 1)

This folder contains the Phase 1 database schema, triggers, Row-Level Security (RLS), Edge Functions, and security verification tests for WIRD.

## Included Files
- `migrations/20261215231000_wird_accounts_rbac.sql`:
  - Private helper schema `private` (non-exposed to PostgREST Data API).
  - 7 RLS-protected tables: `profiles`, `user_sync_snapshots`, `user_activity_summary`, `app_announcements`, `user_feedback`, `app_config`, `admin_audit_logs`.
  - Unified role source of truth: `public.profiles.role` (`user` | `admin` | `super_admin`).
  - Triggers for auto-creating least-privilege `user` profiles on signup, blocking direct REST modification of `role`/`status`, revoking sessions when disabled, and protecting the last active `super_admin` against demotion, suspension, or deletion.
- `functions/admin-users/`:
  - `index.ts` + `rbac.ts`: Server-side RBAC Edge Function using `SUPABASE_SERVICE_ROLE_KEY` exclusively from Deno runtime secrets (`admin` manages/deletes `user` accounts only; `super_admin` manages roles, `user`, `admin`, and non-last `super_admin`).
- `tests/rbac_security_test.sql`:
  - Transactional SQL security test suite (`BEGIN ... ROLLBACK`) verifying RLS isolation, metadata-spoofing resistance, disabled-user blocking, and last-`super_admin` protection.

## Auth & Security Checklist Before Phase 2
1. **Confirm Email**: Enable **Confirm Email** in Supabase Dashboard -> `Authentication -> Providers -> Email`.
2. **Google OAuth**: Add Google Client ID & Secret inside Supabase Dashboard only (never in client code or GitHub), and whitelist:
   - Web redirect URL(s) (e.g. `https://mohammadlap.github.io/Wird/**`)
   - Android deep link: `com.mohammadlap.wird://auth/callback`
3. **First `super_admin` Bootstrap**:
   After registering your initial account, promote it once from SQL Editor:
   ```sql
   update public.profiles
      set role = 'super_admin'
    where lower(email) = lower('your-admin-email@example.com');
   ```
