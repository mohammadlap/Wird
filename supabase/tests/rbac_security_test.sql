-- ============================================================================
-- WIRD | وِرد — Phase 1 Database RBAC, RLS & Trigger Security Verification
-- Run inside a rolled-back transaction so real database data is never altered.
-- Usage (psql / Supabase SQL Editor): runs all assertions cleanly via ROLLBACK.
-- ============================================================================

begin;

do $$
declare
  u_user1 uuid := gen_random_uuid();
  u_user2 uuid := gen_random_uuid();
  u_admin uuid := gen_random_uuid();
  u_super1 uuid := gen_random_uuid();
  u_super2 uuid := gen_random_uuid();
  v_role text;
  v_count integer;
begin
  -- 1. Simulate signups (including spoofed raw_user_meta_data.role = 'super_admin')
  insert into auth.users (id, email, raw_user_meta_data)
  values
    (u_user1, 'user1@test.wird', '{"role":"super_admin","full_name":"User One"}'::jsonb),
    (u_user2, 'user2@test.wird', '{"full_name":"User Two"}'::jsonb),
    (u_admin, 'admin@test.wird', '{"full_name":"Admin"}'::jsonb),
    (u_super1, 'super1@test.wird', '{"full_name":"Super One"}'::jsonb),
    (u_super2, 'super2@test.wird', '{"full_name":"Super Two"}'::jsonb);

  -- Assert auto-provisioned profile ALWAYS forced role = 'user' despite metadata spoofing
  select role into v_role from public.profiles where id = u_user1;
  if v_role <> 'user' then
    raise exception 'TEST FAILED: metadata spoofing bypassed default role (%).', v_role;
  end if;

  -- Promote roles via trusted backend role
  update public.profiles set role = 'admin' where id = u_admin;
  update public.profiles set role = 'super_admin' where id in (u_super1, u_super2);

  -- Seed user1 snapshot & feedback via authenticated context
  execute format('set local role authenticated; set local request.jwt.claims = %L;',
    json_build_object('sub', u_user1::text, 'role', 'authenticated')::text);

  insert into public.user_sync_snapshots (user_id, quran_state)
  values (u_user1, '{"lastPosition":{"page":42}}'::jsonb);

  insert into public.user_feedback (user_id, category, subject, message)
  values (u_user1, 'suggestion', 'Test Subject', 'Test Body');

  -- 2. Assert user1 CANNOT escalate role via direct UPDATE
  begin
    update public.profiles set role = 'super_admin' where id = u_user1;
    raise exception 'TEST FAILED: authenticated user was able to update role!';
  exception when insufficient_privilege or sqlstate '42501' then
    null; -- Expected
  end;

  -- 3. Assert user1 CANNOT read user2 or admin audit logs or write app_config
  reset role;
  execute format('set local role authenticated; set local request.jwt.claims = %L;',
    json_build_object('sub', u_user2::text, 'role', 'authenticated')::text);

  select count(*) into v_count from public.user_sync_snapshots where user_id = u_user1;
  if v_count <> 0 then
    raise exception 'TEST FAILED: user2 read user1 sync snapshot!';
  end if;

  select count(*) into v_count from public.admin_audit_logs;
  if v_count <> 0 then
    raise exception 'TEST FAILED: normal user read admin_audit_logs!';
  end if;

  begin
    insert into public.app_config (key, value) values ('hacked', '{}'::jsonb);
    raise exception 'TEST FAILED: normal user modified app_config!';
  exception when insufficient_privilege or sqlstate '42501' then
    null; -- Expected
  end;

  -- 4. Assert admin CANNOT promote roles or edit app_config, but CAN manage feedback
  reset role;
  execute format('set local role authenticated; set local request.jwt.claims = %L;',
    json_build_object('sub', u_admin::text, 'role', 'authenticated')::text);

  update public.user_feedback set status = 'resolved', admin_note = 'Reviewed' where user_id = u_user1;

  begin
    update public.profiles set role = 'super_admin' where id = u_user2;
    raise exception 'TEST FAILED: admin updated profile role directly!';
  exception when insufficient_privilege or sqlstate '42501' then
    null; -- Expected
  end;

  -- RLS USING filter prevents matching/updating any row (ROW_COUNT must be 0)
  update public.app_config set value = '{"enabled":true}'::jsonb where key = 'maintenance_mode';
  get diagnostics v_count = row_count;
  if v_count <> 0 then
    raise exception 'TEST FAILED: admin updated super_admin-only app_config (% rows)!', v_count;
  end if;

  begin
    insert into public.app_config (key, value) values ('hacked_by_admin', '{}'::jsonb);
    raise exception 'TEST FAILED: admin inserted into super_admin-only app_config!';
  exception when insufficient_privilege or sqlstate '42501' then
    null; -- Expected
  end;

  begin
    insert into public.admin_audit_logs (actor_id, action) values (u_admin, 'forged_event');
    raise exception 'TEST FAILED: admin inserted directly into tamper-proof admin_audit_logs!';
  exception when insufficient_privilege or sqlstate '42501' then
    null; -- Expected
  end;

  -- 5. Assert disabled user is immediately blocked from sync & feedback via RLS
  reset role;
  set local role service_role;
  update public.profiles set status = 'disabled', disabled_reason = 'Test' where id = u_user1;

  reset role;
  execute format('set local role authenticated; set local request.jwt.claims = %L;',
    json_build_object('sub', u_user1::text, 'role', 'authenticated')::text);

  select count(*) into v_count from public.user_sync_snapshots where user_id = u_user1;
  if v_count <> 0 then
    raise exception 'TEST FAILED: disabled user still accessed user_sync_snapshots!';
  end if;

  -- 6. Assert LAST super_admin protection even under service_role / GoTrue auth delete
  -- Deleting super2 from auth.users succeeds because super1 remains active
  reset role;
  delete from auth.users where id = u_super2;

  -- Simulate Edge Function (service_role) attempting to demote or disable last active super1
  set local role service_role;

  begin
    update public.profiles set role = 'admin' where id = u_super1;
    raise exception 'TEST FAILED: last active super_admin was demoted!';
  exception when sqlstate 'P0001' then
    null; -- Expected LAST_SUPER_ADMIN_PROTECTED
  end;

  begin
    update public.profiles set status = 'disabled' where id = u_super1;
    raise exception 'TEST FAILED: last active super_admin was disabled!';
  exception when sqlstate 'P0001' then
    null; -- Expected LAST_SUPER_ADMIN_PROTECTED
  end;

  -- Simulate GoTrue Auth Admin API deleting last active super1 from auth.users (MUST rollback)
  reset role;
  begin
    delete from auth.users where id = u_super1;
    raise exception 'TEST FAILED: last active super_admin was deleted!';
  exception when sqlstate 'P0001' then
    null; -- Expected LAST_SUPER_ADMIN_PROTECTED
  end;

  raise notice 'ALL SQL RBAC, RLS & LAST_SUPER_ADMIN SECURITY ASSERTIONS PASSED!';
end $$;

rollback;
