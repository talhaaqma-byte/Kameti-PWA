begin;

create extension if not exists pgtap with schema extensions;
select plan(26);

select has_table('public', 'profiles', 'profiles table exists');
select has_table(
  'public',
  'kameti_groups',
  'kameti_groups table exists'
);
select has_table(
  'public',
  'group_memberships',
  'group_memberships table exists'
);
select has_table(
  'public',
  'configuration_audit_events',
  'configuration audit table exists'
);
select col_type_is(
  'public',
  'kameti_groups',
  'full_share_daily_pkr',
  'pkr_amount',
  'group daily share uses whole-PKR domain'
);

insert into auth.users (
  id,
  aud,
  role,
  email,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  is_sso_user,
  is_anonymous
)
values
  (
    '00000000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'admin@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Admin A"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'operator@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Operator O"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000003',
    'authenticated',
    'authenticated',
    'outsider@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Outsider N"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  );

select is(
  (
    select count(*)
    from public.profiles
    where id in (
      '00000000-0000-4000-8000-000000000001',
      '00000000-0000-4000-8000-000000000002',
      '00000000-0000-4000-8000-000000000003'
    )
  ),
  3::bigint,
  'auth trigger creates profiles'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000001',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Family Kameti',
      2000::bigint,
      12::smallint,
      '10000000-0000-4000-8000-000000000001'::uuid
    )
  $$,
  'first authenticated bootstrap user creates the V1 group'
);

create temporary table test_ids as
select
  group_id,
  membership_id as admin_membership_id
from public.get_my_memberships();

select is(
  (select count(*) from public.get_my_memberships()),
  1::bigint,
  'Admin reads own active membership'
);

select is(
  (
    select (public.rpc_create_group(
      'Family Kameti',
      2000::bigint,
      12::smallint,
      '10000000-0000-4000-8000-000000000001'::uuid
    ) ->> 'replayed')::boolean
  ),
  true,
  'group bootstrap is idempotent for the same request'
);

select throws_ok(
  $$
    select public.rpc_create_group(
      'Changed Kameti',
      2000::bigint,
      12::smallint,
      '10000000-0000-4000-8000-000000000001'::uuid
    )
  $$,
  'P0001',
  'IDEMPOTENCY_KEY_REUSED',
  'changed bootstrap payload cannot reuse an idempotency key'
);

reset role;

insert into public.group_memberships (
  group_id,
  user_id,
  role,
  invited_by,
  created_by,
  updated_by
)
select
  group_id,
  '00000000-0000-4000-8000-000000000002',
  'operator',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000001'
from test_ids;

insert into public.kameti_groups (
  id,
  name,
  full_share_daily_pkr,
  cycle_count,
  created_by,
  updated_by
)
values (
  '20000000-0000-4000-8000-000000000001',
  'Other Group',
  1000,
  6,
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000003'
);

insert into public.group_memberships (
  group_id,
  user_id,
  role,
  created_by,
  updated_by
)
values (
  '20000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000003',
  'admin',
  '00000000-0000-4000-8000-000000000003',
  '00000000-0000-4000-8000-000000000003'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000001',
  true
);

select is(
  (select count(*) from public.kameti_groups),
  1::bigint,
  'Admin cannot read a group without membership'
);
select is(
  (select count(*) from public.group_memberships),
  2::bigint,
  'Admin reads every membership in own group only'
);
select is(
  (select count(*) from public.configuration_audit_events),
  1::bigint,
  'group member reads own group audit history'
);
select ok(
  app_private.has_group_role(
    (select group_id from test_ids),
    array['admin']::public.app_role[]
  ),
  'Admin role helper authorizes Admin'
);
select lives_ok(
  $$
    select public.rpc_update_profile_display_name('Updated Admin')
  $$,
  'profile display name changes only through the RPC'
);
select is(
  (select display_name from public.profiles where id = auth.uid()),
  'Updated Admin',
  'profile RPC persists the current user display name'
);

select throws_ok(
  format(
    $statement$
      select public.rpc_update_membership(
        %L::uuid,
        %L::uuid,
        'operator'::public.app_role,
        false,
        1,
        '10000000-0000-4000-8000-000000000002'::uuid
      )
    $statement$,
    (select group_id from test_ids),
    (select admin_membership_id from test_ids)
  ),
  'P0001',
  'INVALID_STATE',
  'the last active Admin cannot be demoted or deactivated'
);

select throws_ok(
  $$
    update public.kameti_groups
    set name = 'Client bypass'
    where id = (select group_id from test_ids)
  $$,
  '42501',
  'permission denied for table kameti_groups',
  'authenticated clients cannot update group tables directly'
);

select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000002',
  true
);

select is(
  (select count(*) from public.group_memberships),
  1::bigint,
  'Operator reads only own membership'
);
select ok(
  not app_private.has_group_role(
    (select group_id from test_ids),
    array['admin']::public.app_role[]
  ),
  'Operator does not satisfy Admin role helper'
);
select throws_ok(
  format(
    $statement$
      select public.rpc_update_membership(
        %L::uuid,
        %L::uuid,
        'admin'::public.app_role,
        true,
        1,
        '10000000-0000-4000-8000-000000000003'::uuid
      )
    $statement$,
    (select group_id from test_ids),
    (select admin_membership_id from test_ids)
  ),
  'P0001',
  'FORBIDDEN',
  'Operator cannot manage memberships'
);

select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000003',
  true
);

select is(
  (
    select count(*)
    from public.kameti_groups
    where id = (select group_id from test_ids)
  ),
  0::bigint,
  'outsider cannot read the primary group'
);
select is(
  (
    select count(*)
    from public.configuration_audit_events
    where group_id = (select group_id from test_ids)
  ),
  0::bigint,
  'outsider cannot read primary group audit history'
);

reset role;

select is(
  (
    select relrowsecurity
    from pg_class
    where oid = 'public.kameti_groups'::regclass
  ),
  true,
  'RLS is enabled on groups'
);
select is(
  (
    select relforcerowsecurity
    from pg_class
    where oid = 'public.group_memberships'::regclass
  ),
  true,
  'RLS is forced on memberships'
);
select is(
  app_private.karachi_today(),
  (clock_timestamp() at time zone 'Asia/Karachi')::date,
  'Karachi business date helper uses the configured timezone'
);

select * from finish();
rollback;
