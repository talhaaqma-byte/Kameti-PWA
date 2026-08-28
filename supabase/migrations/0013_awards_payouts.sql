begin;

-- ---------------------------------------------------------------------------
-- Phase 7.1–7.3 — Live award confirmation + payout installments
-- Tables already exist from 0009_cutover.sql.
-- ---------------------------------------------------------------------------

-- Allow trusted RPCs to update derived awards.status only.
create or replace function app_private.prevent_award_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog, public, app_private
as $$
begin
  if tg_op = 'DELETE' then
    perform app_private.raise_business_error('IMMUTABLE_FINANCIAL_RECORD');
    return null;
  end if;

  if current_setting('app.allow_award_status_mutation', true) = 'true'
    and new.id = old.id
    and new.group_id = old.group_id
    and new.cycle_id = old.cycle_id
    and new.confirmed_on = old.confirmed_on
    and new.total_entitlement_pkr = old.total_entitlement_pkr
    and new.notes is not distinct from old.notes
    and new.created_at = old.created_at
    and new.created_by = old.created_by
    and new.status is distinct from old.status then
    return new;
  end if;

  perform app_private.raise_business_error('IMMUTABLE_FINANCIAL_RECORD');
  return null;
end;
$$;

drop trigger if exists awards_immutable_update on public.awards;
drop trigger if exists awards_immutable_delete on public.awards;

create trigger awards_immutable_update
before update on public.awards
for each row execute function app_private.prevent_award_mutation();

create trigger awards_immutable_delete
before delete on public.awards
for each row execute function app_private.prevent_award_mutation();

create or replace function app_private.beneficiary_paid_pkr(p_beneficiary_id uuid)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select coalesce(sum(payout.amount_pkr), 0)::bigint
  from public.payouts payout
  where payout.award_beneficiary_id = p_beneficiary_id;
$$;

create or replace function app_private.beneficiary_remaining_pkr(p_beneficiary_id uuid)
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
        select beneficiary.entitlement_pkr::bigint
        from public.award_beneficiaries beneficiary
        where beneficiary.id = p_beneficiary_id
      ),
      0
    )
    - app_private.beneficiary_paid_pkr(p_beneficiary_id)
  )::bigint;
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
  where beneficiary.award_id = p_award_id;
$$;

create or replace function app_private.refresh_award_status(p_award_id uuid)
returns public.award_status
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_award public.awards%rowtype;
  v_paid bigint;
  v_status public.award_status;
begin
  select *
  into v_award
  from public.awards
  where id = p_award_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'awardId');
  end if;

  v_paid := app_private.award_paid_pkr(p_award_id);

  if v_paid <= 0 then
    v_status := 'pending';
  elsif v_paid >= v_award.total_entitlement_pkr::bigint then
    v_status := 'paid';
  else
    v_status := 'partial';
  end if;

  if v_status is distinct from v_award.status then
    perform set_config('app.allow_award_status_mutation', 'true', true);
    update public.awards
    set status = v_status
    where id = p_award_id;
  end if;

  return v_status;
end;
$$;

