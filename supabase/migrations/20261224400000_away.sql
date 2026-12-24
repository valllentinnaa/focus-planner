-- Vacation (and later traveling) mode: the dates you're away. While a period covers a day, the
-- Week and Today pages turn simple (one list, no focus or areas) and planning reminders stay quiet;
-- weeks you're away don't count as skipped toward your 12. Idempotent.
create table if not exists public.away_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null default 'vacation' check (kind in ('vacation', 'travel')),
  start_date date not null,
  end_date date not null,
  title text not null default '' check (char_length(title) <= 200),
  -- The Google Calendar event it was suggested from, if any ("calendarId|eventId").
  source_key text check (source_key is null or char_length(source_key) <= 1100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint away_periods_dates check (end_date >= start_date and end_date - start_date <= 366)
);
create index if not exists away_periods_user on public.away_periods (user_id, start_date);

drop trigger if exists away_periods_updated_at on public.away_periods;
create trigger away_periods_updated_at before update on public.away_periods
  for each row execute function public.set_updated_at();

alter table public.away_periods enable row level security;
alter table public.away_periods force row level security;
drop policy if exists "away_periods owner select" on public.away_periods;
drop policy if exists "away_periods owner insert" on public.away_periods;
drop policy if exists "away_periods owner update" on public.away_periods;
drop policy if exists "away_periods owner delete" on public.away_periods;
create policy "away_periods owner select" on public.away_periods for select to authenticated using (user_id = auth.uid());
create policy "away_periods owner insert" on public.away_periods for insert to authenticated with check (user_id = auth.uid());
create policy "away_periods owner update" on public.away_periods for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "away_periods owner delete" on public.away_periods for delete to authenticated using (user_id = auth.uid());
revoke all on public.away_periods from anon;
grant select, insert, update, delete on public.away_periods to authenticated;
