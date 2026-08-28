begin;

create extension if not exists pgtap with schema extensions;
select plan(28);

select has_function(
  'app_private',
  'ledger_entry_is_effective_as_of',
  array['uuid', 'date'],
  'ledger_entry_is_effective_as_of exists'
);

select has_function(
  'app_private',
  'loan_outstanding_as_of',
  array['uuid', 'date'],
  'loan_outstanding_as_of exists'
);

select has_function(
  'app_private',
  'payout_outstanding_as_of',
  array['uuid', 'date'],
  'payout_outstanding_as_of exists'
);

select has_function(
  'app_private',
  'still_to_collect_as_of',
  array['uuid', 'date'],
  'still_to_collect_as_of exists'
);

select has_function(
  'public',
  'get_period_report',
  array['uuid', 'date', 'date'],
  'get_period_report exists'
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
  '00000000-0000-4000-8000-000000000c01',
  'authenticated',
  'authenticated',
  'report-admin@example.test',
  '{"provider":"email","providers":["email"]}',
  '{"display_name":"Report Admin"}',
  clock_timestamp(),
  clock_timestamp(),
  false,
  false
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000c01',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Reporting Group',
      1000::bigint,
      2::smallint,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaac01'::uuid
    )
  $$,
  'bootstrap group for reporting tests'
);

create temporary table report_ids as
select group_id
from public.get_my_memberships()
limit 1;

reset role;

create temporary table report_dates as
select
  app_private.karachi_today() as today,
  (app_private.karachi_today() - 29) as cycle1_start,
  app_private.karachi_today() as cycle1_end,
  (app_private.karachi_today() + 1) as cycle2_start,
  (app_private.karachi_today() + 30) as cycle2_end,
  (app_private.karachi_today() - 4) as cutover_as_of,
  (app_private.karachi_today() - 3) as activity_day,
  (app_private.karachi_today() - 2) as d1,
  (app_private.karachi_today() - 1) as d2;

grant select on report_dates to authenticated;
grant select on report_dates to public;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000c01',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

create temporary table report_ids_auth as
select group_id from report_ids;

drop table report_ids;

alter table report_ids_auth rename to report_ids;

grant select on report_ids to authenticated;
grant select on report_ids to public;

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from report_ids),
      1::smallint,
      (select cycle1_start from report_dates),
      (select cycle1_end from report_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc1'::uuid
    )
  $$,
  'create cycle 1 for reporting fixture'
);

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from report_ids),
      2::smallint,
      (select cycle2_start from report_dates),
      (select cycle2_end from report_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbc2'::uuid
    )
  $$,
  'create cycle 2 for reporting fixture'
);

create temporary table report_participants as
select
  (public.rpc_create_participant(
    (select group_id from report_ids),
    'Report Owner',
    '+923001110301',
    'RP-01',
    1::smallint,
    '[{"positionCode":"RP-FULL","dailyRatePkr":"1000"}]'::jsonb,
    'cccccccc-cccc-4ccc-8ccc-cccccccccc01'::uuid
  ) ->> 'participantId')::uuid as participant_id;

grant select on report_participants to authenticated;
grant select on report_participants to public;

create temporary table report_cycles as
select
  (
    select id
    from public.cycles
    where group_id = (select group_id from report_ids)
      and cycle_no = 1
  ) as cycle1_id,
  (
    select id
    from public.cycles
    where group_id = (select group_id from report_ids)
      and cycle_no = 2
  ) as cycle2_id;

grant select on report_cycles to authenticated;
grant select on report_cycles to public;

create temporary table report_positions as
select id as full_id
from public.share_positions
where group_id = (select group_id from report_ids)
  and position_code = 'RP-FULL'
limit 1;

grant select on report_positions to authenticated;
grant select on report_positions to public;

select lives_ok(
  $$
    select public.rpc_activate_cycle(
      (select group_id from report_ids),
      (select cycle1_id from report_cycles),
      'dddddddd-dddd-4ddd-8ddd-ddddddddddc1'::uuid
    )
  $$,
  'activate cycle 1 before zero-history cutover'
);

create temporary table report_batch as
with draft as (
  select public.rpc_create_cutover_draft(
    (select group_id from report_ids),
    (select cutover_as_of from report_dates),
    0::bigint,
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01'::uuid
  ) as response
)
select
  (response ->> 'batchId')::uuid as batch_id,
  (response ->> 'version')::integer as batch_version
from draft;

grant select on report_batch to authenticated;
grant select on report_batch to public;

