begin;

-- ---------------------------------------------------------------------------
-- Phase 8.2 — Reversal-aware balances + Admin reverse/replace RPC
-- ---------------------------------------------------------------------------

-- A. Reversal-aware balance helpers

create or replace function app_private.ledger_entry_is_effective(
  p_ledger_entry_id uuid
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
  )
  and not exists (
    select 1
    from public.ledger_reversals reversal
    where reversal.original_entry_id = p_ledger_entry_id
  );
$$;

create or replace function app_private.snapshot_allocated_pkr(
  p_snapshot_id uuid
)
returns bigint
language plpgsql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_preview bigint := 0;
begin
  if to_regclass('pg_temp.tmp_cutover_alloc_preview') is not null then
    select coalesce(sum(preview.amount_pkr), 0)::bigint
    into v_preview
    from pg_temp.tmp_cutover_alloc_preview preview
    where preview.obligation_snapshot_id = p_snapshot_id;
  end if;

  return coalesce(
    (
      select sum(allocation.amount_pkr)
      from public.contribution_allocations allocation
      join public.contributions contribution
        on contribution.id = allocation.contribution_id
      where allocation.obligation_snapshot_id = p_snapshot_id
        and app_private.ledger_entry_is_effective(contribution.ledger_entry_id)
    ),
    0
  )::bigint + v_preview;
end;
$$;

create or replace function app_private.loan_outstanding_pkr(p_loan_id uuid)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select case
    when not exists (
      select 1
      from public.loans loan
      where loan.id = p_loan_id
    ) then 0::bigint
    when not app_private.ledger_entry_is_effective(
      (
        select loan.ledger_entry_id
        from public.loans loan
        where loan.id = p_loan_id
      )
    ) then 0::bigint
    else greatest(
      0,
      coalesce(
        (
          select loan.principal_pkr::bigint
          from public.loans loan
          where loan.id = p_loan_id
        ),
        0
      )
      - coalesce(
        (
          select sum(repayment.amount_pkr)::bigint
          from public.loan_repayments repayment
          where repayment.loan_id = p_loan_id
            and app_private.ledger_entry_is_effective(repayment.ledger_entry_id)
        ),
        0
      )
    )::bigint
  end;
$$;

create or replace function app_private.beneficiary_paid_pkr(p_beneficiary_id uuid)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select coalesce(sum(payout.amount_pkr), 0)::bigint
  from public.payouts payout
  where payout.award_beneficiary_id = p_beneficiary_id
    and app_private.ledger_entry_is_effective(payout.ledger_entry_id);
$$;

create or replace function app_private.award_paid_pkr(p_award_id uuid)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select coalesce(sum(payout.amount_pkr), 0)::bigint
  from public.payouts payout
  join public.award_beneficiaries beneficiary
    on beneficiary.id = payout.award_beneficiary_id
  where beneficiary.award_id = p_award_id
    and app_private.ledger_entry_is_effective(payout.ledger_entry_id);
$$;

create or replace function app_private.refresh_loan_status(p_loan_id uuid)
returns public.loan_status
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_loan public.loans%rowtype;
  v_outstanding bigint;
  v_status public.loan_status;
begin
  select *
  into v_loan
  from public.loans
  where id = p_loan_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'loanId');
  end if;

  -- Disbursement reversed: record remains but no effective principal.
  if not app_private.ledger_entry_is_effective(v_loan.ledger_entry_id) then
    v_status := 'open';
  else
    v_outstanding := app_private.loan_outstanding_pkr(p_loan_id);

    if v_outstanding = 0 then
      v_status := 'repaid';
    elsif v_outstanding < v_loan.principal_pkr::bigint then
      v_status := 'partial';
    else
      v_status := 'open';
    end if;
  end if;

  if v_status is distinct from v_loan.status then
    perform set_config('app.allow_loan_status_mutation', 'true', true);
    update public.loans
    set status = v_status
    where id = p_loan_id;
  end if;

  return v_status;
