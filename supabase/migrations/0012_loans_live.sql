begin;

-- ---------------------------------------------------------------------------
-- Phase 6.1 — Live borrower / loan / repayment RPCs
-- Tables already exist from 0009_cutover.sql.
-- ---------------------------------------------------------------------------

-- Allow trusted RPCs to update derived loan.status only.
create or replace function app_private.prevent_loan_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog, public, app_private
as $$
begin
  if tg_op = 'DELETE' then
    perform app_private.raise_business_error('IMMUTABLE_FINANCIAL_RECORD');
    return null;
  end if;

  if current_setting('app.allow_loan_status_mutation', true) = 'true'
    and new.id = old.id
    and new.group_id = old.group_id
    and new.borrower_id = old.borrower_id
    and new.loan_number = old.loan_number
    and new.principal_pkr = old.principal_pkr
    and new.disbursed_on = old.disbursed_on
    and new.ledger_entry_id = old.ledger_entry_id
    and new.cutover_batch_id is not distinct from old.cutover_batch_id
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

drop trigger if exists loans_immutable_update on public.loans;
drop trigger if exists loans_immutable_delete on public.loans;

create trigger loans_immutable_update
before update on public.loans
for each row execute function app_private.prevent_loan_mutation();

create trigger loans_immutable_delete
before delete on public.loans
for each row execute function app_private.prevent_loan_mutation();

create or replace function app_private.loan_outstanding_pkr(p_loan_id uuid)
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
      ),
      0
    )
  )::bigint;
$$;

create or replace function app_private.resolve_external_person(
  p_group_id uuid,
  p_display_name text,
  p_phone_e164 text,
  p_notes text,
  p_actor uuid
)
returns public.people
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_name text := btrim(coalesce(p_display_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone_e164, '')), '');
  v_notes text := nullif(btrim(coalesce(p_notes, '')), '');
  v_person public.people%rowtype;
  v_match_count integer;
begin
  if length(v_name) not between 1 and 160 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'displayName');
  end if;

  if v_phone is not null and v_phone !~ '^\+[1-9][0-9]{7,14}$' then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'phoneE164');
  end if;

  if v_notes is not null and length(v_notes) > 1000 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'notes');
  end if;

  if v_phone is not null then
    select *
    into v_person
    from public.people
    where group_id = p_group_id
      and phone_e164 = v_phone
      and archived_at is null
    for update;

    if found then
      if v_notes is not null and coalesce(v_person.notes, '') is distinct from v_notes then
        update public.people
        set notes = v_notes,
            updated_at = clock_timestamp(),
            updated_by = p_actor,
            version = version + 1
        where id = v_person.id
        returning * into v_person;
      end if;

      return v_person;
    end if;
  else
    select count(*)::integer
    into v_match_count
    from public.people
    where group_id = p_group_id
      and archived_at is null
      and lower(display_name) = lower(v_name)
      and phone_e164 is null;

    if v_match_count > 1 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'displayName');
    end if;

    if v_match_count = 1 then
      select *
      into v_person
      from public.people
      where group_id = p_group_id
        and archived_at is null
        and lower(display_name) = lower(v_name)
        and phone_e164 is null
      for update;

      if v_notes is not null and coalesce(v_person.notes, '') is distinct from v_notes then
        update public.people
        set notes = v_notes,
            updated_at = clock_timestamp(),
            updated_by = p_actor,
            version = version + 1
        where id = v_person.id
        returning * into v_person;
      end if;

      return v_person;
    end if;
  end if;

  insert into public.people (
    group_id,
    display_name,
    phone_e164,
    notes,
    created_by,
    updated_by
  )
  values (
    p_group_id,
    v_name,
    v_phone,
    v_notes,
    p_actor,
    p_actor
  )
  returning * into v_person;

  return v_person;
exception
  when unique_violation then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'phoneE164');
    return null;
end;
$$;

