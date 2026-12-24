-- Travel: trips with a packing list, to-dos before you go and a day-by-day plan. A to-do or plan
-- item with a date also sits on that day in your week (tasks.trip_item_id), kept in step both ways
-- by the database, like family to-dos. Your usual packing items carry over to every trip
-- (packing_defaults). The Travel page can sit in the menu. Idempotent.

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  destination text not null default '' check (char_length(destination) <= 120),
  -- Flags: ISO country codes ("PT") and/or a continent ("europe").
  countries text[] not null default '{}',
  -- Dates are optional: the day-by-day plan and travelling mode come once they're set.
  start_date date,
  end_date date,
  -- People coming along who aren't listed by name ("+2").
  others integer not null default 0 check (others between 0 and 99),
  notes text not null default '' check (char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trips_dates check (end_date >= start_date and end_date - start_date <= 366)
);
create index if not exists trips_user on public.trips (user_id, start_date);
-- (For a database that ran an earlier draft of this file.)
alter table public.trips add column if not exists countries text[] not null default '{}';
alter table public.trips add column if not exists others integer not null default 0;
alter table public.trips drop column if exists country;
alter table public.trips alter column start_date drop not null;
alter table public.trips alter column end_date drop not null;
alter table public.trips drop constraint if exists trips_dates;
alter table public.trips add constraint trips_dates
  check ((start_date is null) = (end_date is null) and (end_date is null or (end_date >= start_date and end_date - start_date <= 366)));
alter table public.trips drop constraint if exists trips_countries;
alter table public.trips add constraint trips_countries check (
  cardinality(countries) <= 20
  and array_to_string(countries, ',') ~ '^((([A-Z]{2})|europe|asia|africa|north-america|south-america|oceania|world)(,|$))*$');
alter table public.trips drop constraint if exists trips_others;
alter table public.trips add constraint trips_others check (others between 0 and 99);

