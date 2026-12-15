-- ============================================================================
-- WIRD | وِرد — Phase 1: Accounts, Sync Snapshots, Roles (user/admin/super_admin),
-- Protected Triggers & Row-Level Security (RLS)
--
-- Security Architecture Notes:
-- 1. Single unified source of truth for roles: public.profiles.role
--    (never duplicated into JWT app_metadata or user_metadata).
-- 2. Non-exposed `private` schema holds RLS helper lookups using
--    `(select auth.uid())` and `SET search_path = ''`.
-- 3. `private.guard_profile_mutations()` uses `SECURITY INVOKER` so
--    `current_user` distinguishes Data API clients (`authenticated` / `anon`)
--    from trusted Edge Functions (`service_role`) and Auth (`supabase_auth_admin`).
-- 4. Last active `super_admin` cannot be demoted, disabled, or deleted by
--    anyone (including service_role / auth.users cascade).
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

-- ----------------------------------------------------------------------------
-- 1. Private Schema for Internal Security Helpers (Not Exposed to Data API)
-- ----------------------------------------------------------------------------
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. Tables & Constraints
-- ----------------------------------------------------------------------------

-- User profiles (unified source of truth for identity, role & active status)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text not null default ''
    constraint profiles_display_name_len check (char_length(display_name) <= 120),
  avatar_url text,
  role text not null default 'user'
    constraint profiles_role_check check (role in ('user', 'admin', 'super_admin')),
  status text not null default 'active'
    constraint profiles_status_check check (status in ('active', 'disabled')),
  disabled_reason text,
  disabled_at timestamptz,
  disabled_by uuid references auth.users(id) on delete set null,
  last_seen_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists profiles_role_status_idx
  on public.profiles (role, status);
create index if not exists profiles_email_lower_idx
  on public.profiles (lower(email));
create index if not exists profiles_created_at_idx
  on public.profiles (created_at desc);
create index if not exists profiles_disabled_by_idx
  on public.profiles (disabled_by)
  where disabled_by is not null;

-- Cloud sync snapshot preserving all 6 WIRD local storage stores without data loss
create table if not exists public.user_sync_snapshots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  app_state jsonb not null default '{}'::jsonb
    constraint snapshot_app_state_obj check (jsonb_typeof(app_state) = 'object'),
  quran_state jsonb not null default '{}'::jsonb
    constraint snapshot_quran_state_obj check (jsonb_typeof(quran_state) = 'object'),
  prayer_state jsonb not null default '{}'::jsonb
    constraint snapshot_prayer_state_obj check (jsonb_typeof(prayer_state) = 'object'),
  tracker_state jsonb not null default '{}'::jsonb
    constraint snapshot_tracker_state_obj check (jsonb_typeof(tracker_state) = 'object'),
  features_state jsonb not null default '{}'::jsonb
    constraint snapshot_features_state_obj check (jsonb_typeof(features_state) = 'object'),
  daily_dua_date text,
  schema_version integer not null default 1 check (schema_version >= 1),
  client_updated_at timestamptz,
  server_updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists user_sync_snapshots_server_updated_idx
  on public.user_sync_snapshots (server_updated_at desc);

-- Lightweight numeric activity summary for fast admin analytics & user listing
create table if not exists public.user_activity_summary (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_tasbih bigint not null default 0 check (total_tasbih >= 0),
  total_pages_read integer not null default 0 check (total_pages_read >= 0),
  completed_khatmahs integer not null default 0 check (completed_khatmahs >= 0),
  prayers_logged integer not null default 0 check (prayers_logged >= 0),
  fasting_days integer not null default 0 check (fasting_days >= 0),
  quiz_rounds integer not null default 0 check (quiz_rounds >= 0),
  listening_surah smallint not null default 1 check (listening_surah between 1 and 114),
  country_code text,
  city_id text,
  platform text not null default 'web' check (platform in ('web', 'android', 'ios')),
  app_version text,
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists user_activity_summary_updated_idx
  on public.user_activity_summary (updated_at desc);
create index if not exists user_activity_summary_platform_idx
  on public.user_activity_summary (platform);

-- Admin announcements / banners displayed inside the app
create table if not exists public.app_announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 200),
  body text not null check (char_length(trim(body)) between 1 and 2000),
  variant text not null default 'info'
    check (variant in ('info', 'reminder', 'warning', 'maintenance')),
  target_route text,
  is_active boolean not null default true,
  starts_at timestamptz not null default timezone('utc', now()),
  ends_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists app_announcements_active_window_idx
  on public.app_announcements (is_active, starts_at desc, ends_at);
