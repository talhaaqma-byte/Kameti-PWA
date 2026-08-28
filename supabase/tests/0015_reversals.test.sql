begin;

create extension if not exists pgtap with schema extensions;
select plan(25);

select has_function(
  'public',
  'rpc_reverse_financial_entry',
  array['uuid', 'uuid', 'date', 'text', 'jsonb', 'uuid'],
  'rpc_reverse_financial_entry exists'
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
    '00000000-0000-4000-8000-000000000b01',
    'authenticated',
    'authenticated',
    'rev-admin@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Rev Admin"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000b02',
    'authenticated',
    'authenticated',
    'rev-operator@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Rev Operator"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  );

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000b01',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Reversal Group',
      1000::bigint,
      2::smallint,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaab01'::uuid
    )
  $$,
  'bootstrap group for reversal tests'
);

create temporary table rev_ids as
select group_id
from public.get_my_memberships()
limit 1;

reset role;

create temporary table rev_dates as
select
  app_private.karachi_today() as today,
  (app_private.karachi_today() - 29) as cycle1_start,
  app_private.karachi_today() as cycle1_end,
  (app_private.karachi_today() + 1) as cycle2_start,
  (app_private.karachi_today() + 30) as cycle2_end;

grant select on rev_dates to authenticated;
grant select on rev_dates to public;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000b01',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

create temporary table rev_ids_auth as
select group_id from rev_ids;

drop table rev_ids;

alter table rev_ids_auth rename to rev_ids;

grant select on rev_ids to authenticated;
grant select on rev_ids to public;

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from rev_ids),
      1::smallint,
      (select cycle1_start from rev_dates),
      (select cycle1_end from rev_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01'::uuid
    )
  $$,
  'create cycle 1 for reversal fixture'
);

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from rev_ids),
      2::smallint,
      (select cycle2_start from rev_dates),
      (select cycle2_end from rev_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02'::uuid
    )
  $$,
  'create cycle 2 for reversal fixture'
);

create temporary table rev_participants as
select
  (public.rpc_create_participant(
    (select group_id from rev_ids),
    'Rev Owner',
    '+923001110201',
    'RV-01',
    1::smallint,
    '[{"positionCode":"RV-FULL","dailyRatePkr":"1000"}]'::jsonb,
    'cccccccc-cccc-4ccc-8ccc-cccccccccb01'::uuid
  ) ->> 'participantId')::uuid as participant_id;

grant select on rev_participants to authenticated;
grant select on rev_participants to public;

create temporary table rev_cycles as
select
  (
    select id
    from public.cycles
    where group_id = (select group_id from rev_ids)
      and cycle_no = 1
  ) as cycle1_id,
  (
    select id
    from public.cycles
    where group_id = (select group_id from rev_ids)
      and cycle_no = 2
  ) as cycle2_id;

grant select on rev_cycles to authenticated;
grant select on rev_cycles to public;

create temporary table rev_positions as
select id as full_id
from public.share_positions
where group_id = (select group_id from rev_ids)
  and position_code = 'RV-FULL'
limit 1;

grant select on rev_positions to authenticated;
grant select on rev_positions to public;

select lives_ok(
  $$
    select public.rpc_activate_cycle(
      (select group_id from rev_ids),
      (select cycle1_id from rev_cycles),
      'dddddddd-dddd-4ddd-8ddd-ddddddddddb1'::uuid
    )
  $$,
  'activate cycle 1 before zero-history cutover'
);

create temporary table rev_batch as
with draft as (
  select public.rpc_create_cutover_draft(
    (select group_id from rev_ids),
    (select today from rev_dates),
    0::bigint,
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01'::uuid
  ) as response
)
select
  (response ->> 'batchId')::uuid as batch_id,
  (response ->> 'version')::integer as batch_version
from draft;

grant select on rev_batch to authenticated;
grant select on rev_batch to public;

select is(
  (
    select (public.rpc_validate_cutover(
      (select group_id from rev_ids),
      (select batch_id from rev_batch),
      (select batch_version from rev_batch),
      '11111111-1111-4111-8111-1111111111b0'::uuid
    ) ->> 'valid')::boolean
  ),
  true,
  'zero-history cutover validates'
);

update rev_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from rev_batch)
);

