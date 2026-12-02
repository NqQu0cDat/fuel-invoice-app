begin;

create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  full_name text not null default '',
  org_name text not null default '',
  branch_name text not null default ''
);

create table public.statements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  vehicle_id uuid not null,
  period_from date not null,
  period_to date not null check (period_to >= period_from),
  statement_date date not null,
  org_name text not null check (length(trim(org_name)) > 0),
  branch_name text not null default '',
  km_start int not null check (km_start >= 0),
  km_end int not null check (km_end >= km_start),
  norm numeric not null check (norm >= 0 and norm < 'Infinity'::numeric),
  fuel_prev numeric(12,3) not null check (fuel_prev >= 0 and fuel_prev < 'NaN'::numeric),
  fuel_left numeric(12,3) not null check (fuel_left >= 0 and fuel_left < 'NaN'::numeric),
  created_at timestamptz not null default now(),
  unique (user_id, vehicle_id, period_from, period_to),
  foreign key (user_id, vehicle_id) references public.vehicles (user_id, id)
);

create index statements_previous on public.statements (user_id, vehicle_id, period_to desc, period_from desc);

alter table public.profiles enable row level security;
alter table public.statements enable row level security;
revoke all on public.profiles, public.statements from public, anon, authenticated;
grant select, insert, update, delete on public.profiles, public.statements to authenticated;

create policy own_rows on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_rows on public.statements for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create or replace function public.merge_vehicles(p_from uuid, p_into uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_from=p_into then raise exception 'choose_two_vehicles'; end if;
  perform 1 from public.vehicles where id in (p_from,p_into) order by id for update;
  if (select count(*) from public.vehicles where id in (p_from,p_into))<>2 then raise exception 'vehicles_changed'; end if;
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

commit;