create index if not exists app_announcements_created_by_idx
  on public.app_announcements (created_by)
  where created_by is not null;

-- User feedback, bug reports & support messages
create table if not exists public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null default 'suggestion'
    check (category in ('suggestion', 'bug', 'content', 'account', 'other')),
  subject text not null check (char_length(trim(subject)) between 1 and 180),
  message text not null check (char_length(trim(message)) between 1 and 3000),
  status text not null default 'new'
    check (status in ('new', 'in_review', 'resolved', 'closed')),
  admin_note text,
  handled_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists user_feedback_user_created_idx
  on public.user_feedback (user_id, created_at desc);
create index if not exists user_feedback_status_created_idx
  on public.user_feedback (status, created_at desc);
create index if not exists user_feedback_handled_by_idx
  on public.user_feedback (handled_by)
  where handled_by is not null;

-- Dynamic application configuration (public read, super_admin-only write)
create table if not exists public.app_config (
  key text primary key check (char_length(trim(key)) between 1 and 80),
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists app_config_updated_by_idx
  on public.app_config (updated_by)
  where updated_by is not null;

insert into public.app_config (key, value)
values
  ('maintenance_mode', '{"enabled": false, "message": ""}'::jsonb),
  ('min_supported_version', '{"web": "1.3.0", "android": "1.3.0"}'::jsonb)
on conflict (key) do nothing;

-- Immutable admin audit log (preserves actor/target snapshots even after user deletion)
create table if not exists public.admin_audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id) on delete set null,
  actor_email text,
  actor_role text,
  action text not null check (char_length(trim(action)) between 1 and 80),
  target_user_id uuid,
  target_email text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists admin_audit_logs_created_idx
  on public.admin_audit_logs (created_at desc);
create index if not exists admin_audit_logs_actor_idx
  on public.admin_audit_logs (actor_id, created_at desc)
  where actor_id is not null;
create index if not exists admin_audit_logs_target_idx
  on public.admin_audit_logs (target_user_id, created_at desc)
  where target_user_id is not null;

-- ----------------------------------------------------------------------------
-- 3. Private Security Helper Functions (Unified Source = public.profiles)
-- ----------------------------------------------------------------------------

create or replace function private.current_user_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid())
    and p.status = 'active'
  limit 1;
$$;

create or replace function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
  );
$$;

create or replace function private.is_admin_or_super()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.role in ('admin', 'super_admin')
  );
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.status = 'active'
      and p.role = 'super_admin'
  );
$$;

-- Called exclusively by trusted Edge Functions (service_role) when disabling/deleting
create or replace function private.revoke_user_sessions(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_user not in ('service_role', 'postgres', 'supabase_admin', 'supabase_auth_admin') then
    raise exception 'INSUFFICIENT_PRIVILEGE: revoke_user_sessions requires trusted backend role.'
      using errcode = '42501';
  end if;

  begin
    delete from auth.sessions where user_id = p_user_id;
  exception
    when insufficient_privilege or undefined_table then
      -- Safe no-op if platform restricts direct auth.sessions mutation
      null;
  end;
end;
$$;

revoke all on function private.current_user_role() from public, anon, authenticated;
revoke all on function private.is_active_user() from public, anon, authenticated;
revoke all on function private.is_admin_or_super() from public, anon, authenticated;
revoke all on function private.is_super_admin() from public, anon, authenticated;
revoke all on function private.revoke_user_sessions(uuid) from public, anon, authenticated;

grant execute on function
  private.current_user_role(),
  private.is_active_user(),
  private.is_admin_or_super(),
  private.is_super_admin()
  to authenticated, service_role;

grant execute on function private.revoke_user_sessions(uuid) to service_role;

-- ----------------------------------------------------------------------------
-- 4. Triggers (Timestamps, Auth Profile Provisioning, Column Guard &
--    Last Super Admin Protection)
-- ----------------------------------------------------------------------------

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := timezone('utc', now());
  return new;
end;
$$;

create or replace function private.touch_snapshot_server_time()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.server_updated_at := timezone('utc', now());
  return new;
end;
$$;

-- Automatically provisions a least-privilege 'user' profile on every auth signup
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  clean_name text := trim(coalesce(meta ->> 'full_name', meta ->> 'name', meta ->> 'display_name', ''));
  clean_avatar text := nullif(trim(coalesce(meta ->> 'avatar_url', meta ->> 'picture', '')), '');
begin
  insert into public.profiles (id, email, display_name, avatar_url, role, status)
  values (
    new.id,
    new.email,
    left(clean_name, 120),
    clean_avatar,
    'user',
    'active'
  )
  on conflict (id) do update
    set email = excluded.email,
        updated_at = timezone('utc', now());
  return new;
end;
$$;

-- Keeps profiles.email aligned when a user confirms an email change
create or replace function private.sync_auth_user_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email is distinct from old.email then
    update public.profiles
       set email = new.email,
           updated_at = timezone('utc', now())
     where id = new.id;
  end if;
  return new;
end;
$$;

-- SECURITY INVOKER guard:
-- 1) Prevents non-backend Data API roles from touching role, status, email, or deletion.
-- 2) Protects the last active super_admin even against service_role / auth.users cascade.
create or replace function private.guard_profile_mutations()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  is_trusted_backend boolean := (
    current_user in ('service_role', 'postgres', 'supabase_admin', 'supabase_auth_admin')
  );
  remaining_super_admins bigint := 0;
