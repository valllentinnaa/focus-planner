-- Life areas for calendar events (for the area colours):
--  * each calendar can be filed under an area (Settings); unset = guessed from the account
--    (a gmail.com address reads as personal life, a company address as work life);
--  * a single event can be filed under another area (an event series counts as one).
-- Idempotent: safe to run more than once.

alter table public.calendar_sources add column if not exists area text
  check (area in ('personal', 'work', 'development'));
-- The client may set a calendar's area (alongside `enabled`); everything else stays the function's.
grant update (area) on public.calendar_sources to authenticated;

create table if not exists public.calendar_event_areas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- "<calendar id>|<event id>" — for a repeating event, the series' id (all its occurrences).
  event_key text not null check (char_length(event_key) <= 1200),
  area text not null check (area in ('personal', 'work', 'development')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, event_key)
);
drop trigger if exists calendar_event_areas_updated_at on public.calendar_event_areas;
create trigger calendar_event_areas_updated_at before update on public.calendar_event_areas
  for each row execute function public.set_updated_at();
alter table public.calendar_event_areas enable row level security;
alter table public.calendar_event_areas force row level security;
drop policy if exists "calendar_event_areas owner select" on public.calendar_event_areas;
create policy "calendar_event_areas owner select" on public.calendar_event_areas for select to authenticated using (user_id = auth.uid());
drop policy if exists "calendar_event_areas owner insert" on public.calendar_event_areas;
create policy "calendar_event_areas owner insert" on public.calendar_event_areas for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "calendar_event_areas owner update" on public.calendar_event_areas;
create policy "calendar_event_areas owner update" on public.calendar_event_areas for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "calendar_event_areas owner delete" on public.calendar_event_areas;
create policy "calendar_event_areas owner delete" on public.calendar_event_areas for delete to authenticated using (user_id = auth.uid());
revoke all on public.calendar_event_areas from anon;
grant select, insert, update, delete on public.calendar_event_areas to authenticated;
