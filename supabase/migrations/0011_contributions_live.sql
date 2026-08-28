begin;

-- ---------------------------------------------------------------------------
-- Phase 5.1 — Live contribution posting
-- Tables/allocator/ledger helpers already exist from 0009/0010.
-- ---------------------------------------------------------------------------

create or replace function app_private.clear_contribution_alloc_preview()
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
begin
  if to_regclass('pg_temp.tmp_cutover_alloc_preview') is not null then
    truncate table pg_temp.tmp_cutover_alloc_preview;
  end if;
end;
$$;

create or replace function app_private.build_contribution_allocations_json(
  p_contribution_id uuid
)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'cycleId', allocation.cycle_id,
        'positionId', allocation.position_id,
        'amountPkr', allocation.amount_pkr::text,
        'allocationOrder', allocation.allocation_order
      )
      order by allocation.allocation_order, allocation.id
    ),
    '[]'::jsonb
  )
  from public.contribution_allocations allocation
  where allocation.contribution_id = p_contribution_id;
$$;

create or replace function app_private.build_preview_allocations_json()
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_result jsonb;
begin
  if to_regclass('pg_temp.tmp_cutover_alloc_preview') is null then
    return '[]'::jsonb;
  end if;

  execute $q$
    select coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'cycleId', ranked.cycle_id,
            'positionId', ranked.position_id,
            'amountPkr', ranked.amount_pkr::text,
            'allocationOrder', ranked.allocation_order
          )
          order by ranked.allocation_order
        )
        from (
          select
            snapshot.cycle_id,
            snapshot.position_id,
            preview.amount_pkr,
            row_number() over (
              order by cycle_row.cycle_no asc, snapshot.position_id asc
            )::integer as allocation_order
          from pg_temp.tmp_cutover_alloc_preview preview
          join public.cycle_obligation_snapshots snapshot
            on snapshot.id = preview.obligation_snapshot_id
          join public.cycles cycle_row
            on cycle_row.id = snapshot.cycle_id
          where preview.amount_pkr > 0
        ) ranked
      ),
      '[]'::jsonb
    )
  $q$
  into v_result;

  return coalesce(v_result, '[]'::jsonb);
end;
$$;

create or replace function public.rpc_preview_contribution_allocation(
  p_group_id uuid,
  p_participant_id uuid,
  p_amount_pkr bigint
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, extensions
as $$
declare
  v_actor uuid;
  v_group public.kameti_groups%rowtype;
  v_participant public.participants%rowtype;
  v_allocations jsonb;
begin
  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin', 'operator']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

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

  select * into v_participant
  from public.participants
  where group_id = p_group_id
    and id = p_participant_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'participantId');
  end if;

  if v_participant.archived_at is not null then
    perform app_private.raise_business_error('INVALID_STATE', 'participantId');
  end if;

  perform app_private.clear_contribution_alloc_preview();

  begin
    perform app_private.allocate_contribution(
      p_group_id,
      extensions.gen_random_uuid(),
      p_participant_id,
      p_amount_pkr,
      v_actor,
      true
    );

    v_allocations := app_private.build_preview_allocations_json();
  exception
    when others then
      perform app_private.clear_contribution_alloc_preview();
      raise;
  end;

  perform app_private.clear_contribution_alloc_preview();

  return jsonb_build_object(
    'amountPkr', p_amount_pkr::text,
    'allocations', v_allocations
  );
end;
$$;

create or replace function public.rpc_record_contribution(
  p_group_id uuid,
  p_participant_id uuid,
  p_amount_pkr bigint,
  p_transaction_date date,
  p_reference text,
  p_notes text,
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
  v_participant public.participants%rowtype;
  v_idempotency jsonb;
  v_record_id uuid;
  v_request_hash text;
  v_contribution_id uuid;
  v_ledger_entry_id uuid;
  v_reference text;
  v_notes text;
  v_description text;
  v_transaction_date date;
  v_allocations jsonb;
  v_cash_after bigint;
  v_result jsonb;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin', 'operator']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  v_request_hash := app_private.request_hash(
    jsonb_build_object(
      'participantId', p_participant_id,
      'amountPkr', p_amount_pkr,
      'transactionDate', p_transaction_date,
      'reference', p_reference,
      'notes', p_notes
    )
  );

  v_idempotency := app_private.idempotency_begin(
    p_group_id,
    v_actor,
    'contribution.record',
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

    v_transaction_date := app_private.validate_business_date(
      p_group_id,
      p_transaction_date,
      false
    );

    if p_reference is not null and length(btrim(p_reference)) > 120 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'reference');
    end if;

    if p_notes is not null and length(btrim(p_notes)) > 500 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'notes');
    end if;

    v_reference := nullif(btrim(coalesce(p_reference, '')), '');
    v_notes := nullif(btrim(coalesce(p_notes, '')), '');

    select * into v_participant
    from public.participants
    where group_id = p_group_id
      and id = p_participant_id
    for update;

    if not found then
      perform app_private.raise_business_error('NOT_FOUND', 'participantId');
    end if;

    if v_participant.archived_at is not null then
      perform app_private.raise_business_error('INVALID_STATE', 'participantId');
    end if;

    perform app_private.clear_contribution_alloc_preview();

    v_contribution_id := extensions.gen_random_uuid();
    v_ledger_entry_id := extensions.gen_random_uuid();

    v_description := coalesce(
      v_reference,
      v_notes,
      'Contribution receipt'
    );

    insert into public.contributions (
      id,
      group_id,
      participant_id,
      amount_pkr,
      transaction_date,
      reference,
      notes,
      ledger_entry_id,
      created_by
    )
    values (
      v_contribution_id,
      p_group_id,
      p_participant_id,
      p_amount_pkr,
      v_transaction_date,
      v_reference,
      v_notes,
      v_ledger_entry_id,
      v_actor
    );

    perform app_private.allocate_contribution(
      p_group_id,
      v_contribution_id,
      p_participant_id,
      p_amount_pkr,
      v_actor,
      false
    );

    perform app_private.post_ledger_entry(
      p_group_id,
      v_actor,
      'contribution'::public.ledger_kind,
      'in'::public.money_direction,
      p_amount_pkr,
      v_transaction_date,
      v_description,
      p_idempotency_key,
      v_contribution_id,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      v_ledger_entry_id
    );

    v_allocations := app_private.build_contribution_allocations_json(
      v_contribution_id
    );
    v_cash_after := app_private.current_cash_pkr(p_group_id);

    v_result := jsonb_build_object(
      'contributionId', v_contribution_id,
      'ledgerEntryId', v_ledger_entry_id,
      'amountPkr', p_amount_pkr::text,
      'allocations', v_allocations,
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
      'contribution.recorded',
      'contributions',
      v_contribution_id,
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

revoke all on function app_private.clear_contribution_alloc_preview()
  from public, anon, authenticated;
revoke all on function app_private.build_contribution_allocations_json(uuid)
  from public, anon, authenticated;
revoke all on function app_private.build_preview_allocations_json()
  from public, anon, authenticated;

revoke all on function public.rpc_preview_contribution_allocation(uuid, uuid, bigint)
  from public, anon;
revoke all on function public.rpc_record_contribution(
  uuid,
  uuid,
  bigint,
  date,
  text,
  text,
  uuid
) from public, anon;

grant execute on function public.rpc_preview_contribution_allocation(uuid, uuid, bigint)
  to authenticated;
grant execute on function public.rpc_record_contribution(
  uuid,
  uuid,
  bigint,
  date,
  text,
  text,
  uuid
) to authenticated;

commit;
