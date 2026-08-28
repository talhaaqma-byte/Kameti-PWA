begin;

create extension if not exists pgtap with schema extensions;
select plan(21);

select has_function(
  'public',
  'rpc_create_borrower',
  array['uuid', 'borrower_kind', 'uuid', 'text', 'text', 'text', 'uuid'],
  'rpc_create_borrower exists'
);

select has_function(
  'public',
  'rpc_issue_loan',
  array['uuid', 'uuid', 'text', 'bigint', 'date', 'text', 'uuid'],
  'rpc_issue_loan exists'
);

select has_function(
  'public',
  'rpc_record_loan_repayment',
  array['uuid', 'uuid', 'bigint', 'date', 'text', 'text', 'uuid'],
  'rpc_record_loan_repayment exists'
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
    '00000000-0000-4000-8000-000000000801',
    'authenticated',
    'authenticated',
    'loan-admin@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Loan Admin"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000802',
    'authenticated',
    'authenticated',
    'loan-operator@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Loan Operator"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  );

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000801',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Loan Group',
      1000::bigint,
      2::smallint,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa81'::uuid
    )
  $$,
  'bootstrap group for live loan tests'
);

create temporary table loan_ids as
select group_id
from public.get_my_memberships()
limit 1;

reset role;

create temporary table loan_dates as
select
  app_private.karachi_today() as today,
  (app_private.karachi_today() - 29) as cycle1_start,
  app_private.karachi_today() as cycle1_end;

grant select on loan_dates to authenticated;
grant select on loan_dates to public;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000801',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

create temporary table loan_ids_auth as
select group_id from loan_ids;

drop table loan_ids;

alter table loan_ids_auth rename to loan_ids;

grant select on loan_ids to authenticated;
grant select on loan_ids to public;

select lives_ok(
  $$
    select public.rpc_create_cycle(
      (select group_id from loan_ids),
      1::smallint,
      (select cycle1_start from loan_dates),
      (select cycle1_end from loan_dates),
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb81'::uuid
    )
  $$,
  'create cycle 1 for loan fixture'
);

create temporary table loan_participants as
select
  (public.rpc_create_participant(
    (select group_id from loan_ids),
    'Loan Owner',
    '+923001118801',
    'LN-01',
    1::smallint,
    '[{"positionCode":"LN-A","dailyRatePkr":"1000"}]'::jsonb,
    'cccccccc-cccc-4ccc-8ccc-cccccccccc81'::uuid
  ) ->> 'participantId')::uuid as participant_id;

grant select on loan_participants to authenticated;
grant select on loan_participants to public;

create temporary table loan_cycle1 as
select id as cycle1_id
from public.cycles
where group_id = (select group_id from loan_ids)
  and cycle_no = 1;

grant select on loan_cycle1 to authenticated;
grant select on loan_cycle1 to public;

select lives_ok(
  $$
    select public.rpc_activate_cycle(
      (select group_id from loan_ids),
      (select cycle1_id from loan_cycle1),
      'dddddddd-dddd-4ddd-8ddd-dddddddddd81'::uuid
    )
  $$,
  'activate cycle 1 before zero-history cutover'
);

create temporary table loan_batch as
with draft as (
  select public.rpc_create_cutover_draft(
    (select group_id from loan_ids),
    (select today from loan_dates),
    0::bigint,
    'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee81'::uuid
  ) as response
)
select
  (response ->> 'batchId')::uuid as batch_id,
  (response ->> 'version')::integer as batch_version
from draft;

grant select on loan_batch to authenticated;
grant select on loan_batch to public;

select is(
  (
    select (public.rpc_validate_cutover(
      (select group_id from loan_ids),
      (select batch_id from loan_batch),
      (select batch_version from loan_batch),
      '11111111-1111-4111-8111-111111111180'::uuid
    ) ->> 'valid')::boolean
  ),
  true,
  'zero-history cutover with declared cash 0 validates'
);

update loan_batch
set batch_version = (
  select version from public.cutover_batches where id = (select batch_id from loan_batch)
);

select lives_ok(
  $$
    select public.rpc_activate_cutover(
      (select group_id from loan_ids),
      (select batch_id from loan_batch),
      (
        select input_hash
        from public.cutover_batches
        where id = (select batch_id from loan_batch)
      ),
      (select batch_version from loan_batch),
      '22222222-2222-4222-8222-222222222281'::uuid
    )
  $$,
  'zero-history cutover activates group'
);

-- Seed cash via contribution so loans can be issued.
select lives_ok(
  $$
    select public.rpc_record_contribution(
      (select group_id from loan_ids),
      (select participant_id from loan_participants),
      30000::bigint,
      (select today from loan_dates),
      'SEED-30000',
      null,
      '33333333-3333-4333-8333-333333333381'::uuid
    )
  $$,
  'seed contribution cash for loan issuance'
);

create temporary table loan_borrowers as
select
  (public.rpc_create_borrower(
    (select group_id from loan_ids),
    'participant'::public.borrower_kind,
    (select participant_id from loan_participants),
    null,
    null,
    null,
    '44444444-4444-4444-8444-444444444481'::uuid
  ) ->> 'borrowerId')::uuid as participant_borrower_id,
  (public.rpc_create_borrower(
    (select group_id from loan_ids),
    'external'::public.borrower_kind,
    null,
    'External Borrower',
    '+923001118802',
    'external note',
    '44444444-4444-4444-8444-444444444482'::uuid
  ) ->> 'borrowerId')::uuid as external_borrower_id;

grant select on loan_borrowers to authenticated;
grant select on loan_borrowers to public;

select ok(
  (select participant_borrower_id is not null from loan_borrowers),
  'create participant borrower'
);

select ok(
  (select external_borrower_id is not null from loan_borrowers),
  'create external borrower'
);

