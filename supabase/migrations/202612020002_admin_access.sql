begin;

create table public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'user' check (role in ('user', 'admin')),
  is_active boolean not null default true,
  deletion_mode text check (deletion_mode is null or (deletion_mode in ('keep', 'purge') and not is_active)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  action text not null,
  target_user_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index admin_audit_recent on public.admin_audit_log (created_at desc, id);
create index admin_audit_by_actor on public.admin_audit_log (admin_id, created_at desc);

create function public.initialize_account_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_roles (user_id) values (new.id) on conflict do nothing;
  if nullif(trim(new.raw_user_meta_data->>'full_name'), '') is not null then
    insert into public.profiles (user_id, full_name)
      values (new.id, trim(new.raw_user_meta_data->>'full_name')) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.initialize_account_role() from public, anon, authenticated;
create trigger initialize_account_role after insert on auth.users
  for each row execute function public.initialize_account_role();

insert into public.user_roles (user_id, is_active)
  select id, (deleted_at is null and coalesce(banned_until <= now(), true))
  from auth.users;

-- Require a live session so a JWT issued before a lock cannot regain access after an unlock.
create function public.has_live_session() returns boolean
language sql security definer stable set search_path = '' as $$
  select exists (
    select 1 from auth.sessions
    where id = nullif(auth.jwt()->>'session_id', '')::uuid and user_id = auth.uid()
  );
$$;

create function public.is_active_user() returns boolean
language sql security definer stable set search_path = '' as $$
  select public.has_live_session() and exists (
    select 1 from public.user_roles where user_id = auth.uid() and is_active
  );
$$;

create function public.is_admin() returns boolean
language sql security definer stable set search_path = '' as $$
  select public.has_live_session() and exists (
    select 1 from public.user_roles where user_id = auth.uid() and role = 'admin' and is_active
  );
$$;

revoke all on function public.has_live_session(), public.is_active_user(), public.is_admin()
  from public, anon, authenticated;
grant execute on function public.has_live_session(), public.is_active_user(), public.is_admin()
  to authenticated;

alter table public.user_roles enable row level security;
alter table public.admin_audit_log enable row level security;
revoke all on public.user_roles, public.admin_audit_log from public, anon, authenticated, service_role;
grant select on public.user_roles, public.admin_audit_log to authenticated;

create policy read_role on public.user_roles for select to authenticated
  using (
    (select public.is_admin())
    or (user_id = (select auth.uid()) and (not is_active or (select public.has_live_session())))
  );
create policy read_audit on public.admin_audit_log for select to authenticated
  using ((select public.is_admin()));

do $$
declare relation_name text;
begin
  foreach relation_name in array array[
    'vehicles', 'invoices', 'invoice_items', 'invoice_file_tasks', 'statements', 'profiles'
  ] loop
    execute format('drop policy own_rows on public.%I', relation_name);
    execute format('create policy account_rows on public.%I for all to authenticated
      using ((select public.is_admin()) or (user_id = (select auth.uid()) and (select public.is_active_user())))
      with check ((select public.is_admin()) or (user_id = (select auth.uid()) and (select public.is_active_user())))',
      relation_name);
  end loop;
end $$;

drop policy invoice_files_owner on storage.objects;
create policy invoice_files_account on storage.objects for all to authenticated
  using (bucket_id = 'invoice-files' and (
    (select public.is_admin())
    or ((storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_active_user()))
  ))
  with check (bucket_id = 'invoice-files' and (
    (select public.is_admin())
    or ((storage.foldername(name))[1] = (select auth.uid())::text and (select public.is_active_user()))
  ));

-- Serialize privilege changes, including dashboard operations and cascaded Auth deletions.
create function public.lock_admin_changes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(86274351319201);
  return null;
end $$;
create trigger serialize_role_changes before update or delete on public.user_roles
  for each statement execute function public.lock_admin_changes();
create trigger serialize_auth_retirement before update of banned_until, deleted_at or delete on auth.users
  for each statement execute function public.lock_admin_changes();

create function public.require_another_admin(p_target uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.user_roles
    where user_id <> p_target and role = 'admin' and is_active
    order by user_id limit 1 for update;
  if not found then
    raise exception 'last_active_admin' using errcode = 'P0001';
  end if;
end $$;

create function public.guard_active_admin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'admin' and old.is_active and (
    tg_op = 'DELETE' or new.role <> 'admin' or not new.is_active or new.user_id <> old.user_id
  ) then
    perform public.require_another_admin(old.user_id);
  end if;
  if tg_op = 'DELETE' then return old; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger guard_active_admin before update or delete on public.user_roles
  for each row execute function public.guard_active_admin();

create function public.sync_auth_retirement() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' or (new.banned_until > now() or new.deleted_at is not null) then
    update public.user_roles set is_active = false where user_id = old.id and is_active;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
create trigger sync_auth_retirement before update of banned_until, deleted_at or delete on auth.users
  for each row execute function public.sync_auth_retirement();

create function public.require_admin_actor(p_actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.user_roles where user_id = p_actor and role = 'admin' and is_active) then
    raise exception 'admin_required' using errcode = '42501';
  end if;
end $$;

create function public.record_admin_action(p_actor uuid, p_action text, p_target uuid, p_details jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_audit_log (admin_id, action, target_user_id, details)
    values (p_actor, p_action, p_target, p_details);
$$;

create function public.admin_change_role(p_actor uuid, p_target uuid, p_role text, p_invited boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare prior_role text;
begin
  perform pg_advisory_xact_lock(86274351319201);
  perform public.require_admin_actor(p_actor);
  select role into prior_role from public.user_roles where user_id = p_target and deletion_mode is null
    and exists (select 1 from auth.users where id = p_target and deleted_at is null);
  if not found then raise exception 'account_unavailable'; end if;
  update public.user_roles set role = p_role where user_id = p_target;
  perform public.record_admin_action(p_actor, case when p_invited then 'invite_user' else 'set_role' end,
    p_target, jsonb_build_object('role', p_role, 'previous_role', prior_role));
end $$;

create function public.revoke_account_sessions(p_target uuid) returns void
language sql security definer set search_path = '' as $$
  delete from auth.sessions where user_id = p_target;
  delete from auth.refresh_tokens where user_id = p_target::text;
$$;

create function public.admin_change_active(p_actor uuid, p_target uuid, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(86274351319201);
  perform public.require_admin_actor(p_actor);
  update public.user_roles set is_active = p_active
    where user_id = p_target and deletion_mode is null
      and exists (select 1 from auth.users where id = p_target and deleted_at is null);
  if not found then raise exception 'account_unavailable'; end if;

  update auth.users set banned_until = case when p_active then null else timestamptz '9999-12-31 00:00:00+00' end,
    updated_at = now() where id = p_target;
  if not p_active then perform public.revoke_account_sessions(p_target); end if;
  perform public.record_admin_action(p_actor, 'set_active', p_target, jsonb_build_object('is_active', p_active));
end $$;

create function public.admin_prepare_delete(p_actor uuid, p_target uuid, p_mode text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  prior_mode text;
  deleted boolean;
begin
  perform pg_advisory_xact_lock(86274351319201);
  perform public.require_admin_actor(p_actor);
  select r.deletion_mode, a.deleted_at is not null into prior_mode, deleted
    from public.user_roles r join auth.users a on a.id = r.user_id where r.user_id = p_target;
  if not found then raise exception 'account_unavailable'; end if;
  if deleted and p_mode = 'keep' then return false; end if;
  if prior_mode is not null and prior_mode <> p_mode and not (deleted and p_mode = 'purge') then
    raise exception 'deletion_in_progress';
  end if;

  update public.user_roles set is_active = false, deletion_mode = p_mode where user_id = p_target;
  update auth.users set banned_until = timestamptz '9999-12-31 00:00:00+00', updated_at = now() where id = p_target;
  perform public.revoke_account_sessions(p_target);
  perform public.record_admin_action(p_actor, 'delete_user', p_target, jsonb_build_object('mode', p_mode, 'status', 'started'));
  return true;
end $$;

create function public.admin_purge_file_paths(p_target uuid)
returns table (name text) language sql security definer stable set search_path = '' as $$
  select o.name from storage.objects o
  where o.bucket_id = 'invoice-files'
    and (storage.foldername(o.name))[1] = p_target::text
    and exists (select 1 from public.user_roles where user_id = p_target and deletion_mode = 'purge')
  order by o.name limit 100;
$$;

create function public.admin_list_users(p_offset integer default 0)
returns table (
  user_id uuid, email text, full_name text, role text, is_active boolean,
  created_at timestamptz, deleted boolean, deletion_mode text, invoice_count bigint
)
language plpgsql security definer stable set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin_required' using errcode = '42501'; end if;
  return query
    select a.id, case when a.deleted_at is null then a.email::text else '' end,
      coalesce(nullif(p.full_name, ''), a.raw_user_meta_data->>'full_name', ''),
      r.role, r.is_active, a.created_at, a.deleted_at is not null, r.deletion_mode,
      (select count(*) from public.invoices i where i.user_id = a.id)
    from auth.users a join public.user_roles r on r.user_id = a.id
    left join public.profiles p on p.user_id = a.id
    order by a.created_at desc, a.id offset greatest(p_offset, 0) limit 100;
end $$;

revoke all on function public.lock_admin_changes(), public.require_another_admin(uuid),
  public.guard_active_admin(), public.sync_auth_retirement(), public.require_admin_actor(uuid),
  public.revoke_account_sessions(uuid), public.record_admin_action(uuid, text, uuid, jsonb),
  public.admin_change_role(uuid, uuid, text, boolean), public.admin_change_active(uuid, uuid, boolean),
  public.admin_prepare_delete(uuid, uuid, text), public.admin_purge_file_paths(uuid), public.admin_list_users(integer)
  from public, anon, authenticated, service_role;

grant execute on function public.record_admin_action(uuid, text, uuid, jsonb),
  public.admin_change_role(uuid, uuid, text, boolean), public.admin_change_active(uuid, uuid, boolean),
  public.admin_prepare_delete(uuid, uuid, text), public.admin_purge_file_paths(uuid)
  to service_role;
grant execute on function public.admin_list_users(integer) to authenticated;

-- Scope invoice editing and cleanup to the selected data owner.
create function public.vehicle_for_account(p_account uuid, p_plate text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare result uuid;
begin
  if nullif(trim(p_plate),'') is null then return null; end if;
  insert into public.vehicles (user_id, plate) values (p_account, upper(regexp_replace(trim(p_plate),'[[:space:]]+','','g')))
  on conflict (user_id,plate) do update set plate = excluded.plate returning id into result;
  return result;
end $$;

create function public.save_invoice_for(p_account uuid, p_id uuid, p_data jsonb, p_edit boolean default false) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  account uuid := p_account;
  origin text := p_data->>'source';
  sym text := coalesce(nullif(trim(p_data->>'symbol'),''), '~' || p_id::text);
  num text := coalesce(nullif(trim(p_data->>'number'),''), '~' || p_id::text);
  existing public.invoices;
  target_vehicle uuid;
  storage_path text;
  lines jsonb := p_data->'items';
  first_name text;
  liters numeric;
  price numeric;
begin
  if account is null or not (public.is_admin() or (account = auth.uid() and public.is_active_user())) then
    raise exception 'account_access_required' using errcode = '42501';
  end if;
  if origin not in ('xml','manual') or origin is null or jsonb_typeof(lines) is distinct from 'array'
    then raise exception 'invalid_invoice'; end if;
  if jsonb_array_length(lines) = 0 then raise exception 'missing_items'; end if;
  if left(p_data->>'symbol',1)='~' or left(p_data->>'number',1)='~' then raise exception 'reserved_identifier'; end if;
  perform pg_advisory_xact_lock(hashtextextended(account::text || '/' || sym || '/' || num,0));
  select * into existing from public.invoices where user_id=account and id=p_id for update;
  if p_edit then
    if existing.id is null or existing.source <> 'manual' or origin <> 'manual' then raise exception 'cannot_edit'; end if;
  elsif existing.id is not null then return 'saved';
  end if;
  if exists (select 1 from public.invoices where user_id=account and symbol=sym and number=num and id<>p_id)
    then return 'duplicate'; end if;
  if origin='xml' then
    if left(sym,1)='~' or left(num,1)='~' then raise exception 'missing_identifier'; end if;
    perform 1 from public.invoice_file_tasks where user_id=account and id=p_id and not discarded for update;
    if not found then raise exception 'upload_expired'; end if;
    storage_path := account::text || '/' || p_id::text || '.xml';
    if not exists(select 1 from storage.objects where bucket_id='invoice-files' and name=storage_path)
      then raise exception 'missing_upload'; end if;
  end if;
  target_vehicle := public.vehicle_for_account(account, p_data->>'plate');
  select string_agg(distinct e->>'name', ', ' order by e->>'name'),
    coalesce(sum((e->>'quantity')::numeric) filter (where lower(trim(e->>'unit')) in ('l','lít','lit','liter','litre')),0),
    case when count(*)=1 then round(min((e->>'unit_price')::numeric)) end
    into first_name, liters, price from jsonb_array_elements(lines) e;
  if p_edit then
    update public.invoices set vehicle_id=target_vehicle, invoice_date=(p_data->>'invoice_date')::date,
      symbol=sym, number=num, lookup_code=nullif(p_data->>'lookup_code',''), item_name=first_name,
      quantity_liters=liters, unit_price=price, total_amount=(p_data->>'total_amount')::numeric where id=p_id;
    delete from public.invoice_items where invoice_id=p_id;
  else
    insert into public.invoices (id,user_id,vehicle_id,invoice_date,symbol,number,lookup_code,form_number,seller_name,seller_tax_code,
      item_name,quantity_liters,unit_price,total_amount,source,raw_xml_path)
    values (p_id,account,target_vehicle,(p_data->>'invoice_date')::date,sym,num,nullif(p_data->>'lookup_code',''),
      p_data->>'form_number',p_data->>'seller_name',p_data->>'seller_tax_code',first_name,liters,price,
      (p_data->>'total_amount')::numeric,origin,storage_path);
  end if;
  insert into public.invoice_items (invoice_id,user_id,position,name,unit,quantity,unit_price,amount)
    select p_id, account, ord, e->>'name',e->>'unit',(e->>'quantity')::numeric,(e->>'unit_price')::numeric,(e->>'amount')::numeric
    from jsonb_array_elements(lines) with ordinality as items(e,ord);
  if origin='xml' then delete from public.invoice_file_tasks where user_id=account and id=p_id; end if;
  return 'saved';
end $$;

create or replace function public.merge_vehicles(p_from uuid, p_into uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare account uuid;
begin
  if p_from=p_into then raise exception 'choose_two_vehicles'; end if;
  perform 1 from public.vehicles where id in (p_from,p_into) order by id for update;
  if (select count(*) from public.vehicles where id in (p_from,p_into))<>2 then raise exception 'vehicles_changed'; end if;
  select user_id into account from public.vehicles where id=p_from;
  if not exists (select 1 from public.vehicles where id=p_into and user_id=account) then
    raise exception 'vehicles_different_accounts';
  end if;
  if exists (
    select 1 from public.statements as source
    join public.statements as target using (user_id, period_from, period_to)
    where source.vehicle_id=p_from and target.vehicle_id=p_into
  ) then
    raise exception 'statement_period_conflict';
  end if;
  update public.statements set vehicle_id=p_into where vehicle_id=p_from;
  update public.invoices set vehicle_id=p_into where vehicle_id=p_from;
  delete from public.vehicles where id=p_from;
end $$;

create or replace function public.save_invoice(p_id uuid, p_data jsonb, p_edit boolean default false)
returns text language sql security invoker set search_path = '' as $$
  select public.save_invoice_for(auth.uid(), p_id, p_data, p_edit);
$$;

create or replace function public.queue_removed_xml() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.raw_xml_path is not null and (
    auth.uid() = old.user_id or public.is_admin()
  ) then
    insert into public.invoice_file_tasks (user_id,id,discarded) values (old.user_id,old.id,true)
      on conflict(id) do update set discarded=true;
  end if;
  return old;
end $$;

create function public.files_to_remove_for(p_account uuid) returns setof uuid
language plpgsql security invoker set search_path = '' as $$
begin
  if p_account is null or not (public.is_admin() or (p_account = auth.uid() and public.is_active_user())) then
    raise exception 'account_access_required' using errcode = '42501';
  end if;
  update public.invoice_file_tasks set discarded=true where user_id=p_account and expires_at<now() and not discarded;
  delete from public.invoice_file_tasks t where t.user_id=p_account and t.discarded
    and exists(select 1 from public.invoices i where i.user_id=p_account and i.id=t.id and i.raw_xml_path is not null);
  return query select id from public.invoice_file_tasks where user_id=p_account and discarded order by expires_at limit 100;
end $$;

create or replace function public.files_to_remove() returns setof uuid
language sql security invoker set search_path = '' as $$
  select * from public.files_to_remove_for(auth.uid());
$$;

revoke all on function public.vehicle_for_account(uuid, text), public.save_invoice_for(uuid, uuid, jsonb, boolean),
  public.files_to_remove_for(uuid) from public, anon, authenticated;
grant execute on function public.vehicle_for_account(uuid, text), public.save_invoice_for(uuid, uuid, jsonb, boolean),
  public.files_to_remove_for(uuid) to authenticated;

create function public.admin_audit_actors() returns table (admin_id uuid)
language sql security invoker stable set search_path = '' as $$
  select distinct l.admin_id from public.admin_audit_log l order by l.admin_id;
$$;
revoke all on function public.admin_audit_actors() from public, anon, authenticated;
grant execute on function public.admin_audit_actors() to authenticated;

commit;
