begin;

create extension if not exists pgcrypto with schema extensions;

create schema if not exists app_private;
revoke all on schema app_private from public, anon, authenticated;

create type public.app_role as enum ('admin', 'operator');
create type public.group_status as enum (
  'draft',
  'cutover_ready',
  'active',
  'archived'
);

create domain public.pkr_amount as bigint
  check (value > 0);

create domain public.pkr_nonnegative as bigint
  check (value >= 0);

create domain public.nonblank_text as text
  check (length(btrim(value)) between 1 and 500);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    check (length(btrim(display_name)) between 1 and 120),
  is_platform_disabled boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);

create table public.kameti_groups (
  id uuid primary key default extensions.gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  full_share_daily_pkr public.pkr_amount not null,
  cycle_count smallint not null check (cycle_count between 1 and 120),
  business_timezone text not null default 'Asia/Karachi'
    check (business_timezone = 'Asia/Karachi'),
  status public.group_status not null default 'draft',
  cutover_ready_at timestamptz,
  activated_at timestamptz,
  archived_at timestamptz,
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid not null references auth.users (id) on delete restrict,
  constraint kameti_groups_status_timestamps_check check (
    (
      status = 'draft'
      and cutover_ready_at is null
      and activated_at is null
      and archived_at is null
    )
    or (
      status = 'cutover_ready'
      and cutover_ready_at is not null
      and activated_at is null
      and archived_at is null
    )
    or (
      status = 'active'
      and activated_at is not null
      and archived_at is null
    )
    or (
      status = 'archived'
      and activated_at is not null
      and archived_at is not null
    )
  ),
  unique (id, created_by)
);

create table public.group_memberships (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  user_id uuid not null references public.profiles (id) on delete restrict,
  role public.app_role not null,
  is_active boolean not null default true,
  invited_by uuid references public.profiles (id) on delete restrict,
  joined_at timestamptz not null default clock_timestamp(),
  version integer not null default 1 check (version > 0),
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid not null references auth.users (id) on delete restrict,
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid not null references auth.users (id) on delete restrict,
  unique (group_id, user_id),
  unique (id, group_id)
);

create index group_memberships_active_user_group_idx
  on public.group_memberships (user_id, group_id)
  where is_active;

create index group_memberships_active_group_role_idx
  on public.group_memberships (group_id, role)
  where is_active;

create table public.configuration_audit_events (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  actor_user_id uuid not null references auth.users (id) on delete restrict,
  event_type text not null check (length(btrim(event_type)) between 1 and 100),
  entity_table text not null
    check (length(btrim(entity_table)) between 1 and 100),
  entity_id uuid not null,
  before_json jsonb,
  after_json jsonb,
  reason text check (reason is null or length(btrim(reason)) between 1 and 500),
  occurred_at timestamptz not null default clock_timestamp(),
  request_id uuid not null,
  unique (group_id, actor_user_id, event_type, request_id)
);

create index configuration_audit_events_group_time_idx
  on public.configuration_audit_events (group_id, occurred_at desc);

create index configuration_audit_events_entity_idx
  on public.configuration_audit_events (
    group_id,
    entity_table,
    entity_id,
    occurred_at desc
  );

create table app_private.bootstrap_control (
  singleton boolean primary key default true check (singleton),
  allow_initial_group boolean not null default true,
  updated_at timestamptz not null default clock_timestamp()
);

insert into app_private.bootstrap_control (singleton, allow_initial_group)
values (true, true)
on conflict (singleton) do nothing;

create or replace function app_private.raise_business_error(
  p_code text,
  p_field text default null
)
returns void
language plpgsql
volatile
set search_path = pg_catalog
as $$
begin
  raise exception using
    errcode = 'P0001',
    message = p_code,
    detail = json_build_object(
      'code', p_code,
      'field', p_field
    )::text;
end;
$$;

create or replace function app_private.karachi_today()
returns date
language sql
stable
set search_path = pg_catalog
as $$
  select (clock_timestamp() at time zone 'Asia/Karachi')::date;
$$;

