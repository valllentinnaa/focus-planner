-- Completing a 12W can take the vision board along: start_next_quarter gets p_vision (the board
-- items to copy into the next cycle), done in the same transaction as the goals.
-- Copies share the image file (no duplicate uploads). The app only deletes a file from storage
-- once no board item points at it any more (see vision_file_in_use).
-- Idempotent: DROP ... IF EXISTS / CREATE OR REPLACE.

-- The old 2-argument version would make calls ambiguous next to the new one.
drop function if exists public.start_next_quarter(date, uuid[]);

create or replace function public.start_next_quarter(p_start date, p_carry uuid[] default '{}', p_vision uuid[] default '{}')
returns public.quarters language plpgsql security invoker set search_path = public as $$
declare
  v_prev quarters;
  v_next quarters;
  v_goal goals;
  v_pos integer;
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

    -- The vision board items picked to come along, after anything already on the next board.
    -- RLS (security invoker) keeps this to the caller's own rows.
    if coalesce(array_length(p_vision, 1), 0) > 0 then
      select coalesce(max(position) + 1, 0) into v_pos from vision_items where quarter_id = v_next.id;
      insert into vision_items (quarter_id, kind, file_path, text, position)
      select v_next.id, v.kind, v.file_path, v.text, v_pos + (row_number() over (order by v.position, v.created_at))::int - 1
      from vision_items v
      where v.quarter_id = v_prev.id and v.id = any(p_vision)
        and (v.kind <> 'text' or btrim(v.text) <> '');
    end if;
  end if;
  return v_next;
end $$;

-- Is an image file on some board other than item p_except (the one being removed)? A board taken
-- into the next 12W shares its files, so a file is deleted only when this returns false.
drop function if exists public.vision_file_in_use(text);
create or replace function public.vision_file_in_use(p_path text, p_except uuid default null)
returns boolean language sql stable security invoker set search_path = public as $$
  select exists (
    select 1 from vision_items
    where user_id = auth.uid() and file_path = p_path and id is distinct from p_except);
$$;

revoke all on function public.start_next_quarter(date, uuid[], uuid[]) from public, anon;
revoke all on function public.vision_file_in_use(text, uuid) from public, anon;
grant execute on function public.start_next_quarter(date, uuid[], uuid[]) to authenticated;
grant execute on function public.vision_file_in_use(text, uuid) to authenticated;
