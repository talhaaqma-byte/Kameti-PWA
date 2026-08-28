begin;

create extension if not exists pgtap with schema extensions;

-- Catalog-only security audit (no fixtures). Unique plan for suite 0017.
select plan(12);

-- Sample public RPCs are SECURITY DEFINER
select is(
  (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.oid = 'public.rpc_record_contribution(uuid, uuid, bigint, date, text, text, uuid)'::regprocedure
  ),
  true,
  'rpc_record_contribution is SECURITY DEFINER'
);

select is(
  (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.oid = 'public.rpc_reverse_financial_entry(uuid, uuid, date, text, jsonb, uuid)'::regprocedure
  ),
  true,
  'rpc_reverse_financial_entry is SECURITY DEFINER'
);

select is(
  (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.oid = 'public.rpc_record_other_money(uuid, public.other_money_kind, bigint, date, text, text, uuid)'::regprocedure
  ),
  true,
  'rpc_record_other_money is SECURITY DEFINER'
);

-- Sample functions pin search_path via proconfig
select ok(
  (
    select coalesce(p.proconfig, array[]::text[])
    from pg_proc p
    where p.oid = 'public.rpc_record_contribution(uuid, uuid, bigint, date, text, text, uuid)'::regprocedure
  )::text like '%search_path%',
  'rpc_record_contribution has search_path in proconfig'
);

select ok(
  (
    select coalesce(p.proconfig, array[]::text[])
    from pg_proc p
    where p.oid = 'public.rpc_reverse_financial_entry(uuid, uuid, date, text, jsonb, uuid)'::regprocedure
  )::text like '%search_path%',
  'rpc_reverse_financial_entry has search_path in proconfig'
);

select ok(
  (
    select coalesce(p.proconfig, array[]::text[])
    from pg_proc p
    where p.oid = 'app_private.raise_business_error(text, text)'::regprocedure
  )::text like '%search_path%',
  'app_private.raise_business_error has search_path in proconfig'
);

-- FORCE RLS on key financial tables
select is(
  (
    select relforcerowsecurity
    from pg_class
    where oid = 'public.ledger_entries'::regclass
  ),
  true,
  'FORCE RLS enabled on ledger_entries'
);

select is(
  (
    select relforcerowsecurity
    from pg_class
    where oid = 'public.contributions'::regclass
  ),
  true,
  'FORCE RLS enabled on contributions'
);

select is(
  (
    select relforcerowsecurity
    from pg_class
    where oid = 'public.loans'::regclass
  ),
  true,
  'FORCE RLS enabled on loans'
);

-- authenticated must not execute private helpers (grants smoke)
select is(
  has_function_privilege(
    'authenticated',
    'app_private.raise_business_error(text, text)',
    'execute'
  ),
  false,
  'authenticated cannot execute app_private.raise_business_error'
);

select is(
  has_function_privilege(
    'authenticated',
    'app_private.group_lock_key(uuid)',
    'execute'
  ),
  false,
  'authenticated cannot execute app_private.group_lock_key'
);

select is(
  has_function_privilege(
    'authenticated',
    'app_private.karachi_today()',
    'execute'
  ),
  false,
  'authenticated cannot execute app_private.karachi_today'
);

select * from finish();
rollback;
