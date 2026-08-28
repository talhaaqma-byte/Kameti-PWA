begin;

create extension if not exists pgtap with schema extensions;
select plan(18);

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
  '00000000-0000-4000-8000-000000000601',
  'authenticated',
  'authenticated',
  'cutover-admin@example.test',
  '{"provider":"email","providers":["email"]}',
  '{"display_name":"Cutover Admin"}',
  clock_timestamp(),
  clock_timestamp(),
  false,
  false
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000601',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Cutover Group',
      1000::bigint,
      4::smallint,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa61'::uuid
    )
  $$,
  'bootstrap group for cutover tests'
);

create temporary table cutover_ids as
select group_id
from public.get_my_memberships()
limit 1;

reset role;

create temporary table cutover_dates as
select
  app_private.karachi_today() as today,
  (app_private.karachi_today() - 29) as cycle1_start,
  app_private.karachi_today() as cycle1_end,
  (app_private.karachi_today() + 1) as cycle2_start,
  (app_private.karachi_today() + 30) as cycle2_end;

grant select on cutover_dates to authenticated;
grant select on cutover_dates to public;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000601',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

create temporary table cutover_ids_auth as
select group_id from cutover_ids;

drop table cutover_ids;

alter table cutover_ids_auth rename to cutover_ids;

grant select on cutover_ids to authenticated;
grant select on cutover_ids to public;

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from cutover_ids),
      1::smallint,
      (select cycle1_start from cutover_dates),
      (select cycle1_end from cutover_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb61'::uuid
    )
  $$,
  'create cycle 1 for cutover fixture'
);

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from cutover_ids),
      2::smallint,
      (select cycle2_start from cutover_dates),
      (select cycle2_end from cutover_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb62'::uuid
    )
  $$,
  'create cycle 2 for cutover fixture'
);

create temporary table cutover_participants as
select
  (public.rpc_create_participant(
    (select group_id from cutover_ids),
    'Cutover Owner',
    '+923001114455',
    'CO-01',
    1::smallint,
    '[{"positionCode":"CO-A","dailyRatePkr":"1000"}]'::jsonb,
    'cccccccc-cccc-4ccc-8ccc-cccccccccc61'::uuid
  ) ->> 'participantId')::uuid as participant_id;

grant select on cutover_participants to authenticated;
grant select on cutover_participants to public;

create temporary table cutover_cycle1 as
select id as cycle1_id
from public.cycles
where group_id = (select group_id from cutover_ids)
  and cycle_no = 1;

create temporary table cutover_positions as
select id as position_a_id
from public.share_positions
where group_id = (select group_id from cutover_ids)
  and position_code = 'CO-A';

grant select on cutover_cycle1 to authenticated;
grant select on cutover_cycle1 to public;
grant select on cutover_positions to authenticated;
grant select on cutover_positions to public;

select lives_ok(
  $$
    select public.rpc_activate_cycle(
      (select group_id from cutover_ids),
      (select cycle1_id from cutover_cycle1),
      'dddddddd-dddd-4ddd-8ddd-dddddddddd61'::uuid
    )
  $$,
  'activate cycle 1 before cutover'
);

create temporary table cutover_batch as
with draft as (
  select public.rpc_create_cutover_draft(
    (select group_id from cutover_ids),
    (select today from cutover_dates),
    7000::bigint,
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee61'::uuid
  ) as response
)
select
  (response ->> 'batchId')::uuid as batch_id,
  (response ->> 'version')::integer as batch_version
from draft;

grant select on cutover_batch to authenticated;
grant select on cutover_batch to public;

create temporary table cutover_contribution_line as
select (public.rpc_upsert_cutover_line(
  (select group_id from cutover_ids),
  (select batch_id from cutover_batch),
  null,
  'participant_contribution'::public.cutover_line_kind,
  10000::bigint,
  (select today from cutover_dates),
  (select participant_id from cutover_participants),
  'legacy contribution',
  '{}'::jsonb,
  (select batch_version from cutover_batch),
  'ffffffff-ffff-4fff-8fff-ffffffffff61'::uuid
) ->> 'lineId')::uuid as line_id;

grant select on cutover_contribution_line to authenticated;
grant select on cutover_contribution_line to public;

update cutover_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from cutover_batch)
);

select is(
  (
    select (public.rpc_validate_cutover(
      (select group_id from cutover_ids),
      (select batch_id from cutover_batch),
      (select batch_version from cutover_batch),
      '11111111-1111-4111-8111-111111111160'::uuid
    ) -> 'issues' -> 0 ->> 'code')
  ),
  'CUTOVER_MISMATCH',
  'contribution without matching outflows fails validation'
);

update cutover_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from cutover_batch)
);

select lives_ok(
  $$
    select public.rpc_upsert_cutover_line(
      (select group_id from cutover_ids),
      (select batch_id from cutover_batch),
      null,
      'loan_outstanding'::public.cutover_line_kind,
      3000::bigint,
      (select today from cutover_dates),
      (select participant_id from cutover_participants),
      'net loan only',
      jsonb_build_object('loanNumber', 'LN-001'),
      (select batch_version from cutover_batch),
      'ffffffff-ffff-4fff-8fff-ffffffffff62'::uuid
    )
  $$,
  'add loan outstanding line for balanced cutover'
);

update cutover_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from cutover_batch)
);

select is(
  (
    select (public.rpc_validate_cutover(
      (select group_id from cutover_ids),
      (select batch_id from cutover_batch),
      (select batch_version from cutover_batch),
      '11111111-1111-4111-8111-111111111161'::uuid
    ) ->> 'valid')::boolean
  ),
  true,
  'balanced cutover validation succeeds'
);

update cutover_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from cutover_batch)
);

