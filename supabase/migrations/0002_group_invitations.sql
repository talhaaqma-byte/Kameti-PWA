begin;

create type public.invitation_status as enum (
  'pending',
  'accepted',
  'cancelled',
  'expired'
);

create table app_private.pending_group_invitations (
  id uuid primary key default extensions.gen_random_uuid(),
  group_id uuid not null references public.kameti_groups (id) on delete restrict,
  invited_by uuid not null references auth.users (id) on delete restrict,
  email_hash text not null check (email_hash ~ '^[0-9a-f]{64}$'),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  display_name text not null
    check (length(btrim(display_name)) between 1 and 120),
  role public.app_role not null,
  status public.invitation_status not null default 'pending',
  expires_at timestamptz not null,
  accepted_by uuid references auth.users (id) on delete restrict,
  accepted_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  constraint pending_group_invitations_state_check check (
    (
      status = 'pending'
      and accepted_by is null
      and accepted_at is null
      and cancelled_at is null
    )
    or (
      status = 'accepted'
      and accepted_by is not null
      and accepted_at is not null
      and cancelled_at is null
    )
    or (
      status in ('cancelled', 'expired')
      and accepted_by is null
      and accepted_at is null
      and cancelled_at is not null
    )
  )
);

create index pending_group_invitations_group_status_idx
  on app_private.pending_group_invitations (
    group_id,
    status,
    expires_at
  );

create unique index pending_group_invitations_one_email_idx
  on app_private.pending_group_invitations (group_id, email_hash)
  where status = 'pending';

create or replace function public.authorize_invite(p_group_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_actor uuid;
begin
  v_actor := app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );

  return jsonb_build_object(
    'authorized', true,
    'actorUserId', v_actor
  );
end;
$$;

