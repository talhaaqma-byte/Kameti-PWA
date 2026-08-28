begin;

-- ---------------------------------------------------------------------------
-- Phase 10.1 — As-of period report outstanding helpers
-- ---------------------------------------------------------------------------

-- A. As-of effective helper
-- True when the entry exists on/before as_of and has not been reversed by a
-- reversal ledger entry also dated on/before as_of. A later reversal must not
-- rewrite earlier as-of reports (AC-REPORT-002).

create or replace function app_private.ledger_entry_is_effective_as_of(
  p_ledger_entry_id uuid,
  p_as_of date
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select exists (
    select 1
    from public.ledger_entries entry
    where entry.id = p_ledger_entry_id
      and entry.transaction_date <= p_as_of
  )
  and not exists (
    select 1
    from public.ledger_reversals reversal
    join public.ledger_entries reversal_entry
      on reversal_entry.id = reversal.reversal_entry_id
    where reversal.original_entry_id = p_ledger_entry_id
      and reversal_entry.transaction_date <= p_as_of
  );
$$;

-- B.1 Loan outstanding as of

create or replace function app_private.loan_outstanding_as_of(
  p_group_id uuid,
  p_as_of date
)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select greatest(
    0,
    coalesce(
      (
        select sum(loan.principal_pkr)::bigint
        from public.loans loan
        where loan.group_id = p_group_id
          and loan.disbursed_on <= p_as_of
          and app_private.ledger_entry_is_effective_as_of(
            loan.ledger_entry_id,
            p_as_of
          )
      ),
      0
    )
    - coalesce(
      (
        select sum(repayment.amount_pkr)::bigint
        from public.loan_repayments repayment
        join public.loans loan
          on loan.id = repayment.loan_id
          and loan.group_id = repayment.group_id
        where repayment.group_id = p_group_id
          and repayment.transaction_date <= p_as_of
          and loan.disbursed_on <= p_as_of
          and app_private.ledger_entry_is_effective_as_of(
            loan.ledger_entry_id,
            p_as_of
          )
          and app_private.ledger_entry_is_effective_as_of(
            repayment.ledger_entry_id,
            p_as_of
          )
      ),
      0
    )
  )::bigint;
$$;

-- B.2 Payout outstanding as of

create or replace function app_private.payout_outstanding_as_of(
  p_group_id uuid,
  p_as_of date
)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select coalesce(
    (
      select sum(
        greatest(
          0,
          beneficiary.entitlement_pkr::bigint
            - coalesce(
              (
                select sum(payout.amount_pkr)::bigint
                from public.payouts payout
                where payout.award_beneficiary_id = beneficiary.id
                  and payout.group_id = beneficiary.group_id
                  and payout.transaction_date <= p_as_of
                  and app_private.ledger_entry_is_effective_as_of(
                    payout.ledger_entry_id,
                    p_as_of
                  )
              ),
              0
            )
        )
      )::bigint
      from public.award_beneficiaries beneficiary
      join public.awards award
        on award.id = beneficiary.award_id
        and award.group_id = beneficiary.group_id
      where beneficiary.group_id = p_group_id
        and award.confirmed_on <= p_as_of
    ),
    0
  )::bigint;
$$;

-- B.3 Still to collect as of

create or replace function app_private.still_to_collect_as_of(
  p_group_id uuid,
  p_as_of date
)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select coalesce(
    (
      select sum(
        greatest(
          0,
          snapshot.obligation_pkr::bigint
            - coalesce(
              (
                select sum(allocation.amount_pkr)::bigint
                from public.contribution_allocations allocation
                join public.contributions contribution
                  on contribution.id = allocation.contribution_id
                  and contribution.group_id = allocation.group_id
                where allocation.obligation_snapshot_id = snapshot.id
                  and allocation.group_id = snapshot.group_id
                  and app_private.ledger_entry_is_effective_as_of(
                    contribution.ledger_entry_id,
                    p_as_of
                  )
              ),
              0
            )
        )
      )::bigint
      from public.cycle_obligation_snapshots snapshot
      where snapshot.group_id = p_group_id
    ),
    0
  )::bigint;
$$;

-- D. Optional integrity: domain rows whose ledger_entry_id is missing/orphan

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
    coalesce(
      (
        select count(*)::bigint
        from (
          select contribution.ledger_entry_id
          from public.contributions contribution
          where contribution.group_id = p_group_id
            and not exists (
              select 1
              from public.ledger_entries entry
              where entry.id = contribution.ledger_entry_id
                and entry.group_id = contribution.group_id
            )
          union all
          select loan.ledger_entry_id
          from public.loans loan
          where loan.group_id = p_group_id
            and not exists (
              select 1
              from public.ledger_entries entry
              where entry.id = loan.ledger_entry_id
                and entry.group_id = loan.group_id
            )
          union all
          select repayment.ledger_entry_id
          from public.loan_repayments repayment
          where repayment.group_id = p_group_id
            and not exists (
              select 1
              from public.ledger_entries entry
              where entry.id = repayment.ledger_entry_id
                and entry.group_id = repayment.group_id
            )
          union all
          select payout.ledger_entry_id
          from public.payouts payout
          where payout.group_id = p_group_id
            and not exists (
              select 1
              from public.ledger_entries entry
              where entry.id = payout.ledger_entry_id
                and entry.group_id = payout.group_id
            )
          union all
          select other_txn.ledger_entry_id
          from public.other_transactions other_txn
          where other_txn.group_id = p_group_id
            and not exists (
              select 1
              from public.ledger_entries entry
              where entry.id = other_txn.ledger_entry_id
                and entry.group_id = other_txn.group_id
            )
        ) orphans
      ),
      0
    ) as orphan_domain_row_count;
$$;

-- C. Replace get_period_report with as-of outstanding fields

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
  v_loan_outstanding bigint;
  v_payout_outstanding bigint;
  v_still_to_collect bigint;
begin
  if p_from_date is null
    or p_to_date is null
    or p_from_date > p_to_date then
    perform app_private.raise_business_error('VALIDATION_FAILED');
  end if;

  -- Inclusive range longer than 366 days.
  if (p_to_date - p_from_date) > 365 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'dateRange');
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

  v_loan_outstanding := app_private.loan_outstanding_as_of(p_group_id, p_to_date);
  v_payout_outstanding := app_private.payout_outstanding_as_of(p_group_id, p_to_date);
  v_still_to_collect := app_private.still_to_collect_as_of(p_group_id, p_to_date);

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
    'loanOutstandingPkr', v_loan_outstanding::text,
    'payoutOutstandingPkr', v_payout_outstanding::text,
    'stillToCollectPkr', v_still_to_collect::text
  );
end;
$$;

-- E. Grants

revoke all on function app_private.ledger_entry_is_effective_as_of(uuid, date)
  from public, anon, authenticated;
revoke all on function app_private.loan_outstanding_as_of(uuid, date)
  from public, anon, authenticated;
revoke all on function app_private.payout_outstanding_as_of(uuid, date)
  from public, anon, authenticated;
revoke all on function app_private.still_to_collect_as_of(uuid, date)
  from public, anon, authenticated;
revoke all on function app_private.count_ledger_integrity_issues(uuid, date)
  from public, anon, authenticated;

revoke all on function public.get_period_report(uuid, date, date)
  from public, anon;

grant execute on function public.get_period_report(uuid, date, date)
  to authenticated;

commit;