create or replace function public.rpc_create_borrower(
  p_group_id uuid,
  p_kind public.borrower_kind,
  p_participant_id uuid,
  p_display_name text,
  p_phone_e164 text,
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
  v_participant public.participants%rowtype;
  v_person public.people%rowtype;
  v_borrower public.borrowers%rowtype;
  v_notes text;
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
    array['admin', 'operator']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  v_request_hash := app_private.request_hash(
    jsonb_build_object(
      'kind', p_kind,
      'participantId', p_participant_id,
      'displayName', p_display_name,
      'phoneE164', p_phone_e164,
      'notes', p_notes
    )
  );

  v_idempotency := app_private.idempotency_begin(
    p_group_id,
    v_actor,
    'borrower.create',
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

    if p_notes is not null and length(btrim(p_notes)) > 1000 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'notes');
    end if;

    v_notes := nullif(btrim(coalesce(p_notes, '')), '');

    if p_kind = 'participant' then
      if p_participant_id is null then
        perform app_private.raise_business_error('VALIDATION_FAILED', 'participantId');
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

      if exists (
        select 1
        from public.borrowers borrower
        where borrower.group_id = p_group_id
          and borrower.participant_id = p_participant_id
      ) then
        perform app_private.raise_business_error('INVALID_STATE', 'participantId');
      end if;

      select * into v_person
      from public.people
      where group_id = p_group_id
        and id = v_participant.person_id
      for update;

      if not found then
        perform app_private.raise_business_error('NOT_FOUND', 'personId');
      end if;

      if exists (
        select 1
        from public.borrowers borrower
        where borrower.group_id = p_group_id
          and borrower.person_id = v_person.id
      ) then
        perform app_private.raise_business_error('INVALID_STATE', 'personId');
      end if;

      if v_notes is not null then
        update public.people
        set notes = v_notes,
            updated_at = clock_timestamp(),
            updated_by = v_actor,
            version = version + 1
        where id = v_person.id
        returning * into v_person;
      end if;

      insert into public.borrowers (
        group_id,
        kind,
        person_id,
        participant_id,
        created_by,
        updated_by
      )
      values (
        p_group_id,
        'participant',
        v_person.id,
        p_participant_id,
        v_actor,
        v_actor
      )
      returning * into v_borrower;
    else
      if p_participant_id is not null then
        perform app_private.raise_business_error('VALIDATION_FAILED', 'participantId');
      end if;

      v_person := app_private.resolve_external_person(
        p_group_id,
        p_display_name,
        p_phone_e164,
        p_notes,
        v_actor
      );

      if exists (
        select 1
        from public.borrowers borrower
        where borrower.group_id = p_group_id
          and borrower.person_id = v_person.id
      ) then
        perform app_private.raise_business_error('INVALID_STATE', 'personId');
      end if;

      insert into public.borrowers (
        group_id,
        kind,
        person_id,
        participant_id,
        created_by,
        updated_by
      )
      values (
        p_group_id,
        'external',
        v_person.id,
        null,
        v_actor,
        v_actor
      )
      returning * into v_borrower;
    end if;

    v_result := jsonb_build_object(
      'borrowerId', v_borrower.id,
      'personId', v_person.id,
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
      'borrower.created',
      'borrowers',
      v_borrower.id,
      null,
      v_result,
      p_idempotency_key
    );

    return v_result;
  exception
    when unique_violation then
      perform app_private.idempotency_finish_failure(v_record_id, 'VALIDATION_FAILED');
      perform app_private.raise_business_error('VALIDATION_FAILED');
      return '{}'::jsonb;
    when sqlstate 'P0001' then
      perform app_private.idempotency_finish_failure(v_record_id, left(sqlerrm, 100));
      raise;
  end;
end;
$$;

create or replace function public.rpc_issue_loan(
  p_group_id uuid,
  p_borrower_id uuid,
  p_loan_number text,
  p_principal_pkr bigint,
  p_disbursed_on date,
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
  v_borrower public.borrowers%rowtype;
  v_loan_id uuid;
  v_ledger_entry_id uuid;
  v_loan_number text;
  v_notes text;
  v_disbursed_on date;
  v_description text;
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
      'borrowerId', p_borrower_id,
      'loanNumber', p_loan_number,
      'principalPkr', p_principal_pkr,
      'disbursedOn', p_disbursed_on,
      'notes', p_notes
    )
  );

  v_idempotency := app_private.idempotency_begin(
    p_group_id,
    v_actor,
    'loan.issue',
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

    if p_borrower_id is null then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'borrowerId');
    end if;

    if p_principal_pkr is null or p_principal_pkr <= 0 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'principalPkr');
    end if;

    v_loan_number := btrim(coalesce(p_loan_number, ''));
    if length(v_loan_number) not between 1 and 40 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'loanNumber');
    end if;

    if p_notes is not null and length(btrim(p_notes)) > 500 then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'notes');
    end if;

    v_notes := nullif(btrim(coalesce(p_notes, '')), '');

    v_disbursed_on := app_private.validate_business_date(
      p_group_id,
      p_disbursed_on,
      false
    );

    select * into v_borrower
    from public.borrowers
    where group_id = p_group_id
      and id = p_borrower_id
    for update;

    if not found then
      perform app_private.raise_business_error('NOT_FOUND', 'borrowerId');
    end if;

    if v_borrower.archived_at is not null then
      perform app_private.raise_business_error('INVALID_STATE', 'borrowerId');
    end if;

    perform app_private.assert_sufficient_cash(p_group_id, p_principal_pkr);

    v_loan_id := extensions.gen_random_uuid();
    v_ledger_entry_id := extensions.gen_random_uuid();
    v_description := coalesce(v_notes, 'Loan disbursement ' || v_loan_number);

    insert into public.loans (
      id,
      group_id,
      borrower_id,
      loan_number,
      principal_pkr,
      disbursed_on,
      status,
      ledger_entry_id,
      notes,
      created_by
    )
    values (
      v_loan_id,
      p_group_id,
      p_borrower_id,
      v_loan_number,
      p_principal_pkr,
      v_disbursed_on,
      'open',
      v_ledger_entry_id,
      v_notes,
      v_actor
    );

    perform app_private.post_ledger_entry(
      p_group_id,
      v_actor,
      'loan_disbursement'::public.ledger_kind,
      'out'::public.money_direction,
      p_principal_pkr,
      v_disbursed_on,
      v_description,
      p_idempotency_key,
      null,
      v_loan_id,
      null,
      null,
      null,
      null,
      null,
      null,
      v_ledger_entry_id
    );

    v_cash_after := app_private.current_cash_pkr(p_group_id);

    v_result := jsonb_build_object(
      'loanId', v_loan_id,
      'ledgerEntryId', v_ledger_entry_id,
      'principalPkr', p_principal_pkr::text,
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
      'loan.issued',
      'loans',
      v_loan_id,
      null,
      v_result,
      p_idempotency_key
    );

    return v_result;
  exception
    when unique_violation then
      perform app_private.idempotency_finish_failure(v_record_id, 'VALIDATION_FAILED');
      perform app_private.raise_business_error('VALIDATION_FAILED', 'loanNumber');
      return '{}'::jsonb;
    when sqlstate 'P0001' then
      perform app_private.idempotency_finish_failure(v_record_id, left(sqlerrm, 100));
      raise;
  end;