select is(
  (
    select (public.rpc_validate_cutover(
      (select group_id from report_ids),
      (select batch_id from report_batch),
      (select batch_version from report_batch),
      '11111111-1111-4111-8111-1111111111c0'::uuid
    ) ->> 'valid')::boolean
  ),
  true,
  'zero-history cutover validates'
);

update report_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from report_batch)
);

select lives_ok(
  $$
    select public.rpc_activate_cutover(
      (select group_id from report_ids),
      (select batch_id from report_batch),
      (
        select input_hash
        from public.cutover_batches
        where id = (select batch_id from report_batch)
      ),
      (select batch_version from report_batch),
      '22222222-2222-4222-8222-2222222222c1'::uuid
    )
  $$,
  'zero-history cutover activates group'
);

-- Seed contribution: total obligation 60000; pay 20000 => still to collect 40000.
select lives_ok(
  $$
    select public.rpc_record_contribution(
      (select group_id from report_ids),
      (select participant_id from report_participants),
      20000::bigint,
      (select activity_day from report_dates),
      'SEED-20000',
      null,
      '33333333-3333-4333-8333-3333333333c1'::uuid
    )
  $$,
  'seed contribution on activity day'
);

create temporary table report_borrowers as
select
  (public.rpc_create_borrower(
    (select group_id from report_ids),
    'participant'::public.borrower_kind,
    (select participant_id from report_participants),
    null,
    null,
    null,
    '44444444-4444-4444-8444-4444444444c1'::uuid
  ) ->> 'borrowerId')::uuid as borrower_id;

grant select on report_borrowers to authenticated;
grant select on report_borrowers to public;

create temporary table report_loan as
select public.rpc_issue_loan(
  (select group_id from report_ids),
  (select borrower_id from report_borrowers),
  'R-001',
  4000::bigint,
  (select activity_day from report_dates),
  'reporting loan',
  '55555555-5555-4555-8555-5555555555c1'::uuid
) as response;

grant select on report_loan to authenticated;
grant select on report_loan to public;

create temporary table report_award as
select public.rpc_confirm_award(
  (select group_id from report_ids),
  (select cycle1_id from report_cycles),
  array[(select full_id from report_positions)],
  (select activity_day from report_dates),
  'full share winner',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaac93'::uuid
) as response;

grant select on report_award to authenticated;
grant select on report_award to public;

select is(
  (
    select public.get_period_report(
      (select group_id from report_ids),
      (select cutover_as_of from report_dates),
      (select activity_day from report_dates)
    ) ->> 'reconciliationDifferencePkr'
  ),
  '0',
  'period report equation opening + in - out = closing'
);

select ok(
  (
    (
      select (
        public.get_period_report(
          (select group_id from report_ids),
          (select cutover_as_of from report_dates),
          (select activity_day from report_dates)
        ) ->> 'loanOutstandingPkr'
      )::bigint
    ) > 0
  ),
  'loanOutstandingPkr > 0 when open loan exists as of to_date'
);

select is(
  (
    select public.get_period_report(
      (select group_id from report_ids),
      (select cutover_as_of from report_dates),
      (select activity_day from report_dates)
    ) ->> 'loanOutstandingPkr'
  ),
  '4000',
  'loanOutstandingPkr equals open principal as of to_date'
);

select is(
  (
    select public.get_period_report(
      (select group_id from report_ids),
      (select cutover_as_of from report_dates),
      (select activity_day from report_dates)
    ) ->> 'stillToCollectPkr'
  ),
  '40000',
  'stillToCollectPkr reflects unpaid obligations (60000 - 20000)'
);

select is(
  (
    select public.get_period_report(
      (select group_id from report_ids),
      (select cutover_as_of from report_dates),
      (select activity_day from report_dates)
    ) ->> 'payoutOutstandingPkr'
  ),
  '60000',
  'payoutOutstandingPkr equals full entitlement before payouts'
);

-- As-of loan boundary (private helper; superuser after reset).
reset role;

select is(
  app_private.loan_outstanding_as_of(
    (select group_id from report_ids),
    (select cutover_as_of from report_dates)
  ),
  0::bigint,
  'loan outstanding as_of before disbursement is 0'
);