create or replace function public.rpc_confirm_award(
  p_group_id uuid,
  p_cycle_id uuid,
  p_position_ids uuid[],
  p_confirmed_on date,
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
  v_cycle public.cycles%rowtype;
  v_idempotency jsonb;
  v_record_id uuid;
  v_request_hash text;
  v_notes text;
  v_confirmed_on date;
  v_position_ids uuid[];
  v_position_id uuid;
  v_position public.share_positions%rowtype;
  v_position_count integer;
  v_unique_count integer;
  v_cycle_def_count integer;
  v_snapshot_count integer;
  v_expected_snapshot_count integer;
  v_rate_sum bigint := 0;
  v_snapshot_rate bigint;
  v_total_entitlement bigint := 0;
  v_beneficiary_sum bigint := 0;
  v_award_id uuid;
  v_all_cycle record;
  v_beneficiaries jsonb;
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

  select coalesce(
    array_agg(position_id order by position_id),
    array[]::uuid[]
  )
  into v_position_ids
  from unnest(coalesce(p_position_ids, array[]::uuid[])) as position_id;

  v_request_hash := app_private.request_hash(
    jsonb_build_object(
      'cycleId', p_cycle_id,
      'positionIds', to_jsonb(v_position_ids),
      'confirmedOn', p_confirmed_on,
      'notes', p_notes
    )
  );

  v_idempotency := app_private.idempotency_begin(
    p_group_id,
    v_actor,
    'award.confirm',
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

    if p_cycle_id is null then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'cycleId');
    end if;

    v_position_count := coalesce(array_length(v_position_ids, 1), 0);
    if v_position_count = 0 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'positionIds');
    end if;

    select count(distinct position_id)::integer
    into v_unique_count
    from unnest(v_position_ids) as position_id;

    if v_unique_count <> v_position_count then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'positionIds');
    end if;

    if v_position_count > (
      select count(*)::integer
      from public.share_positions
      where group_id = p_group_id
    ) then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'positionIds');
    end if;

    if p_notes is not null and length(btrim(p_notes)) > 500 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'notes');
    end if;

    v_notes := nullif(btrim(coalesce(p_notes, '')), '');

    v_confirmed_on := app_private.validate_business_date(
      p_group_id,
      p_confirmed_on,
      false
    );

    select * into v_cycle
    from public.cycles
    where group_id = p_group_id
      and id = p_cycle_id
    for update;

    if not found then
      perform app_private.raise_business_error('NOT_FOUND', 'cycleId');
    end if;

    if exists (
      select 1
      from public.awards award_row
      where award_row.group_id = p_group_id
        and award_row.cycle_id = p_cycle_id
    ) then
      perform app_private.raise_business_error('INVALID_STATE', 'cycleId');
    end if;

    select count(*)::integer
    into v_cycle_def_count
    from public.cycles
    where group_id = p_group_id;

    if v_cycle_def_count <> v_group.cycle_count::integer then
      perform app_private.raise_business_error('SNAPSHOTS_INCOMPLETE', 'cycleId');
    end if;

    foreach v_position_id in array v_position_ids loop
      select * into v_position
      from public.share_positions
      where group_id = p_group_id
        and id = v_position_id
      for update;

      if not found then
        perform app_private.raise_business_error('NOT_FOUND', 'positionIds');
      end if;

      if v_position.status = 'awarded'
        or v_position.awarded_cycle_id is not null then
        perform app_private.raise_business_error(
          'POSITION_ALREADY_AWARDED',
          'positionIds'
        );
      end if;

      if v_position.archived_at is not null
        or v_position.status in ('cancelled', 'retired', 'completed') then
        perform app_private.raise_business_error('INVALID_STATE', 'positionIds');
      end if;

      for v_all_cycle in
        select cycle_row.id, cycle_row.cycle_no
        from public.cycles cycle_row
        where cycle_row.group_id = p_group_id
        order by cycle_row.cycle_no
      loop
        perform app_private.refresh_planned_snapshot_for_cycle_position(
          p_group_id,
          v_all_cycle.id,
          v_position_id,
          v_actor
        );
      end loop;

      select count(*)::integer
      into v_snapshot_count
      from public.cycle_obligation_snapshots snapshot
      where snapshot.group_id = p_group_id
        and snapshot.position_id = v_position_id
        and snapshot.state in ('planned', 'frozen');

      select count(*)::integer
      into v_expected_snapshot_count
      from public.cycles cycle_row
      where cycle_row.group_id = p_group_id
        and cycle_row.cycle_no >= v_position.starts_cycle_no;

      if v_snapshot_count <> v_expected_snapshot_count then
        perform app_private.raise_business_error(
          'SNAPSHOTS_INCOMPLETE',
          'positionIds'
        );
      end if;

      select snapshot.daily_rate_pkr::bigint
      into v_snapshot_rate
      from public.cycle_obligation_snapshots snapshot
      where snapshot.cycle_id = p_cycle_id
        and snapshot.position_id = v_position_id
        and snapshot.state in ('planned', 'frozen');

      if v_snapshot_rate is null then
        perform app_private.raise_business_error(
          'SNAPSHOTS_INCOMPLETE',
          'positionIds'
        );
      end if;

      v_rate_sum := v_rate_sum + v_snapshot_rate;
    end loop;

    if v_rate_sum <> v_group.full_share_daily_pkr::bigint then
      perform app_private.raise_business_error(
        'AWARD_RATE_MISMATCH',
        'positionIds'
      );
    end if;

    select coalesce(sum(snapshot.obligation_pkr), 0)::bigint
    into v_total_entitlement
    from public.cycle_obligation_snapshots snapshot
    where snapshot.group_id = p_group_id
      and snapshot.position_id = any (v_position_ids)
      and snapshot.state in ('planned', 'frozen');

    if v_total_entitlement <= 0 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'positionIds');
    end if;

    v_award_id := extensions.gen_random_uuid();

    insert into public.awards (
      id,
      group_id,
      cycle_id,
      confirmed_on,
      status,
      total_entitlement_pkr,
      notes,
      created_by
    )
    values (
      v_award_id,
      p_group_id,
      p_cycle_id,
      v_confirmed_on,
      'pending',
      v_total_entitlement,
      v_notes,
      v_actor
    );

    foreach v_position_id in array v_position_ids loop
      select snapshot.daily_rate_pkr::bigint
      into v_snapshot_rate
      from public.cycle_obligation_snapshots snapshot
      where snapshot.cycle_id = p_cycle_id
        and snapshot.position_id = v_position_id;

      insert into public.award_positions (
        group_id,
        award_id,
        position_id,
        cycle_rate_pkr,
        created_by
      )
      values (
        p_group_id,
        v_award_id,
        v_position_id,
        v_snapshot_rate,
        v_actor
      );

      update public.share_positions
      set status = 'awarded',
          awarded_cycle_id = p_cycle_id,
          updated_at = clock_timestamp(),
          updated_by = v_actor,
          version = version + 1
      where id = v_position_id
        and group_id = p_group_id;
    end loop;

    insert into public.award_beneficiaries (
      group_id,
      award_id,
      person_id,
      participant_id,
      entitlement_pkr,
      created_by
    )
    select
      p_group_id,
      v_award_id,
      participant.person_id,
      (array_agg(snapshot.participant_id order by snapshot.participant_id))[1],
      sum(snapshot.obligation_pkr)::bigint,
      v_actor
    from public.cycle_obligation_snapshots snapshot
    join public.participants participant
      on participant.group_id = snapshot.group_id
      and participant.id = snapshot.participant_id
    where snapshot.group_id = p_group_id
      and snapshot.position_id = any (v_position_ids)
      and snapshot.state in ('planned', 'frozen')
    group by participant.person_id;

    select coalesce(sum(beneficiary.entitlement_pkr), 0)::bigint
    into v_beneficiary_sum
    from public.award_beneficiaries beneficiary
    where beneficiary.award_id = v_award_id;

    if v_beneficiary_sum <> v_total_entitlement then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'entitlement');
    end if;

    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'beneficiaryId', beneficiary.id,
          'personId', beneficiary.person_id,
          'entitlementPkr', beneficiary.entitlement_pkr::text
        )
        order by beneficiary.person_id, beneficiary.id
      ),
      '[]'::jsonb
    )
    into v_beneficiaries
    from public.award_beneficiaries beneficiary
    where beneficiary.award_id = v_award_id;

    v_result := jsonb_build_object(
      'awardId', v_award_id,
      'cycleId', p_cycle_id,
      'positionIds', to_jsonb(v_position_ids),
      'totalEntitlementPkr', v_total_entitlement::text,
      'beneficiaries', v_beneficiaries,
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
      'award.confirmed',
      'awards',
      v_award_id,
      null,
      v_result,
      p_idempotency_key
    );

    return v_result;
  exception
    when unique_violation then
      perform app_private.idempotency_finish_failure(v_record_id, 'INVALID_STATE');
      perform app_private.raise_business_error('INVALID_STATE', 'cycleId');
      return '{}'::jsonb;
    when sqlstate 'P0001' then
      perform app_private.idempotency_finish_failure(v_record_id, left(sqlerrm, 100));
      raise;
  end;
