begin;

create extension if not exists pgtap with schema extensions;
select plan(16);

select has_function(
  'public',
  'rpc_record_other_money',
  array['uuid', 'other_money_kind', 'bigint', 'date', 'text', 'text', 'uuid'],
  'rpc_record_other_money exists'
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
    '00000000-0000-4000-8000-000000000a01',
    'authenticated',
    'authenticated',
    'other-admin@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Other Admin"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000a02',
    'authenticated',
    'authenticated',
    'other-operator@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Other Operator"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  );

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000a01',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Other Money Group',
      1000::bigint,
      2::smallint,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01'::uuid
    )
  $$,
  'bootstrap group for other money tests'
);

create temporary table other_ids as
select group_id
from public.get_my_memberships()
limit 1;

reset role;

create temporary table other_dates as
select
  app_private.karachi_today() as today,
  (app_private.karachi_today() - 29) as cycle1_start,
  app_private.karachi_today() as cycle1_end;

grant select on other_dates to authenticated;
grant select on other_dates to public;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000a01',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

create temporary table other_ids_auth as
select group_id from other_ids;

drop table other_ids;

alter table other_ids_auth rename to other_ids;

grant select on other_ids to authenticated;
grant select on other_ids to public;

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from other_ids),
      1::smallint,
      (select cycle1_start from other_dates),
      (select cycle1_end from other_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01'::uuid
    )
  $$,
  'create cycle 1 for other money fixture'
);

create temporary table other_participants as
select
  (public.rpc_create_participant(
    (select group_id from other_ids),
    'Other Owner',
    '+923001110101',
    'OM-01',
    1::smallint,
    '[{"positionCode":"OM-A","dailyRatePkr":"1000"}]'::jsonb,
    'cccccccc-cccc-4ccc-8ccc-cccccccccc01'::uuid
  ) ->> 'participantId')::uuid as participant_id;

grant select on other_participants to authenticated;
grant select on other_participants to public;

create temporary table other_cycle1 as
select id as cycle1_id
from public.cycles
where group_id = (select group_id from other_ids)
  and cycle_no = 1;

grant select on other_cycle1 to authenticated;
grant select on other_cycle1 to public;

select lives_ok(
  $$
    select public.rpc_activate_cycle(
      (select group_id from other_ids),
      (select cycle1_id from other_cycle1),
      'dddddddd-dddd-4ddd-8ddd-dddddddddd01'::uuid
    )
  $$,
  'activate cycle 1 before zero-history cutover'
);

create temporary table other_batch as
with draft as (
  select public.rpc_create_cutover_draft(
    (select group_id from other_ids),
    (select today from other_dates),
    0::bigint,
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01'::uuid
  ) as response
)
select
  (response ->> 'batchId')::uuid as batch_id,
  (response ->> 'version')::integer as batch_version
from draft;

grant select on other_batch to authenticated;
grant select on other_batch to public;

select is(
  (
    select (public.rpc_validate_cutover(
      (select group_id from other_ids),
      (select batch_id from other_batch),
      (select batch_version from other_batch),
      '11111111-1111-4111-8111-1111111111a0'::uuid
    ) ->> 'valid')::boolean
  ),
  true,
  'zero-history cutover with declared cash 0 validates'
);

update other_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from other_batch)
);

select lives_ok(
  $$
    select public.rpc_activate_cutover(
      (select group_id from other_ids),
      (select batch_id from other_batch),
      (
        select input_hash
        from public.cutover_batches
        where id = (select batch_id from other_batch)
      ),
      (select batch_version from other_batch),
      '22222222-2222-4222-8222-2222222222a1'::uuid
    )
  $$,
  'zero-history cutover activates group'
);

-- Seed cash via other income so expense tests have a pool.
create temporary table other_income1 as
select public.rpc_record_other_money(
  (select group_id from other_ids),
  'income'::public.other_money_kind,
  10000::bigint,
  (select today from other_dates),
  'Seed other income for pool',
  'INC-SEED',
  '33333333-3333-4333-8333-3333333333a1'::uuid
) as response;

