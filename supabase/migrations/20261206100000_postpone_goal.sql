-- "Postpone to the next 12W" for any goal, not just habits. A goal marked → (carry_next):
--   habits: copied into the next cycle and stay marked (they keep coming along);
--   life-area goals: set aside this cycle, then copied into the next one as a normal open goal.
-- Idempotent: only CREATE OR REPLACE.

-- Habits with "No reminders": not on Today, not on the Week; offered in the weekly 12W prompt.
alter table public.goals add column if not exists habit_quiet boolean not null default false;

-- The copy keeps → only for habits; a postponed goal arrives as a regular goal.
create or replace function public._copy_goal(p_goal public.goals, p_quarter uuid, p_position integer)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v_id uuid;
begin
  insert into goals (quarter_id, area, text, is_project, carry_next, position, carried_from, habit_days, habit_per_week, habit_period, habit_quiet)
  values (p_quarter, p_goal.area, btrim(p_goal.text), p_goal.is_project, p_goal.carry_next and p_goal.area = 'habits', p_position, p_goal.id,
          p_goal.habit_days, p_goal.habit_per_week, p_goal.habit_period, p_goal.habit_quiet)
  returning id into v_id;
  if p_goal.is_project then
    insert into goal_steps (goal_id, text, position)
    select v_id, btrim(s.text), (row_number() over (order by s.position, s.created_at) - 1)::int
    from goal_steps s
    where s.goal_id = p_goal.id and not s.done and btrim(s.text) <> '';
  end if;
  return v_id;
end $$;

-- Starts the next 12W on p_start. Brings along everything marked → (habits always; other goals
-- while still open), plus the unfinished goals picked on the completion screen (p_carry).
create or replace function public.start_next_quarter(p_start date, p_carry uuid[] default '{}')
returns public.quarters language plpgsql security invoker set search_path = public as $$
declare
  v_prev quarters;
  v_next quarters;
  v_goal goals;
begin
  select * into v_prev from quarters where user_id = auth.uid() order by start_date desc limit 1 for update;
  if v_prev.id is not null and p_start <= v_prev.start_date then
    raise exception 'The next cycle must start after %', v_prev.start_date using errcode = '22023';
  end if;
  insert into quarters (start_date) values (p_start) returning * into v_next;
  if v_prev.id is not null then
    for v_goal in
      select * from goals
      where quarter_id = v_prev.id and btrim(text) <> '' and not archived
        and ((carry_next and (area = 'habits' or not done)) or (id = any(p_carry) and not done))
      order by area, position, created_at
      for update
    loop
      perform _copy_goal(
        v_goal, v_next.id,
        (select count(*)::int from goals where quarter_id = v_next.id and area = v_goal.area));
      update goals set archived = true where id = v_goal.id;
    end loop;
  end if;
  return v_next;
end $$;

-- Habits: on (default) = every 12W habit shows in each week by itself. Off = each week you pick
-- which habits it gets (in the new-week prompt); the picks are kept per week.
alter table public.profiles add column if not exists habits_auto boolean not null default true;
alter table public.weeks add column if not exists habits_picked uuid[] not null default '{}';
