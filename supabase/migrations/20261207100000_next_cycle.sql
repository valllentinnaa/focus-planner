-- Plan the next 12W ahead while the current one stays active (like opening next week).
-- A "planned" cycle takes goals but isn't active; the current cycle is the latest one that isn't
-- planned. Completing the current cycle activates the planned one (keeping its goals) instead of
-- creating a second new cycle.
-- Idempotent: ADD COLUMN IF NOT EXISTS / CREATE OR REPLACE.

alter table public.quarters add column if not exists planned boolean not null default false;

-- The active cycle: the latest one that isn't only planned.
create or replace function public.current_quarter_id()
returns uuid language sql stable security invoker set search_path = public as $$
  select id from quarters where user_id = auth.uid() and not planned order by start_date desc limit 1;
$$;

-- Opens the next cycle for planning (or returns it if it's already open). It starts when the
-- current one ends — or this week's Monday, if that end has already passed.
create or replace function public.open_next_quarter()
returns public.quarters language plpgsql security invoker set search_path = public as $$
declare
  v_cur quarters;
  v_next quarters;
  v_start date;
begin
  select * into v_cur from quarters where id = current_quarter_id() for update;
  if v_cur.id is null then raise exception 'No 12W cycle yet' using errcode = 'P0002'; end if;
  select * into v_next from quarters where user_id = auth.uid() and planned order by start_date asc limit 1;
  if v_next.id is not null then return v_next; end if;
  v_start := greatest(v_cur.start_date + 84, (date_trunc('week', current_date))::date);
  insert into quarters (start_date, planned) values (v_start, true) returning * into v_next;
  return v_next;
end $$;
revoke all on function public.current_quarter_id() from public, anon;
revoke all on function public.open_next_quarter() from public, anon;
grant execute on function public.current_quarter_id() to authenticated;
grant execute on function public.open_next_quarter() to authenticated;

-- Completing the current cycle: into the planned next cycle if there is one (its start moves to
-- p_start), otherwise into a new cycle. Carries what's marked → and the picked unfinished goals.
create or replace function public.start_next_quarter(p_start date, p_carry uuid[] default '{}')
returns public.quarters language plpgsql security invoker set search_path = public as $$
declare
  v_prev quarters;
  v_next quarters;
  v_goal goals;
begin
  select * into v_prev from quarters where id = current_quarter_id() for update;
  if v_prev.id is not null and p_start <= v_prev.start_date then
    raise exception 'The next cycle must start after %', v_prev.start_date using errcode = '22023';
  end if;
  if v_prev.id is not null then
    select * into v_next from quarters where user_id = auth.uid() and planned
    order by start_date asc limit 1 for update;
  end if;
  if v_next.id is not null then
    update quarters set start_date = p_start, planned = false where id = v_next.id returning * into v_next;
  else
    insert into quarters (start_date) values (p_start) returning * into v_next;
  end if;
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

-- Leftovers: brought into / handled against the active cycle (a planned one isn't "earlier").
create or replace function public.bring_in_goal(p_goal uuid)
returns uuid language plpgsql security invoker set search_path = public as $$
declare
  v_goal goals;
  v_cur uuid := current_quarter_id();
  v_pos integer;
  v_id uuid;
begin
  select * into v_goal from goals where id = p_goal for update;
  if v_goal.id is null then raise exception 'Goal not found' using errcode = 'P0002'; end if;
  if v_goal.archived then raise exception 'Already brought in or let go' using errcode = '22023'; end if;
  if v_cur is null or v_goal.quarter_id = v_cur then
    raise exception 'Goal is already in the current cycle' using errcode = '22023';
  end if;
  select coalesce(max(position) + 1, 0) into v_pos from goals where quarter_id = v_cur and area = v_goal.area;
  v_id := _copy_goal(v_goal, v_cur, v_pos);
  update goals set archived = true
  where quarter_id <> v_cur and not done and not archived
    and quarter_id in (select id from quarters where user_id = auth.uid() and not planned)
    and area = v_goal.area and lower(btrim(text)) = lower(btrim(v_goal.text));
  return v_id;
end $$;

create or replace function public.let_go_goal(p_goal uuid)
returns void language plpgsql security invoker set search_path = public as $$
declare
  v_goal goals;
  v_cur uuid := current_quarter_id();
begin
  select * into v_goal from goals where id = p_goal;
  if v_goal.id is null then raise exception 'Goal not found' using errcode = 'P0002'; end if;
  update goals set archived = true
  where user_id = auth.uid() and not done and not archived
    and area = v_goal.area and lower(btrim(text)) = lower(btrim(v_goal.text))
    and quarter_id <> coalesce(v_cur, v_goal.quarter_id)
    -- never the planned next cycle
    and quarter_id in (select id from quarters where user_id = auth.uid() and not planned);
end $$;
