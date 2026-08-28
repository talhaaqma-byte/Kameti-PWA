begin;

create type public.obligation_snapshot_state as enum ('planned', 'frozen');

create table public.cycle_obligation_snapshots (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  cycle_id uuid not null,
  position_id uuid not null,
  participant_id uuid not null,
  state public.obligation_snapshot_state not null default 'planned',
  daily_rate_pkr public.pkr_amount not null,
  obligation_pkr public.pkr_amount not null,
  ownership_period_id uuid not null,
  rate_period_id uuid not null,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (cycle_id, position_id),
  foreign key (group_id, cycle_id)
    references public.cycles (group_id, id)
    on delete restrict,
  foreign key (group_id, position_id)
    references public.share_positions (group_id, id)
    on delete restrict,
  foreign key (group_id, participant_id)
    references public.participants (group_id, id)
    on delete restrict,
  foreign key (group_id, ownership_period_id)
    references public.share_ownership_periods (group_id, id)
    on delete restrict,
  foreign key (group_id, rate_period_id)
    references public.position_rate_periods (group_id, id)
    on delete restrict
);

create index cycle_obligation_snapshots_group_participant_cycle_idx
  on public.cycle_obligation_snapshots (group_id, participant_id, cycle_id);

create index cycle_obligation_snapshots_group_cycle_idx
  on public.cycle_obligation_snapshots (group_id, cycle_id);

create index cycle_obligation_snapshots_position_cycle_idx
  on public.cycle_obligation_snapshots (position_id, cycle_id);

create or replace function app_private.allow_snapshot_mutation()
returns void
language plpgsql
volatile
set search_path = pg_catalog
as $$
begin
  perform set_config('app.allow_snapshot_mutation', 'true', true);
end;
$$;

create or replace function app_private.prevent_obligation_snapshot_mutation()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and old.state = 'frozen' then
    perform app_private.raise_business_error('IMMUTABLE_FINANCIAL_RECORD');
  end if;

  if current_setting('app.allow_snapshot_mutation', true) = 'true' then
    if tg_op = 'DELETE' then
      return old;
    end if;
    return new;
  end if;

  perform app_private.raise_business_error('IMMUTABLE_FINANCIAL_RECORD');
  return null;
end;
$$;

create trigger cycle_obligation_snapshots_immutable_update
before update on public.cycle_obligation_snapshots
for each row execute function app_private.prevent_obligation_snapshot_mutation();

create trigger cycle_obligation_snapshots_immutable_delete
before delete on public.cycle_obligation_snapshots
for each row execute function app_private.prevent_obligation_snapshot_mutation();

create or replace function app_private.validate_obligation_snapshot_row()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if (new.obligation_pkr::numeric <> new.daily_rate_pkr::numeric * 30) then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'obligationPkr');
  end if;

  return new;
end;
$$;

create trigger cycle_obligation_snapshots_validate_obligation
before insert or update on public.cycle_obligation_snapshots
for each row execute function app_private.validate_obligation_snapshot_row();

create or replace function app_private.expected_obligation_by_date(
  p_obligation_pkr bigint,
  p_cycle_start date,
  p_cycle_end date,
  p_as_of date
)
returns bigint
language plpgsql
stable
set search_path = pg_catalog
as $$
declare
  v_cycle_days integer;
  v_elapsed_days integer;
  v_effective_as_of date;
begin
  if p_obligation_pkr is null
    or p_cycle_start is null
    or p_cycle_end is null
    or p_as_of is null then
    return 0;
  end if;

  if p_as_of < p_cycle_start then
    return 0;
  end if;

  v_cycle_days := (p_cycle_end - p_cycle_start + 1);
  if v_cycle_days <= 0 then
    return 0;
  end if;

  v_effective_as_of := least(p_as_of, p_cycle_end);
  v_elapsed_days := (v_effective_as_of - p_cycle_start + 1);

  return least(
    p_obligation_pkr,
    greatest(0, (p_obligation_pkr * v_elapsed_days) / v_cycle_days)
  );
end;
$$;

-- Phase 5 will join contribution_allocations; until then allocated is always zero.
create or replace function app_private.snapshot_allocated_pkr(
  p_snapshot_id uuid
)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select 0::bigint
  where p_snapshot_id is not null;
$$;

create or replace function app_private.resolve_rate_period_at_cycle(
  p_group_id uuid,
  p_position_id uuid,
  p_cycle_no smallint
)
returns public.position_rate_periods
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select rate_period.*
  from public.position_rate_periods rate_period
  where rate_period.group_id = p_group_id
    and rate_period.position_id = p_position_id
    and rate_period.from_cycle_no <= p_cycle_no
    and (
      rate_period.to_cycle_no is null
      or rate_period.to_cycle_no >= p_cycle_no
    )
  order by rate_period.from_cycle_no desc
  limit 1;
$$;

