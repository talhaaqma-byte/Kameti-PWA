begin;

create extension if not exists pgtap with schema extensions;
select plan(19);

select has_table('public', 'cycles', 'cycles table exists');
select has_table('public', 'share_positions', 'share_positions table exists');
select has_table(
  'public',
  'position_rate_periods',
  'position_rate_periods table exists'
);
select has_table(
  'public',
  'share_ownership_periods',
  'share_ownership_periods table exists'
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
    '00000000-0000-4000-8000-000000000401',
    'authenticated',
    'authenticated',
    'cycles-admin@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Cycles Admin"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000402',
    'authenticated',
    'authenticated',
    'cycles-operator@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Cycles Operator"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  );

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000401',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Cycles Positions Group',
      1000::bigint,
      4::smallint,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa41'::uuid
    )
  $$,
  'bootstrap group for cycle and share tests'
);

create temporary table cycle_test_ids as
select group_id
from public.get_my_memberships()
limit 1;

reset role;

create temporary table cycle_test_dates as
select
  app_private.karachi_today() as today,
  (app_private.karachi_today() - 30) as cycle1_start,
  (app_private.karachi_today() - 1) as cycle1_end,
  app_private.karachi_today() as cycle2_start,
  (app_private.karachi_today() + 29) as cycle2_end;

grant select on cycle_test_ids to authenticated;
grant select on cycle_test_dates to authenticated;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000401',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from cycle_test_ids),
      1::smallint,
      (select cycle1_start from cycle_test_dates),
      (select cycle1_end from cycle_test_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb41'::uuid
    )
  $$,
  'admin can create the first cycle'
);

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from cycle_test_ids),
      2::smallint,
      (select cycle2_start from cycle_test_dates),
      (select cycle2_end from cycle_test_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb42'::uuid
    )
  $$,
  'admin can create adjacent non-overlapping cycle'
);

select throws_ok(
  $$
    select public.rpc_update_draft_cycle(
      (select group_id from cycle_test_ids),
      (
        select id
        from public.cycles
        where group_id = (select group_id from cycle_test_ids)
          and cycle_no = 2
      ),
      (select cycle1_start from cycle_test_dates),
      (select cycle1_end from cycle_test_dates),
      1,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb43'::uuid
    )
  $$,
  'P0001',
  'CYCLE_SEQUENCE_INVALID',
  'retroactive overlapping draft dates are rejected'
);

reset role;

select throws_ok(
  $$
    insert into public.cycles (
      group_id,
      cycle_no,
      start_date,
      end_date,
      status,
      created_by,
      updated_by
    )
    values (
      (select group_id from cycle_test_ids),
      99::smallint,
      (select cycle1_end - 10 from cycle_test_dates),
      (select cycle1_end + 5 from cycle_test_dates),
      'planned',
      '00000000-0000-4000-8000-000000000401',
      '00000000-0000-4000-8000-000000000401'
    )
  $$,
  '23P01',
  null,
  'database exclusion constraint rejects overlapping cycle dates'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000401',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from cycle_test_ids),
      4::smallint,
      (select cycle2_start from cycle_test_dates) + 30,
      (select cycle2_end from cycle_test_dates) + 30,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb44'::uuid
    )
  $$,
  'P0001',
  'CYCLE_SEQUENCE_INVALID',
  'non-sequential cycle numbers are rejected'
);

create temporary table cycle_participants as
select
  (public.rpc_create_participant(
    (select group_id from cycle_test_ids),
    'Ayesha Khan',
    '+923001112244',
    'CP-01',
    1::smallint,
    '[{"positionCode":"S-A","dailyRatePkr":"60"}]'::jsonb,
    'cccccccc-cccc-4ccc-8ccc-cccccccccc41'::uuid
  ) ->> 'participantId')::uuid as participant_a_id,
  (public.rpc_create_participant(
    (select group_id from cycle_test_ids),
    'Maryam Ali',
    '+923001112255',
    'CP-02',
    1::smallint,
    '[{"positionCode":"S-B","dailyRatePkr":"40"}]'::jsonb,
    'cccccccc-cccc-4ccc-8ccc-cccccccccc42'::uuid
  ) ->> 'participantId')::uuid as participant_b_id;

grant select on cycle_participants to authenticated;

