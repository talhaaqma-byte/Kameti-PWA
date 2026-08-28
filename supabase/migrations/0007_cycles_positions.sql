begin;

create extension if not exists btree_gist with schema extensions;

create type public.cycle_status as enum (
  'planned',
  'active',
  'closed',
  'cancelled'
);

create type public.position_status as enum (
  'scheduled',
  'active',
  'awarded',
  'retired',
  'cancelled',
  'completed'
);

create table public.cycles (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  cycle_no smallint not null check (cycle_no > 0),
  start_date date not null,
  end_date date not null check (end_date >= start_date),
  status public.cycle_status not null default 'planned',
  activated_at timestamptz,
  closed_at timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  unique (group_id, cycle_no),
  unique (group_id, start_date, end_date),
  constraint cycles_active_timestamps_check check (
    (status <> 'active' or activated_at is not null)
    and (status <> 'closed' or closed_at is not null)
  )
);

alter table public.cycles
  add constraint cycles_group_date_excl
  exclude using gist (
    group_id with =,
    daterange(start_date, end_date, '[]') with &&
  );

create index cycles_group_status_start_idx
  on public.cycles (group_id, status, start_date);

create index cycles_group_end_idx
  on public.cycles (group_id, end_date);

create unique index cycles_one_active_per_group_uidx
  on public.cycles (group_id)
  where status = 'active';

create table public.share_positions (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  position_code text not null check (length(btrim(position_code)) between 1 and 40),
  initial_owner_participant_id uuid not null,
  starts_cycle_no smallint not null check (starts_cycle_no > 0),
  status public.position_status not null default 'scheduled',
  awarded_cycle_id uuid,
  archived_at timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, id),
  foreign key (group_id, initial_owner_participant_id)
    references public.participants (group_id, id)
    on delete restrict,
  foreign key (group_id, awarded_cycle_id)
    references public.cycles (group_id, id)
    on delete restrict,
  constraint share_positions_awarded_cycle_check check (
    (status = 'awarded' and awarded_cycle_id is not null)
    or (status <> 'awarded' and awarded_cycle_id is null)
  )
);

create unique index share_positions_group_code_uidx
  on public.share_positions (group_id, lower(position_code));

create index share_positions_group_status_idx
  on public.share_positions (group_id, status);

create table public.position_rate_periods (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  position_id uuid not null,
  daily_rate_pkr public.pkr_amount not null,
  from_cycle_no smallint not null check (from_cycle_no > 0),
  to_cycle_no smallint check (to_cycle_no is null or to_cycle_no >= from_cycle_no),
  reason public.nonblank_text not null,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  unique (position_id, from_cycle_no),
  unique (group_id, id),
  foreign key (group_id, position_id)
    references public.share_positions (group_id, id)
    on delete restrict
);

alter table public.position_rate_periods
  add constraint position_rate_periods_range_excl
  exclude using gist (
    position_id with =,
    int4range(
      from_cycle_no,
      coalesce(to_cycle_no + 1, 2147483647),
      '[)'
    ) with &&
  );

create index position_rate_periods_position_from_idx
  on public.position_rate_periods (position_id, from_cycle_no);

create table public.share_ownership_periods (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  position_id uuid not null,
  participant_id uuid not null,
  from_cycle_no smallint not null check (from_cycle_no > 0),
  to_cycle_no smallint check (to_cycle_no is null or to_cycle_no >= from_cycle_no),
  transfer_reason public.nonblank_text not null,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  unique (position_id, from_cycle_no),
  unique (group_id, id),
  foreign key (group_id, position_id)
    references public.share_positions (group_id, id)
    on delete restrict,
  foreign key (group_id, participant_id)
    references public.participants (group_id, id)
    on delete restrict
);

alter table public.share_ownership_periods
  add constraint share_ownership_periods_range_excl
  exclude using gist (
    position_id with =,
    int4range(
      from_cycle_no,
      coalesce(to_cycle_no + 1, 2147483647),
      '[)'
    ) with &&
  );

create index share_ownership_periods_position_from_idx
  on public.share_ownership_periods (position_id, from_cycle_no);

create index share_ownership_periods_participant_idx
  on public.share_ownership_periods (group_id, participant_id, from_cycle_no);

create or replace function app_private.max_activated_cycle_no(p_group_id uuid)
returns smallint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select coalesce(max(cycle.cycle_no), 0::smallint)
  from public.cycles cycle
  where cycle.group_id = p_group_id
    and cycle.status in ('active', 'closed');
$$;

create or replace function app_private.position_daily_rate_for_cycle(
  p_group_id uuid,
  p_position_id uuid,
  p_cycle_no smallint
)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select rate_period.daily_rate_pkr::bigint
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

