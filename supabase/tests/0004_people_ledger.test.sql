begin;

create extension if not exists pgtap with schema extensions;
select plan(22);

select has_table('public', 'people', 'people table exists');
select has_table('public', 'participants', 'participants table exists');
select has_table(
  'public',
  'idempotency_records',
  'idempotency_records table exists'
);
select has_table('public', 'ledger_entries', 'ledger_entries table exists');
select has_table(
  'public',
  'ledger_reversals',
  'ledger_reversals table exists'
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
    '00000000-0000-4000-8000-000000000101',
    'authenticated',
    'authenticated',
    'ledger-admin@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Ledger Admin"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000102',
    'authenticated',
    'authenticated',
    'ledger-operator@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Ledger Operator"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000103',
    'authenticated',
    'authenticated',
    'ledger-outsider@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Ledger Outsider"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  );

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000101',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Ledger Kernel Group',
      1000::bigint,
      12::smallint,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'::uuid
    )
  $$,
  'admin can bootstrap a group'
);

create temporary table ledger_test_ids as
select group_id
from public.get_my_memberships()
limit 1;

select lives_ok(
  $$
    select public.rpc_create_participant(
      (select group_id from ledger_test_ids),
      'Fatima Ali',
      '+923001112233',
      'P-01',
      1::smallint,
      '[]'::jsonb,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'::uuid
    )
  $$,
  'admin can create a participant without positions'
);

select throws_ok(
  $$
    select public.rpc_create_participant(
      (select group_id from ledger_test_ids),
      'Has Positions Later',
      null,
      'P-02',
      1::smallint,
      '[{"positionCode":"A1","dailyRatePkr":"12001"}]'::jsonb,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2'::uuid
    )
  $$,
  'P0001',
  'CAPACITY_EXCEEDED',
  'initial positions must fit remaining unawarded capacity'
);

reset role;

insert into public.group_memberships (
  id,
  group_id,
  user_id,
  role,
  is_active,
  created_by,
  updated_by
)
values (
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  (select group_id from ledger_test_ids),
  '00000000-0000-4000-8000-000000000102',
  'operator',
  true,
  '00000000-0000-4000-8000-000000000101',
  '00000000-0000-4000-8000-000000000101'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000102',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.rpc_create_participant(
      (select group_id from ledger_test_ids),
      'Operator Create',
      null,
      'P-99',
      1::smallint,
      '[]'::jsonb,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3'::uuid
    )
  $$,
  'P0001',
  'FORBIDDEN',
  'operator cannot create participants'
);

reset role;

create temporary table ledger_test_dates as
select
  app_private.karachi_today() as today,
  (app_private.karachi_today() - 1) as yesterday;

grant select on ledger_test_ids to authenticated;
grant select on ledger_test_dates to authenticated;

do $$
declare
  v_group_id uuid;
  v_admin uuid := '00000000-0000-4000-8000-000000000101';
  v_in public.ledger_entries%rowtype;
  v_out public.ledger_entries%rowtype;
  v_today date;
begin
  select group_id into strict v_group_id from ledger_test_ids;
  select today into strict v_today from ledger_test_dates;

  v_in := app_private.post_ledger_entry(
    v_group_id,
    v_admin,
    'other_income',
    'in',
    5000,
    v_today,
    'Seed income',
    'dddddddd-dddd-4ddd-8ddd-ddddddddddd1'::uuid,
    null,
    null,
    null,
    null,
    '11111111-1111-4111-8111-111111111111'::uuid,
    null,
    null
  );

  v_out := app_private.post_ledger_entry(
    v_group_id,
    v_admin,
    'other_expense',
    'out',
    1500,
    v_today,
    'Seed expense',
    'dddddddd-dddd-4ddd-8ddd-ddddddddddd2'::uuid,
    null,
    null,
    null,
    null,
    '22222222-2222-4222-8222-222222222222'::uuid,
    null,
    null
  );

  perform app_private.post_ledger_entry(
    v_group_id,
    v_admin,
    'other_income',
    'in',
    200,
    (v_today - 1),
    'Yesterday income',
    'dddddddd-dddd-4ddd-8ddd-ddddddddddd3'::uuid,
    null,
    null,
    null,
    null,
    '33333333-3333-4333-8333-333333333333'::uuid,
    null,
    null
  );

  if v_in.id is null or v_out.id is null then
    raise exception 'ledger fixture insert failed';
  end if;