end;
$$;

-- B. Enhance assert / create reversal

create or replace function app_private.assert_entry_reversible(
  p_group_id uuid,
  p_original_entry_id uuid
)
returns public.ledger_entries
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_entry public.ledger_entries%rowtype;
begin
  if p_group_id is null or p_original_entry_id is null then
    perform app_private.raise_business_error('VALIDATION_FAILED');
  end if;

  select *
  into v_entry
  from public.ledger_entries
  where id = p_original_entry_id
    and group_id = p_group_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND');
  end if;

  if v_entry.kind = 'reversal' then
    perform app_private.raise_business_error('INVALID_STATE', 'originalEntryId');
  end if;

  if v_entry.kind = 'cutover_cash' then
    perform app_private.raise_business_error('INVALID_STATE', 'originalEntryId');
  end if;

  if exists (
    select 1
    from public.ledger_reversals reversal
    where reversal.original_entry_id = v_entry.id
  ) then
    perform app_private.raise_business_error('ALREADY_REVERSED');
  end if;

  if v_entry.contribution_id is not null
    and exists (
      select 1
      from public.contributions contribution
      where contribution.id = v_entry.contribution_id
        and contribution.cutover_batch_id is not null
    ) then
    perform app_private.raise_business_error('INVALID_STATE', 'originalEntryId');
  end if;

  if v_entry.loan_id is not null
    and exists (
      select 1
      from public.loans loan
      where loan.id = v_entry.loan_id
        and loan.cutover_batch_id is not null
    ) then
    perform app_private.raise_business_error('INVALID_STATE', 'originalEntryId');
  end if;

  if v_entry.loan_repayment_id is not null
    and exists (
      select 1
      from public.loan_repayments repayment
      where repayment.id = v_entry.loan_repayment_id
        and repayment.cutover_batch_id is not null
    ) then
    perform app_private.raise_business_error('INVALID_STATE', 'originalEntryId');
  end if;

  if v_entry.payout_id is not null
    and exists (
      select 1
      from public.payouts payout
      where payout.id = v_entry.payout_id
        and payout.cutover_batch_id is not null
    ) then
    perform app_private.raise_business_error('INVALID_STATE', 'originalEntryId');
  end if;

  -- Reject reversing a disbursement that still has effective repayments.
  if v_entry.kind = 'loan_disbursement'
    and v_entry.loan_id is not null
    and exists (
      select 1
      from public.loan_repayments repayment
      where repayment.loan_id = v_entry.loan_id
        and app_private.ledger_entry_is_effective(repayment.ledger_entry_id)
    ) then
    perform app_private.raise_business_error('INVALID_STATE', 'originalEntryId');
  end if;

  return v_entry;
end;
$$;

drop function if exists app_private.create_ledger_reversal(
  uuid,
  uuid,
  uuid,
  date,
  text,
  uuid
);

