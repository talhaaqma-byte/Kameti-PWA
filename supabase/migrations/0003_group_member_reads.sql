begin;

create or replace function public.get_group_members(p_group_id uuid)
returns table (
  membership_id uuid,
  user_id uuid,
  display_name text,
  membership_role public.app_role,
  is_active boolean,
  joined_at timestamptz,
  membership_version integer
)
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, app_private
as $$
begin
  perform app_private.require_group_role(
    p_group_id,
    array['admin']::public.app_role[]
  );

  return query
  select
    membership.id,
    membership.user_id,
    profile.display_name,
    membership.role,
    membership.is_active,
    membership.joined_at,
    membership.version
  from public.group_memberships membership
  join public.profiles profile on profile.id = membership.user_id
  where membership.group_id = p_group_id
  order by membership.joined_at, membership.id;
end;
$$;

revoke all on function public.get_group_members(uuid)
  from public, anon;
grant execute on function public.get_group_members(uuid)
  to authenticated;

commit;