create or replace function app_private.sum_unawarded_daily_rate_for_cycle(
  p_group_id uuid,
  p_cycle_no smallint,
  p_exclude_position_id uuid default null
)
returns bigint
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select coalesce(
    sum(app_private.position_daily_rate_for_cycle(
      p_group_id,
      position.id,
      p_cycle_no
    )),
    0::bigint
  )
  from public.share_positions position
  where position.group_id = p_group_id
    and position.archived_at is null
    and position.status not in ('awarded', 'cancelled', 'retired', 'completed')
    and position.starts_cycle_no <= p_cycle_no
    and (p_exclude_position_id is null or position.id <> p_exclude_position_id)
    and app_private.position_daily_rate_for_cycle(
      p_group_id,
      position.id,
      p_cycle_no
    ) is not null
    and exists (
      select 1
      from public.share_ownership_periods ownership
      join public.participants participant
        on participant.group_id = ownership.group_id
        and participant.id = ownership.participant_id
      where ownership.group_id = p_group_id
        and ownership.position_id = position.id
        and ownership.from_cycle_no <= p_cycle_no
        and (
          ownership.to_cycle_no is null
          or ownership.to_cycle_no >= p_cycle_no
        )
        and participant.enrolled_from_cycle_no <= p_cycle_no
        and participant.archived_at is null
    );
$$;

create or replace function app_private.remaining_unawarded_cycles(
  p_group_id uuid,
  p_cycle_no smallint
)
returns integer
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select greatest(
    (
      select group_row.cycle_count
      from public.kameti_groups group_row
      where group_row.id = p_group_id
    )::integer - p_cycle_no::integer + 1,
    0
  );
$$;

create or replace function app_private.assert_share_capacity_for_cycles(
  p_group_id uuid,
  p_from_cycle_no smallint,
  p_position_id uuid,
  p_rate_delta bigint
)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_group public.kameti_groups%rowtype;
  v_cycle_no smallint;
  v_sum bigint;
  v_limit bigint;
begin
  select *
  into v_group
  from public.kameti_groups
  where id = p_group_id;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND');
  end if;

  if p_rate_delta <= 0 then
    return;
  end if;

  for v_cycle_no in
    select series.cycle_no
    from generate_series(
      p_from_cycle_no::integer,
      v_group.cycle_count::integer
    ) as series(cycle_no)
  loop
    v_sum := app_private.sum_unawarded_daily_rate_for_cycle(
      p_group_id,
      v_cycle_no::smallint,
      p_position_id
    ) + p_rate_delta;

    v_limit := app_private.remaining_unawarded_cycles(
      p_group_id,
      v_cycle_no::smallint
    )::bigint * v_group.full_share_daily_pkr::bigint;

    if v_sum > v_limit then
      perform app_private.raise_business_error('CAPACITY_EXCEEDED');
    end if;
  end loop;
end;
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
  returning * into v_position;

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
    v_position.id,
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
    v_position.id,
    p_participant_id,
    p_starts_cycle_no,
    null,
    btrim(p_reason),
    p_actor
  );

  return v_position.id;
end;
$$;

create or replace function app_private.assert_cycle_chronology(
  p_group_id uuid,
  p_cycle_no smallint,
  p_start_date date,
  p_end_date date,
  p_exclude_cycle_id uuid default null
)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_group public.kameti_groups%rowtype;
  v_prev public.cycles%rowtype;
  v_next public.cycles%rowtype;
begin
  select *
  into v_group
  from public.kameti_groups
  where id = p_group_id;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND');
  end if;

  if p_cycle_no is null
    or p_cycle_no < 1
    or p_cycle_no > v_group.cycle_count then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'cycleNo');
  end if;

  if p_start_date is null
    or p_end_date is null
    or p_end_date < p_start_date then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'startDate');
  end if;

  if p_cycle_no > 1 then
    select *
    into v_prev
    from public.cycles
    where group_id = p_group_id
      and cycle_no = p_cycle_no - 1;

    if not found then
      perform app_private.raise_business_error('CYCLE_SEQUENCE_INVALID', 'cycleNo');
    end if;

    if p_start_date <= v_prev.end_date then
      perform app_private.raise_business_error('CYCLE_SEQUENCE_INVALID', 'startDate');
    end if;
  end if;

  select *
  into v_next
  from public.cycles
  where group_id = p_group_id
    and cycle_no = p_cycle_no + 1
    and (p_exclude_cycle_id is null or id <> p_exclude_cycle_id);

  if found and v_next.start_date <= p_end_date then
    perform app_private.raise_business_error('CYCLE_SEQUENCE_INVALID', 'endDate');
  end if;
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

