begin;

create extension if not exists pgtap with schema extensions;
select plan(14);

select has_function(
  'app_private',
  'idempotency_begin',
  array['uuid', 'uuid', 'text', 'uuid', 'text'],
  'idempotency begin helper exists'
);
select has_function(
  'app_private',
  'validate_business_date',
  array['uuid', 'date', 'boolean', 'date'],
  'business date validator exists'
);
select has_function(
  'app_private',
  'create_ledger_reversal',
  array['uuid', 'uuid', 'uuid', 'date', 'text', 'uuid', 'uuid', 'boolean'],
  'ledger reversal helper exists'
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
    '00000000-0000-4000-8000-000000000201',
    'authenticated',
    'authenticated',
    'kernel-admin@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Kernel Admin"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '00000000-0000-4000-8000-000000000202',
    'authenticated',
    'authenticated',
    'kernel-operator@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Kernel Operator"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  );

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000201',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select lives_ok(
  $$
    select public.rpc_create_group(
      'Kernel Group',
      1000::bigint,
      12::smallint,
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa21'::uuid
    )
  $$,
  'bootstrap group for kernel tests'
);

create temporary table kernel_ids as
select group_id
from public.get_my_memberships()
limit 1;

reset role;

create temporary table kernel_dates as
select
  app_private.karachi_today() as today,
  (app_private.karachi_today() + 1) as tomorrow;

grant select on kernel_ids to authenticated;
grant select on kernel_dates to authenticated;

select is(
  app_private.group_lock_key((select group_id from kernel_ids)),
  app_private.group_lock_key((select group_id from kernel_ids)),
  'group lock key is deterministic'
);

select throws_ok(
  $$
    select app_private.validate_business_date(
      (select group_id from kernel_ids),
      (select tomorrow from kernel_dates),
      false
    )
  $$,
  'P0001',
  'FUTURE_DATE',
  'future business dates are rejected'
);

reset role;

insert into public.other_transactions (
  id,
  group_id,
  kind,
  amount_pkr,
  transaction_date,
  reason,
  ledger_entry_id,
  created_by
)
select
  '11111111-1111-4111-8111-111111111121'::uuid,
  group_id,
  'income',
  5000,
  (select today from kernel_dates),
  'Kernel income',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa21'::uuid,
  '00000000-0000-4000-8000-000000000201'::uuid
from kernel_ids;

do $$
declare
  v_group uuid;
  v_actor uuid := '00000000-0000-4000-8000-000000000201';
  v_other_id uuid := '11111111-1111-4111-8111-111111111121';
  v_ledger_id uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa21';
  v_hash text;
  v_begin jsonb;
  v_replay jsonb;
  v_entry public.ledger_entries%rowtype;
  v_reversal jsonb;
begin
  select group_id into strict v_group from kernel_ids;

  perform app_private.lock_group(v_group);

  v_hash := app_private.request_hash(
    jsonb_build_object('amountPkr', '5000', 'kind', 'other_income')
  );

  v_begin := app_private.idempotency_begin(
    v_group,
    v_actor,
    'test.other_income',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb21'::uuid,
    v_hash
  );

  if v_begin ->> 'status' <> 'new' then
    raise exception 'expected new idempotency record';
  end if;

  v_entry := app_private.post_ledger_entry(
    v_group,
    v_actor,
    'other_income',
    'in',
    5000,
    (select today from kernel_dates),
    'Kernel income',
    'cccccccc-cccc-4ccc-8ccc-cccccccccc21'::uuid,
    null,
    null,
    null,
    null,
    v_other_id,
    null,
    null,
    null,
    v_ledger_id
  );

  perform app_private.idempotency_finish_success(
    (v_begin ->> 'recordId')::uuid,
    jsonb_build_object(
      'ledgerEntryId', v_entry.id,
      'amountPkr', '5000'
    )
  );

  v_replay := app_private.idempotency_begin(
    v_group,
    v_actor,
    'test.other_income',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb21'::uuid,
    v_hash
  );

  if v_replay ->> 'status' <> 'replay' then
    raise exception 'expected replayed idempotency record';
  end if;

  begin
    perform app_private.idempotency_begin(
      v_group,
      v_actor,
      'test.other_income',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb21'::uuid,
      app_private.request_hash(
        jsonb_build_object('amountPkr', '1', 'kind', 'other_income')
      )
    );
    raise exception 'expected IDEMPOTENCY_KEY_REUSED';
  exception
    when others then
      if sqlerrm <> 'IDEMPOTENCY_KEY_REUSED' then
        raise;
      end if;
  end;

  begin
    perform app_private.assert_sufficient_cash(v_group, 9000::bigint);
    raise exception 'expected INSUFFICIENT_CASH';
  exception
    when others then
      if sqlerrm <> 'INSUFFICIENT_CASH' then
        raise;
      end if;
  end;

  v_reversal := app_private.create_ledger_reversal(
    v_group,
    v_actor,
    v_entry.id,
    (select today from kernel_dates),
    'Correcting seed income',
    'dddddddd-dddd-4ddd-8ddd-dddddddddd21'::uuid
  );

  if v_reversal ->> 'cashAfterPkr' <> '0' then
    raise exception 'expected zero cash after full reversal, got %',
      v_reversal ->> 'cashAfterPkr';
  end if;

  begin
    perform app_private.create_ledger_reversal(
      v_group,
      v_actor,
      v_entry.id,
      (select today from kernel_dates),
      'Second reversal',
      'dddddddd-dddd-4ddd-8ddd-dddddddddd22'::uuid
    );
    raise exception 'expected ALREADY_REVERSED';
  exception
    when others then
      if sqlerrm <> 'ALREADY_REVERSED' then
        raise;
      end if;
  end;