grant select on other_income1 to authenticated;
grant select on other_income1 to public;

select is(
  (select response ->> 'cashAfterPkr' from other_income1),
  '10000',
  'admin can record other income'
);

select is(
  (
    select kind::text || '/' || direction::text
    from public.ledger_entries
    where id = (select (response ->> 'ledgerEntryId')::uuid from other_income1)
  ),
  'other_income/in',
  'income posts other_income / in ledger'
);

select is(
  (
    select other_transaction_id
    from public.ledger_entries
    where id = (select (response ->> 'ledgerEntryId')::uuid from other_income1)
  ),
  (select (response ->> 'otherTransactionId')::uuid from other_income1),
  'income ledger links other_transaction_id FK'
);

create temporary table other_expense1 as
select public.rpc_record_other_money(
  (select group_id from other_ids),
  'expense'::public.other_money_kind,
  3000::bigint,
  (select today from other_dates),
  'Office supplies purchase',
  'EXP-3000',
  '33333333-3333-4333-8333-3333333333a2'::uuid
) as response;

grant select on other_expense1 to authenticated;
grant select on other_expense1 to public;

select is(
  (select response ->> 'cashAfterPkr' from other_expense1),
  '7000',
  'admin can record other expense'
);

select is(
  (
    select kind::text || '/' || direction::text
    from public.ledger_entries
    where id = (select (response ->> 'ledgerEntryId')::uuid from other_expense1)
  ),
  'other_expense/out',
  'expense posts other_expense / out ledger'
);

select throws_ok(
  $$
    select public.rpc_record_other_money(
      (select group_id from other_ids),
      'expense'::public.other_money_kind,
      7001::bigint,
      (select today from other_dates),
      'Would overdraw cash',
      null,
      '33333333-3333-4333-8333-3333333333a3'::uuid
    )
  $$,
  'P0001',
  'INSUFFICIENT_CASH',
  'expense blocked by INSUFFICIENT_CASH'
);

select throws_ok(
  $$
    select public.rpc_record_other_money(
      (select group_id from other_ids),
      'income'::public.other_money_kind,
      100::bigint,
      (select today from other_dates),
      '',
      null,
      '33333333-3333-4333-8333-3333333333a4'::uuid
    )
  $$,
  'P0001',
  'VALIDATION_FAILED',
  'empty reason fails validation'
);

select is(
  (
    select public.rpc_record_other_money(
      (select group_id from other_ids),
      'income'::public.other_money_kind,
      500::bigint,
      (select today from other_dates),
      'Idempotent income',
      null,
      '33333333-3333-4333-8333-3333333333a5'::uuid
    ) ->> 'otherTransactionId'
  ),
  (
    select public.rpc_record_other_money(
      (select group_id from other_ids),
      'income'::public.other_money_kind,
      500::bigint,
      (select today from other_dates),
      'Idempotent income',
      null,
      '33333333-3333-4333-8333-3333333333a5'::uuid
    ) ->> 'otherTransactionId'
  ),
  'idempotent replay returns same otherTransactionId'
);

select is(
  (
    select public.rpc_record_other_money(
      (select group_id from other_ids),
      'income'::public.other_money_kind,
      500::bigint,
      (select today from other_dates),
      'Idempotent income',
      null,
      '33333333-3333-4333-8333-3333333333a5'::uuid
    ) ->> 'replayed'
  )::boolean,
  true,
  'idempotent replay sets replayed true'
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
  '11111111-1111-4111-8111-1111111111a1',
  (select group_id from other_ids),
  '00000000-0000-4000-8000-000000000a02',
  'operator',
  true,
  '00000000-0000-4000-8000-000000000a01',
  '00000000-0000-4000-8000-000000000a01'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000a02',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.rpc_record_other_money(
      (select group_id from other_ids),
      'income'::public.other_money_kind,
      100::bigint,
      (select today from other_dates),
      'Operator attempt',
      null,
      '33333333-3333-4333-8333-3333333333a6'::uuid
    )
  $$,
  'P0001',
  'FORBIDDEN',
  'operator cannot record other money'
);

select * from finish();
rollback;
