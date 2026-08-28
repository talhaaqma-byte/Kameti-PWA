begin;

create or replace function app_private.opening_cash_pkr(
  p_group_id uuid,
  p_from_date date
)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select coalesce(
    sum(
      case
        when entry.direction = 'in' then entry.amount_pkr
        else -entry.amount_pkr
      end
    ),
    0
  )::bigint
  from public.ledger_entries entry
  where entry.group_id = p_group_id
    and entry.transaction_date < p_from_date;
$$;

create or replace function app_private.ledger_category_totals(
  p_group_id uuid,
  p_from_date date,
  p_to_date date
)
returns table (
  kind public.ledger_kind,
  direction public.money_direction,
  total_pkr bigint,
  entry_count bigint
)
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select
    entry.kind,
    entry.direction,
    coalesce(sum(entry.amount_pkr), 0)::bigint as total_pkr,
    count(*)::bigint as entry_count
  from public.ledger_entries entry
  where entry.group_id = p_group_id
    and entry.transaction_date between p_from_date and p_to_date
  group by entry.kind, entry.direction
  order by entry.kind, entry.direction;
$$;

create or replace function app_private.count_ledger_integrity_issues(
  p_group_id uuid,
  p_as_of_date date
)
returns table (
  orphan_ledger_entry_count bigint,
  ledger_source_mismatch_count bigint,
  orphan_domain_row_count bigint
)
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select
    coalesce(
      (
        select count(*)::bigint
        from public.ledger_entries reversal_entry
        where reversal_entry.group_id = p_group_id
          and reversal_entry.transaction_date <= p_as_of_date
          and reversal_entry.kind = 'reversal'
          and not exists (
            select 1
            from public.ledger_reversals reversal
            where reversal.group_id = reversal_entry.group_id
              and reversal.id = reversal_entry.reversal_id
              and reversal.reversal_entry_id = reversal_entry.id
          )
      ),
      0
    ) as orphan_ledger_entry_count,
    coalesce(
      (
        select count(*)::bigint
        from public.ledger_reversals reversal
        join public.ledger_entries original_entry
          on original_entry.id = reversal.original_entry_id
          and original_entry.group_id = reversal.group_id
        join public.ledger_entries reversal_entry
          on reversal_entry.id = reversal.reversal_entry_id
          and reversal_entry.group_id = reversal.group_id
        where reversal.group_id = p_group_id
          and reversal_entry.transaction_date <= p_as_of_date
          and (
            original_entry.amount_pkr <> reversal_entry.amount_pkr
            or original_entry.direction = reversal_entry.direction
            or reversal_entry.kind <> 'reversal'
          )
      ),
      0
    ) as ledger_source_mismatch_count,
    0::bigint as orphan_domain_row_count;
$$;

create or replace view public.reconciliation_summary
with (security_invoker = true)
as
select
  entry.group_id,
  coalesce(
    sum(case when entry.direction = 'in' then entry.amount_pkr else 0 end),
    0
  )::bigint as incoming_pkr,
  coalesce(
    sum(case when entry.direction = 'out' then entry.amount_pkr else 0 end),
    0
  )::bigint as outgoing_pkr,
  coalesce(
    sum(
      case
        when entry.direction = 'in' then entry.amount_pkr
        else -entry.amount_pkr
      end
    ),
    0
  )::bigint as cash_pkr,
  (
    coalesce(
      sum(case when entry.direction = 'in' then entry.amount_pkr else 0 end),
      0
    )
    - coalesce(
      sum(case when entry.direction = 'out' then entry.amount_pkr else 0 end),
      0
    )
    - coalesce(
      sum(
        case
          when entry.direction = 'in' then entry.amount_pkr
          else -entry.amount_pkr
        end
      ),
      0
    )
  )::bigint as equation_difference_pkr
from public.ledger_entries entry
group by entry.group_id;