select lives_ok(
  $$
    select public.rpc_activate_cutover(
      (select group_id from rev_ids),
      (select batch_id from rev_batch),
      (
        select input_hash
        from public.cutover_batches
        where id = (select batch_id from rev_batch)
      ),
      (select batch_version from rev_batch),
      '22222222-2222-4222-8222-2222222222b1'::uuid
    )
  $$,
  'zero-history cutover activates group'
);

-- Seed cash via contribution.
select lives_ok(
  $$
    select public.rpc_record_contribution(
      (select group_id from rev_ids),
      (select participant_id from rev_participants),
      50000::bigint,
      (select today from rev_dates),
      'SEED-50000',
      null,
      '33333333-3333-4333-8333-3333333333b1'::uuid
    )
  $$,
  'seed contribution cash'
);

-- ------------------------------------------------------------------
-- Reverse other_expense restores cash
-- ------------------------------------------------------------------
create temporary table rev_expense as
select public.rpc_record_other_money(
  (select group_id from rev_ids),
  'expense'::public.other_money_kind,
  2000::bigint,
  (select today from rev_dates),
  'Stationery expense',
  null,
  '44444444-4444-4444-8444-4444444444b1'::uuid
) as response;

grant select on rev_expense to authenticated;
grant select on rev_expense to public;

create temporary table rev_expense_rev as
select public.rpc_reverse_financial_entry(
  (select group_id from rev_ids),
  (select (response ->> 'ledgerEntryId')::uuid from rev_expense),
  (select today from rev_dates),
  'Correct accidental expense',
  null,
  '55555555-5555-4555-8555-5555555555b1'::uuid
) as response;

grant select on rev_expense_rev to authenticated;
grant select on rev_expense_rev to public;

select is(
  (select response ->> 'cashAfterPkr' from rev_expense_rev),
  '50000',
  'admin reverse other_expense restores cash'
);

select throws_ok(
  $$
    select public.rpc_reverse_financial_entry(
      (select group_id from rev_ids),
      (select (response ->> 'ledgerEntryId')::uuid from rev_expense),
      (select today from rev_dates),
      'Second reverse attempt',
      null,
      '55555555-5555-4555-8555-5555555555b2'::uuid
    )
  $$,
  'P0001',
  'ALREADY_REVERSED',
  'second reverse raises ALREADY_REVERSED'
);

select throws_ok(
  $$
    select public.rpc_reverse_financial_entry(
      (select group_id from rev_ids),
      (select (response ->> 'reversalLedgerEntryId')::uuid from rev_expense_rev),
      (select today from rev_dates),
      'Cannot reverse a reversal',
      null,
      '55555555-5555-4555-8555-5555555555b3'::uuid
    )
  $$,
  'P0001',
  'INVALID_STATE',
  'cannot reverse a reversal entry'
);

-- ------------------------------------------------------------------
-- Reverse contribution frees obligation capacity
-- ------------------------------------------------------------------
-- Seed allocated 50000 of 60000 obligation => remaining 10000.
create temporary table rev_contrib_small as
select public.rpc_record_contribution(
  (select group_id from rev_ids),
  (select participant_id from rev_participants),
  5000::bigint,
  (select today from rev_dates),
  'SMALL-5000',
  null,
  '33333333-3333-4333-8333-3333333333b3'::uuid
) as response;

grant select on rev_contrib_small to authenticated;
grant select on rev_contrib_small to public;

-- Remaining after seed 50000 of 60000 = 10000, so 5000 ok.
-- After that remaining 5000. Reverse the 5000 then re-contribute same amount.
select lives_ok(
  $$
    select public.rpc_reverse_financial_entry(
      (select group_id from rev_ids),
      (select (response ->> 'ledgerEntryId')::uuid from rev_contrib_small),
      (select today from rev_dates),
      'Undo small contribution',
      null,
      '55555555-5555-4555-8555-5555555555b4'::uuid
    )
  $$,
  'reverse contribution succeeds'
);

select lives_ok(
  $$
    select public.rpc_record_contribution(
      (select group_id from rev_ids),
      (select participant_id from rev_participants),
      5000::bigint,
      (select today from rev_dates),
      'RECONTRIBUTE-5000',
      null,
      '33333333-3333-4333-8333-3333333333b4'::uuid
    )
  $$,
  'reverse contribution frees obligation capacity'
);

