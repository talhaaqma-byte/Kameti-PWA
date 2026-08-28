begin;

-- Ensure reversal FK pairs can be inserted atomically.
alter table public.ledger_reversals
  drop constraint if exists ledger_reversals_group_id_original_entry_id_fkey;
alter table public.ledger_reversals
  drop constraint if exists ledger_reversals_group_id_reversal_entry_id_fkey;

alter table public.ledger_reversals
  add constraint ledger_reversals_original_entry_fk
  foreign key (group_id, original_entry_id)
  references public.ledger_entries (group_id, id)
  on delete restrict
  deferrable initially deferred;

alter table public.ledger_reversals
  add constraint ledger_reversals_reversal_entry_fk
  foreign key (group_id, reversal_entry_id)
  references public.ledger_entries (group_id, id)
  on delete restrict
  deferrable initially deferred;

create or replace function app_private.canonicalize_json(p_input jsonb)
returns jsonb
language plpgsql
stable
set search_path = pg_catalog
as $$
declare
  v_result jsonb;
begin
  if p_input is null then
    return 'null'::jsonb;
  end if;

  if jsonb_typeof(p_input) = 'object' then
    select coalesce(
      jsonb_object_agg(key, app_private.canonicalize_json(value) order by key),
      '{}'::jsonb
    )
    into v_result
    from jsonb_each(p_input);
    return v_result;
  end if;

  if jsonb_typeof(p_input) = 'array' then
    select coalesce(
      jsonb_agg(
        app_private.canonicalize_json(value)
        order by ordinality
      ),
      '[]'::jsonb
    )
    into v_result
    from jsonb_array_elements(p_input) with ordinality as elements(value, ordinality);
    return v_result;
  end if;

  return p_input;
end;
$$;

create or replace function app_private.request_hash(p_payload jsonb)
returns text
language sql
stable
set search_path = pg_catalog, extensions
as $$
  select encode(
    extensions.digest(
      convert_to(app_private.canonicalize_json(p_payload)::text, 'UTF8'),
      'sha256'
    ),
    'hex'
  );
$$;

-- Phase 4 will replace this to read activated cutover_batches.as_of_date.
create or replace function app_private.activated_cutover_as_of(p_group_id uuid)
returns date
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select null::date
  where p_group_id is not null;
$$;

create or replace function app_private.validate_business_date(
  p_group_id uuid,
  p_date date,
  p_allow_future boolean default false
)
returns date
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_cutover_as_of date;
begin
  if p_group_id is null or p_date is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'transactionDate');
  end if;

  if not coalesce(p_allow_future, false)
    and p_date > app_private.karachi_today() then
    perform app_private.raise_business_error('FUTURE_DATE', 'transactionDate');
  end if;

  v_cutover_as_of := app_private.activated_cutover_as_of(p_group_id);
  if v_cutover_as_of is not null and p_date < v_cutover_as_of then
    perform app_private.raise_business_error(
      'BEFORE_CUTOVER_DATE',
      'transactionDate'
    );
  end if;

  return p_date;
end;
$$;

create or replace function app_private.lock_group(p_group_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
begin
  if p_group_id is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'groupId');
  end if;
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));
end;
$$;

