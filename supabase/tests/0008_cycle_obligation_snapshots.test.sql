begin;

create extension if not exists pgtap with schema extensions;
select plan(20);

select has_table(
  'public',
  'cycle_obligation_snapshots',
  'cycle_obligation_snapshots table exists'
);
select has_view(
  'public',
  'cycle_obligation_progress',
  'cycle_obligation_progress view exists'
);
select has_function(
  'public',
  'get_cycle_collection',
  array['uuid', 'uuid'],
  'get_cycle_collection exists'
);
select has_function(
  'public',
  'get_participant_progress',
  array['uuid', 'uuid', 'date'],
  'get_participant_progress exists'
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
values (
  '00000000-0000-4000-8000-000000000501',
  'authenticated',
  'authenticated',
  'snapshot-admin@example.test',
  '{"provider":"email","providers":["email"]}',
  '{"display_name":"Snapshot Admin"}',
  clock_timestamp(),
  clock_timestamp(),
  false,
  false
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000501',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Snapshot Group',
      1000::bigint,
      4::smallint,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa51'::uuid
    )
  $$,
  'bootstrap group for snapshot tests'
);

create temporary table snapshot_ids as
select group_id
from public.get_my_memberships()
limit 1;

reset role;

create temporary table snapshot_dates as
select
  app_private.karachi_today() as today,
  (app_private.karachi_today() - 27) as short_start,
  app_private.karachi_today() as short_end,
  (app_private.karachi_today() + 1) as month_start,
  (app_private.karachi_today() + 30) as month_end;

grant select on snapshot_ids to authenticated;
grant select on snapshot_ids to public;
grant select on snapshot_dates to authenticated;
grant select on snapshot_dates to public;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000501',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from snapshot_ids),
      1::smallint,
      (select short_start from snapshot_dates),
      (select short_end from snapshot_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb51'::uuid
    )
  $$,
  'create 28-day cycle 1'
);

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from snapshot_ids),
      2::smallint,
      (select month_start from snapshot_dates),
      (select month_end from snapshot_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb52'::uuid
    )
  $$,
  'create 30-day cycle 2'
);

create temporary table snapshot_participants as
select
  (public.rpc_create_participant(
    (select group_id from snapshot_ids),
    'Owner One',
    '+923001113355',
    'SP-01',
    1::smallint,
    '[{"positionCode":"SN-A","dailyRatePkr":"60"}]'::jsonb,
    'cccccccc-cccc-4ccc-8ccc-cccccccccc51'::uuid
  ) ->> 'participantId')::uuid as participant_a_id,
  (public.rpc_create_participant(
    (select group_id from snapshot_ids),
    'Owner Two',
    '+923001113366',
    'SP-02',
    1::smallint,
    '[{"positionCode":"SN-B","dailyRatePkr":"40"}]'::jsonb,
    'cccccccc-cccc-4ccc-8ccc-cccccccccc52'::uuid
  ) ->> 'participantId')::uuid as participant_b_id;

grant select on snapshot_participants to authenticated;
grant select on snapshot_participants to public;

select is(
  (
    select count(*)::integer
    from public.cycle_obligation_snapshots snapshot
    where snapshot.group_id = (select group_id from snapshot_ids)
      and snapshot.state = 'planned'
  ),
  4,
  'planned snapshots exist for both positions across created cycles'
);

select is(
  (
    select snapshot.obligation_pkr::bigint
    from public.cycle_obligation_snapshots snapshot
    join public.share_positions position_row
      on position_row.id = snapshot.position_id
    where position_row.position_code = 'SN-A'
    limit 1
  ),
  1800::bigint,
  'obligation equals daily rate times 30'
);

create temporary table snapshot_cycle1 as
select id as cycle1_id
from public.cycles
where group_id = (select group_id from snapshot_ids)
  and cycle_no = 1;

grant select on snapshot_cycle1 to authenticated;
grant select on snapshot_cycle1 to public;