-- Reverse + replace contribution atomically
create temporary table rev_contrib_replace as
select public.rpc_reverse_financial_entry(
  (select group_id from rev_ids),
  (
    select ledger_entry_id
    from public.contributions
    where group_id = (select group_id from rev_ids)
      and reference = 'RECONTRIBUTE-5000'
    limit 1
  ),
  (select today from rev_dates),
  'Replace with smaller amount',
  jsonb_build_object(
    'type', 'contribution',
    'participantId', (select participant_id from rev_participants),
    'amountPkr', '3000',
    'transactionDate', (select today from rev_dates),
    'reference', 'REPLACED-3000',
    'idempotencyKey', '66666666-6666-4666-8666-6666666666b1'
  ),
  '55555555-5555-4555-8555-5555555555b5'::uuid
) as response;

grant select on rev_contrib_replace to authenticated;
grant select on rev_contrib_replace to public;

select ok(
  (select (response ->> 'replacementEntityId') is not null from rev_contrib_replace),
  'reverse+replace contribution returns replacementEntityId'
);

-- ------------------------------------------------------------------
-- Loan repayment reverse restores outstanding
-- ------------------------------------------------------------------
create temporary table rev_borrower as
select
  (public.rpc_create_borrower(
    (select group_id from rev_ids),
    'participant'::public.borrower_kind,
    (select participant_id from rev_participants),
    null,
    null,
    null,
    '77777777-7777-4777-8777-7777777777b1'::uuid
  ) ->> 'borrowerId')::uuid as borrower_id;

grant select on rev_borrower to authenticated;
grant select on rev_borrower to public;

create temporary table rev_loan as
select public.rpc_issue_loan(
  (select group_id from rev_ids),
  (select borrower_id from rev_borrower),
  'L-REV-1',
  10000::bigint,
  (select today from rev_dates),
  null,
  '88888888-8888-4888-8888-8888888888b1'::uuid
) as response;

grant select on rev_loan to authenticated;
grant select on rev_loan to public;

create temporary table rev_repay as
select public.rpc_record_loan_repayment(
  (select group_id from rev_ids),
  (select (response ->> 'loanId')::uuid from rev_loan),
  4000::bigint,
  (select today from rev_dates),
  'REPAY-4000',
  null,
  '99999999-9999-4999-8999-9999999999b1'::uuid
) as response;

grant select on rev_repay to authenticated;
grant select on rev_repay to public;

create temporary table rev_repay_rev as
select public.rpc_reverse_financial_entry(
  (select group_id from rev_ids),
  (select (response ->> 'ledgerEntryId')::uuid from rev_repay),
  (select today from rev_dates),
  'Undo repayment',
  null,
  '55555555-5555-4555-8555-5555555555b6'::uuid
) as response;

grant select on rev_repay_rev to authenticated;
grant select on rev_repay_rev to public;

reset role;