create or replace function app_private.resolve_ownership_at_cycle(
  p_group_id uuid,
  p_position_id uuid,
  p_cycle_no smallint
)
returns public.share_ownership_periods
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select ownership.*
  from public.share_ownership_periods ownership
  join public.participants participant
    on participant.group_id = ownership.group_id
    and participant.id = ownership.participant_id
  where ownership.group_id = p_group_id
    and ownership.position_id = p_position_id
    and ownership.from_cycle_no <= p_cycle_no
    and (
      ownership.to_cycle_no is null
      or ownership.to_cycle_no >= p_cycle_no
    )
    and participant.enrolled_from_cycle_no <= p_cycle_no
    and participant.archived_at is null
  order by ownership.from_cycle_no desc
  limit 1;
$$;

create or replace function app_private.refresh_planned_snapshot_for_cycle_position(
  p_group_id uuid,
  p_cycle_id uuid,
  p_position_id uuid,
  p_actor uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_cycle public.cycles%rowtype;
  v_position public.share_positions%rowtype;
  v_rate_period public.position_rate_periods%rowtype;
  v_ownership public.share_ownership_periods%rowtype;
  v_daily_rate bigint;
  v_obligation bigint;
  v_existing public.cycle_obligation_snapshots%rowtype;
begin
  select *
  into v_cycle
  from public.cycles
  where group_id = p_group_id
    and id = p_cycle_id;

  if not found then
    return;
  end if;

  select *
  into v_position
  from public.share_positions
  where group_id = p_group_id
    and id = p_position_id;

  if not found
    or v_position.archived_at is not null
    or v_position.status in ('cancelled', 'retired', 'completed')
    or v_cycle.cycle_no < v_position.starts_cycle_no then
    perform app_private.allow_snapshot_mutation();
    delete from public.cycle_obligation_snapshots snapshot
    where snapshot.cycle_id = p_cycle_id
      and snapshot.position_id = p_position_id
      and snapshot.state = 'planned';
    return;
  end if;

  select *
  into v_rate_period
  from app_private.resolve_rate_period_at_cycle(
    p_group_id,
    p_position_id,
    v_cycle.cycle_no
  );

  if not found then
    return;
  end if;

  select *
  into v_ownership
  from app_private.resolve_ownership_at_cycle(
    p_group_id,
    p_position_id,
    v_cycle.cycle_no
  );

  if not found then
    return;
  end if;

  v_daily_rate := v_rate_period.daily_rate_pkr::bigint;
  v_obligation := v_daily_rate * 30;

  select *
  into v_existing
  from public.cycle_obligation_snapshots
  where cycle_id = p_cycle_id
    and position_id = p_position_id;

  if found and v_existing.state = 'frozen' then
    return;
  end if;

  perform app_private.allow_snapshot_mutation();

  insert into public.cycle_obligation_snapshots (
    group_id,
    cycle_id,
    position_id,
    participant_id,
    state,
    daily_rate_pkr,
    obligation_pkr,
    ownership_period_id,
    rate_period_id,
    created_by
  )
  values (
    p_group_id,
    p_cycle_id,
    p_position_id,
    v_ownership.participant_id,
    'planned',
    v_daily_rate,
    v_obligation,
    v_ownership.id,
    v_rate_period.id,
    p_actor
  )
  on conflict (cycle_id, position_id) do update
  set participant_id = excluded.participant_id,
      daily_rate_pkr = excluded.daily_rate_pkr,
      obligation_pkr = excluded.obligation_pkr,
      ownership_period_id = excluded.ownership_period_id,
      rate_period_id = excluded.rate_period_id
  where cycle_obligation_snapshots.state = 'planned';
end;
$$;

create or replace function app_private.refresh_planned_snapshots_for_position(
  p_group_id uuid,
  p_position_id uuid,
  p_from_cycle_no smallint,
  p_actor uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_cycle record;
begin
  for v_cycle in
    select cycle_row.id, cycle_row.cycle_no
    from public.cycles cycle_row
    where cycle_row.group_id = p_group_id
      and cycle_row.cycle_no >= p_from_cycle_no
    order by cycle_row.cycle_no
  loop
    perform app_private.refresh_planned_snapshot_for_cycle_position(
      p_group_id,
      v_cycle.id,
      p_position_id,
      p_actor
    );
  end loop;
end;
$$;

create or replace function app_private.refresh_planned_snapshots_for_cycle(
  p_group_id uuid,
  p_cycle_id uuid,
  p_actor uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_position record;
begin
  for v_position in
    select position_row.id
    from public.share_positions position_row
    where position_row.group_id = p_group_id
      and position_row.archived_at is null
      and position_row.status not in ('cancelled', 'retired', 'completed')
  loop
    perform app_private.refresh_planned_snapshot_for_cycle_position(
      p_group_id,
      p_cycle_id,
      v_position.id,
      p_actor
    );
  end loop;
end;
$$;

create or replace function app_private.ensure_cycle_planned_snapshots(
  p_group_id uuid,
  p_cycle_id uuid,
  p_actor uuid
)
returns bigint
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_count bigint;
begin
  perform app_private.refresh_planned_snapshots_for_cycle(
    p_group_id,
    p_cycle_id,
    p_actor
  );

  select count(*)::bigint
  into v_count
  from public.cycle_obligation_snapshots snapshot
  where snapshot.group_id = p_group_id
    and snapshot.cycle_id = p_cycle_id;

  return coalesce(v_count, 0);
end;
$$;

create or replace function app_private.freeze_cycle_snapshots(
  p_group_id uuid,
  p_cycle_id uuid
)
returns bigint
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_count bigint;
begin
  perform app_private.allow_snapshot_mutation();

  update public.cycle_obligation_snapshots snapshot
  set state = 'frozen'
  where snapshot.group_id = p_group_id
    and snapshot.cycle_id = p_cycle_id
    and snapshot.state = 'planned';

  get diagnostics v_count = row_count;
  return coalesce(v_count, 0);
end;
$$;

create or replace function app_private.snapshot_has_prepayment(
  p_snapshot_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select app_private.snapshot_allocated_pkr(p_snapshot_id) > 0;
$$;

create or replace function app_private.insert_share_position(
  p_group_id uuid,
  p_participant_id uuid,
  p_position_code text,
  p_daily_rate_pkr bigint,
  p_starts_cycle_no smallint,
  p_reason text,
  p_actor uuid
)
returns uuid
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_group public.kameti_groups%rowtype;
  v_participant public.participants%rowtype;
  v_position public.share_positions%rowtype;
  v_max_activated smallint;
  v_position_id uuid;
begin
  select *
  into v_group
  from public.kameti_groups
  where id = p_group_id;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND');
  end if;

  select *
  into v_participant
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

  if length(btrim(coalesce(p_position_code, ''))) not between 1 and 40 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'positionCode');
  end if;

  if p_daily_rate_pkr is null or p_daily_rate_pkr <= 0 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'dailyRatePkr');
  end if;

  if p_starts_cycle_no is null
    or p_starts_cycle_no < 1
    or p_starts_cycle_no > v_group.cycle_count then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'startsCycleNo');
  end if;

  if p_starts_cycle_no < v_participant.enrolled_from_cycle_no then
    perform app_private.raise_business_error('INVALID_STATE', 'startsCycleNo');
  end if;

  if length(btrim(coalesce(p_reason, ''))) not between 1 and 500 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'reason');
  end if;

  v_max_activated := app_private.max_activated_cycle_no(p_group_id);
  if p_starts_cycle_no <= v_max_activated then
    perform app_private.raise_business_error('INVALID_STATE', 'startsCycleNo');
  end if;

  perform app_private.assert_share_capacity_for_cycles(
    p_group_id,
    p_starts_cycle_no,
    null,
    p_daily_rate_pkr
  );

  insert into public.share_positions (
    group_id,
    position_code,
    initial_owner_participant_id,
    starts_cycle_no,
    status,
    created_by,
    updated_by
  )
  values (
    p_group_id,
    btrim(p_position_code),
    p_participant_id,
    p_starts_cycle_no,
    case
      when p_starts_cycle_no <= v_max_activated then 'active'::public.position_status
      else 'scheduled'::public.position_status
    end,
    p_actor,
    p_actor
  )
  returning id into v_position_id;

  insert into public.position_rate_periods (
    group_id,
    position_id,
    daily_rate_pkr,
    from_cycle_no,
    to_cycle_no,
    reason,
    created_by
  )
  values (
    p_group_id,
    v_position_id,
    p_daily_rate_pkr,
    p_starts_cycle_no,
    null,
    btrim(p_reason),
    p_actor
  );

  insert into public.share_ownership_periods (
    group_id,
    position_id,
    participant_id,
    from_cycle_no,
    to_cycle_no,
    transfer_reason,
    created_by
  )
  values (
    p_group_id,
    v_position_id,
    p_participant_id,
    p_starts_cycle_no,
    null,
    btrim(p_reason),
    p_actor
  );

  perform app_private.refresh_planned_snapshots_for_position(
    p_group_id,
    v_position_id,
    p_starts_cycle_no,
    p_actor
  );

  return v_position_id;