end;
$$;

select pass('idempotency replay, cash cap, and reversal chain behave correctly');

select throws_ok(
  $$
    select app_private.idempotency_begin(
      (select group_id from kernel_ids),
      '00000000-0000-4000-8000-000000000201'::uuid,
      'test.processing',
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee21'::uuid,
      app_private.request_hash('{"ok":true}'::jsonb)
    );
    select app_private.idempotency_begin(
      (select group_id from kernel_ids),
      '00000000-0000-4000-8000-000000000201'::uuid,
      'test.processing',
      'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee21'::uuid,
      app_private.request_hash('{"ok":true}'::jsonb)
    );
  $$,
  'P0001',
  'REQUEST_IN_PROGRESS',
  'in-flight idempotency key cannot be reused'
);

do $$
begin
  begin
    perform app_private.idempotency_begin(
      (select group_id from kernel_ids),
      '00000000-0000-4000-8000-000000000201'::uuid,
      'test.rollback',
      'ffffffff-ffff-4fff-8fff-ffffffffff21'::uuid,
      app_private.request_hash('{"rollback":true}'::jsonb)
    );
    raise exception 'force rollback';
  exception
    when others then
      null;
  end;
end;
$$;

select is(
  (
    select count(*)::integer
    from public.idempotency_records
    where key = 'ffffffff-ffff-4fff-8fff-ffffffffff21'
  ),
  0,
  'failed transaction rolls back idempotency processing row'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000201',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select throws_ok(
  $$
    select app_private.idempotency_begin(
      (select group_id from kernel_ids),
      '00000000-0000-4000-8000-000000000201'::uuid,
      'test.forbidden',
      'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa22'::uuid,
      repeat('a', 64)
    )
  $$,
  '42501',
  NULL,
  'authenticated role cannot execute private idempotency helper'
);

select throws_ok(
  $$
    select app_private.validate_business_date(
      (select group_id from kernel_ids),
      (select today from kernel_dates),
      false
    )
  $$,
  '42501',
  NULL,
  'authenticated role cannot execute private date validator'
);

select results_eq(
  $$
    select (public.get_command_status(
      (select group_id from kernel_ids),
      'test.other_income',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb21'::uuid
    ) ->> 'status')
  $$,
  $$
    values ('succeeded'::text)
  $$,
  'actor can read own command status'
);

select set_config(
  'request.jwt.claim.sub',
  '00000000-0000-4000-8000-000000000202',
  true
);

select throws_ok(
  $$
    select public.get_command_status(
      (select group_id from kernel_ids),
      'test.other_income',
      'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb21'::uuid
    )
  $$,
  'P0001',
  'FORBIDDEN',
  'non-member cannot read command status'
);

reset role;

select is(
  app_private.request_hash('{"b":1,"a":2}'::jsonb),
  app_private.request_hash('{"a":2,"b":1}'::jsonb),
  'request hash is key-order independent'
);

select finish();
rollback;
