-- Ideas: a bucket of ideas per life area (plus 'food': food ideas, shown on the Food page), kept apart from tasks. Lines can come from the
-- Clipboard (pick the life area first). Its own page, in the menu or under More.
-- Idempotent: safe to run more than once.

create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  area text not null,
  text text not null default '' check (char_length(text) <= 500),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ideas drop constraint if exists ideas_area_check;
alter table public.ideas add constraint ideas_area_check check (area in ('personal', 'work', 'development', 'food'));
create index if not exists ideas_user_area on public.ideas (user_id, area, position, created_at);

drop trigger if exists ideas_updated_at on public.ideas;
create trigger ideas_updated_at before update on public.ideas
  for each row execute function public.set_updated_at();

alter table public.ideas enable row level security;
alter table public.ideas force row level security;
drop policy if exists "ideas owner select" on public.ideas;
drop policy if exists "ideas owner insert" on public.ideas;
drop policy if exists "ideas owner update" on public.ideas;
drop policy if exists "ideas owner delete" on public.ideas;
create policy "ideas owner select" on public.ideas for select to authenticated using (user_id = auth.uid());
create policy "ideas owner insert" on public.ideas for insert to authenticated with check (user_id = auth.uid());
create policy "ideas owner update" on public.ideas for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "ideas owner delete" on public.ideas for delete to authenticated using (user_id = auth.uid());
revoke all on public.ideas from anon;
grant select, insert, update, delete on public.ideas to authenticated;

-- "ideas" can sit in the menu (or under More).
alter table public.profiles drop constraint if exists profiles_menu_pages_check;
alter table public.profiles add constraint profiles_menu_pages_check
  check (menu_pages <@ array['month', 'quarter', 'food', 'presents', 'clipboard', 'ideas']::text[]);

-- 12W dump: goals parked without a cycle — leftovers you don't want in the next 12W, or ideas
-- moved there. Shown folded on the 12W page; any line can be brought into the current 12W.
create table if not exists public.goal_dump (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  area text not null check (area in ('personal', 'work', 'development', 'habits')),
  text text not null default '' check (char_length(text) <= 500),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists goal_dump_user_area on public.goal_dump (user_id, area, position, created_at);

drop trigger if exists goal_dump_updated_at on public.goal_dump;
create trigger goal_dump_updated_at before update on public.goal_dump
  for each row execute function public.set_updated_at();

alter table public.goal_dump enable row level security;
alter table public.goal_dump force row level security;
drop policy if exists "goal_dump owner select" on public.goal_dump;
drop policy if exists "goal_dump owner insert" on public.goal_dump;
drop policy if exists "goal_dump owner update" on public.goal_dump;
drop policy if exists "goal_dump owner delete" on public.goal_dump;
create policy "goal_dump owner select" on public.goal_dump for select to authenticated using (user_id = auth.uid());
create policy "goal_dump owner insert" on public.goal_dump for insert to authenticated with check (user_id = auth.uid());
create policy "goal_dump owner update" on public.goal_dump for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "goal_dump owner delete" on public.goal_dump for delete to authenticated using (user_id = auth.uid());
revoke all on public.goal_dump from anon;
grant select, insert, update, delete on public.goal_dump to authenticated;

-- An unfinished goal from an earlier cycle goes to the dump: one dump line, and every earlier
-- copy stops being offered (like "let go"). One transaction, so nothing is half-done.
create or replace function public.dump_goal(p_goal uuid)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_goal goals;
  v_id uuid;
begin
  select * into v_goal from goals where id = p_goal for update;
  if v_goal.id is null then raise exception 'Goal not found' using errcode = 'P0002'; end if;
  insert into goal_dump (area, text, position)
  values (v_goal.area, btrim(v_goal.text), (select coalesce(max(position) + 1, 0) from goal_dump where user_id = auth.uid() and area = v_goal.area))
  returning id into v_id;
  perform let_go_goal(p_goal);
  -- Also the goal itself, when it's the one in its own (earlier) cycle.
  update goals set archived = true where id = p_goal and not done;
  return v_id;
end $$;
revoke all on function public.dump_goal(uuid) from public, anon;
grant execute on function public.dump_goal(uuid) to authenticated;

-- A long Clipboard gets a gentle "book a time to go through it?" at most every two weeks.
-- Holds the day it was last answered (yes or not now).
alter table public.profiles add column if not exists clipboard_review_asked date;
