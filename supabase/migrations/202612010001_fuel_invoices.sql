begin;

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  plate text not null check (length(trim(plate)) > 0),
  name text,
  created_at timestamptz not null default now(),
  unique (user_id, plate), unique (user_id, id)
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  vehicle_id uuid,
  invoice_date date not null,
  symbol text not null, number text not null, lookup_code text,
  form_number text, seller_name text, seller_tax_code text,
  item_name text not null, quantity_liters numeric(12,3) not null check (quantity_liters >= 0),
  unit_price numeric(14,0), total_amount numeric(14,0) not null check (total_amount >= 0),
  source text not null check (source in ('xml','manual')),
  raw_xml_path text unique,
  created_at timestamptz not null default now(),
  unique (user_id, symbol, number), unique (user_id, id),
  foreign key (user_id, vehicle_id) references public.vehicles (user_id,id),
  check ((source = 'manual' and raw_xml_path is null) or
         (source = 'xml' and raw_xml_path is not null and raw_xml_path = user_id::text || '/' || id::text || '.xml'))
);
create index invoices_month on public.invoices (user_id, invoice_date, id);
create index invoices_vehicle on public.invoices (user_id, vehicle_id);

create table public.invoice_items (
  invoice_id uuid not null, user_id uuid not null default auth.uid(), position integer not null check (position > 0),
  name text not null, unit text not null, quantity numeric not null check (quantity >= 0),
  unit_price numeric not null check (unit_price >= 0), amount numeric not null check (amount >= 0),
  primary key (invoice_id, position),
  foreign key (user_id,invoice_id) references public.invoices (user_id,id) on delete cascade
);

-- A durable ticket lets the next online session finish an interrupted Storage operation.
create table public.invoice_file_tasks (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id uuid primary key, expires_at timestamptz not null default (now() + interval '1 day'),
  discarded boolean not null default false
);

do $$
declare relation_name text;
begin
  foreach relation_name in array array['vehicles','invoices','invoice_items','invoice_file_tasks'] loop
    execute format('alter table public.%I enable row level security',relation_name);
    execute format('revoke all on public.%I from public, anon, authenticated',relation_name);
    execute format('grant select, insert, update, delete on public.%I to authenticated',relation_name);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',relation_name);
  end loop;
end $$;

insert into storage.buckets (id,name,public) values ('invoice-files','invoice-files',false);
create policy invoice_files_owner on storage.objects for all to authenticated
  using (bucket_id = 'invoice-files' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'invoice-files' and (storage.foldername(name))[1] = (select auth.uid())::text);

create function public.vehicle_for_plate(p_plate text) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare result uuid;
begin
  if nullif(trim(p_plate),'') is null then return null; end if;
  insert into public.vehicles (plate) values (upper(regexp_replace(trim(p_plate),'[[:space:]]+','','g')))
  on conflict (user_id,plate) do update set plate = excluded.plate returning id into result;
  return result;
end $$;

-- Both creating and editing a manual invoice replace its detail rows atomically.
create function public.save_invoice(p_id uuid, p_data jsonb, p_edit boolean default false) returns text
language plpgsql security invoker set search_path = '' as $$
declare
  account uuid := auth.uid();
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
  if account is null then raise exception 'session_required'; end if;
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
  target_vehicle := public.vehicle_for_plate(p_data->>'plate');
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
    insert into public.invoices (id,vehicle_id,invoice_date,symbol,number,lookup_code,form_number,seller_name,seller_tax_code,
      item_name,quantity_liters,unit_price,total_amount,source,raw_xml_path)
    values (p_id,target_vehicle,(p_data->>'invoice_date')::date,sym,num,nullif(p_data->>'lookup_code',''),
      p_data->>'form_number',p_data->>'seller_name',p_data->>'seller_tax_code',first_name,liters,price,
      (p_data->>'total_amount')::numeric,origin,storage_path);
  end if;
  insert into public.invoice_items (invoice_id,position,name,unit,quantity,unit_price,amount)
    select p_id, ord, e->>'name',e->>'unit',(e->>'quantity')::numeric,(e->>'unit_price')::numeric,(e->>'amount')::numeric
    from jsonb_array_elements(lines) with ordinality as items(e,ord);
  if origin='xml' then delete from public.invoice_file_tasks where id=p_id; end if;
  return 'saved';
end $$;

create function public.merge_vehicles(p_from uuid, p_into uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_from=p_into then raise exception 'choose_two_vehicles'; end if;
  perform 1 from public.vehicles where id in (p_from,p_into) order by id for update;
  if (select count(*) from public.vehicles where id in (p_from,p_into))<>2 then raise exception 'vehicles_changed'; end if;
  update public.invoices set vehicle_id=p_into where vehicle_id=p_from;
  delete from public.vehicles where id=p_from;
end $$;

create function public.queue_removed_xml() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.raw_xml_path is not null and auth.uid() = old.user_id then
    insert into public.invoice_file_tasks (user_id,id,discarded) values (old.user_id,old.id,true)
    on conflict(id) do update set discarded=true;
  end if;
  return old;
end $$;
create trigger queue_removed_xml after delete on public.invoices for each row execute function public.queue_removed_xml();

create function public.discard_upload(p_id uuid) returns void
language sql security invoker set search_path = '' as $$
  update public.invoice_file_tasks set discarded=true where id=p_id and user_id=auth.uid();
$$;
create function public.files_to_remove() returns setof uuid
language plpgsql security invoker set search_path = '' as $$
begin
  update public.invoice_file_tasks set discarded=true where user_id=auth.uid() and expires_at<now() and not discarded;
  delete from public.invoice_file_tasks t where t.user_id=auth.uid() and t.discarded
    and exists(select 1 from public.invoices i where i.id=t.id and i.raw_xml_path is not null);
  return query select id from public.invoice_file_tasks where user_id=auth.uid() and discarded order by expires_at limit 100;
end $$;

revoke all on function public.save_invoice(uuid,jsonb,boolean), public.vehicle_for_plate(text),
 public.merge_vehicles(uuid,uuid), public.queue_removed_xml(), public.discard_upload(uuid), public.files_to_remove() from public,anon;
grant execute on function public.save_invoice(uuid,jsonb,boolean), public.vehicle_for_plate(text),
 public.merge_vehicles(uuid,uuid), public.discard_upload(uuid), public.files_to_remove() to authenticated;

commit;