end;
$$;

create or replace function public.rpc_create_cycle(
  p_group_id uuid,
  p_cycle_no smallint,
  p_start_date date,
  p_end_date date,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid;
  v_group public.kameti_groups%rowtype;
  v_existing_after jsonb;
  v_next_cycle_no smallint;
  v_cycle public.cycles%rowtype;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  select after_json
  into v_existing_after
  from public.configuration_audit_events
  where group_id = p_group_id
    and actor_user_id = v_actor
    and event_type = 'cycle.created'
    and request_id = p_idempotency_key;

  if found then
    return v_existing_after || jsonb_build_object('replayed', true);
  end if;

  select *
  into v_group
  from public.kameti_groups
  where id = p_group_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND');
  end if;

  select coalesce(max(cycle.cycle_no), 0::smallint) + 1
  into v_next_cycle_no
  from public.cycles cycle
  where cycle.group_id = p_group_id;

  if p_cycle_no is null or p_cycle_no <> v_next_cycle_no then
    perform app_private.raise_business_error('CYCLE_SEQUENCE_INVALID', 'cycleNo');
  end if;

  perform app_private.assert_cycle_chronology(
    p_group_id,
    p_cycle_no,
    p_start_date,
    p_end_date
  );

  begin
    insert into public.cycles (
      group_id,
      cycle_no,
      start_date,
      end_date,
      status,
      created_by,
      updated_by
    )
    values (
      p_group_id,
      p_cycle_no,
      p_start_date,
      p_end_date,
      'planned',
      v_actor,
      v_actor
    )
    returning * into v_cycle;
  exception
    when exclusion_violation then
      perform app_private.raise_business_error('CYCLE_OVERLAP');
  end;

  perform app_private.refresh_planned_snapshots_for_cycle(
    p_group_id,
    v_cycle.id,
    v_actor
  );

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
    'cycle.created',
    'cycles',
    v_cycle.id,
    null,
    jsonb_build_object(
      'cycleId', v_cycle.id,
      'cycleNo', v_cycle.cycle_no,
      'version', v_cycle.version,
      'replayed', false
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'cycleId', v_cycle.id,
    'cycleNo', v_cycle.cycle_no,
    'version', v_cycle.version,
    'replayed', false
  );
end;
$$;

create or replace function public.rpc_update_draft_cycle(
  p_group_id uuid,
  p_cycle_id uuid,
  p_start_date date,
  p_end_date date,
  p_expected_version integer,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid;
  v_existing_after jsonb;
  v_cycle public.cycles%rowtype;
  v_before jsonb;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  select after_json
  into v_existing_after
  from public.configuration_audit_events
  where group_id = p_group_id
    and actor_user_id = v_actor
    and event_type = 'cycle.updated'
    and request_id = p_idempotency_key;

  if found then
    return v_existing_after || jsonb_build_object('replayed', true);
  end if;

  select *
  into v_cycle
  from public.cycles
  where group_id = p_group_id
    and id = p_cycle_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'cycleId');
  end if;

  if v_cycle.status <> 'planned' then
    perform app_private.raise_business_error('INVALID_STATE', 'cycleId');
  end if;

  if exists (
    select 1
    from public.cycle_obligation_snapshots snapshot
    where snapshot.cycle_id = p_cycle_id
      and snapshot.state = 'frozen'
  ) then
    perform app_private.raise_business_error('INVALID_STATE', 'cycleId');
  end if;

  if p_expected_version is null or p_expected_version <> v_cycle.version then
    perform app_private.raise_business_error('STALE_VERSION', 'expectedVersion');
  end if;

  perform app_private.assert_cycle_chronology(
    p_group_id,
    v_cycle.cycle_no,
    p_start_date,
    p_end_date,
    v_cycle.id
  );

  v_before := jsonb_build_object(
    'startDate', v_cycle.start_date,
    'endDate', v_cycle.end_date,
    'version', v_cycle.version
  );

  begin
    update public.cycles
    set start_date = p_start_date,
        end_date = p_end_date,
        version = version + 1,
        updated_at = clock_timestamp(),
        updated_by = v_actor
    where id = v_cycle.id
    returning * into v_cycle;
  exception
    when exclusion_violation then
      perform app_private.raise_business_error('CYCLE_OVERLAP');
  end;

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
    'cycle.updated',
    'cycles',
    v_cycle.id,
    v_before,
    jsonb_build_object(
      'cycleId', v_cycle.id,
      'startDate', v_cycle.start_date,
      'endDate', v_cycle.end_date,
      'version', v_cycle.version,
      'replayed', false
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'cycleId', v_cycle.id,
    'startDate', v_cycle.start_date,
    'endDate', v_cycle.end_date,
    'version', v_cycle.version,
    'replayed', false
  );
end;
$$;

create or replace function public.rpc_schedule_position_rate(
  p_group_id uuid,
  p_position_id uuid,
  p_new_daily_rate_pkr bigint,
  p_effective_cycle_no smallint,
  p_reason text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid;
  v_existing_after jsonb;
  v_group public.kameti_groups%rowtype;
  v_position public.share_positions%rowtype;
  v_current_rate public.position_rate_periods%rowtype;
  v_new_rate_period_id uuid;
  v_old_rate bigint;
  v_rate_delta bigint;
  v_max_activated smallint;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  select after_json
  into v_existing_after
  from public.configuration_audit_events
  where group_id = p_group_id
    and actor_user_id = v_actor
    and event_type = 'position.rate_scheduled'
    and request_id = p_idempotency_key;

  if found then
    return v_existing_after || jsonb_build_object('replayed', true);
  end if;

  select *
  into v_group
  from public.kameti_groups
  where id = p_group_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND');
  end if;

  select *
  into v_position
  from public.share_positions
  where group_id = p_group_id
    and id = p_position_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'positionId');
  end if;

  if v_position.status = 'awarded' or v_position.awarded_cycle_id is not null then
    perform app_private.raise_business_error(
      'POSITION_ALREADY_AWARDED',
      'positionId'
    );
  end if;

  if p_new_daily_rate_pkr is null or p_new_daily_rate_pkr <= 0 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'newDailyRatePkr');
  end if;

  if p_effective_cycle_no is null
    or p_effective_cycle_no < 1
    or p_effective_cycle_no > v_group.cycle_count then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'effectiveCycleNo');
  end if;

  if length(btrim(coalesce(p_reason, ''))) not between 1 and 500 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'reason');
  end if;

  v_max_activated := app_private.max_activated_cycle_no(p_group_id);
  if p_effective_cycle_no <= v_max_activated then
    perform app_private.raise_business_error('INVALID_STATE', 'effectiveCycleNo');
  end if;

  select *
  into v_current_rate
  from public.position_rate_periods
  where group_id = p_group_id
    and position_id = p_position_id
    and from_cycle_no <= p_effective_cycle_no
    and (
      to_cycle_no is null
      or to_cycle_no >= p_effective_cycle_no
    )
  order by from_cycle_no desc
  limit 1
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'positionId');
  end if;

  v_old_rate := v_current_rate.daily_rate_pkr::bigint;
  if v_old_rate = p_new_daily_rate_pkr then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'newDailyRatePkr');
  end if;

  v_rate_delta := p_new_daily_rate_pkr - v_old_rate;
  perform app_private.assert_share_capacity_for_cycles(
    p_group_id,
    p_effective_cycle_no,
    p_position_id,
    v_rate_delta
  );

  if v_current_rate.from_cycle_no = p_effective_cycle_no then
    update public.position_rate_periods
    set daily_rate_pkr = p_new_daily_rate_pkr,
        reason = btrim(p_reason)
    where id = v_current_rate.id
    returning id into v_new_rate_period_id;
  else
    update public.position_rate_periods
    set to_cycle_no = p_effective_cycle_no - 1
    where id = v_current_rate.id;

    insert into public.position_rate_periods (
      group_id,
      position_id,
      daily_rate_pkr,
      from_cycle_no,
      to_cycle_no,
      reason,
      created_by
    )
    values (
      p_group_id,
      p_position_id,
      p_new_daily_rate_pkr,
      p_effective_cycle_no,
      null,
      btrim(p_reason),
      v_actor
    )
    returning id into v_new_rate_period_id;
  end if;

  perform app_private.refresh_planned_snapshots_for_position(
    p_group_id,
    p_position_id,
    p_effective_cycle_no,
    v_actor
  );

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
    'position.rate_scheduled',
    'position_rate_periods',
    v_new_rate_period_id,
    jsonb_build_object('oldDailyRatePkr', v_old_rate::text),
    jsonb_build_object(
      'positionId', p_position_id,
      'ratePeriodId', v_new_rate_period_id,
      'newDailyRatePkr', p_new_daily_rate_pkr::text,
      'reallocatedPkr', '0',
      'replayed', false
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'positionId', p_position_id,
    'ratePeriodId', v_new_rate_period_id,
    'newDailyRatePkr', p_new_daily_rate_pkr::text,
    'reallocatedPkr', '0',
    'replayed', false
  );