create or replace function app_private.idempotency_begin(
  p_group_id uuid,
  p_actor_user_id uuid,
  p_operation text,
  p_key uuid,
  p_request_hash text
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_existing public.idempotency_records%rowtype;
begin
  if p_group_id is null
    or p_actor_user_id is null
    or p_key is null
    or length(btrim(coalesce(p_operation, ''))) not between 1 and 100
    or coalesce(p_request_hash, '') !~ '^[0-9a-f]{64}$' then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  select *
  into v_existing
  from public.idempotency_records
  where group_id = p_group_id
    and actor_user_id = p_actor_user_id
    and operation = btrim(p_operation)
    and key = p_key
  for update;

  if found then
    if v_existing.request_hash <> p_request_hash then
      perform app_private.raise_business_error('IDEMPOTENCY_KEY_REUSED');
    end if;

    if v_existing.status = 'succeeded' then
      return jsonb_build_object(
        'status', 'replay',
        'recordId', v_existing.id,
        'response', coalesce(v_existing.response_json, '{}'::jsonb)
      );
    end if;

    if v_existing.status = 'processing'
      and v_existing.expires_at > clock_timestamp() then
      perform app_private.raise_business_error('REQUEST_IN_PROGRESS');
    end if;

    update public.idempotency_records
    set status = 'processing',
        response_json = null,
        error_code = null,
        started_at = clock_timestamp(),
        completed_at = null,
        expires_at = clock_timestamp() + interval '24 hours'
    where id = v_existing.id
    returning * into v_existing;

    return jsonb_build_object(
      'status', 'new',
      'recordId', v_existing.id,
      'response', null
    );
  end if;

  insert into public.idempotency_records (
    group_id,
    actor_user_id,
    operation,
    key,
    request_hash,
    status,
    expires_at
  )
  values (
    p_group_id,
    p_actor_user_id,
    btrim(p_operation),
    p_key,
    p_request_hash,
    'processing',
    clock_timestamp() + interval '24 hours'
  )
  returning * into v_existing;

  return jsonb_build_object(
    'status', 'new',
    'recordId', v_existing.id,
    'response', null
  );
end;
$$;

create or replace function app_private.idempotency_finish_success(
  p_record_id uuid,
  p_response jsonb
)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
begin
  if p_record_id is null or p_response is null then
    perform app_private.raise_business_error('VALIDATION_FAILED');
  end if;

  update public.idempotency_records
  set status = 'succeeded',
      response_json = p_response,
      error_code = null,
      completed_at = clock_timestamp()
  where id = p_record_id
    and status = 'processing';

  if not found then
    perform app_private.raise_business_error('INVALID_STATE', 'idempotency');
  end if;
end;
$$;

create or replace function app_private.idempotency_finish_failure(
  p_record_id uuid,
  p_error_code text
)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
begin
  if p_record_id is null
    or length(btrim(coalesce(p_error_code, ''))) not between 1 and 100 then
    perform app_private.raise_business_error('VALIDATION_FAILED');
  end if;

  update public.idempotency_records
  set status = 'failed',
      response_json = null,
      error_code = btrim(p_error_code),
      completed_at = clock_timestamp()
  where id = p_record_id
    and status = 'processing';

  if not found then
    perform app_private.raise_business_error('INVALID_STATE', 'idempotency');
  end if;
end;
$$;

create or replace function app_private.current_cash_pkr(p_group_id uuid)
returns bigint
language sql
volatile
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
    and entry.transaction_date <= app_private.karachi_today();
$$;

create or replace function app_private.assert_sufficient_cash(
  p_group_id uuid,
  p_outgoing_pkr bigint
)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
begin
  if p_outgoing_pkr is null or p_outgoing_pkr <= 0 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'amountPkr');
  end if;

  if app_private.current_cash_pkr(p_group_id) < p_outgoing_pkr then
    perform app_private.raise_business_error('INSUFFICIENT_CASH');
  end if;
end;
$$;

create or replace function app_private.post_ledger_entry(
  p_group_id uuid,
  p_actor_user_id uuid,
  p_kind public.ledger_kind,
  p_direction public.money_direction,
  p_amount_pkr bigint,
  p_transaction_date date,
  p_description text,
  p_idempotency_key uuid,
  p_contribution_id uuid default null,
  p_loan_id uuid default null,
  p_loan_repayment_id uuid default null,
  p_payout_id uuid default null,
  p_other_transaction_id uuid default null,
  p_cutover_batch_id uuid default null,
  p_reversal_id uuid default null
)
returns public.ledger_entries
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_entry public.ledger_entries%rowtype;
  v_date date;