begin
  if tg_op = 'INSERT' then
    if not is_trusted_backend then
      if new.role <> 'user'
         or new.status <> 'active'
         or new.disabled_at is not null
         or new.disabled_by is not null
         or new.disabled_reason is not null then
        raise exception 'INSUFFICIENT_PRIVILEGE: Cannot assign privileged profile fields directly.'
          using errcode = '42501';
      end if;
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if not is_trusted_backend then
      if new.id is distinct from old.id
         or new.email is distinct from old.email
         or new.role is distinct from old.role
         or new.status is distinct from old.status
         or new.disabled_reason is distinct from old.disabled_reason
         or new.disabled_at is distinct from old.disabled_at
         or new.disabled_by is distinct from old.disabled_by
         or new.created_at is distinct from old.created_at then
        raise exception 'INSUFFICIENT_PRIVILEGE: Protected profile columns require trusted backend authorization.'
          using errcode = '42501';
      end if;
    end if;

    -- Guard last active super_admin against demotion or suspension (any caller)
    if old.role = 'super_admin'
       and old.status = 'active'
       and (new.role <> 'super_admin' or new.status <> 'active') then
      perform pg_advisory_xact_lock(hashtext('wird_last_super_admin_guard'));
      select count(*)
        into remaining_super_admins
        from public.profiles
       where role = 'super_admin'
         and status = 'active'
         and id <> old.id;

      if remaining_super_admins = 0 then
        raise exception 'LAST_SUPER_ADMIN_PROTECTED: Cannot demote or disable the last active super_admin.'
          using errcode = 'P0001';
      end if;
    end if;

    return new;
  end if;

  if tg_op = 'DELETE' then
    if not is_trusted_backend then
      raise exception 'INSUFFICIENT_PRIVILEGE: Direct profile deletion is forbidden.'
        using errcode = '42501';
    end if;

    if old.role = 'super_admin' and old.status = 'active' then
      perform pg_advisory_xact_lock(hashtext('wird_last_super_admin_guard'));
      select count(*)
        into remaining_super_admins
        from public.profiles
       where role = 'super_admin'
         and status = 'active'
         and id <> old.id;

      if remaining_super_admins = 0 then
        raise exception 'LAST_SUPER_ADMIN_PROTECTED: Cannot delete the last active super_admin.'
          using errcode = 'P0001';
      end if;
    end if;

    return old;
  end if;

  return null;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function private.handle_new_auth_user();

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row execute function private.sync_auth_user_email();

drop trigger if exists profiles_guard_mutations on public.profiles;
create trigger profiles_guard_mutations
  before insert or update or delete on public.profiles
  for each row execute function private.guard_profile_mutations();

