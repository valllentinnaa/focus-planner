-- Vision boards of their own. A board is made in the app (pictures + words, as before) or is one
-- uploaded image. A board can be linked to several 12Ws (a year board stays on for four), and a
-- 12W can show several boards. The Vision page shows the board you pick (profiles.vision_home_board).
-- Existing boards (items per 12W) become one board each, linked to their 12W. Idempotent.

create table if not exists public.vision_boards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 120),
  kind text not null default 'collage' check (kind in ('collage', 'image')),
  -- The uploaded board (kind 'image'), in the vision-board bucket under your own folder.
  image_path text check (image_path is null or char_length(image_path) <= 300),
  bg text check (bg is null or bg ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vision_boards_image check (kind <> 'image' or image_path is not null),
  constraint vision_boards_file_owner check (image_path is null or image_path like 'demo:%' or split_part(image_path, '/', 1) = user_id::text)
);
create index if not exists vision_boards_user on public.vision_boards (user_id, created_at);
drop trigger if exists vision_boards_updated_at on public.vision_boards;
create trigger vision_boards_updated_at before update on public.vision_boards
  for each row execute function public.set_updated_at();

create table if not exists public.vision_board_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  board_id uuid not null references public.vision_boards (id) on delete cascade,
  quarter_id uuid not null references public.quarters (id) on delete cascade,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vision_board_links_once unique (board_id, quarter_id)
);
create index if not exists vision_board_links_quarter on public.vision_board_links (user_id, quarter_id, position);
drop trigger if exists vision_board_links_updated_at on public.vision_board_links;
create trigger vision_board_links_updated_at before update on public.vision_board_links
  for each row execute function public.set_updated_at();

alter table public.vision_boards enable row level security;
alter table public.vision_boards force row level security;
alter table public.vision_board_links enable row level security;
alter table public.vision_board_links force row level security;
drop policy if exists "vision_boards owner" on public.vision_boards;
create policy "vision_boards owner" on public.vision_boards for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "vision_board_links owner" on public.vision_board_links;
create policy "vision_board_links owner" on public.vision_board_links for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.vision_boards b where b.id = board_id and b.user_id = auth.uid())
    and exists (select 1 from public.quarters q where q.id = quarter_id and q.user_id = auth.uid()));
revoke all on public.vision_boards, public.vision_board_links from anon;
grant select, insert, update, delete on public.vision_boards, public.vision_board_links to authenticated;

-- Items now belong to a board (quarter_id stays for older rows).
alter table public.vision_items add column if not exists board_id uuid references public.vision_boards (id) on delete cascade;
alter table public.vision_items alter column quarter_id drop not null;
create index if not exists vision_items_board on public.vision_items (user_id, board_id, position);
drop policy if exists "vision_items owner insert" on public.vision_items;
create policy "vision_items owner insert" on public.vision_items for insert to authenticated
  with check (
    user_id = auth.uid()
    and (board_id is null or exists (select 1 from public.vision_boards b where b.id = board_id and b.user_id = auth.uid()))
    and (quarter_id is null or exists (select 1 from public.quarters q where q.id = quarter_id and q.user_id = auth.uid())));

-- The board the Vision page opens on (null: the current 12W's first board).
alter table public.profiles add column if not exists vision_home_board uuid references public.vision_boards (id) on delete set null;

-- Move existing boards over: one board per 12W that has items or a background, linked to it.
do $$
declare
  q record;
  v_board uuid;
begin
  for q in
    select distinct qq.id, qq.user_id, qq.vision_bg
    from public.quarters qq
    where (qq.vision_bg is not null or exists (select 1 from public.vision_items v where v.quarter_id = qq.id and v.board_id is null))
      and not exists (select 1 from public.vision_board_links l where l.quarter_id = qq.id)
  loop
    insert into public.vision_boards (user_id, kind, bg) values (q.user_id, 'collage', q.vision_bg) returning id into v_board;
    insert into public.vision_board_links (user_id, board_id, quarter_id) values (q.user_id, v_board, q.id);
    update public.vision_items set board_id = v_board where quarter_id = q.id and board_id is null;
  end loop;
end $$;

-- Starting the next 12W: p_vision is now the boards to keep, linked to the new 12W (nothing copied).
create or replace function public.start_next_quarter(p_start date, p_carry uuid[] default '{}', p_vision uuid[] default '{}')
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

    if coalesce(array_length(p_vision, 1), 0) > 0 then
      insert into vision_board_links (board_id, quarter_id, position)
      select b.id, v_next.id, (row_number() over (order by b.created_at))::int - 1
      from vision_boards b
      where b.user_id = auth.uid() and b.id = any(p_vision)
      on conflict (board_id, quarter_id) do nothing;
    end if;
  end if;
  return v_next;
end $$;

-- An image file is still used by an item or an uploaded board (other than the one being removed)?
create or replace function public.vision_file_in_use(p_path text, p_except uuid default null)
returns boolean language sql stable security invoker set search_path = public as $$
  select exists (select 1 from vision_items where user_id = auth.uid() and file_path = p_path and id is distinct from p_except)
      or exists (select 1 from vision_boards where user_id = auth.uid() and image_path = p_path and id is distinct from p_except);
$$;

revoke all on function public.start_next_quarter(date, uuid[], uuid[]) from public, anon;
revoke all on function public.vision_file_in_use(text, uuid) from public, anon;
grant execute on function public.start_next_quarter(date, uuid[], uuid[]) to authenticated;
grant execute on function public.vision_file_in_use(text, uuid) to authenticated;