end;
$$;

create or replace function public.rpc_transfer_share_position(
  p_group_id uuid,
  p_position_id uuid,
  p_to_participant_id uuid,
  p_effective_cycle_no smallint,
  p_reason text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid;
  v_existing_after jsonb;
  v_group public.kameti_groups%rowtype;
  v_position public.share_positions%rowtype;
  v_current_owner public.share_ownership_periods%rowtype;
  v_new_ownership_id uuid;
  v_max_activated smallint;
  v_effective_cycle_id uuid;
  v_effective_snapshot public.cycle_obligation_snapshots%rowtype;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  select after_json
  into v_existing_after
  from public.configuration_audit_events
  where group_id = p_group_id
    and actor_user_id = v_actor
    and event_type = 'position.transferred'
    and request_id = p_idempotency_key;

  if found then
    return v_existing_after || jsonb_build_object('replayed', true);
  end if;

  select *
  into v_group
  from public.kameti_groups
  where id = p_group_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND');
  end if;

  select *
  into v_position
  from public.share_positions
  where group_id = p_group_id
    and id = p_position_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'positionId');
  end if;

  if v_position.status = 'awarded' or v_position.awarded_cycle_id is not null then
    perform app_private.raise_business_error(
      'POSITION_ALREADY_AWARDED',
      'positionId'
    );
  end if;

  if not exists (
    select 1
    from public.participants participant
    where participant.group_id = p_group_id
      and participant.id = p_to_participant_id
      and participant.archived_at is null
  ) then
    perform app_private.raise_business_error('NOT_FOUND', 'toParticipantId');
  end if;

  if p_effective_cycle_no is null
    or p_effective_cycle_no < 1
    or p_effective_cycle_no > v_group.cycle_count then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'effectiveCycleNo');
  end if;

  if length(btrim(coalesce(p_reason, ''))) not between 1 and 500 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'reason');
  end if;

  v_max_activated := app_private.max_activated_cycle_no(p_group_id);
  if p_effective_cycle_no <= v_max_activated then
    perform app_private.raise_business_error('INVALID_STATE', 'effectiveCycleNo');
  end if;

  select id
  into v_effective_cycle_id
  from public.cycles
  where group_id = p_group_id
    and cycle_no = p_effective_cycle_no;

  if v_effective_cycle_id is not null then
    select *
    into v_effective_snapshot
    from public.cycle_obligation_snapshots
    where cycle_id = v_effective_cycle_id
      and position_id = p_position_id
      and state = 'planned';

    if found
      and app_private.snapshot_has_prepayment(v_effective_snapshot.id) then
      perform app_private.raise_business_error('INVALID_STATE', 'effectiveCycleNo');
    end if;
  end if;

  select *
  into v_current_owner
  from public.share_ownership_periods
  where group_id = p_group_id
    and position_id = p_position_id
    and from_cycle_no <= p_effective_cycle_no
    and (
      to_cycle_no is null
      or to_cycle_no >= p_effective_cycle_no
    )
  order by from_cycle_no desc
  limit 1
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'positionId');
  end if;

  if v_current_owner.participant_id = p_to_participant_id then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'toParticipantId');
  end if;

  if v_current_owner.from_cycle_no = p_effective_cycle_no then
    update public.share_ownership_periods
    set participant_id = p_to_participant_id,
        transfer_reason = btrim(p_reason)
    where id = v_current_owner.id
    returning id into v_new_ownership_id;
  else
    update public.share_ownership_periods
    set to_cycle_no = p_effective_cycle_no - 1
    where id = v_current_owner.id;

    insert into public.share_ownership_periods (
      group_id,
      position_id,
      participant_id,
      from_cycle_no,
      to_cycle_no,
      transfer_reason,
      created_by
    )
    values (
      p_group_id,
      p_position_id,
      p_to_participant_id,
      p_effective_cycle_no,
      null,
      btrim(p_reason),
      v_actor
    )
    returning id into v_new_ownership_id;
  end if;

  perform app_private.refresh_planned_snapshots_for_position(
    p_group_id,
    p_position_id,
    p_effective_cycle_no,
    v_actor
  );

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
    'position.transferred',
    'share_ownership_periods',
    v_new_ownership_id,
    jsonb_build_object(
      'fromParticipantId', v_current_owner.participant_id,
      'effectiveCycleNo', p_effective_cycle_no
    ),
    jsonb_build_object(
      'positionId', p_position_id,
      'ownershipPeriodId', v_new_ownership_id,
      'toParticipantId', p_to_participant_id,
      'replayed', false
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'positionId', p_position_id,
    'ownershipPeriodId', v_new_ownership_id,
    'toParticipantId', p_to_participant_id,
    'replayed', false
  );