end;
$$;

select throws_ok(
  $$
    update public.ledger_entries
    set description = 'tampered'
    where description = 'Seed income'
  $$,
  'P0001',
  'IMMUTABLE_FINANCIAL_RECORD',
  'ledger entries reject updates'
);

select throws_ok(
  $$
    delete from public.ledger_entries
    where description = 'Seed income'
  $$,
  'P0001',
  'IMMUTABLE_FINANCIAL_RECORD',
  'ledger entries reject deletes'
);

select throws_ok(
  $$
    select app_private.post_ledger_entry(
      (select group_id from ledger_test_ids),
      '00000000-0000-4000-8000-000000000101'::uuid,
      'other_income',
      'in',
      100,
      (select today from ledger_test_dates),
      'Duplicate key',
      'dddddddd-dddd-4ddd-8ddd-ddddddddddd1'::uuid,
      null,
      null,
      null,
      null,
      '44444444-4444-4444-8444-444444444444'::uuid,
      null,
      null
    )
  $$,
  '23505',
  NULL,
  'duplicate group/kind/idempotency key is rejected'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000101',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select results_eq(
  $$
    select cash_pkr
    from public.get_current_cash((select group_id from ledger_test_ids))
  $$,
  $$
    values (3700::bigint)
  $$,
  'current cash equals non-reversed ledger net'
);

select results_eq(
  $$
    select cash_pkr
    from public.get_cash_as_of(
      (select group_id from ledger_test_ids),
      (select yesterday from ledger_test_dates)
    )
  $$,
  $$
    values (200::bigint)
  $$,
  'as-of cash ignores later dates'
);

select results_eq(
  $$
    select count(*)::integer
    from public.get_today_activity((select group_id from ledger_test_ids))
  $$,
  $$
    values (2)
  $$,
  'today activity returns only Karachi today rows'
);

select lives_ok(
  $$
    select public.get_ledger(
      (select group_id from ledger_test_ids),
      (select today from ledger_test_dates) - 7,
      (select today from ledger_test_dates),
      null,
      null,
      null,
      50
    )
  $$,
  'admin can page ledger history'
);

select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000103',
  true
);

select throws_ok(
  $$
    select public.get_current_cash((select group_id from ledger_test_ids))
  $$,
  'P0001',
  'FORBIDDEN',
  'outsider cannot read group cash'
);

select is_empty(
  $$
    select id
    from public.people
    where group_id = (select group_id from ledger_test_ids)
  $$,
  'outsider cannot select people rows via RLS'
);

select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000101',
  true
);

select is(
  (
    select (public.rpc_create_participant(
      (select group_id from ledger_test_ids),
      'Fatima Ali',
      '+923001112233',
      'P-01',
      1::smallint,
      '[]'::jsonb,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1'::uuid
    ) ->> 'replayed')::boolean
  ),
  true,
  'create participant replays the same idempotency key'
);

select lives_ok(
  $$
    select public.rpc_update_person(
      (select group_id from ledger_test_ids),
      (
        select id
        from public.people
        where display_name = 'Fatima Ali'
        limit 1
      ),
      'Fatima A.',
      '+923001112233',
      'Updated notes',
      1,
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1'::uuid
    )
  $$,
  'admin can update person identity'
);

reset role;

select lives_ok(
  $$
    select app_private.post_ledger_entry(
      (select group_id from ledger_test_ids),
      '00000000-0000-4000-8000-000000000101'::uuid,
      'other_income',
      'in',
      1000,
      (select today from ledger_test_dates),
      'bigint boundary income',
      'dddddddd-dddd-4ddd-8ddd-ddddddddddd9'::uuid,
      null,
      null,
      null,
      null,
      '55555555-5555-4555-8555-555555555555'::uuid,
      null,
      null
    )
  $$,
  'private poster accepts large whole-PKR amounts'
);

select ok(
  (
    select amount_pkr = 1000
    from public.ledger_entries
    where description = 'bigint boundary income'
  ),
  'ledger stores whole-PKR amounts exactly'
);

select finish();
rollback;
