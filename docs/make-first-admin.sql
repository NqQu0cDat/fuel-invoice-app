-- Replace the email with that of an existing active account. Run in Supabase SQL Editor.
do $$
declare
  account_email constant text := 'DIEN_EMAIL_ADMIN_VAO_DAY';
begin
  perform pg_advisory_xact_lock(86274351319201);
  if exists (select 1 from public.user_roles where role = 'admin' and is_active) then
    raise exception 'An active admin already exists. Use the administration screen.';
  end if;
  update public.user_roles r set role = 'admin'
  from auth.users a
  where r.user_id = a.id and lower(a.email) = lower(account_email)
    and a.deleted_at is null and r.is_active and r.deletion_mode is null;
  if not found then raise exception 'No active account found with this email.'; end if;
end $$;
