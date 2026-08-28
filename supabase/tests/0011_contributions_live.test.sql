begin;

create extension if not exists pgtap with schema extensions;
select plan(19);

select has_function(
  'public',
  'rpc_record_contribution',
  array['uuid', 'uuid', 'bigint', 'date', 'text', 'text', 'uuid'],
  'rpc_record_contribution exists'
);

select has_function(
  'public',
  'rpc_preview_contribution_allocation',
  array['uuid', 'uuid', 'bigint'],
  'rpc_preview_contribution_allocation exists'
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
    '00000000-0000-4000-8000-000000000701',
    'authenticated',
    'authenticated',
    'contrib-admin@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Contrib Admin"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000702',
    'authenticated',
    'authenticated',
    'contrib-operator@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Contrib Operator"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  );

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000701',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Contribution Group',
      1000::bigint,
      4::smallint,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa71'::uuid
    )
  $$,
  'bootstrap group for live contribution tests'
);

create temporary table contrib_ids as
select group_id
from public.get_my_memberships()
limit 1;

reset role;

create temporary table contrib_dates as
select
  app_private.karachi_today() as today,
  (app_private.karachi_today() + 1) as tomorrow,
  (app_private.karachi_today() - 29) as cycle1_start,
  app_private.karachi_today() as cycle1_end,
  (app_private.karachi_today() + 1) as cycle2_start,
  (app_private.karachi_today() + 30) as cycle2_end;

grant select on contrib_dates to authenticated;
grant select on contrib_dates to public;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000701',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

create temporary table contrib_ids_auth as
select group_id from contrib_ids;

drop table contrib_ids;

alter table contrib_ids_auth rename to contrib_ids;

grant select on contrib_ids to authenticated;
grant select on contrib_ids to public;

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from contrib_ids),
      1::smallint,
      (select cycle1_start from contrib_dates),
      (select cycle1_end from contrib_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb71'::uuid
    )
  $$,
  'create cycle 1 for contribution fixture'
);

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from contrib_ids),
      2::smallint,
      (select cycle2_start from contrib_dates),
      (select cycle2_end from contrib_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb72'::uuid
    )
  $$,
  'create cycle 2 for contribution fixture'
);

create temporary table contrib_participants as
select
  (public.rpc_create_participant(
    (select group_id from contrib_ids),
    'Contrib Owner',
    '+923001117701',
    'CT-01',
    1::smallint,
    '[
      {"positionCode":"CT-A","dailyRatePkr":"600"},
      {"positionCode":"CT-B","dailyRatePkr":"400"}
    ]'::jsonb,
    'cccccccc-cccc-4ccc-8ccc-cccccccccc71'::uuid
  ) ->> 'participantId')::uuid as participant_id;

grant select on contrib_participants to authenticated;
grant select on contrib_participants to public;

create temporary table contrib_cycle1 as
select id as cycle1_id
from public.cycles
where group_id = (select group_id from contrib_ids)
  and cycle_no = 1;

create temporary table contrib_positions as
select
  (
    select id
    from public.share_positions
    where group_id = (select group_id from contrib_ids)
      and position_code = 'CT-A'
    limit 1
  ) as position_a_id,
  (
    select id
    from public.share_positions
    where group_id = (select group_id from contrib_ids)
      and position_code = 'CT-B'
    limit 1
  ) as position_b_id;

grant select on contrib_cycle1 to authenticated;
grant select on contrib_cycle1 to public;
grant select on contrib_positions to authenticated;
grant select on contrib_positions to public;

select lives_ok(
  $$
    select public.rpc_activate_cycle(
      (select group_id from contrib_ids),
      (select cycle1_id from contrib_cycle1),
      'dddddddd-dddd-4ddd-8ddd-dddddddddd71'::uuid
    )
  $$,
  'activate cycle 1 before zero-history cutover'
);

create temporary table contrib_batch as
with draft as (
  select public.rpc_create_cutover_draft(
    (select group_id from contrib_ids),
    (select today from contrib_dates),
    0::bigint,
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee71'::uuid
  ) as response
)
select
  (response ->> 'batchId')::uuid as batch_id,
  (response ->> 'version')::integer as batch_version
from draft;

grant select on contrib_batch to authenticated;
grant select on contrib_batch to public;

select is(
  (
    select (public.rpc_validate_cutover(
      (select group_id from contrib_ids),
      (select batch_id from contrib_batch),
      (select batch_version from contrib_batch),
      '11111111-1111-4111-8111-111111111170'::uuid
    ) ->> 'valid')::boolean
  ),
  true,
  'zero-history cutover with declared cash 0 validates'
);

update contrib_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from contrib_batch)
);

select lives_ok(
  $$
    select public.rpc_activate_cutover(
      (select group_id from contrib_ids),
      (select batch_id from contrib_batch),
      (
        select input_hash
        from public.cutover_batches
        where id = (select batch_id from contrib_batch)
      ),
      (select batch_version from contrib_batch),
      '22222222-2222-4222-8222-222222222271'::uuid
    )
  $$,
  'zero-history cutover activates group'
);

select is(
  (
    select status::text
    from public.kameti_groups
    where id = (select group_id from contrib_ids)
  ),
  'active',
  'group is active after zero-history cutover'
);