create or replace function private.on_profile_disabled()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'disabled' and old.status is distinct from 'disabled' then
    perform private.revoke_user_sessions(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_revoke_on_disable on public.profiles;
create trigger profiles_revoke_on_disable
  after update of status on public.profiles
  for each row execute function private.on_profile_disabled();

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function private.touch_updated_at();

drop trigger if exists snapshots_touch_server_time on public.user_sync_snapshots;
create trigger snapshots_touch_server_time
  before insert or update on public.user_sync_snapshots
  for each row execute function private.touch_snapshot_server_time();

drop trigger if exists activity_summary_touch_updated_at on public.user_activity_summary;
create trigger activity_summary_touch_updated_at
  before insert or update on public.user_activity_summary
  for each row execute function private.touch_updated_at();

drop trigger if exists announcements_touch_updated_at on public.app_announcements;
create trigger announcements_touch_updated_at
  before update on public.app_announcements
  for each row execute function private.touch_updated_at();

drop trigger if exists feedback_touch_updated_at on public.user_feedback;
create trigger feedback_touch_updated_at
  before update on public.user_feedback
  for each row execute function private.touch_updated_at();

drop trigger if exists app_config_touch_updated_at on public.app_config;
create trigger app_config_touch_updated_at
  before update on public.app_config
  for each row execute function private.touch_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Least-Privilege Column/Table Grants & Row-Level Security (RLS)
-- ----------------------------------------------------------------------------

-- ---- public.profiles ----
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, avatar_url, last_seen_at, updated_at) on public.profiles to authenticated;
grant all on public.profiles to service_role;

drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin"
  on public.profiles
  for select
  to authenticated
  using (
    (select auth.uid()) = id
    or (select private.is_admin_or_super())
  );

drop policy if exists "profiles_update_own_safe_fields" on public.profiles;
create policy "profiles_update_own_safe_fields"
  on public.profiles
  for update
  to authenticated
  using (
    (select auth.uid()) = id
    and (select private.is_active_user())
  )
  with check (
    (select auth.uid()) = id
    and (select private.is_active_user())
  );

-- ---- public.user_sync_snapshots ----
alter table public.user_sync_snapshots enable row level security;
revoke all on public.user_sync_snapshots from public, anon, authenticated;
grant select, insert, update on public.user_sync_snapshots to authenticated;
grant all on public.user_sync_snapshots to service_role;

drop policy if exists "snapshots_select_own_active" on public.user_sync_snapshots;
create policy "snapshots_select_own_active"
  on public.user_sync_snapshots
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (select private.is_active_user())
  );

drop policy if exists "snapshots_insert_own_active" on public.user_sync_snapshots;
create policy "snapshots_insert_own_active"
  on public.user_sync_snapshots
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select private.is_active_user())
  );

drop policy if exists "snapshots_update_own_active" on public.user_sync_snapshots;
create policy "snapshots_update_own_active"
  on public.user_sync_snapshots
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (select private.is_active_user())
  )
  with check (
    (select auth.uid()) = user_id
    and (select private.is_active_user())
  );

-- ---- public.user_activity_summary ----
alter table public.user_activity_summary enable row level security;
revoke all on public.user_activity_summary from public, anon, authenticated;
grant select, insert, update on public.user_activity_summary to authenticated;
grant all on public.user_activity_summary to service_role;

drop policy if exists "activity_select_own_or_admin" on public.user_activity_summary;
create policy "activity_select_own_or_admin"
  on public.user_activity_summary
  for select
  to authenticated
  using (
    (
      (select auth.uid()) = user_id
      and (select private.is_active_user())
    )
    or (select private.is_admin_or_super())
  );

drop policy if exists "activity_insert_own_active" on public.user_activity_summary;
create policy "activity_insert_own_active"
  on public.user_activity_summary
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select private.is_active_user())
  );

drop policy if exists "activity_update_own_active" on public.user_activity_summary;
create policy "activity_update_own_active"
  on public.user_activity_summary
  for update
  to authenticated
  using (
    (select auth.uid()) = user_id
    and (select private.is_active_user())
  )
  with check (
    (select auth.uid()) = user_id
    and (select private.is_active_user())
  );

-- ---- public.app_announcements ----
alter table public.app_announcements enable row level security;
revoke all on public.app_announcements from public, anon, authenticated;
grant select on public.app_announcements to anon, authenticated;
grant insert, update, delete on public.app_announcements to authenticated;
grant all on public.app_announcements to service_role;

drop policy if exists "announcements_select_active_anon" on public.app_announcements;
create policy "announcements_select_active_anon"
  on public.app_announcements
  for select
  to anon
  using (
    is_active = true
    and starts_at <= timezone('utc', now())
    and (ends_at is null or ends_at >= timezone('utc', now()))
  );