create or replace function public.rpc_add_share_position(
  p_group_id uuid,
  p_participant_id uuid,
  p_position_code text,
  p_daily_rate_pkr bigint,
  p_starts_cycle_no smallint,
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
  v_position_id uuid;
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
    and event_type = 'position.created'
    and request_id = p_idempotency_key;

  if found then
    return v_existing_after || jsonb_build_object('replayed', true);
  end if;

  v_position_id := app_private.insert_share_position(
    p_group_id,
    p_participant_id,
    p_position_code,
    p_daily_rate_pkr,
    p_starts_cycle_no,
    p_reason,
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
    'position.created',
    'share_positions',
    v_position_id,
    null,
    jsonb_build_object(
      'positionId', v_position_id,
      'replayed', false
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'positionId', v_position_id,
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
      'snapshotCount', 0,
      'totalExpectedPkr', '0',
      'replayed', false
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'cycleId', v_cycle.id,
    'snapshotCount', 0,
    'totalExpectedPkr', '0',
    'replayed', false
  );
end;
$$;

create or replace function public.rpc_close_cycle(
  p_group_id uuid,
  p_cycle_id uuid,
  p_closed_on date,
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
    and event_type = 'cycle.closed'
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

  if v_cycle.status <> 'active' then
    perform app_private.raise_business_error('INVALID_STATE', 'cycleId');
  end if;

  if p_closed_on is null
    or p_closed_on < v_cycle.end_date
    or p_closed_on > app_private.karachi_today() then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'closedOn');
  end if;

  update public.cycles
  set status = 'closed',
      closed_at = clock_timestamp(),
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
    'cycle.closed',
    'cycles',
    v_cycle.id,
    jsonb_build_object('closedOn', p_closed_on),
    jsonb_build_object(
      'cycleId', v_cycle.id,
      'status', v_cycle.status,
      'replayed', false
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'cycleId', v_cycle.id,
    'status', v_cycle.status,
    'replayed', false
  );
end;
$$;

create or replace function public.rpc_create_participant(
  p_group_id uuid,
  p_display_name text,
  p_phone_e164 text,
  p_participant_number text,
  p_enrolled_from_cycle_no smallint,
  p_initial_positions jsonb,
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
  v_person public.people%rowtype;
  v_participant public.participants%rowtype;
  v_existing_after jsonb;
  v_positions jsonb := coalesce(p_initial_positions, '[]'::jsonb);
  v_position jsonb;
  v_position_code text;
  v_daily_rate bigint;
  v_position_ids jsonb := '[]'::jsonb;
  v_position_id uuid;
  v_index integer;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error(
      'VALIDATION_FAILED',
      'idempotencyKey'
    );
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
    and event_type = 'participant.created'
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

  if length(btrim(coalesce(p_display_name, ''))) not between 1 and 160 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'displayName');
  end if;

  if p_phone_e164 is not null
    and p_phone_e164 !~ '^\+[1-9][0-9]{7,14}$' then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'phoneE164');
  end if;

  if length(btrim(coalesce(p_participant_number, ''))) not between 1 and 30 then
    perform app_private.raise_business_error(
      'VALIDATION_FAILED',
      'participantNumber'
    );
  end if;

  if p_enrolled_from_cycle_no is null
    or p_enrolled_from_cycle_no < 1
    or p_enrolled_from_cycle_no > v_group.cycle_count then
    perform app_private.raise_business_error(
      'VALIDATION_FAILED',
      'enrolledFromCycleNo'
    );
  end if;

  if jsonb_typeof(v_positions) <> 'array' then
    perform app_private.raise_business_error(
      'VALIDATION_FAILED',
      'initialPositions'
    );
  end if;

  insert into public.people (
    group_id,
    display_name,
    phone_e164,
    created_by,
    updated_by
  )
  values (
    p_group_id,
    btrim(p_display_name),
    nullif(btrim(coalesce(p_phone_e164, '')), ''),
    v_actor,
    v_actor
  )
  returning * into v_person;

  insert into public.participants (
    group_id,
    person_id,
    participant_number,
    enrolled_from_cycle_no,
    created_by,
    updated_by
  )
  values (
    p_group_id,
    v_person.id,
    btrim(p_participant_number),
    p_enrolled_from_cycle_no,
    v_actor,
    v_actor
  )
  returning * into v_participant;

  for v_index in 0..jsonb_array_length(v_positions) - 1 loop
    v_position := v_positions -> v_index;

    if jsonb_typeof(v_position) <> 'object' then
      perform app_private.raise_business_error(
        'VALIDATION_FAILED',
        'initialPositions'
      );
    end if;

    v_position_code := btrim(coalesce(v_position ->> 'positionCode', ''));
    begin
      v_daily_rate := (v_position ->> 'dailyRatePkr')::bigint;
    exception
      when others then
        perform app_private.raise_business_error(
          'VALIDATION_FAILED',
          'initialPositions'
        );
    end;

    v_position_id := app_private.insert_share_position(
      p_group_id,
      v_participant.id,
      v_position_code,
      v_daily_rate,
      p_enrolled_from_cycle_no,
      'Initial position',
      v_actor
    );

    v_position_ids := v_position_ids || to_jsonb(v_position_id);
  end loop;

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
    'participant.created',
    'participants',
    v_participant.id,
    null,
    jsonb_build_object(
      'personId', v_person.id,
      'participantId', v_participant.id,
      'positionIds', v_position_ids,
      'replayed', false
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'personId', v_person.id,
    'participantId', v_participant.id,
    'positionIds', v_position_ids,
    'replayed', false
  );
end;
$$;

alter table public.cycles enable row level security;
alter table public.cycles force row level security;
alter table public.share_positions enable row level security;
alter table public.share_positions force row level security;
alter table public.position_rate_periods enable row level security;
alter table public.position_rate_periods force row level security;
alter table public.share_ownership_periods enable row level security;
alter table public.share_ownership_periods force row level security;

create policy cycles_select_member
on public.cycles
for select
to authenticated
using (app_private.is_group_member(group_id));

create policy share_positions_select_member
on public.share_positions
for select
to authenticated
using (app_private.is_group_member(group_id));

create policy position_rate_periods_select_member
on public.position_rate_periods
for select
to authenticated
using (app_private.is_group_member(group_id));

create policy share_ownership_periods_select_member
on public.share_ownership_periods
for select
to authenticated
using (app_private.is_group_member(group_id));

revoke all on table public.cycles from public, anon, authenticated;
revoke all on table public.share_positions from public, anon, authenticated;
revoke all on table public.position_rate_periods from public, anon, authenticated;
revoke all on table public.share_ownership_periods from public, anon, authenticated;

grant select on table public.cycles to authenticated;
grant select on table public.share_positions to authenticated;
grant select on table public.position_rate_periods to authenticated;
grant select on table public.share_ownership_periods to authenticated;

revoke all on function app_private.max_activated_cycle_no(uuid)
  from public, anon, authenticated;
revoke all on function app_private.position_daily_rate_for_cycle(uuid, uuid, smallint)
  from public, anon, authenticated;
revoke all on function app_private.sum_unawarded_daily_rate_for_cycle(uuid, smallint, uuid)
  from public, anon, authenticated;
revoke all on function app_private.remaining_unawarded_cycles(uuid, smallint)
  from public, anon, authenticated;
revoke all on function app_private.assert_share_capacity_for_cycles(
  uuid,
  smallint,
  uuid,
  bigint
) from public, anon, authenticated;
revoke all on function app_private.insert_share_position(
  uuid,
  uuid,
  text,
  bigint,
  smallint,
  text,
  uuid
) from public, anon, authenticated;
revoke all on function app_private.assert_cycle_chronology(
  uuid,
  smallint,
  date,
  date,
  uuid
) from public, anon, authenticated;

revoke all on function public.rpc_create_cycle(
  uuid,
  smallint,
  date,
  date,
  uuid
) from public, anon;
revoke all on function public.rpc_update_draft_cycle(
  uuid,
  uuid,
  date,
  date,
  integer,
  uuid
) from public, anon;
revoke all on function public.rpc_add_share_position(
  uuid,
  uuid,
  text,
  bigint,
  smallint,
  text,
  uuid
) from public, anon;
revoke all on function public.rpc_schedule_position_rate(
  uuid,
  uuid,
  bigint,
  smallint,
  text,
  uuid
) from public, anon;
revoke all on function public.rpc_transfer_share_position(
  uuid,
  uuid,
  uuid,
  smallint,
  text,
  uuid
) from public, anon;
revoke all on function public.rpc_activate_cycle(
  uuid,
  uuid,
  uuid
) from public, anon;
revoke all on function public.rpc_close_cycle(
  uuid,
  uuid,
  date,
  uuid
) from public, anon;

grant execute on function public.rpc_create_cycle(
  uuid,
  smallint,
  date,
  date,
  uuid
) to authenticated;
grant execute on function public.rpc_update_draft_cycle(
  uuid,
  uuid,
  date,
  date,
  integer,
  uuid
) to authenticated;
grant execute on function public.rpc_add_share_position(
  uuid,
  uuid,
  text,
  bigint,
  smallint,
  text,
  uuid
) to authenticated;
grant execute on function public.rpc_schedule_position_rate(
  uuid,
  uuid,
  bigint,
  smallint,
  text,
  uuid
) to authenticated;
grant execute on function public.rpc_transfer_share_position(
  uuid,
  uuid,
  uuid,
  smallint,
  text,
  uuid
) to authenticated;
grant execute on function public.rpc_activate_cycle(
  uuid,
  uuid,
  uuid
) to authenticated;
grant execute on function public.rpc_close_cycle(
  uuid,
  uuid,
  date,
  uuid
) to authenticated;

commit;
