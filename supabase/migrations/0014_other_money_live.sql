begin;

-- ---------------------------------------------------------------------------
-- Phase 8.1 — Live other income / expense RPC
-- Table other_transactions already exists from 0009_cutover.sql.
-- ---------------------------------------------------------------------------

create or replace function public.rpc_record_other_money(
  p_group_id uuid,
  p_kind public.other_money_kind,
  p_amount_pkr bigint,
  p_transaction_date date,
  p_reason text,
  p_reference text,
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
  v_other_id uuid;
  v_ledger_entry_id uuid;
  v_reason text;
  v_reference text;
  v_transaction_date date;
  v_ledger_kind public.ledger_kind;
  v_direction public.money_direction;
  v_cash_after bigint;
  v_result jsonb;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  if p_kind is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'kind');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  v_request_hash := app_private.request_hash(
    jsonb_build_object(
      'kind', p_kind,
      'amountPkr', p_amount_pkr,
      'transactionDate', p_transaction_date,
      'reason', p_reason,
      'reference', p_reference
    )
  );

  v_idempotency := app_private.idempotency_begin(
    p_group_id,
    v_actor,
    'other_money.record',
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

    if p_amount_pkr is null or p_amount_pkr <= 0 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'amountPkr');
    end if;

    v_reason := btrim(coalesce(p_reason, ''));
    if length(v_reason) not between 1 and 500 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'reason');
    end if;

    if p_reference is not null and length(btrim(p_reference)) > 120 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'reference');
    end if;

    v_reference := nullif(btrim(coalesce(p_reference, '')), '');

    v_transaction_date := app_private.validate_business_date(
      p_group_id,
      p_transaction_date,
      false
    );

    if p_kind = 'expense' then
      v_ledger_kind := 'other_expense'::public.ledger_kind;
      v_direction := 'out'::public.money_direction;
      -- Explicit check: post_ledger_entry may skip when cutover bypass is on.
      perform app_private.assert_sufficient_cash(p_group_id, p_amount_pkr);
    else
      v_ledger_kind := 'other_income'::public.ledger_kind;
      v_direction := 'in'::public.money_direction;
    end if;

    v_other_id := extensions.gen_random_uuid();
    v_ledger_entry_id := extensions.gen_random_uuid();

    insert into public.other_transactions (
      id,
      group_id,
      kind,
      amount_pkr,
      transaction_date,
      reason,
      reference,
      ledger_entry_id,
      created_by
    )
    values (
      v_other_id,
      p_group_id,
      p_kind,
      p_amount_pkr,
      v_transaction_date,
      v_reason::public.nonblank_text,
      v_reference,
      v_ledger_entry_id,
      v_actor
    );

    perform app_private.post_ledger_entry(
      p_group_id,
      v_actor,
      v_ledger_kind,
      v_direction,
      p_amount_pkr,
      v_transaction_date,
      v_reason,
      p_idempotency_key,
      null,
      null,
      null,
      null,
      v_other_id,
      null,
      null,
      null,
      v_ledger_entry_id
    );

    v_cash_after := app_private.current_cash_pkr(p_group_id);

    v_result := jsonb_build_object(
      'otherTransactionId', v_other_id,
      'ledgerEntryId', v_ledger_entry_id,
      'cashAfterPkr', v_cash_after::text,
      'replayed', false
    );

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
      'other_money.recorded',
      'other_transactions',
      v_other_id,
      null,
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

revoke all on function public.rpc_record_other_money(
  uuid,
  public.other_money_kind,
  bigint,
  date,
  text,
  text,
  uuid
) from public, anon;

grant execute on function public.rpc_record_other_money(
  uuid,
  public.other_money_kind,
  bigint,
  date,
  text,
  text,
  uuid
) to authenticated;

commit;