create or replace function app_private.create_ledger_reversal(
  p_group_id uuid,
  p_actor_user_id uuid,
  p_original_entry_id uuid,
  p_reversal_date date,
  p_reason text,
  p_idempotency_key uuid,
  p_replacement_idempotency_key uuid default null,
  p_skip_cash_assert boolean default false
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private, extensions
as $$
declare
  v_original public.ledger_entries%rowtype;
  v_reversal_id uuid := extensions.gen_random_uuid();
  v_reversal_entry_id uuid := extensions.gen_random_uuid();
  v_reversal_direction public.money_direction;
  v_date date;
  v_entry public.ledger_entries%rowtype;
begin
  if p_actor_user_id is null
    or p_idempotency_key is null
    or length(btrim(coalesce(p_reason, ''))) not between 1 and 500 then
    perform app_private.raise_business_error('VALIDATION_FAILED');
  end if;

  v_original := app_private.assert_entry_reversible(
    p_group_id,
    p_original_entry_id
  );
  v_date := app_private.validate_business_date(
    p_group_id,
    p_reversal_date,
    false
  );

  v_reversal_direction := case
    when v_original.direction = 'in' then 'out'::public.money_direction
    else 'in'::public.money_direction
  end;

  if v_reversal_direction = 'out'
    and not coalesce(p_skip_cash_assert, false) then
    perform app_private.assert_sufficient_cash(
      p_group_id,
      v_original.amount_pkr
    );
  end if;

  insert into public.ledger_reversals (
    id,
    group_id,
    original_entry_id,
    reversal_entry_id,
    reason,
    replacement_idempotency_key,
    created_by
  )
  values (
    v_reversal_id,
    p_group_id,
    v_original.id,
    v_reversal_entry_id,
    btrim(p_reason)::public.nonblank_text,
    p_replacement_idempotency_key,
    p_actor_user_id
  );

  insert into public.ledger_entries (
    id,
    group_id,
    kind,
    direction,
    amount_pkr,
    transaction_date,
    reversal_id,
    description,
    idempotency_key,
    created_by
  )
  values (
    v_reversal_entry_id,
    p_group_id,
    'reversal',
    v_reversal_direction,
    v_original.amount_pkr,
    v_date,
    v_reversal_id,
    left(('Reversal of ' || v_original.description), 500),
    p_idempotency_key,
    p_actor_user_id
  )
  returning * into v_entry;

  return jsonb_build_object(
    'reversalId', v_reversal_id,
    'reversalLedgerEntryId', v_entry.id,
    'originalLedgerEntryId', v_original.id,
    'cashAfterPkr', app_private.current_cash_pkr(p_group_id)::text
  );
end;
$$;

-- C. Public reverse / replace RPC

create or replace function app_private.jsonb_bigint(
  p_value jsonb,
  p_field text
)
returns bigint
language plpgsql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_text text;
  v_result bigint;
begin
  if p_value is null or p_value = 'null'::jsonb then
    perform app_private.raise_business_error('VALIDATION_FAILED', p_field);
  end if;

  if jsonb_typeof(p_value) = 'number' then
    v_text := p_value #>> '{}';
  elsif jsonb_typeof(p_value) = 'string' then
    v_text := btrim(p_value #>> '{}');
  else
    perform app_private.raise_business_error('VALIDATION_FAILED', p_field);
  end if;

  begin
    v_result := v_text::bigint;
  exception
    when others then
      perform app_private.raise_business_error('VALIDATION_FAILED', p_field);
  end;

  return v_result;
end;
$$;

create or replace function app_private.replacement_cash_delta_pkr(
  p_replacement jsonb
)
returns bigint
language plpgsql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_type text;
  v_amount bigint;
  v_kind text;
begin
  if p_replacement is null or p_replacement = 'null'::jsonb then
    return 0;
  end if;

  if jsonb_typeof(p_replacement) <> 'object' then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'replacement');
  end if;

  v_type := btrim(coalesce(p_replacement ->> 'type', ''));

  case v_type
    when 'contribution' then
      v_amount := app_private.jsonb_bigint(p_replacement -> 'amountPkr', 'amountPkr');
      return v_amount;
    when 'loanRepayment' then
      v_amount := app_private.jsonb_bigint(p_replacement -> 'amountPkr', 'amountPkr');
      return v_amount;
    when 'loanDisbursement' then
      v_amount := app_private.jsonb_bigint(p_replacement -> 'principalPkr', 'principalPkr');
      return -v_amount;
    when 'payout' then
      v_amount := app_private.jsonb_bigint(p_replacement -> 'amountPkr', 'amountPkr');
      return -v_amount;
    when 'otherMoney' then
      v_kind := btrim(coalesce(p_replacement ->> 'kind', ''));
      v_amount := app_private.jsonb_bigint(p_replacement -> 'amountPkr', 'amountPkr');
      if v_kind = 'income' then
        return v_amount;
      elsif v_kind = 'expense' then
        return -v_amount;
      else
        perform app_private.raise_business_error('VALIDATION_FAILED', 'kind');
      end if;
    else
      perform app_private.raise_business_error('VALIDATION_FAILED', 'replacement');
  end case;

  return 0;
end;
$$;

create or replace function app_private.assert_replacement_matches_kind(
  p_original_kind public.ledger_kind,
  p_replacement_type text
)
returns void
language plpgsql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
begin
  if not (
    (p_original_kind = 'contribution' and p_replacement_type = 'contribution')
    or (p_original_kind = 'loan_disbursement' and p_replacement_type = 'loanDisbursement')
    or (p_original_kind = 'loan_repayment' and p_replacement_type = 'loanRepayment')
    or (p_original_kind = 'award_payout' and p_replacement_type = 'payout')
    or (
      p_original_kind in ('other_income', 'other_expense')
      and p_replacement_type = 'otherMoney'
    )
  ) then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'replacement');
  end if;