create or replace function app_private.group_lock_key(p_group_id uuid)
returns bigint
language sql
immutable
strict
set search_path = pg_catalog
as $$
  select hashtextextended(p_group_id::text, 0);
$$;

create or replace function app_private.is_group_member(p_group_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select exists (
    select 1
    from public.group_memberships membership
    join public.profiles profile on profile.id = membership.user_id
    where membership.group_id = p_group_id
      and membership.user_id = auth.uid()
      and membership.is_active
      and not profile.is_platform_disabled
  );
$$;

create or replace function app_private.has_group_role(
  p_group_id uuid,
  p_allowed public.app_role[]
)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select exists (
    select 1
    from public.group_memberships membership
    join public.profiles profile on profile.id = membership.user_id
    where membership.group_id = p_group_id
      and membership.user_id = auth.uid()
      and membership.is_active
      and membership.role = any (p_allowed)
      and not profile.is_platform_disabled
  );
$$;

create or replace function app_private.require_group_role(
  p_group_id uuid,
  p_allowed public.app_role[]
)
returns uuid
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    perform app_private.raise_business_error('UNAUTHENTICATED');
  end if;

  if not app_private.has_group_role(p_group_id, p_allowed) then
    perform app_private.raise_business_error('FORBIDDEN');
  end if;

  return v_actor;
end;
$$;

create or replace function app_private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_display_name text;
begin
  v_display_name := left(
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      'User'
    ),
    120
  );

  insert into public.profiles (id, display_name)
  values (new.id, v_display_name)
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function app_private.handle_new_auth_user();

create or replace function app_private.prevent_group_financial_rewrite()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  if old.activated_at is not null and (
    new.full_share_daily_pkr <> old.full_share_daily_pkr
    or new.cycle_count <> old.cycle_count
    or new.business_timezone <> old.business_timezone
  ) then
    perform app_private.raise_business_error('IMMUTABLE_FINANCIAL_RECORD');
  end if;

  return new;
end;
$$;

create trigger protect_group_financial_configuration
before update on public.kameti_groups
for each row execute function app_private.prevent_group_financial_rewrite();

create or replace function public.get_my_memberships()
returns table (
  group_id uuid,
  group_name text,
  group_status public.group_status,
  membership_id uuid,
  membership_role public.app_role,
  membership_version integer
)
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  select
    kameti_group.id,
    kameti_group.name,
    kameti_group.status,
    membership.id,
    membership.role,
    membership.version
  from public.group_memberships membership
  join public.kameti_groups kameti_group
    on kameti_group.id = membership.group_id
  join public.profiles profile
    on profile.id = membership.user_id
  where membership.user_id = auth.uid()
    and membership.is_active
    and not profile.is_platform_disabled
  order by membership.joined_at, membership.id;
$$;