end;
$$;

create or replace function public.rpc_activate_cycle(
  p_group_id uuid,
  p_cycle_id uuid,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid;
  v_existing_after jsonb;
  v_cycle public.cycles%rowtype;
  v_prev public.cycles%rowtype;
  v_snapshot_count bigint;
  v_total_expected bigint;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'idempotencyKey');
  end if;

  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );
  perform pg_advisory_xact_lock(app_private.group_lock_key(p_group_id));

  select after_json
  into v_existing_after
  from public.configuration_audit_events
  where group_id = p_group_id
    and actor_user_id = v_actor
    and event_type = 'cycle.activated'
    and request_id = p_idempotency_key;

  if found then
    return v_existing_after || jsonb_build_object('replayed', true);
  end if;

  select *
  into v_cycle
  from public.cycles
  where group_id = p_group_id
    and id = p_cycle_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND', 'cycleId');
  end if;

  if v_cycle.status <> 'planned' then
    perform app_private.raise_business_error('INVALID_STATE', 'cycleId');
  end if;

  if exists (
    select 1
    from public.cycles active_cycle
    where active_cycle.group_id = p_group_id
      and active_cycle.status = 'active'
      and active_cycle.id <> v_cycle.id
  ) then
    perform app_private.raise_business_error('INVALID_STATE', 'cycleId');
  end if;

  if v_cycle.cycle_no > 1 then
    select *
    into v_prev
    from public.cycles
    where group_id = p_group_id
      and cycle_no = v_cycle.cycle_no - 1;

    if not found or v_prev.status <> 'closed' then
      perform app_private.raise_business_error('INVALID_STATE', 'cycleId');
    end if;
  end if;

  v_snapshot_count := app_private.ensure_cycle_planned_snapshots(
    p_group_id,
    p_cycle_id,
    v_actor
  );

  select coalesce(sum(snapshot.obligation_pkr), 0)::bigint
  into v_total_expected
  from public.cycle_obligation_snapshots snapshot
  where snapshot.group_id = p_group_id
    and snapshot.cycle_id = p_cycle_id;

  perform app_private.freeze_cycle_snapshots(p_group_id, p_cycle_id);

  update public.cycles
  set status = 'active',
      activated_at = clock_timestamp(),
      version = version + 1,
      updated_at = clock_timestamp(),
      updated_by = v_actor
  where id = v_cycle.id
  returning * into v_cycle;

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
    'cycle.activated',
    'cycles',
    v_cycle.id,
    null,
    jsonb_build_object(
      'cycleId', v_cycle.id,
      'snapshotCount', v_snapshot_count,
      'totalExpectedPkr', v_total_expected::text,
      'replayed', false
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'cycleId', v_cycle.id,
    'snapshotCount', v_snapshot_count,
    'totalExpectedPkr', v_total_expected::text,
    'replayed', false
  );
