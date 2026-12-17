-- Water and bowel movements: one small row per person per day, filled in on Today and added up
-- over the 12 weeks. Both are off until turned on in Settings → Daily journal.
--
-- Its own table, not more columns on daily_entries: this is health data, so it stays apart from the
-- journal text, and adding up 12 weeks reads at most a few dozen tiny rows by primary key.
-- Each day keeps the glass size it was logged with, so changing the size never rewrites the past.
-- Idempotent: safe to run more than once.

create table if not exists public.body_logs (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null check (day >= date '2020-01-01'),
  water_glasses smallint not null default 0 check (water_glasses between 0 and 60),
  glass_ml smallint not null default 300 check (glass_ml between 50 and 2000),
  bowel_movements smallint not null default 0 check (bowel_movements between 0 and 30),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
drop trigger if exists body_logs_updated_at on public.body_logs;
create trigger body_logs_updated_at before update on public.body_logs for each row execute function public.set_updated_at();

alter table public.body_logs enable row level security;
alter table public.body_logs force row level security;
drop policy if exists "body_logs owner select" on public.body_logs;
drop policy if exists "body_logs owner insert" on public.body_logs;
drop policy if exists "body_logs owner update" on public.body_logs;
drop policy if exists "body_logs owner delete" on public.body_logs;
create policy "body_logs owner select" on public.body_logs for select to authenticated using (user_id = (select auth.uid()));
create policy "body_logs owner insert" on public.body_logs for insert to authenticated with check (user_id = (select auth.uid()));
create policy "body_logs owner update" on public.body_logs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "body_logs owner delete" on public.body_logs for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.body_logs from anon;
grant select, insert, update, delete on public.body_logs to authenticated;

-- Settings. The glass is always stored in millilitres; water_unit is only how it's shown.
alter table public.profiles add column if not exists track_water boolean not null default false;
alter table public.profiles add column if not exists track_bowel boolean not null default false;
alter table public.profiles add column if not exists glass_ml smallint not null default 300;
alter table public.profiles add column if not exists water_unit text not null default 'ml';
alter table public.profiles drop constraint if exists profiles_glass_ml_range;
alter table public.profiles add constraint profiles_glass_ml_range check (glass_ml between 50 and 2000);
alter table public.profiles drop constraint if exists profiles_water_unit_known;
alter table public.profiles add constraint profiles_water_unit_known check (water_unit in ('ml', 'oz'));