-- Proportional multi-position partial payment on cycle 1.
create temporary table contrib_proportional as
select public.rpc_record_contribution(
  (select group_id from contrib_ids),
  (select participant_id from contrib_participants),
  10000::bigint,
  (select today from contrib_dates),
  'PROP-10000',
  null,
  '33333333-3333-4333-8333-333333333371'::uuid
) as response;

grant select on contrib_proportional to authenticated;
grant select on contrib_proportional to public;

select is(
  (
    select amount_pkr::bigint
    from public.contribution_allocations allocation
    where allocation.contribution_id = (
      select (response ->> 'contributionId')::uuid from contrib_proportional
    )
      and allocation.position_id = (select position_a_id from contrib_positions)
  ),
  6000::bigint,
  'proportional multi-position allocates 6000 to CT-A'
);

select is(
  (
    select amount_pkr::bigint
    from public.contribution_allocations allocation
    where allocation.contribution_id = (
      select (response ->> 'contributionId')::uuid from contrib_proportional
    )
      and allocation.position_id = (select position_b_id from contrib_positions)
  ),
  4000::bigint,
  'proportional multi-position allocates 4000 to CT-B'
);

select is(
  (
    select coalesce(sum(amount_pkr), 0)::bigint
    from public.contribution_allocations allocation
    where allocation.contribution_id = (
      select (response ->> 'contributionId')::uuid from contrib_proportional
    )
  ),
  10000::bigint,
  'allocations sum equals contribution amount'
);

select is(
  (
    select cash_pkr::text
    from public.get_current_cash((select group_id from contrib_ids))
  ),
  '10000',
  'ledger cash increases by contribution amount'
);

-- Exact remaining cycle-1 obligation: 20000 after the 10000 partial.
create temporary table contrib_exact as
select public.rpc_record_contribution(
  (select group_id from contrib_ids),
  (select participant_id from contrib_participants),
  20000::bigint,
  (select today from contrib_dates),
  'EXACT-20000',
  null,
  '33333333-3333-4333-8333-333333333372'::uuid
) as response;

grant select on contrib_exact to authenticated;
grant select on contrib_exact to public;

select is(
  (
    select coalesce(sum(allocation.amount_pkr), 0)::bigint
    from public.contribution_allocations allocation
    where allocation.group_id = (select group_id from contrib_ids)
      and allocation.cycle_id = (select cycle1_id from contrib_cycle1)
  ),
  30000::bigint,
  'exact payment allocates fully for cycle 1'
);

-- Partial against cycle 2 planned obligations.
select is(
  (
    select public.rpc_record_contribution(
      (select group_id from contrib_ids),
      (select participant_id from contrib_participants),
      5000::bigint,
      (select today from contrib_dates),
      'PARTIAL-5000',
      null,
      '33333333-3333-4333-8333-333333333373'::uuid
    ) ->> 'amountPkr'
  ),
  '5000',
  'partial payment against remaining obligations succeeds'
);

select throws_ok(
  $$
    select public.rpc_record_contribution(
      (select group_id from contrib_ids),
      (select participant_id from contrib_participants),
      25001::bigint,
      (select today from contrib_dates),
      'OVERPAY',
      null,
      '33333333-3333-4333-8333-333333333374'::uuid
    )
  $$,
  'P0001',
  'CONTRIBUTION_EXCEEDS_EXPECTED',
  'overpayment raises CONTRIBUTION_EXCEEDS_EXPECTED'
);

create temporary table contrib_idempotent as
select public.rpc_record_contribution(
  (select group_id from contrib_ids),
  (select participant_id from contrib_participants),
  1000::bigint,
  (select today from contrib_dates),
  'IDEM-1000',
  null,
  '33333333-3333-4333-8333-333333333375'::uuid
) as response;

grant select on contrib_idempotent to authenticated;
grant select on contrib_idempotent to public;

select is(
  (
    select public.rpc_record_contribution(
      (select group_id from contrib_ids),
      (select participant_id from contrib_participants),
      1000::bigint,
      (select today from contrib_dates),
      'IDEM-1000',
      null,
      '33333333-3333-4333-8333-333333333375'::uuid
    ) ->> 'replayed'
  )::boolean,
  true,
  'duplicate idempotency key returns replayed true'
);

select throws_ok(
  $$
    select public.rpc_record_contribution(
      (select group_id from contrib_ids),
      (select participant_id from contrib_participants),
      1000::bigint,
      (select tomorrow from contrib_dates),
      'FUTURE',
      null,
      '33333333-3333-4333-8333-333333333376'::uuid
    )
  $$,
  'P0001',
  'FUTURE_DATE',
  'future transaction date is rejected'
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
  '11111111-1111-4111-8111-111111111171',
  (select group_id from contrib_ids),
  '00000000-0000-4000-8000-000000000702',
  'operator',
  true,
  '00000000-0000-4000-8000-000000000701',
  '00000000-0000-4000-8000-000000000701'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000702',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_record_contribution(
      (select group_id from contrib_ids),
      (select participant_id from contrib_participants),
      1000::bigint,
      (select today from contrib_dates),
      'OPERATOR-1000',
      null,
      '33333333-3333-4333-8333-333333333377'::uuid
    )
  $$,
  'operator can post a contribution'
);

select * from finish();
rollback;