end;
$$;

create or replace view public.cycle_obligation_progress
with (security_invoker = true)
as
select
  snapshot.id as snapshot_id,
  snapshot.group_id,
  snapshot.cycle_id,
  cycle_row.cycle_no,
  cycle_row.start_date,
  cycle_row.end_date,
  snapshot.position_id,
  position_row.position_code,
  snapshot.participant_id,
  snapshot.state,
  snapshot.daily_rate_pkr,
  snapshot.obligation_pkr,
  app_private.snapshot_allocated_pkr(snapshot.id) as allocated_pkr,
  greatest(
    snapshot.obligation_pkr::bigint
      - app_private.snapshot_allocated_pkr(snapshot.id),
    0
  ) as unpaid_pkr,
  app_private.expected_obligation_by_date(
    snapshot.obligation_pkr::bigint,
    cycle_row.start_date,
    cycle_row.end_date,
    app_private.karachi_today()
  ) as expected_by_today_pkr,
  greatest(
    app_private.snapshot_allocated_pkr(snapshot.id)
      - app_private.expected_obligation_by_date(
        snapshot.obligation_pkr::bigint,
        cycle_row.start_date,
        cycle_row.end_date,
        app_private.karachi_today()
      ),
    0
  ) as ahead_pkr,
  greatest(
    app_private.expected_obligation_by_date(
      snapshot.obligation_pkr::bigint,
      cycle_row.start_date,
      cycle_row.end_date,
      app_private.karachi_today()
    ) - app_private.snapshot_allocated_pkr(snapshot.id),
    0
  ) as behind_pkr