create or replace function public.service_create_pending_invitation(
  p_invitation_id uuid,
  p_group_id uuid,
  p_invited_by uuid,
  p_email_hash text,
  p_token_hash text,
  p_display_name text,
  p_role public.app_role,
  p_expires_at timestamptz
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_invitation app_private.pending_group_invitations%rowtype;
begin
  if p_invitation_id is null
    or p_group_id is null
    or p_invited_by is null
    or p_email_hash !~ '^[0-9a-f]{64}$'
    or p_token_hash !~ '^[0-9a-f]{64}$'
    or length(btrim(coalesce(p_display_name, ''))) not between 1 and 120
    or p_role is null
    or p_expires_at <= clock_timestamp() then
    perform app_private.raise_business_error('VALIDATION_FAILED');
  end if;

  if not exists (
    select 1
    from public.group_memberships
    where group_id = p_group_id
      and user_id = p_invited_by
      and role = 'admin'
      and is_active
  ) then
    perform app_private.raise_business_error('FORBIDDEN');
  end if;

  update app_private.pending_group_invitations
  set status = 'expired',
      cancelled_at = clock_timestamp()
  where group_id = p_group_id
    and email_hash = p_email_hash
    and status = 'pending'
    and expires_at <= clock_timestamp();

  if exists (
    select 1
    from app_private.pending_group_invitations
    where group_id = p_group_id
      and email_hash = p_email_hash
      and status = 'pending'
  ) then
    perform app_private.raise_business_error('INVITE_ALREADY_PENDING');
  end if;

  insert into app_private.pending_group_invitations (
    id,
    group_id,
    invited_by,
    email_hash,
    token_hash,
    display_name,
    role,
    expires_at
  )
  values (
    p_invitation_id,
    p_group_id,
    p_invited_by,
    p_email_hash,
    p_token_hash,
    btrim(p_display_name),
    p_role,
    p_expires_at
  )
  returning * into v_invitation;

  return jsonb_build_object(
    'invitationId', v_invitation.id,
    'expiresAt', v_invitation.expires_at
  );
end;
$$;

create or replace function public.service_cancel_pending_invitation(
  p_invitation_id uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = pg_catalog, app_private
as $$
begin
  update app_private.pending_group_invitations
  set status = 'cancelled',
      cancelled_at = clock_timestamp()
  where id = p_invitation_id
    and status = 'pending';
end;
$$;

create or replace function public.rpc_accept_invitation(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private, extensions, auth
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
  v_token_hash text;
  v_email_hash text;
  v_invitation app_private.pending_group_invitations%rowtype;
  v_membership public.group_memberships%rowtype;
begin
  if v_actor is null then
    perform app_private.raise_business_error('UNAUTHENTICATED');
  end if;

  if length(coalesce(p_token, '')) < 32 then
    perform app_private.raise_business_error('INVITE_INVALID');
  end if;

  v_token_hash := encode(digest(p_token, 'sha256'), 'hex');

  select *
  into v_invitation
  from app_private.pending_group_invitations
  where token_hash = v_token_hash
  for update;

  if not found then
    perform app_private.raise_business_error('INVITE_INVALID');
  end if;

  if v_invitation.status = 'accepted'
    and v_invitation.accepted_by = v_actor then
    select *
    into v_membership
    from public.group_memberships
    where group_id = v_invitation.group_id
      and user_id = v_actor;

    return jsonb_build_object(
      'groupId', v_membership.group_id,
      'membershipId', v_membership.id,
      'role', v_membership.role,
      'replayed', true
    );
  end if;

  if v_invitation.status <> 'pending'
    or v_invitation.expires_at <= clock_timestamp() then
    perform app_private.raise_business_error('INVITE_INVALID');
  end if;

  select lower(btrim(email))
  into v_email
  from auth.users
  where id = v_actor;

  v_email_hash := encode(digest(v_email, 'sha256'), 'hex');
  if v_email is null or v_email_hash <> v_invitation.email_hash then
    perform app_private.raise_business_error('INVITE_INVALID');
  end if;

  update public.profiles
  set display_name = v_invitation.display_name,
      updated_at = clock_timestamp()
  where id = v_actor;

  insert into public.group_memberships (
    group_id,
    user_id,
    role,
    invited_by,
    created_by,
    updated_by
  )
  values (
    v_invitation.group_id,
    v_actor,
    v_invitation.role,
    v_invitation.invited_by,
    v_invitation.invited_by,
    v_invitation.invited_by
  )
  on conflict (group_id, user_id) do update
  set role = excluded.role,
      is_active = true,
      version = public.group_memberships.version + 1,
      updated_at = clock_timestamp(),
      updated_by = v_invitation.invited_by
  returning * into v_membership;

  update app_private.pending_group_invitations
  set status = 'accepted',
      accepted_by = v_actor,
      accepted_at = clock_timestamp()
  where id = v_invitation.id;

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
    v_invitation.group_id,
    v_actor,
    'membership.invitation_accepted',
    'group_memberships',
    v_membership.id,
    jsonb_build_object(
      'role', v_membership.role,
      'isActive', v_membership.is_active
    ),
    v_invitation.id
  );

  return jsonb_build_object(
    'groupId', v_membership.group_id,
    'membershipId', v_membership.id,
    'role', v_membership.role,
    'replayed', false
  );
end;
$$;

revoke all on table app_private.pending_group_invitations
  from public, anon, authenticated;
revoke all on function public.authorize_invite(uuid)
  from public, anon;
revoke all on function public.service_create_pending_invitation(
  uuid,
  uuid,
  uuid,
  text,
  text,
  text,
  public.app_role,
  timestamptz
) from public, anon, authenticated;
revoke all on function public.service_cancel_pending_invitation(uuid)
  from public, anon, authenticated;
revoke all on function public.rpc_accept_invitation(text)
  from public, anon;

grant execute on function public.authorize_invite(uuid) to authenticated;
grant execute on function public.service_create_pending_invitation(
  uuid,
  uuid,
  uuid,
  text,
  text,
  text,
  public.app_role,
  timestamptz
) to service_role;
grant execute on function public.service_cancel_pending_invitation(uuid)
  to service_role;
grant execute on function public.rpc_accept_invitation(text)
  to authenticated;

commit;