end;
$$;

create or replace function public.rpc_reverse_financial_entry(
  p_group_id uuid,
  p_original_ledger_entry_id uuid,
  p_reversal_date date,
  p_reason text,
  p_replacement jsonb,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, extensions
as $$
declare
  v_actor uuid;
  v_group public.kameti_groups%rowtype;
  v_idempotency jsonb;
  v_record_id uuid;
  v_request_hash text;
  v_original public.ledger_entries%rowtype;
  v_reason text;
  v_reversal_date date;
  v_projected_cash bigint;
  v_replacement_key uuid;
  v_replacement_type text;
  v_reversal jsonb;
  v_replacement_response jsonb;
  v_replacement_entity_id uuid;
  v_loan_id uuid;
  v_award_id uuid;
  v_cash_after bigint;
  v_result jsonb;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  v_request_hash := app_private.request_hash(
    jsonb_build_object(
      'originalLedgerEntryId', p_original_ledger_entry_id,
      'reversalDate', p_reversal_date,
      'reason', p_reason,
      'replacement', coalesce(p_replacement, 'null'::jsonb)
    )
  );

  v_idempotency := app_private.idempotency_begin(
    p_group_id,
    v_actor,
    'ledger.reverse',
    p_idempotency_key,
    v_request_hash
  );

  if v_idempotency ->> 'status' = 'replay' then
    return coalesce(v_idempotency -> 'response', '{}'::jsonb)
      || jsonb_build_object('replayed', true);
  end if;

  v_record_id := (v_idempotency ->> 'recordId')::uuid;

  begin
    select * into v_group
    from public.kameti_groups
    where id = p_group_id
    for update;

    if not found then
      perform app_private.raise_business_error('NOT_FOUND');
    end if;

    if v_group.status <> 'active' then
      perform app_private.raise_business_error('INVALID_STATE', 'groupStatus');
    end if;

    v_reason := btrim(coalesce(p_reason, ''));
    if length(v_reason) not between 1 and 500 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'reason');
    end if;

    v_reversal_date := app_private.validate_business_date(
      p_group_id,
      p_reversal_date,
      false
    );

    v_original := app_private.assert_entry_reversible(
      p_group_id,
      p_original_ledger_entry_id
    );

    -- Optional replacement validation + cash projection.
    if p_replacement is not null and p_replacement <> 'null'::jsonb then
      if jsonb_typeof(p_replacement) <> 'object' then
        perform app_private.raise_business_error('VALIDATION_FAILED', 'replacement');
      end if;

      v_replacement_type := btrim(coalesce(p_replacement ->> 'type', ''));
      if v_replacement_type = '' then
        perform app_private.raise_business_error('VALIDATION_FAILED', 'replacement');
      end if;

      perform app_private.assert_replacement_matches_kind(
        v_original.kind,
        v_replacement_type
      );

      begin
        v_replacement_key := (p_replacement ->> 'idempotencyKey')::uuid;
      exception
        when others then
          perform app_private.raise_business_error(
            'VALIDATION_FAILED',
            'idempotencyKey'
          );
      end;

      if v_replacement_key is null then
        perform app_private.raise_business_error(
          'VALIDATION_FAILED',
          'idempotencyKey'
        );
      end if;
    end if;

    v_projected_cash := app_private.current_cash_pkr(p_group_id);

    if v_original.direction = 'in' then
      v_projected_cash := v_projected_cash - v_original.amount_pkr::bigint;
    else
      v_projected_cash := v_projected_cash + v_original.amount_pkr::bigint;
    end if;

    if p_replacement is not null and p_replacement <> 'null'::jsonb then
      v_projected_cash :=
        v_projected_cash + app_private.replacement_cash_delta_pkr(p_replacement);
    end if;

    if v_projected_cash < 0 then
      perform app_private.raise_business_error('INSUFFICIENT_CASH');
    end if;

    v_reversal := app_private.create_ledger_reversal(
      p_group_id,
      v_actor,
      v_original.id,
      v_reversal_date,
      v_reason,
      p_idempotency_key,
      v_replacement_key,
      true
    );

    -- Domain refresh after reverse (allocation/paid helpers are reversal-aware).
    if v_original.kind = 'loan_disbursement' and v_original.loan_id is not null then
      perform app_private.refresh_loan_status(v_original.loan_id);
    elsif v_original.kind = 'loan_repayment'
      and v_original.loan_repayment_id is not null then
      select repayment.loan_id
      into v_loan_id
      from public.loan_repayments repayment
      where repayment.id = v_original.loan_repayment_id;

      if v_loan_id is not null then
        perform app_private.refresh_loan_status(v_loan_id);
      end if;
    elsif v_original.kind = 'award_payout' and v_original.payout_id is not null then
      select beneficiary.award_id
      into v_award_id
      from public.payouts payout
      join public.award_beneficiaries beneficiary
        on beneficiary.id = payout.award_beneficiary_id
      where payout.id = v_original.payout_id;

      if v_award_id is not null then
        perform app_private.refresh_award_status(v_award_id);
      end if;
    end if;

    -- Optional atomic replacement via existing live RPCs.
    if p_replacement is not null and p_replacement <> 'null'::jsonb then
      case v_replacement_type
        when 'contribution' then
          v_replacement_response := public.rpc_record_contribution(
            p_group_id,
            (p_replacement ->> 'participantId')::uuid,
            app_private.jsonb_bigint(p_replacement -> 'amountPkr', 'amountPkr'),
            (p_replacement ->> 'transactionDate')::date,
            nullif(btrim(coalesce(p_replacement ->> 'reference', '')), ''),
            nullif(btrim(coalesce(p_replacement ->> 'notes', '')), ''),
            v_replacement_key
          );
          v_replacement_entity_id :=
            (v_replacement_response ->> 'contributionId')::uuid;

        when 'loanDisbursement' then
          v_replacement_response := public.rpc_issue_loan(
            p_group_id,
            (p_replacement ->> 'borrowerId')::uuid,
            btrim(coalesce(p_replacement ->> 'loanNumber', '')),
            app_private.jsonb_bigint(p_replacement -> 'principalPkr', 'principalPkr'),
            (p_replacement ->> 'disbursedOn')::date,
            nullif(btrim(coalesce(p_replacement ->> 'notes', '')), ''),
            v_replacement_key
          );
          v_replacement_entity_id :=
            (v_replacement_response ->> 'loanId')::uuid;

        when 'loanRepayment' then
          v_replacement_response := public.rpc_record_loan_repayment(
            p_group_id,
            (p_replacement ->> 'loanId')::uuid,
            app_private.jsonb_bigint(p_replacement -> 'amountPkr', 'amountPkr'),
            (p_replacement ->> 'transactionDate')::date,
            nullif(btrim(coalesce(p_replacement ->> 'reference', '')), ''),
            nullif(btrim(coalesce(p_replacement ->> 'notes', '')), ''),
            v_replacement_key
          );
          v_replacement_entity_id :=
            (v_replacement_response ->> 'repaymentId')::uuid;

        when 'payout' then
          v_replacement_response := public.rpc_record_payout(
            p_group_id,
            (p_replacement ->> 'awardBeneficiaryId')::uuid,
            app_private.jsonb_bigint(p_replacement -> 'amountPkr', 'amountPkr'),
            (p_replacement ->> 'transactionDate')::date,
            nullif(btrim(coalesce(p_replacement ->> 'reference', '')), ''),
            nullif(btrim(coalesce(p_replacement ->> 'notes', '')), ''),
            v_replacement_key
          );
          v_replacement_entity_id :=
            (v_replacement_response ->> 'payoutId')::uuid;

        when 'otherMoney' then
          v_replacement_response := public.rpc_record_other_money(
            p_group_id,
            (p_replacement ->> 'kind')::public.other_money_kind,
            app_private.jsonb_bigint(p_replacement -> 'amountPkr', 'amountPkr'),
            (p_replacement ->> 'transactionDate')::date,
            btrim(coalesce(p_replacement ->> 'reason', '')),
            nullif(btrim(coalesce(p_replacement ->> 'reference', '')), ''),
            v_replacement_key
          );
          v_replacement_entity_id :=
            (v_replacement_response ->> 'otherTransactionId')::uuid;

        else
          perform app_private.raise_business_error('VALIDATION_FAILED', 'replacement');
      end case;
    end if;

    v_cash_after := app_private.current_cash_pkr(p_group_id);

    v_result := jsonb_build_object(
      'reversalId', v_reversal ->> 'reversalId',
      'reversalLedgerEntryId', v_reversal ->> 'reversalLedgerEntryId',
      'cashAfterPkr', v_cash_after::text,
      'replayed', false
    );

    if v_replacement_entity_id is not null then
      v_result := v_result || jsonb_build_object(
        'replacementEntityId', v_replacement_entity_id
      );
    end if;

    perform app_private.idempotency_finish_success(v_record_id, v_result);

    insert into public.configuration_audit_events (
      group_id,
      actor_user_id,
      event_type,
      entity_table,
      entity_id,
      before_json,
      after_json,
      request_id
    )
    values (
      p_group_id,
      v_actor,
      'ledger.reversed',
      'ledger_reversals',
      (v_reversal ->> 'reversalId')::uuid,
      jsonb_build_object(
        'originalLedgerEntryId', v_original.id
      ),
      v_result,
      p_idempotency_key
    );

    return v_result;
  exception
    when sqlstate 'P0001' then
      perform app_private.idempotency_finish_failure(v_record_id, left(sqlerrm, 100));
      raise;
  end;
end;
$$;

revoke all on function app_private.ledger_entry_is_effective(uuid)
  from public, anon, authenticated;
revoke all on function app_private.refresh_loan_status(uuid)
  from public, anon, authenticated;
revoke all on function app_private.jsonb_bigint(jsonb, text)
  from public, anon, authenticated;
revoke all on function app_private.replacement_cash_delta_pkr(jsonb)
  from public, anon, authenticated;
revoke all on function app_private.assert_replacement_matches_kind(
  public.ledger_kind,
  text
) from public, anon, authenticated;
revoke all on function app_private.assert_entry_reversible(uuid, uuid)
  from public, anon, authenticated;
revoke all on function app_private.create_ledger_reversal(
  uuid,
  uuid,
  uuid,
  date,
  text,
  uuid,
  uuid,
  boolean
) from public, anon, authenticated;

revoke all on function public.rpc_reverse_financial_entry(
  uuid,
  uuid,
  date,
  text,
  jsonb,
  uuid
) from public, anon;

grant execute on function public.rpc_reverse_financial_entry(
  uuid,
  uuid,
  date,
  text,
  jsonb,
  uuid
) to authenticated;

commit;
