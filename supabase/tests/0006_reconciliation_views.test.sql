begin;

create extension if not exists pgtap with schema extensions;
select plan(12);

select has_function(
  'public',
  'get_reconciliation',
  array['uuid', 'date'],
  'get_reconciliation exists'
);
select has_function(
  'public',
  'get_period_report',
  array['uuid', 'date', 'date'],
  'get_period_report exists'
);
select has_view(
  'public',
  'reconciliation_summary',
  'reconciliation_summary view exists'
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
  '00000000-0000-4000-8000-000000000301',
  'authenticated',
  'authenticated',
  'recon-admin@example.test',
  '{"provider":"email","providers":["email"]}',
  '{"display_name":"Recon Admin"}',
  clock_timestamp(),
  clock_timestamp(),
  false,
  false
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000301',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Reconciliation Group',
      1000::bigint,
      12::smallint,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa31'::uuid
    )
  $$,
  'bootstrap group for reconciliation tests'
);

create temporary table recon_ids as
select group_id
from public.get_my_memberships()
limit 1;

reset role;

create temporary table recon_dates as
select
  app_private.karachi_today() as today,
  (app_private.karachi_today() - 2) as two_days_ago,
  (app_private.karachi_today() - 1) as yesterday;

grant select on recon_ids to authenticated;
grant select on recon_dates to authenticated;

do $$
declare
  v_group uuid;
  v_admin uuid := '00000000-0000-4000-8000-000000000301';
  v_yesterday date;
  v_two_days_ago date;
  v_today date;
begin
  select group_id into strict v_group from recon_ids;
  select two_days_ago, yesterday, today
  into strict v_two_days_ago, v_yesterday, v_today
  from recon_dates;

  perform app_private.post_ledger_entry(
    v_group,
    v_admin,
    'other_income',
    'in',
    1000,
    v_two_days_ago,
    'Opening income',
    'dddddddd-dddd-4ddd-8ddd-dddddddddd31'::uuid,
    null,
    null,
    null,
    null,
    '11111111-1111-4111-8111-111111111131'::uuid,
    null,
    null
  );

  perform app_private.post_ledger_entry(
    v_group,
    v_admin,
    'other_income',
    'in',
    500,
    v_yesterday,
    'Yesterday income',
    'dddddddd-dddd-4ddd-8ddd-dddddddddd32'::uuid,
    null,
    null,
    null,
    null,
    '22222222-2222-4222-8222-222222222221'::uuid,
    null,
    null
  );

  perform app_private.post_ledger_entry(
    v_group,
    v_admin,
    'other_expense',
    'out',
    200,
    v_today,
    'Today expense',
    'dddddddd-dddd-4ddd-8ddd-dddddddddd33'::uuid,
    null,
    null,
    null,
    null,
    '33333333-3333-4333-8333-333333333331'::uuid,
    null,
    null
  );
end;
$$;

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000301',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (
    select public.get_reconciliation(
      (select group_id from recon_ids),
      (select today from recon_dates)
    ) ->> 'equationDifferencePkr'
  ),
  '0',
  'reconciliation equation balances to zero'
);

select is(
  (
    select public.get_period_report(
      (select group_id from recon_ids),
      (select two_days_ago from recon_dates),
      (select today from recon_dates)
    ) ->> 'reconciliationDifferencePkr'
  ),
  '0',
  'period report opening plus net equals closing'
);

select results_eq(
  $$
    select cash_pkr
    from public.reconciliation_summary
    where group_id = (select group_id from recon_ids)
  $$,
  $$
    select cash_pkr
    from public.get_cash_as_of(
      (select group_id from recon_ids),
      (select today from recon_dates)
    )
  $$,
  'reconciliation_summary cash matches get_cash_as_of today'
);

select results_eq(
  $$
    select cash_pkr
    from public.get_cash_as_of(
      (select group_id from recon_ids),
      (select yesterday from recon_dates)
    )
  $$,
  $$
    values (1500::bigint)
  $$,
  'as-of cash excludes later dated entries'
);

select is(
  (
    select (
      public.get_period_report(
        (select group_id from recon_ids),
        (select yesterday from recon_dates),
        (select today from recon_dates)
      ) -> 'categories'
    )::jsonb @> jsonb_build_array(
      jsonb_build_object(
        'kind', 'other_income',
        'direction', 'in',
        'amountPkr', '500',
        'entryCount', 1
      ),
      jsonb_build_object(
        'kind', 'other_expense',
        'direction', 'out',
        'amountPkr', '200',
        'entryCount', 1
      )
    )
  ),
  true,
  'period report exposes category totals for the range'
);

select is(
  (
    select public.get_reconciliation(
      (select group_id from recon_ids),
      (select today from recon_dates)
    ) ->> 'orphanLedgerEntryCount'
  ),
  '0',
  'reconciliation reports zero orphan ledger entries'
);

select throws_ok(
  $$
    select public.get_reconciliation(
      (select group_id from recon_ids),
      (select today from recon_dates) + 1
    )
  $$,
  'P0001',
  'FUTURE_DATE',
  'future reconciliation date is rejected'
);

select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000999',
  true
);

select throws_ok(
  $$
    select public.get_reconciliation(
      (select group_id from recon_ids),
      (select today from recon_dates)
    )
  $$,
  'P0001',
  'FORBIDDEN',
  'outsider cannot read reconciliation'
);

select finish();
rollback;