select is(
  (
    select app_private.loan_outstanding_pkr(
      (select (response ->> 'loanId')::uuid from rev_loan)
    )
  ),
  10000::bigint,
  'reverse loan repayment restores outstanding'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000b01',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

-- Cannot reverse loan disbursement while effective repayment exists
-- (repay was reversed, so issue a new repayment first)
select lives_ok(
  $$
    select public.rpc_record_loan_repayment(
      (select group_id from rev_ids),
      (select (response ->> 'loanId')::uuid from rev_loan),
      1000::bigint,
      (select today from rev_dates),
      'REPAY-1000',
      null,
      '99999999-9999-4999-8999-9999999999b2'::uuid
    )
  $$,
  'record repayment before disbursement reverse guard'
);

select throws_ok(
  $$
    select public.rpc_reverse_financial_entry(
      (select group_id from rev_ids),
      (select (response ->> 'ledgerEntryId')::uuid from rev_loan),
      (select today from rev_dates),
      'Cannot reverse with active repayment',
      null,
      '55555555-5555-4555-8555-5555555555b7'::uuid
    )
  $$,
  'P0001',
  'INVALID_STATE',
  'cannot reverse loan with active repayment'
);

-- Reverse the active repayment, then reverse disbursement
select lives_ok(
  $$
    select public.rpc_reverse_financial_entry(
      (select group_id from rev_ids),
      (
        select ledger_entry_id
        from public.loan_repayments
        where reference = 'REPAY-1000'
        limit 1
      ),
      (select today from rev_dates),
      'Clear repayment before disbursement reverse',
      null,
      '55555555-5555-4555-8555-5555555555b8'::uuid
    )
  $$,
  'reverse remaining repayment'
);

create temporary table rev_loan_rev as
select public.rpc_reverse_financial_entry(
  (select group_id from rev_ids),
  (select (response ->> 'ledgerEntryId')::uuid from rev_loan),
  (select today from rev_dates),
  'Undo loan disbursement',
  null,
  '55555555-5555-4555-8555-5555555555b9'::uuid
) as response;

grant select on rev_loan_rev to authenticated;
grant select on rev_loan_rev to public;

reset role;

select is(
  (
    select app_private.loan_outstanding_pkr(
      (select (response ->> 'loanId')::uuid from rev_loan)
    )
  ),
  0::bigint,
  'reverse loan disbursement yields outstanding 0'
);

select is(
  (
    select status::text
    from public.loans
    where id = (select (response ->> 'loanId')::uuid from rev_loan)
  ),
  'open',
  'reversed disbursement sets loan status open'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000b01',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

-- ------------------------------------------------------------------
-- Reverse payout restores remaining entitlement
-- ------------------------------------------------------------------
create temporary table rev_award as
select public.rpc_confirm_award(
  (select group_id from rev_ids),
  (select cycle1_id from rev_cycles),
  array[(select full_id from rev_positions)],
  (select today from rev_dates),
  'award for payout reverse',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaab02'::uuid
) as response;

grant select on rev_award to authenticated;
grant select on rev_award to public;

create temporary table rev_beneficiary as
select id as beneficiary_id
from public.award_beneficiaries
where award_id = (select (response ->> 'awardId')::uuid from rev_award)
limit 1;

grant select on rev_beneficiary to authenticated;
grant select on rev_beneficiary to public;

create temporary table rev_payout as
select public.rpc_record_payout(
  (select group_id from rev_ids),
  (select beneficiary_id from rev_beneficiary),
  5000::bigint,
  (select today from rev_dates),
  'PAY-5000',
  null,
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03'::uuid
) as response;

grant select on rev_payout to authenticated;
grant select on rev_payout to public;

select is(
  (select response ->> 'remainingEntitlementPkr' from rev_payout),
  '55000',
  'payout leaves remaining entitlement'
);

create temporary table rev_payout_rev as
select public.rpc_reverse_financial_entry(
  (select group_id from rev_ids),
  (select (response ->> 'ledgerEntryId')::uuid from rev_payout),
  (select today from rev_dates),
  'Undo payout',
  null,
  '55555555-5555-4555-8555-5555555555ba'::uuid
) as response;

grant select on rev_payout_rev to authenticated;
grant select on rev_payout_rev to public;

reset role;

select is(
  (
    select app_private.beneficiary_remaining_pkr(
      (select beneficiary_id from rev_beneficiary)
    )
  ),
  60000::bigint,
  'reverse payout restores remaining entitlement'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000b01',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

-- Idempotent replay
select is(
  (
    select public.rpc_reverse_financial_entry(
      (select group_id from rev_ids),
      (select (response ->> 'ledgerEntryId')::uuid from rev_payout),
      (select today from rev_dates),
      'Undo payout',
      null,
      '55555555-5555-4555-8555-5555555555ba'::uuid
    ) ->> 'reversalId'
  ),
  (select response ->> 'reversalId' from rev_payout_rev),
  'idempotent reverse replay returns same reversalId'
);

select is(
  (
    select public.rpc_reverse_financial_entry(
      (select group_id from rev_ids),
      (select (response ->> 'ledgerEntryId')::uuid from rev_payout),
      (select today from rev_dates),
      'Undo payout',
      null,
      '55555555-5555-4555-8555-5555555555ba'::uuid
    ) ->> 'replayed'
  )::boolean,
  true,
  'idempotent reverse replay sets replayed true'
);

-- Operator FORBIDDEN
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
  '11111111-1111-4111-8111-1111111111b1',
  (select group_id from rev_ids),
  '00000000-0000-4000-8000-000000000b02',
  'operator',
  true,
  '00000000-0000-4000-8000-000000000b01',
  '00000000-0000-4000-8000-000000000b01'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000b02',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select public.rpc_reverse_financial_entry(
      (select group_id from rev_ids),
      (
        select id
        from public.ledger_entries
        where group_id = (select group_id from rev_ids)
          and kind = 'contribution'
        order by created_at
        limit 1
      ),
      (select today from rev_dates),
      'Operator reverse attempt',
      null,
      '55555555-5555-4555-8555-5555555555bb'::uuid
    )
  $$,
  'P0001',
  'FORBIDDEN',
  'operator cannot reverse financial entries'
);

select * from finish();
rollback;