select is(
  app_private.loan_outstanding_as_of(
    (select group_id from report_ids),
    (select activity_day from report_dates)
  ),
  4000::bigint,
  'loan outstanding as_of on/after disbursement equals principal'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000c01',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

-- AC-REPORT-002: contribution on D1, reverse on D2.
create temporary table report_contrib_d1 as
select public.rpc_record_contribution(
  (select group_id from report_ids),
  (select participant_id from report_participants),
  1000::bigint,
  (select d1 from report_dates),
  'BOUNDARY-1000',
  null,
  '33333333-3333-4333-8333-3333333333c2'::uuid
) as response;

grant select on report_contrib_d1 to authenticated;
grant select on report_contrib_d1 to public;

create temporary table report_closing_d1 as
select
  (
    public.get_period_report(
      (select group_id from report_ids),
      (select cutover_as_of from report_dates),
      (select d1 from report_dates)
    ) ->> 'closingCashPkr'
  )::bigint as closing_cash_pkr,
  (
    public.get_period_report(
      (select group_id from report_ids),
      (select cutover_as_of from report_dates),
      (select d1 from report_dates)
    ) ->> 'periodIncomingPkr'
  )::bigint as period_incoming_pkr;

grant select on report_closing_d1 to authenticated;
grant select on report_closing_d1 to public;

select lives_ok(
  $$
    select public.rpc_reverse_financial_entry(
      (select group_id from report_ids),
      (select (response ->> 'ledgerEntryId')::uuid from report_contrib_d1),
      (select d2 from report_dates),
      'Reverse across report boundary',
      null,
      '55555555-5555-4555-8555-5555555555c2'::uuid
    )
  $$,
  'reverse contribution on D2 after D1 posting'
);

select is(
  (
    select public.get_period_report(
      (select group_id from report_ids),
      (select cutover_as_of from report_dates),
      (select d1 from report_dates)
    ) ->> 'closingCashPkr'
  ),
  (select closing_cash_pkr::text from report_closing_d1),
  'period ending D1 still includes contribution after later reversal'
);

select ok(
  (
    select (
      public.get_period_report(
        (select group_id from report_ids),
        (select cutover_as_of from report_dates),
        (select d1 from report_dates)
      ) ->> 'periodIncomingPkr'
    )::bigint
    >= 21000
  ),
  'period ending D1 still counts D1 contribution in incoming'
);

select is(
  (
    select public.get_period_report(
      (select group_id from report_ids),
      (select cutover_as_of from report_dates),
      (select d2 from report_dates)
    ) ->> 'closingCashPkr'
  ),
  ((select closing_cash_pkr from report_closing_d1) - 1000)::text,
  'period ending D2 reflects reversal in closing cash'
);

select is(
  (
    select public.get_period_report(
      (select group_id from report_ids),
      (select today from report_dates),
      (select today from report_dates)
    ) ->> 'reconciliationDifferencePkr'
  ),
  '0',
  'empty period (from=to, no activity) returns difference 0'
);

select throws_ok(
  $$
    select public.get_period_report(
      (select group_id from report_ids),
      (select cutover_as_of from report_dates),
      (select today from report_dates) + 1
    )
  $$,
  'P0001',
  'FUTURE_DATE',
  'future to_date is rejected'
);

-- Payout outstanding decreases after payout dated on/before as_of.
create temporary table report_payout_before as
select
  (
    public.get_period_report(
      (select group_id from report_ids),
      (select cutover_as_of from report_dates),
      (select d2 from report_dates)
    ) ->> 'payoutOutstandingPkr'
  )::bigint as outstanding_before;

grant select on report_payout_before to authenticated;
grant select on report_payout_before to public;

create temporary table report_beneficiary as
select id as beneficiary_id
from public.award_beneficiaries
where group_id = (select group_id from report_ids)
limit 1;

grant select on report_beneficiary to authenticated;
grant select on report_beneficiary to public;

select lives_ok(
  $$
    select public.rpc_record_payout(
      (select group_id from report_ids),
      (select beneficiary_id from report_beneficiary),
      5000::bigint,
      (select today from report_dates),
      'PAYOUT-5000',
      null,
      '66666666-6666-4666-8666-6666666666c1'::uuid
    )
  $$,
  'record payout on today'
);

select is(
  (
    select public.get_period_report(
      (select group_id from report_ids),
      (select cutover_as_of from report_dates),
      (select d2 from report_dates)
    ) ->> 'payoutOutstandingPkr'
  ),
  (select outstanding_before::text from report_payout_before),
  'payout outstanding as of before payout date unchanged'
);

select is(
  (
    select public.get_period_report(
      (select group_id from report_ids),
      (select cutover_as_of from report_dates),
      (select today from report_dates)
    ) ->> 'payoutOutstandingPkr'
  ),
  ((select outstanding_before from report_payout_before) - 5000)::text,
  'payout outstanding decreases after payout dated on/before as_of'
);

select finish();
rollback;