end;
$$;

create or replace function public.rpc_record_payout(
  p_group_id uuid,
  p_award_beneficiary_id uuid,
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
  v_idempotency jsonb;
  v_record_id uuid;
  v_request_hash text;
  v_beneficiary public.award_beneficiaries%rowtype;
  v_award public.awards%rowtype;
  v_remaining_before bigint;
  v_remaining_after bigint;
  v_payout_id uuid;
  v_ledger_entry_id uuid;
  v_transaction_date date;
  v_reference text;
  v_notes text;
  v_description text;
  v_award_status public.award_status;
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
      'awardBeneficiaryId', p_award_beneficiary_id,
      'amountPkr', p_amount_pkr,
      'transactionDate', p_transaction_date,
      'reference', p_reference,
      'notes', p_notes
    )
  );

  v_idempotency := app_private.idempotency_begin(
    p_group_id,
    v_actor,
    'payout.record',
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

    if p_award_beneficiary_id is null then
      perform app_private.raise_business_error(
        'VALIDATION_FAILED',
        'awardBeneficiaryId'
      );
    end if;

    if p_amount_pkr is null or p_amount_pkr <= 0 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'amountPkr');
    end if;

    if p_reference is not null and length(btrim(p_reference)) > 120 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'reference');
    end if;

    if p_notes is not null and length(btrim(p_notes)) > 500 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'notes');
    end if;

    v_reference := nullif(btrim(coalesce(p_reference, '')), '');
    v_notes := nullif(btrim(coalesce(p_notes, '')), '');

    v_transaction_date := app_private.validate_business_date(
      p_group_id,
      p_transaction_date,
      false
    );

    select * into v_beneficiary
    from public.award_beneficiaries
    where group_id = p_group_id
      and id = p_award_beneficiary_id
    for update;

    if not found then
      perform app_private.raise_business_error('NOT_FOUND', 'awardBeneficiaryId');
    end if;

    select * into v_award
    from public.awards
    where group_id = p_group_id
      and id = v_beneficiary.award_id
    for update;

    if not found then
      perform app_private.raise_business_error('NOT_FOUND', 'awardId');
    end if;

    perform 1
    from public.payouts payout
    where payout.award_beneficiary_id = p_award_beneficiary_id
    for update;

    v_remaining_before := app_private.beneficiary_remaining_pkr(
      p_award_beneficiary_id
    );

    if p_amount_pkr > v_remaining_before then
      perform app_private.raise_business_error('PAYOUT_EXCEEDS_ENTITLEMENT');
    end if;

    perform app_private.assert_sufficient_cash(p_group_id, p_amount_pkr);

    v_payout_id := extensions.gen_random_uuid();
    v_ledger_entry_id := extensions.gen_random_uuid();
    v_description := coalesce(
      v_reference,
      v_notes,
      'Award payout'
    );

    insert into public.payouts (
      id,
      group_id,
      award_beneficiary_id,
      amount_pkr,
      transaction_date,
      reference,
      notes,
      ledger_entry_id,
      created_by
    )
    values (
      v_payout_id,
      p_group_id,
      p_award_beneficiary_id,
      p_amount_pkr,
      v_transaction_date,
      v_reference,
      v_notes,
      v_ledger_entry_id,
      v_actor
    );

    perform app_private.post_ledger_entry(
      p_group_id,
      v_actor,
      'award_payout'::public.ledger_kind,
      'out'::public.money_direction,
      p_amount_pkr,
      v_transaction_date,
      v_description,
      p_idempotency_key,
      null,
      null,
      null,
      v_payout_id,
      null,
      null,
      null,
      null,
      v_ledger_entry_id
    );

    v_remaining_after := app_private.beneficiary_remaining_pkr(
      p_award_beneficiary_id
    );
    v_award_status := app_private.refresh_award_status(v_award.id);
    v_cash_after := app_private.current_cash_pkr(p_group_id);

    v_result := jsonb_build_object(
      'payoutId', v_payout_id,
      'ledgerEntryId', v_ledger_entry_id,
      'awardBeneficiaryId', p_award_beneficiary_id,
      'amountPkr', p_amount_pkr::text,
      'remainingEntitlementPkr', v_remaining_after::text,
      'awardStatus', v_award_status,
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
      'payout.recorded',
      'payouts',
      v_payout_id,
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

revoke all on function app_private.prevent_award_mutation()
  from public, anon, authenticated;
revoke all on function app_private.beneficiary_paid_pkr(uuid)
  from public, anon, authenticated;
revoke all on function app_private.beneficiary_remaining_pkr(uuid)
  from public, anon, authenticated;
revoke all on function app_private.award_paid_pkr(uuid)
  from public, anon, authenticated;
revoke all on function app_private.refresh_award_status(uuid)
  from public, anon, authenticated;

revoke all on function public.rpc_confirm_award(
  uuid,
  uuid,
  uuid[],
  date,
  text,
  uuid
) from public, anon;
revoke all on function public.rpc_record_payout(
  uuid,
  uuid,
  bigint,
  date,
  text,
  text,
  uuid
) from public, anon;

grant execute on function public.rpc_confirm_award(
  uuid,
  uuid,
  uuid[],
  date,
  text,
  uuid
) to authenticated;
grant execute on function public.rpc_record_payout(
  uuid,
  uuid,
  bigint,
  date,
  text,
  text,
  uuid
) to authenticated;

commit;