select lives_ok(
  $$
    select public.rpc_add_share_position(
      (select group_id from cycle_test_ids),
      (select participant_a_id from cycle_participants),
      'S-C',
      1::bigint,
      1::smallint,
      'Extra partial share within capacity',
      'dddddddd-dddd-4ddd-8ddd-dddddddddd41'::uuid
    )
  $$,
  'admin can add a position within remaining capacity'
);

select throws_ok(
  $$
    select public.rpc_add_share_position(
      (select group_id from cycle_test_ids),
      (select participant_b_id from cycle_participants),
      'S-D',
      901::bigint,
      1::smallint,
      'Exceeds remaining unawarded capacity',
      'dddddddd-dddd-4ddd-8ddd-dddddddddd42'::uuid
    )
  $$,
  'P0001',
  'CAPACITY_EXCEEDED',
  'capacity is enforced to the rupee per day'
);

create temporary table cycle_one as
select id as cycle1_id
from public.cycles
where group_id = (select group_id from cycle_test_ids)
  and cycle_no = 1;

grant select on cycle_one to authenticated;

select lives_ok(
  $$
    select public.rpc_activate_cycle(
      (select group_id from cycle_test_ids),
      (select cycle1_id from cycle_one),
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee41'::uuid
    )
  $$,
  'admin can activate the first cycle'
);

select lives_ok(
  $$
    select public.rpc_close_cycle(
      (select group_id from cycle_test_ids),
      (select cycle1_id from cycle_one),
      (select cycle1_end from cycle_test_dates),
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee42'::uuid
    )
  $$,
  'admin can close an active cycle while arrears may remain'
);

select lives_ok(
  $$
    select public.rpc_add_share_position(
      (select group_id from cycle_test_ids),
      (select participant_b_id from cycle_participants),
      'S-LATE',
      10::bigint,
      2::smallint,
      'Late join effective cycle 2',
      'dddddddd-dddd-4ddd-8ddd-dddddddddd43'::uuid
    )
  $$,
  'late join position begins in a future cycle after activation'
);

create temporary table position_s_a as
select id as position_id
from public.share_positions
where group_id = (select group_id from cycle_test_ids)
  and position_code = 'S-A';

grant select on position_s_a to authenticated;

select lives_ok(
  $$
    select public.rpc_schedule_position_rate(
      (select group_id from cycle_test_ids),
      (select position_id from position_s_a),
      70::bigint,
      2::smallint,
      'Increase rate from cycle 2',
      'ffffffff-ffff-4fff-8fff-ffffffff0041'::uuid
    )
  $$,
  'admin can schedule a future rate change on an unawarded position'
);

select lives_ok(
  $$
    select public.rpc_transfer_share_position(
      (select group_id from cycle_test_ids),
      (select position_id from position_s_a),
      (select participant_b_id from cycle_participants),
      2::smallint,
      'Transfer S-A to Maryam from cycle 2',
      'ffffffff-ffff-4fff-8fff-ffffffff0042'::uuid
    )
  $$,
  'admin can transfer unawarded position ownership from a future cycle'
);

create temporary table position_s_b as
select id as position_id
from public.share_positions
where group_id = (select group_id from cycle_test_ids)
  and position_code = 'S-B';

grant select on position_s_b to authenticated;

reset role;

update public.share_positions
set status = 'awarded',
    awarded_cycle_id = (select cycle1_id from cycle_one)
where group_id = (select group_id from cycle_test_ids)
  and position_code = 'S-B';

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000401',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.rpc_transfer_share_position(
      (select group_id from cycle_test_ids),
      (select position_id from position_s_b),
      (select participant_a_id from cycle_participants),
      2::smallint,
      'Attempt transfer of awarded position',
      'ffffffff-ffff-4fff-8fff-ffffffff0043'::uuid
    )
  $$,
  'P0001',
  'POSITION_ALREADY_AWARDED',
  'awarded positions cannot transfer'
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
  '11111111-1111-4111-8111-111111111141',
  (select group_id from cycle_test_ids),
  '00000000-0000-4000-8000-000000000402',
  'operator',
  true,
  '00000000-0000-4000-8000-000000000401',
  '00000000-0000-4000-8000-000000000401'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000402',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from cycle_test_ids),
      3::smallint,
      (select cycle2_start from cycle_test_dates) + 30,
      (select cycle2_end from cycle_test_dates) + 30,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb45'::uuid
    )
  $$,
  'P0001',
  'FORBIDDEN',
  'operators cannot create cycles'
);

select * from finish();
rollback;
