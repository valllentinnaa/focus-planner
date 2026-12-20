-- Vision board styling: the board's background colour (per 12W) and each "words" card's text
-- colour. Both are optional (null = the app's default look) and stored as #RRGGBB; the app offers
-- a fixed palette (True Summer + a near-black). Taking the board into the next 12W keeps both.
-- Idempotent: ADD COLUMN IF NOT EXISTS / DROP CONSTRAINT IF EXISTS / CREATE OR REPLACE.

alter table public.quarters add column if not exists vision_bg text;
alter table public.quarters drop constraint if exists quarters_vision_bg_hex;
alter table public.quarters add constraint quarters_vision_bg_hex check (vision_bg is null or vision_bg ~ '^#[0-9A-Fa-f]{6}$');

alter table public.vision_items add column if not exists color text;
alter table public.vision_items drop constraint if exists vision_items_color_hex;
alter table public.vision_items add constraint vision_items_color_hex check (color is null or color ~ '^#[0-9A-Fa-f]{6}$');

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

    -- The vision board items picked to come along (with their colours), after anything already on
    -- the next board; the board's background comes too unless the next board already has one.
    if coalesce(array_length(p_vision, 1), 0) > 0 then
      select coalesce(max(position) + 1, 0) into v_pos from vision_items where quarter_id = v_next.id;
      insert into vision_items (quarter_id, kind, file_path, text, color, position)
      select v_next.id, v.kind, v.file_path, v.text, v.color, v_pos + (row_number() over (order by v.position, v.created_at))::int - 1
      from vision_items v
      where v.quarter_id = v_prev.id and v.id = any(p_vision)
        and (v.kind <> 'text' or btrim(v.text) <> '');
      update quarters set vision_bg = coalesce(vision_bg, v_prev.vision_bg) where id = v_next.id returning * into v_next;
    end if;
  end if;
  return v_next;
end $$;

revoke all on function public.start_next_quarter(date, uuid[], uuid[]) from public, anon;
grant execute on function public.start_next_quarter(date, uuid[], uuid[]) to authenticated;