drop policy if exists "announcements_select_active_or_admin" on public.app_announcements;
create policy "announcements_select_active_or_admin"
  on public.app_announcements
  for select
  to authenticated
  using (
    (
      is_active = true
      and (select private.is_active_user())
      and starts_at <= timezone('utc', now())
      and (ends_at is null or ends_at >= timezone('utc', now()))
    )
    or (select private.is_admin_or_super())
  );

drop policy if exists "announcements_insert_admin" on public.app_announcements;
create policy "announcements_insert_admin"
  on public.app_announcements
  for insert
  to authenticated
  with check ((select private.is_admin_or_super()));

drop policy if exists "announcements_update_admin" on public.app_announcements;
create policy "announcements_update_admin"
  on public.app_announcements
  for update
  to authenticated
  using ((select private.is_admin_or_super()))
  with check ((select private.is_admin_or_super()));

drop policy if exists "announcements_delete_admin" on public.app_announcements;
create policy "announcements_delete_admin"
  on public.app_announcements
  for delete
  to authenticated
  using ((select private.is_admin_or_super()));

-- ---- public.user_feedback ----
alter table public.user_feedback enable row level security;
revoke all on public.user_feedback from public, anon, authenticated;
grant select, insert on public.user_feedback to authenticated;
grant update (status, admin_note, handled_by, updated_at) on public.user_feedback to authenticated;
grant delete on public.user_feedback to authenticated;
grant all on public.user_feedback to service_role;

drop policy if exists "feedback_select_own_or_admin" on public.user_feedback;
create policy "feedback_select_own_or_admin"
  on public.user_feedback
  for select
  to authenticated
  using (
    (
      (select auth.uid()) = user_id
      and (select private.is_active_user())
    )
    or (select private.is_admin_or_super())
  );

drop policy if exists "feedback_insert_own_active" on public.user_feedback;
create policy "feedback_insert_own_active"
  on public.user_feedback
  for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select private.is_active_user())
    and status = 'new'
    and admin_note is null
    and handled_by is null
  );

drop policy if exists "feedback_update_admin" on public.user_feedback;
create policy "feedback_update_admin"
  on public.user_feedback
  for update
  to authenticated
  using ((select private.is_admin_or_super()))
  with check ((select private.is_admin_or_super()));

drop policy if exists "feedback_delete_super_admin" on public.user_feedback;
create policy "feedback_delete_super_admin"
  on public.user_feedback
  for delete
  to authenticated
  using ((select private.is_super_admin()));

-- ---- public.app_config ----
alter table public.app_config enable row level security;
revoke all on public.app_config from public, anon, authenticated;
grant select on public.app_config to anon, authenticated;
grant insert, update, delete on public.app_config to authenticated;
grant all on public.app_config to service_role;

drop policy if exists "app_config_select_public" on public.app_config;
create policy "app_config_select_public"
  on public.app_config
  for select
  to anon, authenticated
  using (true);

drop policy if exists "app_config_insert_super_admin" on public.app_config;
create policy "app_config_insert_super_admin"
  on public.app_config
  for insert
  to authenticated
  with check ((select private.is_super_admin()));

drop policy if exists "app_config_update_super_admin" on public.app_config;
create policy "app_config_update_super_admin"
  on public.app_config
  for update
  to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

drop policy if exists "app_config_delete_super_admin" on public.app_config;
create policy "app_config_delete_super_admin"
  on public.app_config
  for delete
  to authenticated
  using ((select private.is_super_admin()));

-- ---- public.admin_audit_logs ----
-- Append-only tamper-proof audit table: clients (`authenticated`) may SELECT
-- if admin/super_admin, while INSERT is restricted strictly to `service_role`.
alter table public.admin_audit_logs enable row level security;
revoke all on public.admin_audit_logs from public, anon, authenticated;
grant select on public.admin_audit_logs to authenticated;
grant usage, select on sequence public.admin_audit_logs_id_seq to service_role;
grant all on public.admin_audit_logs to service_role;

drop policy if exists "audit_logs_select_admin" on public.admin_audit_logs;
create policy "audit_logs_select_admin"
  on public.admin_audit_logs
  for select
  to authenticated
  using ((select private.is_admin_or_super()));

drop policy if exists "audit_logs_insert_admin_self" on public.admin_audit_logs;