from public.cycle_obligation_snapshots snapshot
join public.cycles cycle_row
  on cycle_row.id = snapshot.cycle_id
  and cycle_row.group_id = snapshot.group_id
join public.share_positions position_row
  on position_row.id = snapshot.position_id
  and position_row.group_id = snapshot.group_id;

create or replace function public.get_cycle_collection(
  p_group_id uuid,
  p_cycle_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_result jsonb;
begin
  if not app_private.is_group_member(p_group_id) then
    perform app_private.raise_business_error('FORBIDDEN');
  end if;

  if not exists (
    select 1
    from public.cycles cycle_row
    where cycle_row.group_id = p_group_id
      and cycle_row.id = p_cycle_id
  ) then
    perform app_private.raise_business_error('NOT_FOUND', 'cycleId');
  end if;

  select jsonb_build_object(
    'cycleId', p_cycle_id,
    'expectedTotalPkr', coalesce(
      sum(progress.obligation_pkr::bigint),
      0
    )::text,
    'allocatedTotalPkr', coalesce(
      sum(progress.allocated_pkr),
      0
    )::text,
    'unpaidTotalPkr', coalesce(
      sum(progress.unpaid_pkr),
      0
    )::text,
    'expectedByTodayPkr', coalesce(
      sum(progress.expected_by_today_pkr),
      0
    )::text,
    'rows', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'snapshotId', progress.snapshot_id,
          'positionId', progress.position_id,
          'positionCode', progress.position_code,
          'participantId', progress.participant_id,
          'state', progress.state,
          'dailyRatePkr', progress.daily_rate_pkr::text,
          'obligationPkr', progress.obligation_pkr::text,
          'allocatedPkr', progress.allocated_pkr::text,
          'unpaidPkr', progress.unpaid_pkr::text,
          'expectedByTodayPkr', progress.expected_by_today_pkr::text,
          'aheadPkr', progress.ahead_pkr::text,
          'behindPkr', progress.behind_pkr::text
        )
        order by progress.position_code
      ),
      '[]'::jsonb
    )
  )
  into v_result
  from public.cycle_obligation_progress progress
  where progress.group_id = p_group_id
    and progress.cycle_id = p_cycle_id;

  return coalesce(v_result, '{}'::jsonb);
end;
$$;