-- Who's coming: app friends, people by email, or just a name.
create table if not exists public.trip_people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null references public.trips (id) on delete cascade,
  friend_id uuid references auth.users (id) on delete cascade,
  email text check (email is null or (char_length(email) <= 320 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  name text not null default '' check (char_length(name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trip_people_who check (friend_id is not null or email is not null or btrim(name) <> '')
);
create index if not exists trip_people_trip on public.trip_people (user_id, trip_id);

-- Travelling mode can carry flags too (from the trip, or picked in Settings → Modes).
alter table public.away_periods add column if not exists countries text[] not null default '{}';
alter table public.away_periods drop constraint if exists away_periods_countries;
alter table public.away_periods add constraint away_periods_countries check (
  cardinality(countries) <= 20
  and array_to_string(countries, ',') ~ '^((([A-Z]{2})|europe|asia|africa|north-america|south-america|oceania|world)(,|$))*$');

-- Travel and Ideas are off for new people until setup (or Settings) turns them on; Ideas stays on
-- for everyone who already has it.
alter table public.profiles add column if not exists show_travel boolean not null default false;
alter table public.profiles add column if not exists show_ideas boolean not null default true;
alter table public.profiles alter column show_ideas set default false;

create table if not exists public.trip_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null references public.trips (id) on delete cascade,
  kind text not null check (kind in ('pack', 'todo', 'plan')),
  text text not null default '' check (char_length(text) <= 500),
  done boolean not null default false,
  item_date date,
  item_time time,
  -- Packing: also on your usual list for next trips.
  keep boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists trip_items_trip on public.trip_items (user_id, trip_id, kind, position);

create table if not exists public.packing_defaults (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 500),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists packing_defaults_user on public.packing_defaults (user_id, position);

do $$
declare t text;
begin
  foreach t in array array['trips', 'trip_items', 'packing_defaults', 'trip_people'] loop
    execute format('drop trigger if exists %1$s_updated_at on public.%1$s', t);
    execute format('create trigger %1$s_updated_at before update on public.%1$s for each row execute function public.set_updated_at()', t);
    execute format('alter table public.%s enable row level security', t);
    execute format('alter table public.%s force row level security', t);
    execute format('drop policy if exists "%1$s owner" on public.%1$s', t);
    execute format('revoke all on public.%s from anon', t);
    execute format('grant select, insert, update, delete on public.%s to authenticated', t);
  end loop;
end $$;
create policy "trips owner" on public.trips for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "packing_defaults owner" on public.packing_defaults for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "trip_people owner" on public.trip_people for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.trips t where t.id = trip_id and t.user_id = auth.uid()));
create policy "trip_items owner" on public.trip_items for all to authenticated using (user_id = auth.uid())
  with check (user_id = auth.uid() and exists (select 1 from public.trips t where t.id = trip_id and t.user_id = auth.uid()));

-- ---------- dated trip items ⇄ tasks ----------
alter table public.tasks add column if not exists trip_item_id uuid references public.trip_items (id) on delete cascade;
create unique index if not exists tasks_trip_item on public.tasks (trip_item_id) where trip_item_id is not null;

create or replace function public.trip_syncing() returns boolean language sql stable as $$
  select coalesce(current_setting('fp.trip_sync', true), '') = 'on';
$$;

create or replace function public.trip_items_after()
returns trigger language plpgsql security invoker set search_path = public as $$
declare t tasks%rowtype;
begin
  if trip_syncing() then return null; end if;
  perform set_config('fp.trip_sync', 'on', true);
  select * into t from tasks where trip_item_id = new.id;
  if new.kind <> 'pack' and new.item_date is not null then
    if t.id is null then
      insert into tasks (user_id, text, done, week_start, task_date, task_time, area, position, trip_item_id)
      values (new.user_id, btrim(new.text), new.done, date_trunc('week', new.item_date)::date, new.item_date, new.item_time, null,
              coalesce((select max(position) + 1 from tasks where user_id = new.user_id and task_date = new.item_date), 0), new.id);
    else
      update tasks set text = btrim(new.text), done = new.done, week_start = date_trunc('week', new.item_date)::date,
                       task_date = new.item_date, task_time = new.item_time
        where id = t.id
          and (text, done, task_date, task_time) is distinct from (btrim(new.text), new.done, new.item_date, new.item_time);
    end if;
  elsif t.id is not null then
    -- Date taken off: it's only on the trip now.
    delete from tasks where id = t.id;
  end if;
  perform set_config('fp.trip_sync', '', true);
  return null;
end $$;
drop trigger if exists trip_items_after on public.trip_items;
create trigger trip_items_after after insert or update on public.trip_items
  for each row execute function public.trip_items_after();

-- Only the sync links a task to a trip item.
create or replace function public.tasks_trip_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if trip_syncing() then return new; end if;
  if tg_op = 'INSERT' then new.trip_item_id := null;
  else new.trip_item_id := old.trip_item_id;
  end if;
  return new;
end $$;
drop trigger if exists tasks_trip_guard on public.tasks;
create trigger tasks_trip_guard before insert or update of trip_item_id on public.tasks
  for each row execute function public.tasks_trip_guard();

-- Ticking, renaming or moving it in your week updates the trip; deleting it there takes the date off.
create or replace function public.tasks_trip_sync()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if trip_syncing() then return null; end if;
  perform set_config('fp.trip_sync', 'on', true);
  if tg_op = 'DELETE' then
    update trip_items set item_date = null, item_time = null where id = old.trip_item_id;
  else
    update trip_items set text = coalesce(nullif(btrim(new.text), ''), text), done = new.done,
                          item_date = coalesce(new.task_date, item_date), item_time = new.task_time
      where id = new.trip_item_id
        and (text, done, item_date, item_time) is distinct from
            (coalesce(nullif(btrim(new.text), ''), text), new.done, coalesce(new.task_date, item_date), new.task_time);
  end if;
  perform set_config('fp.trip_sync', '', true);
  return null;
end $$;
drop trigger if exists tasks_trip_sync on public.tasks;
drop trigger if exists tasks_trip_sync_delete on public.tasks;
create trigger tasks_trip_sync after update on public.tasks
  for each row when (new.trip_item_id is not null) execute function public.tasks_trip_sync();
create trigger tasks_trip_sync_delete after delete on public.tasks
  for each row when (old.trip_item_id is not null) execute function public.tasks_trip_sync();

revoke all on function public.trip_syncing() from public;
grant execute on function public.trip_syncing() to authenticated;

-- The Travel page in the menu (Settings → Pages).
alter table public.profiles drop constraint if exists profiles_menu_pages_check;
alter table public.profiles add constraint profiles_menu_pages_check
  check (menu_pages <@ array['month', 'quarter', 'vision', 'travel', 'food', 'presents', 'family', 'clipboard', 'ideas']::text[]);
