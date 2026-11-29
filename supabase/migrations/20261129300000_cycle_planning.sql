-- "Plan the next 12 weeks" — a reminder task from week 10 of a cycle. Added once per cycle (in
-- Personal development); if it isn't ticked it moves along into each new week until you tick it,
-- delete it, or start the next cycle. The app asks when it opens; whichever device asks first adds
-- it (the quarter row lock decides). Deleting the task keeps it gone (next_plan_added stays true).
alter table public.quarters add column if not exists next_plan_added boolean not null default false;
alter table public.quarters add column if not exists next_plan_task_id uuid references public.tasks (id) on delete set null;
create index if not exists quarters_next_plan_task on public.quarters (next_plan_task_id) where next_plan_task_id is not null;

create or replace function public.ensure_cycle_planning(p_week date)
returns boolean language plpgsql volatile security invoker set search_path = public as $$
declare q quarters%rowtype; wk int; tid uuid;
begin
  if auth.uid() is null or p_week is null or extract(isodow from p_week) <> 1
     or p_week not between current_date - 7 and current_date + 1 then
    return false;
  end if;
  -- The cycle this week belongs to; none, or a newer cycle already planned → nothing to remind.
  select * into q from quarters where user_id = auth.uid() and start_date <= p_week order by start_date desc limit 1;
  if q.id is null or exists (select 1 from quarters where user_id = auth.uid() and start_date > q.start_date) then
    return false;
  end if;
  wk := (p_week - q.start_date) / 7 + 1;
  if wk < 10 then return false; end if;

  if not q.next_plan_added then
    update quarters set next_plan_added = true where id = q.id and not next_plan_added returning id into tid;
    if tid is null then return false; end if; -- another device just did it
    insert into tasks (user_id, text, week_start, area, position)
      values (auth.uid(), 'Plan the next 12 weeks', p_week, 'development', 0)
      returning id into tid;
    update quarters set next_plan_task_id = tid where id = q.id;
    return true;
  end if;

  -- Still open from an earlier week: bring it into this one (off any past day).
  update tasks set week_start = p_week, task_date = case when task_date < p_week then null else task_date end
    where id = q.next_plan_task_id and user_id = auth.uid() and not done and week_start < p_week;
  return found;
end $$;
revoke all on function public.ensure_cycle_planning(date) from public;
grant execute on function public.ensure_cycle_planning(date) to authenticated;
