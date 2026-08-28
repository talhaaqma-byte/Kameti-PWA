begin;

create extension if not exists pgtap with schema extensions;
select plan(26);

select has_function(
  'public',
  'rpc_confirm_award',
  array['uuid', 'uuid', 'uuid[]', 'date', 'text', 'uuid'],
  'rpc_confirm_award exists'
);

select has_function(
  'public',
  'rpc_record_payout',
  array['uuid', 'uuid', 'bigint', 'date', 'text', 'text', 'uuid'],
  'rpc_record_payout exists'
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
    '00000000-0000-4000-8000-000000000901',
    'authenticated',
    'authenticated',
    'award-admin@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Award Admin"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000902',
    'authenticated',
    'authenticated',
    'award-operator@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Award Operator"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  );

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000901',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Award Group',
      1000::bigint,
      2::smallint,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa91'::uuid
    )
  $$,
  'bootstrap group for live award tests'
);

create temporary table award_ids as
select group_id
from public.get_my_memberships()
limit 1;

reset role;

create temporary table award_dates as
select
  app_private.karachi_today() as today,
  (app_private.karachi_today() - 29) as cycle1_start,
  app_private.karachi_today() as cycle1_end,
  (app_private.karachi_today() + 1) as cycle2_start,
  (app_private.karachi_today() + 30) as cycle2_end;

grant select on award_dates to authenticated;
grant select on award_dates to public;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000901',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

create temporary table award_ids_auth as
select group_id from award_ids;

drop table award_ids;

alter table award_ids_auth rename to award_ids;

grant select on award_ids to authenticated;
grant select on award_ids to public;

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from award_ids),
      1::smallint,
      (select cycle1_start from award_dates),
      (select cycle1_end from award_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb91'::uuid
    )
  $$,
  'create cycle 1 for award fixture'
);

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from award_ids),
      2::smallint,
      (select cycle2_start from award_dates),
      (select cycle2_end from award_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb92'::uuid
    )
  $$,
  'create cycle 2 for award fixture'
);

-- One full-share position (daily 1000). Co-winners are late-joined after this awards
-- because capacity forbids 2000 unawarded daily rate through the final cycle.
create temporary table award_participants as
select
  (public.rpc_create_participant(
    (select group_id from award_ids),
    'Award Owner',
    '+923001119901',
    'AW-01',
    1::smallint,
    '[{"positionCode":"AW-FULL","dailyRatePkr":"1000"}]'::jsonb,
    'cccccccc-cccc-4ccc-8ccc-cccccccccc91'::uuid
  ) ->> 'participantId')::uuid as participant_id;

grant select on award_participants to authenticated;
grant select on award_participants to public;

create temporary table award_cycles as
select
  (
    select id
    from public.cycles
    where group_id = (select group_id from award_ids)
      and cycle_no = 1
  ) as cycle1_id,
  (
    select id
    from public.cycles
    where group_id = (select group_id from award_ids)
      and cycle_no = 2
  ) as cycle2_id;

grant select on award_cycles to authenticated;
grant select on award_cycles to public;

create temporary table award_positions as
select
  (
    select id
    from public.share_positions
    where group_id = (select group_id from award_ids)
      and position_code = 'AW-FULL'
    limit 1
  ) as full_id,
  null::uuid as a_id,
  null::uuid as b_id;

grant select on award_positions to authenticated;
grant select on award_positions to public;

select lives_ok(
  $$
    select public.rpc_activate_cycle(
      (select group_id from award_ids),
      (select cycle1_id from award_cycles),
      'dddddddd-dddd-4ddd-8ddd-dddddddddd91'::uuid
    )
  $$,
  'activate cycle 1 before zero-history cutover'
);

create temporary table award_batch as
with draft as (
  select public.rpc_create_cutover_draft(
    (select group_id from award_ids),
    (select today from award_dates),
    0::bigint,
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee91'::uuid
  ) as response
)
select
  (response ->> 'batchId')::uuid as batch_id,
  (response ->> 'version')::integer as batch_version
from draft;

grant select on award_batch to authenticated;
grant select on award_batch to public;

select is(
  (
    select (public.rpc_validate_cutover(
      (select group_id from award_ids),
      (select batch_id from award_batch),
      (select batch_version from award_batch),
      '11111111-1111-4111-8111-111111111190'::uuid
    ) ->> 'valid')::boolean
  ),
  true,
  'zero-history cutover with declared cash 0 validates'
);