begin
  if p_actor_user_id is null
    or p_idempotency_key is null
    or p_amount_pkr is null
    or p_amount_pkr <= 0
    or length(btrim(coalesce(p_description, ''))) not between 1 and 500 then
    perform app_private.raise_business_error('VALIDATION_FAILED');
  end if;

  v_date := app_private.validate_business_date(
    p_group_id,
    p_transaction_date,
    false
  );

  if p_direction = 'out' and p_kind <> 'reversal' then
    perform app_private.assert_sufficient_cash(p_group_id, p_amount_pkr);
  end if;

  insert into public.ledger_entries (
    group_id,
    kind,
    direction,
    amount_pkr,
    transaction_date,
    contribution_id,
    loan_id,
    loan_repayment_id,
    payout_id,
    other_transaction_id,
    cutover_batch_id,
    reversal_id,
    description,
    idempotency_key,
    created_by
  )
  values (
    p_group_id,
    p_kind,
    p_direction,
    p_amount_pkr,
    v_date,
    p_contribution_id,
    p_loan_id,
    p_loan_repayment_id,
    p_payout_id,
    p_other_transaction_id,
    p_cutover_batch_id,
    p_reversal_id,
    btrim(p_description),
    p_idempotency_key,
    p_actor_user_id
  )
  returning * into v_entry;

  return v_entry;
end;
$$;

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

  if exists (
    select 1
    from public.ledger_reversals reversal
    where reversal.original_entry_id = v_entry.id
  ) then
    perform app_private.raise_business_error('ALREADY_REVERSED');
  end if;

  return v_entry;
end;
$$;

create or replace function app_private.create_ledger_reversal(
  p_group_id uuid,
  p_actor_user_id uuid,
  p_original_entry_id uuid,
  p_reversal_date date,
  p_reason text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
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

  if v_reversal_direction = 'out' then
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
    created_by
  )
  values (
    v_reversal_id,
    p_group_id,
    v_original.id,
    v_reversal_entry_id,
    btrim(p_reason)::public.nonblank_text,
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

create or replace function public.get_command_status(
  p_group_id uuid,
  p_operation text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid := auth.uid();
  v_record public.idempotency_records%rowtype;
begin
  if v_actor is null then
    perform app_private.raise_business_error('UNAUTHENTICATED');
  end if;

  perform app_private.require_group_role(
    p_group_id,
    array['admin', 'operator']::public.app_role[]
  );

  if length(btrim(coalesce(p_operation, ''))) not between 1 and 100
    or p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED');
  end if;

  select *
  into v_record
  from public.idempotency_records
  where group_id = p_group_id
    and actor_user_id = v_actor
    and operation = btrim(p_operation)
    and key = p_idempotency_key;

  if not found then
    return jsonb_build_object(
      'found', false,
      'status', null,
      'response', null,
      'errorCode', null
    );
  end if;

  return jsonb_build_object(
    'found', true,
    'status', v_record.status,
    'response', v_record.response_json,
    'errorCode', v_record.error_code,
    'completedAt', v_record.completed_at
  );
end;
$$;

revoke all on function app_private.canonicalize_json(jsonb)
  from public, anon, authenticated;
revoke all on function app_private.request_hash(jsonb)
  from public, anon, authenticated;
revoke all on function app_private.activated_cutover_as_of(uuid)
  from public, anon, authenticated;
revoke all on function app_private.validate_business_date(uuid, date, boolean)
  from public, anon, authenticated;
revoke all on function app_private.lock_group(uuid)
  from public, anon, authenticated;
revoke all on function app_private.idempotency_begin(
  uuid,
  uuid,
  text,
  uuid,
  text
) from public, anon, authenticated;
revoke all on function app_private.idempotency_finish_success(uuid, jsonb)
  from public, anon, authenticated;
revoke all on function app_private.idempotency_finish_failure(uuid, text)
  from public, anon, authenticated;
revoke all on function app_private.current_cash_pkr(uuid)
  from public, anon, authenticated;
revoke all on function app_private.assert_sufficient_cash(uuid, bigint)
  from public, anon, authenticated;
revoke all on function app_private.assert_entry_reversible(uuid, uuid)
  from public, anon, authenticated;
revoke all on function app_private.create_ledger_reversal(
  uuid,
  uuid,
  uuid,
  date,
  text,
  uuid
) from public, anon, authenticated;

revoke all on function public.get_command_status(uuid, text, uuid)
  from public, anon;
grant execute on function public.get_command_status(uuid, text, uuid)
  to authenticated;

commit;