create or replace function public.rpc_create_group(
  p_name text,
  p_full_share_daily_pkr bigint,
  p_cycle_count smallint,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private, extensions
as $$
declare
  v_actor uuid := auth.uid();
  v_group public.kameti_groups%rowtype;
  v_existing_event public.configuration_audit_events%rowtype;
  v_bootstrap_allowed boolean;
begin
  if v_actor is null then
    perform app_private.raise_business_error('UNAUTHENTICATED');
  end if;

  if not exists (
    select 1
    from public.profiles
    where id = v_actor
      and not is_platform_disabled
  ) then
    perform app_private.raise_business_error('FORBIDDEN');
  end if;

  if p_idempotency_key is null then
    perform app_private.raise_business_error(
      'VALIDATION_FAILED',
      'idempotencyKey'
    );
  end if;

  perform pg_advisory_xact_lock(hashtextextended('kameti-bootstrap', 0));

  select *
  into v_existing_event
  from public.configuration_audit_events
  where actor_user_id = v_actor
    and event_type = 'group.created'
    and request_id = p_idempotency_key;

  if found then
    select *
    into v_group
    from public.kameti_groups
    where id = v_existing_event.entity_id;

    if v_group.name <> btrim(p_name)
      or v_group.full_share_daily_pkr <> p_full_share_daily_pkr
      or v_group.cycle_count <> p_cycle_count then
      perform app_private.raise_business_error('IDEMPOTENCY_KEY_REUSED');
    end if;

    return jsonb_build_object(
      'groupId', v_group.id,
      'version', v_group.version,
      'replayed', true
    );
  end if;

  if length(btrim(coalesce(p_name, ''))) not between 1 and 120 then
    perform app_private.raise_business_error('VALIDATION_FAILED', 'name');
  end if;

  if p_full_share_daily_pkr is null or p_full_share_daily_pkr <= 0 then
    perform app_private.raise_business_error(
      'VALIDATION_FAILED',
      'fullShareDailyPkr'
    );
  end if;

  if p_cycle_count is null or p_cycle_count not between 1 and 120 then
    perform app_private.raise_business_error(
      'VALIDATION_FAILED',
      'cycleCount'
    );
  end if;

  if exists (
    select 1
    from public.group_memberships
    where user_id = v_actor
      and is_active
  ) then
    perform app_private.raise_business_error('FORBIDDEN');
  end if;

  select allow_initial_group
  into v_bootstrap_allowed
  from app_private.bootstrap_control
  where singleton
  for update;

  if not coalesce(v_bootstrap_allowed, false) then
    perform app_private.raise_business_error('FORBIDDEN');
  end if;

  insert into public.kameti_groups (
    name,
    full_share_daily_pkr,
    cycle_count,
    created_by,
    updated_by
  )
  values (
    btrim(p_name),
    p_full_share_daily_pkr,
    p_cycle_count,
    v_actor,
    v_actor
  )
  returning * into v_group;

  insert into public.group_memberships (
    group_id,
    user_id,
    role,
    created_by,
    updated_by
  )
  values (
    v_group.id,
    v_actor,
    'admin',
    v_actor,
    v_actor
  );

  update app_private.bootstrap_control
  set allow_initial_group = false,
      updated_at = clock_timestamp()
  where singleton;

  insert into public.configuration_audit_events (
    group_id,
    actor_user_id,
    event_type,
    entity_table,
    entity_id,
    after_json,
    request_id
  )
  values (
    v_group.id,
    v_actor,
    'group.created',
    'kameti_groups',
    v_group.id,
    jsonb_build_object(
      'name', v_group.name,
      'fullShareDailyPkr', v_group.full_share_daily_pkr::text,
      'cycleCount', v_group.cycle_count,
      'status', v_group.status
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'groupId', v_group.id,
    'version', v_group.version,
    'replayed', false
  );
end;
$$;

create or replace function public.rpc_update_membership(
  p_group_id uuid,
  p_membership_id uuid,
  p_role public.app_role,
  p_is_active boolean,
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
  v_membership public.group_memberships%rowtype;
  v_before jsonb;
  v_existing_after jsonb;
begin
  if p_idempotency_key is null then
    perform app_private.raise_business_error(
      'VALIDATION_FAILED',
      'idempotencyKey'
    );
  end if;

  if p_role is null or p_is_active is null
    or p_expected_version is null or p_expected_version <= 0 then
    perform app_private.raise_business_error('VALIDATION_FAILED');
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
    and event_type = 'membership.updated'
    and entity_id = p_membership_id
    and request_id = p_idempotency_key;

  if found then
    if v_existing_after ->> 'role' <> p_role::text
      or (v_existing_after ->> 'isActive')::boolean <> p_is_active then
      perform app_private.raise_business_error('IDEMPOTENCY_KEY_REUSED');
    end if;

    select *
    into v_membership
    from public.group_memberships
    where id = p_membership_id
      and group_id = p_group_id;

    return jsonb_build_object(
      'membershipId', v_membership.id,
      'version', v_membership.version,
      'role', v_membership.role,
      'isActive', v_membership.is_active,
      'replayed', true
    );
  end if;

  select *
  into v_membership
  from public.group_memberships
  where id = p_membership_id
    and group_id = p_group_id
  for update;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND');
  end if;

  if v_membership.version <> p_expected_version then
    perform app_private.raise_business_error('STALE_VERSION');
  end if;

  if v_membership.role = 'admin'
    and v_membership.is_active
    and (p_role <> 'admin' or not p_is_active)
    and not exists (
      select 1
      from public.group_memberships other_admin
      where other_admin.group_id = p_group_id
        and other_admin.id <> v_membership.id
        and other_admin.role = 'admin'
        and other_admin.is_active
    ) then
    perform app_private.raise_business_error('INVALID_STATE');
  end if;

  v_before := jsonb_build_object(
    'role', v_membership.role,
    'isActive', v_membership.is_active,
    'version', v_membership.version
  );

  update public.group_memberships
  set role = p_role,
      is_active = p_is_active,
      version = version + 1,
      updated_at = clock_timestamp(),
      updated_by = v_actor
  where id = v_membership.id
  returning * into v_membership;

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
    'membership.updated',
    'group_memberships',
    v_membership.id,
    v_before,
    jsonb_build_object(
      'role', v_membership.role,
      'isActive', v_membership.is_active,
      'version', v_membership.version
    ),
    p_idempotency_key
  );

  return jsonb_build_object(
    'membershipId', v_membership.id,
    'version', v_membership.version,
    'role', v_membership.role,
    'isActive', v_membership.is_active,
    'replayed', false
  );
end;
$$;

create or replace function public.rpc_update_profile_display_name(
  p_display_name text
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid := auth.uid();
  v_profile public.profiles%rowtype;
begin
  if v_actor is null then
    perform app_private.raise_business_error('UNAUTHENTICATED');
  end if;

  if length(btrim(coalesce(p_display_name, ''))) not between 1 and 120 then
    perform app_private.raise_business_error(
      'VALIDATION_FAILED',
      'displayName'
    );
  end if;

  update public.profiles
  set display_name = btrim(p_display_name),
      updated_at = clock_timestamp()
  where id = v_actor
    and not is_platform_disabled
  returning * into v_profile;

  if not found then
    perform app_private.raise_business_error('NOT_FOUND');
  end if;

  return jsonb_build_object(
    'profileId', v_profile.id,
    'displayName', v_profile.display_name
  );
end;
$$;

alter table public.profiles enable row level security;
alter table public.profiles force row level security;
alter table public.kameti_groups enable row level security;
alter table public.kameti_groups force row level security;
alter table public.group_memberships enable row level security;
alter table public.group_memberships force row level security;
alter table public.configuration_audit_events enable row level security;
alter table public.configuration_audit_events force row level security;

create policy profiles_select_own
on public.profiles
for select
to authenticated
using (id = auth.uid());

create policy kameti_groups_select_member
on public.kameti_groups
for select
to authenticated
using (app_private.is_group_member(id));

create policy group_memberships_select_own_or_admin
on public.group_memberships
for select
to authenticated
using (
  user_id = auth.uid()
  or app_private.has_group_role(
    group_id,
    array['admin']::public.app_role[]
  )
);

create policy configuration_audit_events_select_member
on public.configuration_audit_events
for select
to authenticated
using (app_private.is_group_member(group_id));

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;
revoke all on all functions in schema app_private from public, anon, authenticated;

grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant select on public.kameti_groups to authenticated;
grant select on public.group_memberships to authenticated;
grant select on public.configuration_audit_events to authenticated;
grant execute on function public.get_my_memberships() to authenticated;
grant execute on function public.rpc_create_group(
  text,
  bigint,
  smallint,
  uuid
) to authenticated;
grant execute on function public.rpc_update_membership(
  uuid,
  uuid,
  public.app_role,
  boolean,
  integer,
  uuid
) to authenticated;
grant execute on function public.rpc_update_profile_display_name(text)
  to authenticated;

grant usage on schema app_private to authenticated;
grant execute on function app_private.is_group_member(uuid) to authenticated;
grant execute on function app_private.has_group_role(
  uuid,
  public.app_role[]
) to authenticated;

alter default privileges in schema public
  revoke all on tables from anon, authenticated;
alter default privileges in schema public
  revoke all on sequences from anon, authenticated;
alter default privileges in schema public
  revoke all on functions from anon, authenticated;
alter default privileges in schema app_private
  revoke all on tables from public, anon, authenticated;
alter default privileges in schema app_private
  revoke all on functions from public, anon, authenticated;

commit;