update award_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from award_batch)
);

select lives_ok(
  $$
    select public.rpc_activate_cutover(
      (select group_id from award_ids),
      (select batch_id from award_batch),
      (
        select input_hash
        from public.cutover_batches
        where id = (select batch_id from award_batch)
      ),
      (select batch_version from award_batch),
      '22222222-2222-4222-8222-222222222291'::uuid
    )
  $$,
  'zero-history cutover activates group'
);

select lives_ok(
  $$
    select public.rpc_record_contribution(
      (select group_id from award_ids),
      (select participant_id from award_participants),
      20000::bigint,
      (select today from award_dates),
      'SEED-20000',
      null,
      '33333333-3333-4333-8333-333333333391'::uuid
    )
  $$,
  'seed contribution cash for payouts'
);

-- Confirm single full-share winner on cycle 1.
-- Entitlement = daily_rate * 30 * cycles covering the position (cycles 1–2).
create temporary table award_confirm_full as
select public.rpc_confirm_award(
  (select group_id from award_ids),
  (select cycle1_id from award_cycles),
  array[(select full_id from award_positions)],
  (select today from award_dates),
  'full share winner',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa93'::uuid
) as response;

grant select on award_confirm_full to authenticated;
grant select on award_confirm_full to public;

select is(
  (select response ->> 'totalEntitlementPkr' from award_confirm_full),
  '60000',
  'confirm single full-share winner succeeds'
);

select is(
  (
    select (response -> 'beneficiaries' -> 0 ->> 'entitlementPkr')
    from award_confirm_full
  ),
  '60000',
  'beneficiary entitlement = 1000 * 30 * 2 cycles'
);

select is(
  (
    select status::text
    from public.share_positions
    where id = (select full_id from award_positions)
  ),
  'awarded',
  'awarded position locked with status awarded'
);

-- Already-awarded position fails.
select throws_ok(
  $$
    select public.rpc_confirm_award(
      (select group_id from award_ids),
      (select cycle2_id from award_cycles),
      array[(select full_id from award_positions)],
      (select today from award_dates),
      null,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa94'::uuid
    )
  $$,
  'P0001',
  'POSITION_ALREADY_AWARDED',
  'already-awarded position fails'
);

-- Second award same cycle fails.
select throws_ok(
  $$
    select public.rpc_confirm_award(
      (select group_id from award_ids),
      (select cycle1_id from award_cycles),
      array[(select full_id from award_positions)],
      (select today from award_dates),
      null,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa95'::uuid
    )
  $$,
  'P0001',
  'INVALID_STATE',
  'second award same cycle fails'
);

-- Late-join co-winner positions for cycle 2 (capacity freed by prior award).
create temporary table award_cowinner_participant as
select
  (public.rpc_create_participant(
    (select group_id from award_ids),
    'Co Winner',
    '+923001119902',
    'AW-02',
    2::smallint,
    '[
      {"positionCode":"AW-A","dailyRatePkr":"600"},
      {"positionCode":"AW-B","dailyRatePkr":"400"}
    ]'::jsonb,
    'cccccccc-cccc-4ccc-8ccc-cccccccccc92'::uuid
  ) ->> 'participantId')::uuid as participant_id;

grant select on award_cowinner_participant to authenticated;
grant select on award_cowinner_participant to public;

update award_positions
set a_id = (
  select id
  from public.share_positions
  where group_id = (select group_id from award_ids)
    and position_code = 'AW-A'
  limit 1
),
b_id = (
  select id
  from public.share_positions
  where group_id = (select group_id from award_ids)
    and position_code = 'AW-B'
  limit 1
);

-- Rates not summing to full share.
select throws_ok(
  $$
    select public.rpc_confirm_award(
      (select group_id from award_ids),
      (select cycle2_id from award_cycles),
      array[(select a_id from award_positions)],
      (select today from award_dates),
      null,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa92'::uuid
    )
  $$,
  'P0001',
  'AWARD_RATE_MISMATCH',
  'rates not summing to full share raises AWARD_RATE_MISMATCH'
);

-- Co-winners 600+400 on cycle 2.
-- Entitlement = (600+400) * 30 * 1 remaining cycle for those positions = 30000.
create temporary table award_confirm_co as
select public.rpc_confirm_award(
  (select group_id from award_ids),
  (select cycle2_id from award_cycles),
  array[
    (select a_id from award_positions),
    (select b_id from award_positions)
  ],
  (select today from award_dates),
  'co-winners',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa96'::uuid
) as response;

