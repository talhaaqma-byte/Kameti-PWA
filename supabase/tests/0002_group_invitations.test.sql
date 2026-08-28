begin;

create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (
  id,
  aud,
  role,
  email,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  is_sso_user,
  is_anonymous
)
values
  (
    '30000000-0000-4000-8000-000000000001',
    'authenticated',
    'authenticated',
    'invite-admin@example.test',
    '{"provider":"email","providers":["email"]}',
    '{"display_name":"Invite Admin"}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '30000000-0000-4000-8000-000000000002',
    'authenticated',
    'authenticated',
    'invited-operator@example.test',
    '{"provider":"email","providers":["email"]}',
    '{}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  ),
  (
    '30000000-0000-4000-8000-000000000003',
    'authenticated',
    'authenticated',
    'wrong-person@example.test',
    '{"provider":"email","providers":["email"]}',
    '{}',
    clock_timestamp(),
    clock_timestamp(),
    false,
    false
  );

insert into public.kameti_groups (
  id,
  name,
  full_share_daily_pkr,
  cycle_count,
  created_by,
  updated_by
)
values (
  '31000000-0000-4000-8000-000000000001',
  'Invitation Group',
  2000,
  12,
  '30000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001'
);

insert into public.group_memberships (
  group_id,
  user_id,
  role,
  created_by,
  updated_by
)
values (
  '31000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001',
  'admin',
  '30000000-0000-4000-8000-000000000001',
  '30000000-0000-4000-8000-000000000001'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '30000000-0000-4000-8000-000000000001',
  true
);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is(
  (public.authorize_invite(
    '31000000-0000-4000-8000-000000000001'
  ) ->> 'authorized')::boolean,
  true,
  'group Admin is authorized to invite'
);

select throws_ok(
  $$
    select *
    from app_private.pending_group_invitations
  $$,
  '42501',
  'permission denied for table pending_group_invitations',
  'authenticated clients cannot read pending invitation secrets'
);

select throws_ok(
  $$
    select public.service_create_pending_invitation(
      '32000000-0000-4000-8000-000000000001',
      '31000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      repeat('a', 64),
      repeat('b', 64),
      'Invited Operator',
      'operator',
      clock_timestamp() + interval '1 day'
    )
  $$,
  '42501',
  'permission denied for function service_create_pending_invitation',
  'authenticated clients cannot call service invitation creation'
);

reset role;

select lives_ok(
  $$
    select public.service_create_pending_invitation(
      '32000000-0000-4000-8000-000000000001',
      '31000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      encode(
        extensions.digest(
          'invited-operator@example.test',
          'sha256'
        ),
        'hex'
      ),
      encode(extensions.digest(repeat('t', 40), 'sha256'), 'hex'),
      'Invited Operator',
      'operator',
      clock_timestamp() + interval '1 day'
    )
  $$,
  'service role boundary can create a pending invitation'
);

select is(
  (
    select status
    from app_private.pending_group_invitations
    where id = '32000000-0000-4000-8000-000000000001'
  ),
  'pending'::public.invitation_status,
  'new invitation starts pending'
);

select throws_ok(
  $$
    select public.service_create_pending_invitation(
      '32000000-0000-4000-8000-000000000002',
      '31000000-0000-4000-8000-000000000001',
      '30000000-0000-4000-8000-000000000001',
      encode(
        extensions.digest(
          'invited-operator@example.test',
          'sha256'
        ),
        'hex'
      ),
      encode(extensions.digest(repeat('u', 40), 'sha256'), 'hex'),
      'Invited Operator',
      'operator',
      clock_timestamp() + interval '1 day'
    )
  $$,
  'P0001',
  'INVITE_ALREADY_PENDING',
  'duplicate pending email is rejected'
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '30000000-0000-4000-8000-000000000003',
  true
);

select throws_ok(
  $$
    select public.rpc_accept_invitation(repeat('t', 40))
  $$,
  'P0001',
  'INVITE_INVALID',
  'invitation cannot be accepted by a different email'
);

select set_config(
  'request.jwt.claim.sub',
  '30000000-0000-4000-8000-000000000002',
  true
);

select lives_ok(
  $$
    select public.rpc_accept_invitation(repeat('t', 40))
  $$,
  'matching authenticated user accepts invitation'
);

select is(
  (
    select role
    from public.group_memberships
    where group_id = '31000000-0000-4000-8000-000000000001'
      and user_id = '30000000-0000-4000-8000-000000000002'
  ),
  'operator'::public.app_role,
  'acceptance creates the assigned membership'
);

select is(
  (
    select display_name
    from public.profiles
    where id = '30000000-0000-4000-8000-000000000002'
  ),
  'Invited Operator',
  'acceptance applies the invited display name'
);

select is(
  (
    select (public.rpc_accept_invitation(repeat('t', 40))
      ->> 'replayed')::boolean
  ),
  true,
  'invitation acceptance is idempotent for the same user'
);

select set_config(
  'request.jwt.claim.sub',
  '30000000-0000-4000-8000-000000000002',
  true
);
select throws_ok(
  $$
    select public.authorize_invite(
      '31000000-0000-4000-8000-000000000001'
    )
  $$,
  'P0001',
  'FORBIDDEN',
  'Operator cannot authorize another invitation'
);

reset role;

select is(
  (
    select status
    from app_private.pending_group_invitations
    where id = '32000000-0000-4000-8000-000000000001'
  ),
  'accepted'::public.invitation_status,
  'accepted invitation is permanently marked accepted'
);

select * from finish();
rollback;