end;
$$;

create or replace function public.rpc_record_loan_repayment(
  p_group_id uuid,
  p_loan_id uuid,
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
  v_loan public.loans%rowtype;
  v_repayment_id uuid;
  v_ledger_entry_id uuid;
  v_outstanding_before bigint;
  v_outstanding_after bigint;
  v_transaction_date date;
  v_reference text;
  v_notes text;
  v_description text;
  v_status public.loan_status;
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
      'loanId', p_loan_id,
      'amountPkr', p_amount_pkr,
      'transactionDate', p_transaction_date,
      'reference', p_reference,
      'notes', p_notes
    )
  );

  v_idempotency := app_private.idempotency_begin(
    p_group_id,
    v_actor,
    'loan.repay',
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

    if p_loan_id is null then
      perform app_private.raise_business_error('VALIDATION_FAILED', 'loanId');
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

    select * into v_loan
    from public.loans
    where group_id = p_group_id
      and id = p_loan_id
    for update;

    if not found then
      perform app_private.raise_business_error('NOT_FOUND', 'loanId');
    end if;

    v_outstanding_before := app_private.loan_outstanding_pkr(p_loan_id);

    if p_amount_pkr > v_outstanding_before then
      perform app_private.raise_business_error('REPAYMENT_EXCEEDS_OUTSTANDING');
    end if;

    v_repayment_id := extensions.gen_random_uuid();
    v_ledger_entry_id := extensions.gen_random_uuid();
    v_description := coalesce(
      v_reference,
      v_notes,
      'Loan repayment'
    );

    insert into public.loan_repayments (
      id,
      group_id,
      loan_id,
      amount_pkr,
      transaction_date,
      reference,
      notes,
      ledger_entry_id,
      created_by
    )
    values (
      v_repayment_id,
      p_group_id,
      p_loan_id,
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
      'loan_repayment'::public.ledger_kind,
      'in'::public.money_direction,
      p_amount_pkr,
      v_transaction_date,
      v_description,
      p_idempotency_key,
      null,
      null,
      v_repayment_id,
      null,
      null,
      null,
      null,
      null,
      v_ledger_entry_id
    );

    v_outstanding_after := app_private.loan_outstanding_pkr(p_loan_id);

    if v_outstanding_after = 0 then
      v_status := 'repaid';
    elsif v_outstanding_after < v_loan.principal_pkr::bigint then
      v_status := 'partial';
    else
      v_status := 'open';
    end if;

    if v_status is distinct from v_loan.status then
      perform set_config('app.allow_loan_status_mutation', 'true', true);
      update public.loans
      set status = v_status
      where id = p_loan_id
        and group_id = p_group_id;
    end if;

    v_cash_after := app_private.current_cash_pkr(p_group_id);

    v_result := jsonb_build_object(
      'repaymentId', v_repayment_id,
      'ledgerEntryId', v_ledger_entry_id,
      'loanId', p_loan_id,
      'outstandingAfterPkr', v_outstanding_after::text,
      'status', v_status,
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
      'loan.repaid',
      'loan_repayments',
      v_repayment_id,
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

revoke all on function app_private.prevent_loan_mutation()
  from public, anon, authenticated;
revoke all on function app_private.loan_outstanding_pkr(uuid)
  from public, anon, authenticated;
revoke all on function app_private.resolve_external_person(uuid, text, text, text, uuid)
  from public, anon, authenticated;

revoke all on function public.rpc_create_borrower(
  uuid,
  public.borrower_kind,
  uuid,
  text,
  text,
  text,
  uuid
) from public, anon;
revoke all on function public.rpc_issue_loan(
  uuid,
  uuid,
  text,
  bigint,
  date,
  text,
  uuid
) from public, anon;
revoke all on function public.rpc_record_loan_repayment(
  uuid,
  uuid,
  bigint,
  date,
  text,
  text,
  uuid
) from public, anon;

grant execute on function public.rpc_create_borrower(
  uuid,
  public.borrower_kind,
  uuid,
  text,
  text,
  text,
  uuid
) to authenticated;
grant execute on function public.rpc_issue_loan(
  uuid,
  uuid,
  text,
  bigint,
  date,
  text,
  uuid
) to authenticated;
grant execute on function public.rpc_record_loan_repayment(
  uuid,
  uuid,
  bigint,
  date,
  text,
  text,
  uuid
) to authenticated;

commit;