grant select on award_confirm_co to authenticated;
grant select on award_confirm_co to public;

select is(
  (select response ->> 'totalEntitlementPkr' from award_confirm_co),
  '30000',
  'co-winners 600+400 succeed'
);

-- Idempotent confirm replay.
select is(
  (
    select public.rpc_confirm_award(
      (select group_id from award_ids),
      (select cycle1_id from award_cycles),
      array[(select full_id from award_positions)],
      (select today from award_dates),
      'full share winner',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa93'::uuid
    ) ->> 'awardId'
  ),
  (select response ->> 'awardId' from award_confirm_full),
  'idempotent confirm replay returns same awardId'
);

select is(
  (
    select (
      public.rpc_confirm_award(
        (select group_id from award_ids),
        (select cycle1_id from award_cycles),
        array[(select full_id from award_positions)],
        (select today from award_dates),
        'full share winner',
        'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa93'::uuid
      ) ->> 'replayed'
    )::boolean
  ),
  true,
  'idempotent confirm replay sets replayed true'
);

create temporary table award_beneficiary as
select
  (response -> 'beneficiaries' -> 0 ->> 'beneficiaryId')::uuid as beneficiary_id
from award_confirm_full;

grant select on award_beneficiary to authenticated;
grant select on award_beneficiary to public;

create temporary table award_payout_partial as
select public.rpc_record_payout(
  (select group_id from award_ids),
  (select beneficiary_id from award_beneficiary),
  5000::bigint,
  (select today from award_dates),
  'PARTIAL-5000',
  null,
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb93'::uuid
) as response;

grant select on award_payout_partial to authenticated;
grant select on award_payout_partial to public;

select is(
  (select response ->> 'remainingEntitlementPkr' from award_payout_partial),
  '55000',
  'partial payout reduces remaining entitlement'
);

select is(
  (select response ->> 'awardStatus' from award_payout_partial),
  'partial',
  'partial payout sets award status to partial'
);

select throws_ok(
  $$
    select public.rpc_record_payout(
      (select group_id from award_ids),
      (select beneficiary_id from award_beneficiary),
      55001::bigint,
      (select today from award_dates),
      'OVER-ENT',
      null,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb94'::uuid
    )
  $$,
  'P0001',
  'PAYOUT_EXCEEDS_ENTITLEMENT',
  'payout over entitlement fails'
);

select lives_ok(
  $$
    select public.rpc_record_payout(
      (select group_id from award_ids),
      (select beneficiary_id from award_beneficiary),
      15000::bigint,
      (select today from award_dates),
      'DRAIN-15000',
      null,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb95'::uuid
    )
  $$,
  'drain remaining cash via payout'
);

select throws_ok(
  $$
    select public.rpc_record_payout(
      (select group_id from award_ids),
      (select beneficiary_id from award_beneficiary),
      1::bigint,
      (select today from award_dates),
      'OVER-CASH',
      null,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb96'::uuid
    )
  $$,
  'P0001',
  'INSUFFICIENT_CASH',
  'payout over cash fails'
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
  '11111111-1111-4111-8111-111111111191',
  (select group_id from award_ids),
  '00000000-0000-4000-8000-000000000902',
  'operator',
  true,
  '00000000-0000-4000-8000-000000000901',
  '00000000-0000-4000-8000-000000000901'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000902',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.rpc_confirm_award(
      (select group_id from award_ids),
      (select cycle2_id from award_cycles),
      array[
        (select a_id from award_positions),
        (select b_id from award_positions)
      ],
      (select today from award_dates),
      null,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa97'::uuid
    )
  $$,
  'P0001',
  'FORBIDDEN',
  'operator cannot confirm awards'
);

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000901',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_record_contribution(
      (select group_id from award_ids),
      (select participant_id from award_participants),
      3000::bigint,
      (select today from award_dates),
      'SEED-3000',
      null,
      '33333333-3333-4333-8333-333333333392'::uuid
    )
  $$,
  'seed cash for operator payout'
);

reset role;
set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000902',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_record_payout(
      (select group_id from award_ids),
      (select beneficiary_id from award_beneficiary),
      1000::bigint,
      (select today from award_dates),
      'OP-PAYOUT',
      null,
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb97'::uuid
    )
  $$,
  'operator can record payout'
);

select * from finish();
rollback;