create temporary table cutover_determinism_hash as
select public.rpc_validate_cutover(
  (select group_id from cutover_ids),
  (select batch_id from cutover_batch),
  (select batch_version from cutover_batch),
  '11111111-1111-4111-8111-111111111162'::uuid
) as first_result;

grant select on cutover_determinism_hash to authenticated;
grant select on cutover_determinism_hash to public;

update cutover_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from cutover_batch)
);

select is(
  (select first_result ->> 'inputHash' from cutover_determinism_hash),
  (
    select public.rpc_validate_cutover(
      (select group_id from cutover_ids),
      (select batch_id from cutover_batch),
      (select batch_version from cutover_batch),
      '11111111-1111-4111-8111-111111111163'::uuid
    ) ->> 'inputHash'
  ),
  'allocation determinism yields identical validation hash'
);

update cutover_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from cutover_batch)
);

create temporary table cutover_award_line as
select (public.rpc_upsert_cutover_line(
  (select group_id from cutover_ids),
  (select batch_id from cutover_batch),
  null,
  'historical_award'::public.cutover_line_kind,
  1000::bigint,
  (select today from cutover_dates),
  null,
  'cycle 1 award',
  jsonb_build_object(
    'cycleId', (select cycle1_id from cutover_cycle1),
    'positionIds', jsonb_build_array((select position_a_id from cutover_positions))
  ),
  (select batch_version from cutover_batch),
  'ffffffff-ffff-4fff-8fff-ffffffffff63'::uuid
) ->> 'lineId')::uuid as line_id;

grant select on cutover_award_line to authenticated;
grant select on cutover_award_line to public;

update cutover_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from cutover_batch)
);

select lives_ok(
  $$
    select public.rpc_upsert_cutover_line(
      (select group_id from cutover_ids),
      (select batch_id from cutover_batch),
      null,
      'historical_payout'::public.cutover_line_kind,
      999999::bigint,
      (select today from cutover_dates),
      null,
      'excess payout',
      jsonb_build_object(
        'cycleId', (select cycle1_id from cutover_cycle1),
        'personId', (
          select person_id
          from public.participants
          where id = (select participant_id from cutover_participants)
        )
      ),
      (select batch_version from cutover_batch),
      'ffffffff-ffff-4fff-8fff-ffffffffff64'::uuid
    )
  $$,
  'add payout line exceeding entitlement'
);

create temporary table cutover_payout_line as
select id as line_id
from public.cutover_lines
where batch_id = (select batch_id from cutover_batch)
  and kind = 'historical_payout'::public.cutover_line_kind
limit 1;

grant select on cutover_payout_line to authenticated;
grant select on cutover_payout_line to public;

update cutover_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from cutover_batch)
);

select is(
  (
    select (public.rpc_validate_cutover(
      (select group_id from cutover_ids),
      (select batch_id from cutover_batch),
      (select batch_version from cutover_batch),
      '11111111-1111-4111-8111-111111111164'::uuid
    ) -> 'issues' -> 0 ->> 'code')
  ),
  'PAYOUT_EXCEEDS_ENTITLEMENT',
  'payout over entitlement fails validation'
);

update cutover_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from cutover_batch)
);

select lives_ok(
  $$
    select public.rpc_delete_cutover_line(
      (select group_id from cutover_ids),
      (select batch_id from cutover_batch),
      (select line_id from cutover_payout_line),
      (select batch_version from cutover_batch),
      '11111111-1111-4111-8111-111111111165'::uuid
    )
  $$,
  'remove excess payout line after validation'
);

update cutover_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from cutover_batch)
);

select lives_ok(
  $$
    select public.rpc_delete_cutover_line(
      (select group_id from cutover_ids),
      (select batch_id from cutover_batch),
      (select line_id from cutover_award_line),
      (select batch_version from cutover_batch),
      '11111111-1111-4111-8111-111111111167'::uuid
    )
  $$,
  'remove award line after payout validation'
);

update cutover_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from cutover_batch)
);

select lives_ok(
  $$
    select public.rpc_validate_cutover(
      (select group_id from cutover_ids),
      (select batch_id from cutover_batch),
      (select batch_version from cutover_batch),
      '11111111-1111-4111-8111-111111111168'::uuid
    )
  $$,
  're-validate after removing payout scenario lines'
);

update cutover_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from cutover_batch)
);

select lives_ok(
  $$
    select public.rpc_activate_cutover(
      (select group_id from cutover_ids),
      (select batch_id from cutover_batch),
      (
        select input_hash
        from public.cutover_batches
        where id = (select batch_id from cutover_batch)
      ),
      (select batch_version from cutover_batch),
      '22222222-2222-4222-8222-222222222261'::uuid
    )
  $$,
  'balanced cutover activates successfully'
);

select is(
  (
    select status::text
    from public.cutover_batches
    where id = (select batch_id from cutover_batch)
  ),
  'activated',
  'batch is activated after successful cutover'
);

select is(
  (
    select cash_pkr::text
    from public.get_current_cash((select group_id from cutover_ids))
  ),
  '7000',
  'ledger cash matches declared physical cash after activation'
);

select is(
  (
    select principal_pkr::bigint
    from public.loans
    where group_id = (select group_id from cutover_ids)
    limit 1
  ),
  3000::bigint,
  'loan imports net outstanding principal only'
);

select is(
  (
    select public.rpc_activate_cutover(
      (select group_id from cutover_ids),
      (select batch_id from cutover_batch),
      (
        select input_hash
        from public.cutover_batches
        where id = (select batch_id from cutover_batch)
      ),
      (select batch_version from cutover_batch),
      '22222222-2222-4222-8222-222222222261'::uuid
    ) ->> 'replayed'
  )::boolean,
  true,
  'duplicate activation with same idempotency key returns replay response'
);

select * from finish();
rollback;