create temporary table loan_issue1 as
select public.rpc_issue_loan(
  (select group_id from loan_ids),
  (select participant_borrower_id from loan_borrowers),
  'L-001',
  10000::bigint,
  (select today from loan_dates),
  'first loan',
  '55555555-5555-4555-8555-555555555581'::uuid
) as response;

grant select on loan_issue1 to authenticated;
grant select on loan_issue1 to public;

select is(
  (select response ->> 'cashAfterPkr' from loan_issue1),
  '20000',
  'issue loan reduces cash by principal'
);

create temporary table loan_issue2 as
select public.rpc_issue_loan(
  (select group_id from loan_ids),
  (select participant_borrower_id from loan_borrowers),
  'L-002',
  5000::bigint,
  (select today from loan_dates),
  null,
  '55555555-5555-4555-8555-555555555582'::uuid
) as response;

grant select on loan_issue2 to authenticated;
grant select on loan_issue2 to public;

select is(
  (
    select count(*)::integer
    from public.loans
    where group_id = (select group_id from loan_ids)
      and borrower_id = (select participant_borrower_id from loan_borrowers)
      and status = 'open'
  ),
  2,
  'multiple open loans allowed for same borrower'
);

select throws_ok(
  $$
    select public.rpc_issue_loan(
      (select group_id from loan_ids),
      (select external_borrower_id from loan_borrowers),
      'L-OVER',
      20001::bigint,
      (select today from loan_dates),
      null,
      '55555555-5555-4555-8555-555555555583'::uuid
    )
  $$,
  'P0001',
  'INSUFFICIENT_CASH',
  'issue exceeding cash raises INSUFFICIENT_CASH'
);

create temporary table loan_repay_partial as
select public.rpc_record_loan_repayment(
  (select group_id from loan_ids),
  (select (response ->> 'loanId')::uuid from loan_issue1),
  4000::bigint,
  (select today from loan_dates),
  'PARTIAL-4000',
  null,
  '66666666-6666-4666-8666-666666666681'::uuid
) as response;

grant select on loan_repay_partial to authenticated;
grant select on loan_repay_partial to public;

select is(
  (select response ->> 'outstandingAfterPkr' from loan_repay_partial),
  '6000',
  'partial repayment updates outstanding'
);

select is(
  (
    select status::text
    from public.loans
    where id = (select (response ->> 'loanId')::uuid from loan_issue1)
  ),
  'partial',
  'partial repayment sets loan status to partial'
);

select throws_ok(
  $$
    select public.rpc_record_loan_repayment(
      (select group_id from loan_ids),
      (select (response ->> 'loanId')::uuid from loan_issue1),
      6001::bigint,
      (select today from loan_dates),
      'OVER',
      null,
      '66666666-6666-4666-8666-666666666682'::uuid
    )
  $$,
  'P0001',
  'REPAYMENT_EXCEEDS_OUTSTANDING',
  'over-repayment raises REPAYMENT_EXCEEDS_OUTSTANDING'
);

create temporary table loan_repay_full as
select public.rpc_record_loan_repayment(
  (select group_id from loan_ids),
  (select (response ->> 'loanId')::uuid from loan_issue1),
  6000::bigint,
  (select today from loan_dates),
  'FULL-6000',
  null,
  '66666666-6666-4666-8666-666666666683'::uuid
) as response;

grant select on loan_repay_full to authenticated;
grant select on loan_repay_full to public;

select is(
  (select response ->> 'status' from loan_repay_full),
  'repaid',
  'full repayment sets status repaid'
);

select is(
  (
    select public.rpc_issue_loan(
      (select group_id from loan_ids),
      (select external_borrower_id from loan_borrowers),
      'L-IDEM',
      3000::bigint,
      (select today from loan_dates),
      null,
      '55555555-5555-4555-8555-555555555584'::uuid
    ) ->> 'loanId'
  ),
  (
    select public.rpc_issue_loan(
      (select group_id from loan_ids),
      (select external_borrower_id from loan_borrowers),
      'L-IDEM',
      3000::bigint,
      (select today from loan_dates),
      null,
      '55555555-5555-4555-8555-555555555584'::uuid
    ) ->> 'loanId'
  ),
  'idempotent issue replay returns same loanId'
);

select is(
  (
    select public.rpc_issue_loan(
      (select group_id from loan_ids),
      (select external_borrower_id from loan_borrowers),
      'L-IDEM',
      3000::bigint,
      (select today from loan_dates),
      null,
      '55555555-5555-4555-8555-555555555584'::uuid
    ) ->> 'replayed'
  )::boolean,
  true,
  'idempotent issue replay sets replayed true'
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
  '11111111-1111-4111-8111-111111111181',
  (select group_id from loan_ids),
  '00000000-0000-4000-8000-000000000802',
  'operator',
  true,
  '00000000-0000-4000-8000-000000000801',
  '00000000-0000-4000-8000-000000000801'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000802',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

create temporary table loan_operator as
select public.rpc_issue_loan(
  (select group_id from loan_ids),
  (select external_borrower_id from loan_borrowers),
  'L-OP',
  2000::bigint,
  (select today from loan_dates),
  null,
  '55555555-5555-4555-8555-555555555585'::uuid
) as issue_response;

grant select on loan_operator to authenticated;
grant select on loan_operator to public;

select lives_ok(
  $$
    select public.rpc_record_loan_repayment(
      (select group_id from loan_ids),
      (select (issue_response ->> 'loanId')::uuid from loan_operator),
      500::bigint,
      (select today from loan_dates),
      'OP-REPAY',
      null,
      '66666666-6666-4666-8666-666666666684'::uuid
    )
  $$,
  'operator can issue and repay loans'
);

select * from finish();
rollback;
