-- A habit can be filed under a life area (Personal life, Work life, Personal development).
-- When it's put on a day it lands in that area; picked from the weekly 12W prompt, it goes into
-- that area's list. Empty = as before (Personal development on days, Personal life when picked).
-- Idempotent: ADD COLUMN IF NOT EXISTS / CREATE OR REPLACE.

alter table public.goals add column if not exists habit_area text;
alter table public.goals drop constraint if exists goals_habit_area_check;
alter table public.goals add constraint goals_habit_area_check
  check (habit_area is null or habit_area in ('personal', 'work', 'development'));

-- Copies into the next cycle keep the habit's area too.
create or replace function public._copy_goal(p_goal public.goals, p_quarter uuid, p_position integer)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v_id uuid;
begin
  insert into goals (quarter_id, area, text, is_project, carry_next, position, carried_from, habit_days, habit_per_week, habit_period, habit_quiet, habit_area)
  values (p_quarter, p_goal.area, btrim(p_goal.text), p_goal.is_project, p_goal.carry_next and p_goal.area = 'habits', p_position, p_goal.id,
          p_goal.habit_days, p_goal.habit_per_week, p_goal.habit_period, p_goal.habit_quiet, p_goal.habit_area)
  returning id into v_id;
  if p_goal.is_project then
    insert into goal_steps (goal_id, text, position)
    select v_id, btrim(s.text), (row_number() over (order by s.position, s.created_at) - 1)::int
    from goal_steps s
    where s.goal_id = p_goal.id and not s.done and btrim(s.text) <> '';
  end if;
  return v_id;
end $$;
