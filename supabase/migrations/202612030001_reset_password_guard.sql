begin;

-- Chỉ cho phép đặt lại mật khẩu của tài khoản đang hoạt động và không trong quá trình xóa.
create function public.admin_require_resettable(p_actor uuid, p_target uuid) returns void
language plpgsql security definer stable set search_path = '' as $$
begin
  perform public.require_admin_actor(p_actor);
  if not exists (
    select 1 from public.user_roles r
    join auth.users a on a.id = r.user_id
    where r.user_id = p_target and r.is_active and r.deletion_mode is null and a.deleted_at is null
  ) then
    raise exception 'account_unavailable';
  end if;
end $$;

revoke all on function public.admin_require_resettable(uuid, uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_require_resettable(uuid, uuid) to service_role;

commit;