select lives_ok(
  $$
    select public.rpc_activate_cycle(
      (select group_id from snapshot_ids),
      (select cycle1_id from snapshot_cycle1),
      'dddddddd-dddd-4ddd-8ddd-dddddddddd51'::uuid
    )
  $$,
  'cycle activation freezes planned snapshots'
);

select is(
  (
    select count(*)::integer
    from public.cycle_obligation_snapshots snapshot
    where snapshot.cycle_id = (select cycle1_id from snapshot_cycle1)
      and snapshot.state = 'frozen'
  ),
  2,
  'cycle 1 snapshots are frozen after activation'
);

reset role;

select throws_ok(
  $$
    delete from public.cycle_obligation_snapshots snapshot
    using public.kameti_groups group_row
    where snapshot.group_id = group_row.id
      and group_row.name = 'Snapshot Group'
      and snapshot.state = 'frozen'
  $$,
  'P0001',
  'IMMUTABLE_FINANCIAL_RECORD',
  'frozen snapshots cannot be deleted directly'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000501',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

create temporary table snapshot_position_a as
select id as position_id
from public.share_positions
where group_id = (select group_id from snapshot_ids)
  and position_code = 'SN-A';

grant select on snapshot_position_a to authenticated;
grant select on snapshot_position_a to public;

select lives_ok(
  $$
    select public.rpc_schedule_position_rate(
      (select group_id from snapshot_ids),
      (select position_id from snapshot_position_a),
      70::bigint,
      2::smallint,
      'Increase SN-A from cycle 2',
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee51'::uuid
    )
  $$,
  'future rate change refreshes planned snapshots'
);

select is(
  (
    select snapshot.obligation_pkr::bigint
    from public.cycle_obligation_snapshots snapshot
    join public.cycles cycle_row on cycle_row.id = snapshot.cycle_id
    join public.share_positions position_row on position_row.id = snapshot.position_id
    where cycle_row.cycle_no = 2
      and position_row.position_code = 'SN-A'
  ),
  2100::bigint,
  'planned cycle 2 obligation reflects new daily rate'
);

select is(
  (
    select snapshot.obligation_pkr::bigint
    from public.cycle_obligation_snapshots snapshot
    join public.share_positions position_row
      on position_row.id = snapshot.position_id
    where snapshot.cycle_id = (select cycle1_id from snapshot_cycle1)
      and position_row.position_code = 'SN-A'
  ),
  1800::bigint,
  'frozen cycle 1 obligation remains unchanged after rate change'
);

select lives_ok(
  $$
    select public.rpc_add_share_position(
      (select group_id from snapshot_ids),
      (select participant_b_id from snapshot_participants),
      'SN-LATE',
      50::bigint,
      2::smallint,
      'Late join effective cycle 2',
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee52'::uuid
    )
  $$,
  'late join creates snapshots only from effective cycle'
);

select is(
  (
    select count(*)::integer
    from public.cycle_obligation_snapshots snapshot
    join public.share_positions position_row on position_row.id = snapshot.position_id
    join public.cycles cycle_row on cycle_row.id = snapshot.cycle_id
    where position_row.position_code = 'SN-LATE'
      and cycle_row.cycle_no = 1
  ),
  0,
  'late join has no historical cycle 1 obligation snapshot'
);

reset role;

select is(
  app_private.expected_obligation_by_date(
    3000,
    (select short_start from snapshot_dates),
    (select short_end from snapshot_dates),
    (select short_end from snapshot_dates)
  ),
  3000::bigint,
  'expected-by-date reaches full obligation on 28-day cycle end'
);

select is(
  app_private.expected_obligation_by_date(
    3000,
    (select month_start from snapshot_dates),
    (select month_end from snapshot_dates),
    (select month_start from snapshot_dates)
  ),
  100::bigint,
  'expected-by-date is positive on day one of a 30-day cycle'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000501',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  public.get_cycle_collection(
    (select group_id from snapshot_ids),
    (select cycle1_id from snapshot_cycle1)
  ) ->> 'expectedTotalPkr',
  '3000',
  'get_cycle_collection totals expected obligations for cycle 1'
);

select * from finish();
rollback;
