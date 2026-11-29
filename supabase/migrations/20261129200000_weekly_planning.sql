-- "Weekly planning" lands on every Sunday as a task, once per week. The app asks for the current
-- week when it opens; whichever device asks first adds it (the profile row lock decides), and the
-- week is then marked done, so deleting the task keeps it deleted. On by default; a setting turns it off.
alter table public.profiles add column if not exists weekly_planning boolean not null default true;
alter table public.profiles add column if not exists weekly_planning_through date;

create or replace function public.ensure_weekly_planning(p_week date)
returns boolean language plpgsql volatile security invoker set search_path = public as $$
declare claimed date;
begin
  if auth.uid() is null or p_week is null or extract(isodow from p_week) <> 1
     or p_week not between current_date - 7 and current_date + 1 then
    return false;
  end if;
  update profiles set weekly_planning_through = p_week
    where id = auth.uid() and weekly_planning
      and (weekly_planning_through is null or weekly_planning_through < p_week)
    returning weekly_planning_through into claimed;
  if claimed is null then return false; end if;
  insert into tasks (user_id, text, week_start, task_date, position)
    values (auth.uid(), 'Weekly planning', p_week, p_week + 6, 0);
  return true;
end $$;
revoke all on function public.ensure_weekly_planning(date) from public;
grant execute on function public.ensure_weekly_planning(date) to authenticated;