create or replace function public.get_reconciliation(
  p_group_id uuid,
  p_as_of_date date
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_incoming bigint;
  v_outgoing bigint;
  v_cash bigint;
  v_declared_cutover bigint;
  v_orphan_ledger bigint;
  v_source_mismatch bigint;
  v_orphan_domain bigint;
begin
  if p_as_of_date is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'asOfDate');
  end if;

  if p_as_of_date > app_private.karachi_today() then
    perform app_private.raise_business_error('FUTURE_DATE', 'asOfDate');
  end if;

  perform app_private.require_group_role(
    p_group_id,
    array['admin', 'operator']::public.app_role[]
  );

  select totals.incoming_pkr, totals.outgoing_pkr, totals.cash_pkr
  into v_incoming, v_outgoing, v_cash
  from public.get_cash_as_of(p_group_id, p_as_of_date) totals;

  select declared.declared_cutover_cash_pkr
  into v_declared_cutover
  from app_private.declared_cutover_cash_pkr(p_group_id) declared;

  select
    integrity.orphan_ledger_entry_count,
    integrity.ledger_source_mismatch_count,
    integrity.orphan_domain_row_count
  into v_orphan_ledger, v_source_mismatch, v_orphan_domain
  from app_private.count_ledger_integrity_issues(
    p_group_id,
    p_as_of_date
  ) integrity;

  return jsonb_build_object(
    'asOfDate', p_as_of_date,
    'incomingPkr', v_incoming::text,
    'outgoingPkr', v_outgoing::text,
    'cashPkr', v_cash::text,
    'declaredCutoverCashPkr',
      case
        when v_declared_cutover is null then null
        else v_declared_cutover::text
      end,
    'equationDifferencePkr',
      (v_incoming - v_outgoing - v_cash)::text,
    'orphanLedgerEntryCount', v_orphan_ledger,
    'ledgerSourceMismatchCount', v_source_mismatch,
    'orphanDomainRowCount', v_orphan_domain
  );
end;
$$;

create or replace function public.get_period_report(
  p_group_id uuid,
  p_from_date date,
  p_to_date date
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_opening bigint;
  v_closing bigint;
  v_period_in bigint;
  v_period_out bigint;
  v_categories jsonb;
begin
  if p_from_date is null
    or p_to_date is null
    or p_from_date > p_to_date then
    perform app_private.raise_business_error('VALIDATION_FAILED');
  end if;

  if p_to_date > app_private.karachi_today() then
    perform app_private.raise_business_error('FUTURE_DATE', 'toDate');
  end if;

  perform app_private.require_group_role(
    p_group_id,
    array['admin', 'operator']::public.app_role[]
  );

  v_opening := app_private.opening_cash_pkr(p_group_id, p_from_date);

  select totals.cash_pkr
  into v_closing
  from public.get_cash_as_of(p_group_id, p_to_date) totals;

  select
    coalesce(sum(case when entry.direction = 'in' then entry.amount_pkr else 0 end), 0),
    coalesce(sum(case when entry.direction = 'out' then entry.amount_pkr else 0 end), 0)
  into v_period_in, v_period_out
  from public.ledger_entries entry
  where entry.group_id = p_group_id
    and entry.transaction_date between p_from_date and p_to_date;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'kind', category.kind,
        'direction', category.direction,
        'amountPkr', category.total_pkr::text,
        'entryCount', category.entry_count
      )
      order by category.kind, category.direction
    ),
    '[]'::jsonb
  )
  into v_categories
  from app_private.ledger_category_totals(
    p_group_id,
    p_from_date,
    p_to_date
  ) category;

  return jsonb_build_object(
    'fromDate', p_from_date,
    'toDate', p_to_date,
    'openingCashPkr', v_opening::text,
    'closingCashPkr', v_closing::text,
    'periodIncomingPkr', v_period_in::text,
    'periodOutgoingPkr', v_period_out::text,
    'periodNetPkr', (v_period_in - v_period_out)::text,
    'reconciliationDifferencePkr',
      (v_opening + (v_period_in - v_period_out) - v_closing)::text,
    'categories', v_categories,
    'loanOutstandingPkr', '0',
    'payoutOutstandingPkr', '0'
  );
end;
$$;

create or replace function app_private.declared_cutover_cash_pkr(p_group_id uuid)
returns table (declared_cutover_cash_pkr bigint)
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select null::bigint as declared_cutover_cash_pkr
  where p_group_id is not null;
$$;

revoke all on function app_private.opening_cash_pkr(uuid, date)
  from public, anon, authenticated;
revoke all on function app_private.ledger_category_totals(uuid, date, date)
  from public, anon, authenticated;
revoke all on function app_private.count_ledger_integrity_issues(uuid, date)
  from public, anon, authenticated;
revoke all on function app_private.declared_cutover_cash_pkr(uuid)
  from public, anon, authenticated;

revoke all on function public.get_reconciliation(uuid, date)
  from public, anon;
revoke all on function public.get_period_report(uuid, date, date)
  from public, anon;

grant select on public.reconciliation_summary to authenticated;
grant execute on function public.get_reconciliation(uuid, date)
  to authenticated;
grant execute on function public.get_period_report(uuid, date, date)
  to authenticated;

commit;