create or replace function public.get_participant_progress(
  p_group_id uuid,
  p_participant_id uuid,
  p_as_of_date date
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_as_of date;
  v_result jsonb;
begin
  if not app_private.is_group_member(p_group_id) then
    perform app_private.raise_business_error('FORBIDDEN');
  end if;

  if p_as_of_date is null then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'asOfDate');
  end if;

  v_as_of := p_as_of_date;

  if not exists (
    select 1
    from public.participants participant
    where participant.group_id = p_group_id
      and participant.id = p_participant_id
  ) then
    perform app_private.raise_business_error('NOT_FOUND', 'participantId');
  end if;

  select jsonb_build_object(
    'participantId', p_participant_id,
    'asOfDate', v_as_of,
    'totalObligationPkr', coalesce(
      sum(snapshot.obligation_pkr::bigint),
      0
    )::text,
    'totalAllocatedPkr', coalesce(
      sum(app_private.snapshot_allocated_pkr(snapshot.id)),
      0
    )::text,
    'totalUnpaidPkr', coalesce(
      sum(
        greatest(
          snapshot.obligation_pkr::bigint
            - app_private.snapshot_allocated_pkr(snapshot.id),
          0
        )
      ),
      0
    )::text,
    'rows', coalesce(
      jsonb_agg(
        jsonb_build_object(
          'snapshotId', snapshot.id,
          'cycleId', snapshot.cycle_id,
          'cycleNo', cycle_row.cycle_no,
          'positionId', snapshot.position_id,
          'positionCode', position_row.position_code,
          'state', snapshot.state,
          'dailyRatePkr', snapshot.daily_rate_pkr::text,
          'obligationPkr', snapshot.obligation_pkr::text,
          'allocatedPkr', app_private.snapshot_allocated_pkr(snapshot.id)::text,
          'unpaidPkr', greatest(
            snapshot.obligation_pkr::bigint
              - app_private.snapshot_allocated_pkr(snapshot.id),
            0
          )::text,
          'expectedByDatePkr', app_private.expected_obligation_by_date(
            snapshot.obligation_pkr::bigint,
            cycle_row.start_date,
            cycle_row.end_date,
            v_as_of
          )::text,
          'aheadPkr', greatest(
            app_private.snapshot_allocated_pkr(snapshot.id)
              - app_private.expected_obligation_by_date(
                snapshot.obligation_pkr::bigint,
                cycle_row.start_date,
                cycle_row.end_date,
                v_as_of
              ),
            0
          )::text,
          'behindPkr', greatest(
            app_private.expected_obligation_by_date(
              snapshot.obligation_pkr::bigint,
              cycle_row.start_date,
              cycle_row.end_date,
              v_as_of
            ) - app_private.snapshot_allocated_pkr(snapshot.id),
            0
          )::text
        )
        order by cycle_row.cycle_no, position_row.position_code
      ),
      '[]'::jsonb
    )
  )
  into v_result
  from public.cycle_obligation_snapshots snapshot
  join public.cycles cycle_row
    on cycle_row.id = snapshot.cycle_id
    and cycle_row.group_id = snapshot.group_id
  join public.share_positions position_row
    on position_row.id = snapshot.position_id
    and position_row.group_id = snapshot.group_id
  where snapshot.group_id = p_group_id
    and snapshot.participant_id = p_participant_id;

  return coalesce(v_result, '{}'::jsonb);
end;
$$;

alter table public.cycle_obligation_snapshots enable row level security;
alter table public.cycle_obligation_snapshots force row level security;

create policy cycle_obligation_snapshots_select_member
on public.cycle_obligation_snapshots
for select
to authenticated
using (app_private.is_group_member(group_id));

revoke all on table public.cycle_obligation_snapshots from public, anon, authenticated;
grant select on table public.cycle_obligation_snapshots to authenticated;
grant select on public.cycle_obligation_progress to authenticated;

revoke all on function app_private.allow_snapshot_mutation() from public, anon, authenticated;
revoke all on function app_private.expected_obligation_by_date(bigint, date, date, date)
  from public, anon, authenticated;
revoke all on function app_private.snapshot_allocated_pkr(uuid)
  from public, anon, authenticated;
revoke all on function app_private.refresh_planned_snapshot_for_cycle_position(
  uuid, uuid, uuid, uuid
) from public, anon, authenticated;
revoke all on function app_private.refresh_planned_snapshots_for_position(
  uuid, uuid, smallint, uuid
) from public, anon, authenticated;
revoke all on function app_private.refresh_planned_snapshots_for_cycle(
  uuid, uuid, uuid
) from public, anon, authenticated;
revoke all on function app_private.ensure_cycle_planned_snapshots(
  uuid, uuid, uuid
) from public, anon, authenticated;
revoke all on function app_private.freeze_cycle_snapshots(uuid, uuid)
  from public, anon, authenticated;

revoke all on function public.get_cycle_collection(uuid, uuid) from public, anon;
revoke all on function public.get_participant_progress(uuid, uuid, date)
  from public, anon;

grant execute on function public.get_cycle_collection(uuid, uuid) to authenticated;
grant execute on function public.get_participant_progress(uuid, uuid, date)
  to authenticated;

commit;
