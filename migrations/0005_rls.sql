create or replace function app_is_owner() returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from team_seats
    where role = 'owner'
      and user_id = current_setting('app.user_id', true)
  );
$$;

create or replace function app_seat_count() returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select count(*) from team_seats;
$$;

create or replace function app_tenant_of(project text) returns text
language plpgsql
immutable
as $$
declare
  part text;
  name text;
  names text[] := array['Valley View', 'Neopolis', 'Infinia', 'Magnus', 'Ayana'];
begin
  if project is null then
    return 'Other';
  end if;
  foreach part in array string_to_array(project, ',')
  loop
    foreach name in array names
    loop
      if position(lower(name) in lower(btrim(part))) > 0 then
        return name;
      end if;
    end loop;
  end loop;
  foreach name in array names
  loop
    if position(lower(name) in lower(project)) > 0 then
      return name;
    end if;
  end loop;
  return 'Other';
end;
$$;

create or replace function app_import_shared_book() returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  raw text;
  item jsonb;
begin
  if exists (select 1 from crm_lead_import where id = 1 and done) then
    return;
  end if;
  select payload into raw from lead_book where id = 1;
  if raw is not null and btrim(raw) <> '' then
    for item in select value from jsonb_array_elements(raw::jsonb)
    loop
      insert into crm_leads (id, tenant_id, payload)
      values (item->>'id', app_tenant_of(coalesce(item->>'project', '')), item::text)
      on conflict (id) do nothing;
    end loop;
  end if;
  insert into crm_lead_import (id, done) values (1, true)
  on conflict (id) do update set done = true;
end;
$$;

create or replace function team_seats_guard() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if app_is_owner() then
    return new;
  end if;
  if new.id is distinct from old.id
     or new.email is distinct from old.email
     or new.name is distinct from old.name
     or new.role is distinct from old.role
     or new.vertical is distinct from old.vertical
     or new.can_call is distinct from old.can_call
     or new.can_edit is distinct from old.can_edit
     or new.can_export is distinct from old.can_export
     or new.can_remove is distinct from old.can_remove
  then
    raise exception 'seat change denied';
  end if;
  if new.user_id is distinct from current_setting('app.user_id', true) then
    raise exception 'seat bind denied';
  end if;
  return new;
end;
$$;

drop trigger if exists team_seats_guard on team_seats;
create trigger team_seats_guard
  before update on team_seats
  for each row
  execute function team_seats_guard();

alter table crm_leads enable row level security;
alter table team_seats enable row level security;
alter table lead_book enable row level security;
alter table crm_lead_import enable row level security;

drop policy if exists crm_leads_tenant on crm_leads;
create policy crm_leads_tenant on crm_leads
  for all
  to public
  using (
    app_is_owner()
    or tenant_id = nullif(current_setting('app.tenant_id', true), '')
  )
  with check (
    app_is_owner()
    or tenant_id = nullif(current_setting('app.tenant_id', true), '')
  );

drop policy if exists team_seats_read on team_seats;
create policy team_seats_read on team_seats
  for select
  to public
  using (
    app_is_owner()
    or user_id = current_setting('app.user_id', true)
    or lower(email) = lower(nullif(current_setting('app.email', true), ''))
  );

drop policy if exists team_seats_insert on team_seats;
create policy team_seats_insert on team_seats
  for insert
  to public
  with check (app_is_owner() or app_seat_count() = 0);

drop policy if exists team_seats_update on team_seats;
create policy team_seats_update on team_seats
  for update
  to public
  using (
    app_is_owner()
    or lower(email) = lower(nullif(current_setting('app.email', true), ''))
  )
  with check (
    app_is_owner()
    or (
      lower(email) = lower(nullif(current_setting('app.email', true), ''))
      and user_id = current_setting('app.user_id', true)
    )
  );

drop policy if exists team_seats_delete on team_seats;
create policy team_seats_delete on team_seats
  for delete
  to public
  using (app_is_owner());
