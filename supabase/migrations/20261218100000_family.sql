-- Family: your family circle — a normal circle (the same one you see in Presents, with wishlists)
-- marked kind = 'family' — plus one shared to-do list.
--
-- circles.kind           'family' for the family circle; null for every other circle.
-- circle_members.family  copied from the circle on insert, so "one family per person" is a plain
--                        partial unique index (no race between check and insert).
-- family_tasks           the shared list (family_id = the family circle). Every member can add,
--                        edit, tick and delete.
--
-- Members: the family is made (create_family) and grown (add_family_member) only with people
-- you're connected with. Anyone can leave and the owner can take people out — through the
-- functions here or the usual circle controls in Presents; either way the same trigger clears
-- the leaver's assignments and week copies, passes ownership on, and removes an empty family.
--
-- Into your week: a family to-do with an assignee AND a date gets a linked copy in the assignee's
-- own `tasks` (tasks.family_task_id), on that day. Triggers keep both sides in step:
--   family → week   date / text / done / assignee changes move, rename, tick or remove the copy
--   week → family   ticking, renaming or moving the copy to another day updates the family item;
--                   moving it off a day keeps it in that week (family item shows "this week");
--                   deleting it takes the date off the family item (it stays on the list)
-- A transaction-local flag (fp.family_sync) marks writes made by the sync itself, so each side's
-- trigger ignores the other's echo — no loops, no depth tricks.

-- ---------- the family circle ----------
alter table public.circles add column if not exists kind text check (kind is null or kind = 'family');
alter table public.circle_members add column if not exists family boolean not null default false;
create unique index if not exists circle_members_one_family on public.circle_members (user_id) where family;

create or replace function public.circle_members_family_flag()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.family := coalesce((select kind = 'family' from circles where id = new.circle_id), false);
  return new;
end $$;
drop trigger if exists circle_members_family_flag on public.circle_members;
create trigger circle_members_family_flag before insert on public.circle_members
  for each row execute function public.circle_members_family_flag();

-- ---------- the shared list ----------
create table public.family_tasks (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.circles (id) on delete cascade,
  text text not null check (char_length(btrim(text)) between 1 and 500),
  done boolean not null default false,
  assignee_id uuid references auth.users (id) on delete set null,
  due_date date,
  -- Monday of the assignee's week the item sits in (set by the sync; null = not in anyone's week).
  week_start date check (week_start is null or extract(isodow from week_start) = 1),
  position integer not null default 0,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index family_tasks_family on public.family_tasks (family_id, done, position);
create index family_tasks_assignee on public.family_tasks (assignee_id) where assignee_id is not null;
create trigger family_tasks_updated_at before update on public.family_tasks
  for each row execute function public.set_updated_at();

-- The assignee's copy in their week. Deleting the family item deletes the copy.
alter table public.tasks add column if not exists family_task_id uuid references public.family_tasks (id) on delete cascade;
create unique index if not exists tasks_family_task on public.tasks (family_task_id) where family_task_id is not null;

-- ---------- helpers ----------
create or replace function public.my_family_id()
returns uuid language sql stable security definer set search_path = public as $$
  select circle_id from circle_members where user_id = auth.uid() and family;
$$;
create or replace function public.is_family_member(p_family uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from circle_members where circle_id = p_family and user_id = auth.uid() and family);
$$;
revoke all on function public.my_family_id() from public;
revoke all on function public.is_family_member(uuid) from public;
grant execute on function public.my_family_id() to authenticated;
grant execute on function public.is_family_member(uuid) to authenticated;

create or replace function public.family_syncing() returns boolean language sql stable as $$
  select coalesce(current_setting('fp.family_sync', true), '') = 'on';
$$;

-- ---------- RLS ----------
alter table public.family_tasks enable row level security;
alter table public.family_tasks force row level security;
create policy "family_tasks member select" on public.family_tasks for select to authenticated using (public.is_family_member(family_id));
create policy "family_tasks member insert" on public.family_tasks for insert to authenticated with check (public.is_family_member(family_id));
create policy "family_tasks member update" on public.family_tasks for update to authenticated
  using (public.is_family_member(family_id)) with check (public.is_family_member(family_id));
create policy "family_tasks member delete" on public.family_tasks for delete to authenticated using (public.is_family_member(family_id));
revoke all on public.family_tasks from anon;
-- week_start is the sync's to set.
revoke insert, update on public.family_tasks from authenticated;
grant insert (id, family_id, text, done, assignee_id, due_date, position) on public.family_tasks to authenticated;
grant update (text, done, assignee_id, due_date, position) on public.family_tasks to authenticated;

-- A circle's kind is set only by create_family (not by inserting or renaming a circle yourself).
create or replace function public.circles_kind_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_setting('fp.family_create', true) = 'on' then return new; end if;
  if tg_op = 'INSERT' then new.kind := null; else new.kind := old.kind; end if;
  return new;
end $$;
drop trigger if exists circles_kind_guard on public.circles;
create trigger circles_kind_guard before insert or update of kind on public.circles
  for each row execute function public.circles_kind_guard();

-- ---------- family_tasks: validate + place in the week ----------
create or replace function public.family_tasks_before()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.family_id <> old.family_id then raise exception 'family items cannot move families'; end if;
  if new.assignee_id is not null and not exists (select 1 from circle_members where circle_id = new.family_id and user_id = new.assignee_id and family) then
    raise exception 'assignee is not in this family' using errcode = '23514';
  end if;
  if family_syncing() then return new; end if;  -- the week side already set everything
  if new.assignee_id is null then
    new.week_start := null;
  elsif new.due_date is not null then
    new.week_start := date_trunc('week', new.due_date)::date;
  elsif tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id then
    new.week_start := null;
  end if;  -- else: no date, same assignee → stays in whatever week its copy is in
  return new;
end $$;
create trigger family_tasks_before before insert or update on public.family_tasks
  for each row execute function public.family_tasks_before();

create or replace function public.family_tasks_after()
returns trigger language plpgsql security definer set search_path = public as $$
declare t tasks%rowtype;
begin
  if family_syncing() then return null; end if;
  perform set_config('fp.family_sync', 'on', true);
  select * into t from tasks where family_task_id = new.id;
  -- Someone else's copy (assignee changed or cleared): it goes.
  if t.id is not null and (new.assignee_id is null or t.user_id <> new.assignee_id) then
    delete from tasks where id = t.id;
    t := null;
  end if;
  if new.assignee_id is not null then
    if new.due_date is not null then
      if t.id is null then
        insert into tasks (user_id, text, done, week_start, task_date, area, position, family_task_id)
        values (new.assignee_id, btrim(new.text), new.done, new.week_start, new.due_date, null,
                coalesce((select max(position) + 1 from tasks where user_id = new.assignee_id and task_date = new.due_date), 0), new.id);
      else
        update tasks set text = btrim(new.text), done = new.done, week_start = new.week_start, task_date = new.due_date, area = null,
                         task_time = case when task_date = new.due_date then task_time end
          where id = t.id and (text, done, week_start, task_date, area) is distinct from (btrim(new.text), new.done, new.week_start, new.due_date, null);
      end if;
    elsif t.id is not null then
      -- Date taken off: the copy stays in its week as a loose item.
      update tasks set text = btrim(new.text), done = new.done, task_date = null, task_time = null
        where id = t.id and (text, done, task_date) is distinct from (btrim(new.text), new.done, null);
    end if;
  end if;
  perform set_config('fp.family_sync', '', true);
  return null;
end $$;
create trigger family_tasks_after after insert or update on public.family_tasks
  for each row execute function public.family_tasks_after();

-- ---------- tasks (the week copy) → family ----------
-- Only the sync may link a task: a user can't attach or detach family_task_id themselves.
create or replace function public.tasks_family_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if family_syncing() then return new; end if;
  if tg_op = 'INSERT' then new.family_task_id := null;
  else new.family_task_id := old.family_task_id;
  end if;
  return new;
end $$;
create trigger tasks_family_guard before insert or update of family_task_id on public.tasks
  for each row execute function public.tasks_family_guard();

create or replace function public.tasks_family_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if family_syncing() then return null; end if;
  perform set_config('fp.family_sync', 'on', true);
  if tg_op = 'DELETE' then
    update family_tasks set due_date = null, week_start = null where id = old.family_task_id;
  else
    update family_tasks set text = coalesce(nullif(btrim(new.text), ''), text), done = new.done, due_date = new.task_date, week_start = new.week_start
      where id = new.family_task_id
        and (text, done, due_date, week_start) is distinct from (coalesce(nullif(btrim(new.text), ''), text), new.done, new.task_date, new.week_start);
  end if;
  perform set_config('fp.family_sync', '', true);
  return null;
end $$;
create trigger tasks_family_sync_update after update of text, done, task_date, week_start on public.tasks
  for each row when (new.family_task_id is not null) execute function public.tasks_family_sync();
create trigger tasks_family_sync_delete after delete on public.tasks
  for each row when (old.family_task_id is not null) execute function public.tasks_family_sync();

-- ---------- someone leaves the family (here or from Presents) ----------
create or replace function public.family_member_left()
returns trigger language plpgsql security definer set search_path = public as $$
declare next_owner uuid;
begin
  -- The whole circle is being deleted: its list (and the week copies) go with it by cascade.
  if not exists (select 1 from circles where id = old.circle_id) then return null; end if;
  perform set_config('fp.family_sync', 'on', true);
  delete from tasks where user_id = old.user_id and family_task_id in (select id from family_tasks where family_id = old.circle_id);
  update family_tasks set assignee_id = null, week_start = null where family_id = old.circle_id and assignee_id = old.user_id;
  perform set_config('fp.family_sync', '', true);
  select user_id into next_owner from circle_members where circle_id = old.circle_id order by joined_at limit 1;
  if next_owner is null then
    delete from circles where id = old.circle_id;
  else
    update circles set owner_id = next_owner where id = old.circle_id and owner_id = old.user_id;
  end if;
  return null;
end $$;
drop trigger if exists family_member_left on public.circle_members;
create trigger family_member_left after delete on public.circle_members
  for each row when (old.family) execute function public.family_member_left();

-- ---------- functions the app calls ----------
/** Start your family circle with some of your connections (you must not be in one already). */
create or replace function public.create_family(p_members uuid[])
returns uuid language plpgsql volatile security definer set search_path = public as $$
declare fid uuid; m uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (select 1 from circle_members where user_id = auth.uid() and family) then raise exception 'already in a family' using errcode = '23505'; end if;
  if coalesce(array_length(p_members, 1), 0) > 20 then raise exception 'too many members'; end if;
  perform set_config('fp.family_create', 'on', true);
  insert into circles (owner_id, name, kind) values (auth.uid(), 'Family', 'family') returning id into fid;  -- owner joins via circles_add_owner
  perform set_config('fp.family_create', '', true);
  foreach m in array coalesce(p_members, '{}') loop
    if m = auth.uid() then continue; end if;
    if not shares_circle_with(m) then raise exception 'you can only add people you are connected with'; end if;
    if exists (select 1 from circle_members where user_id = m and family) then raise exception 'already in a family' using errcode = '23505'; end if;
    insert into circle_members (circle_id, user_id) values (fid, m);
  end loop;
  return fid;
end $$;

/** Any member can bring in one of their own connections. */
create or replace function public.add_family_member(p_user uuid)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare fid uuid := my_family_id();
begin
  if fid is null or p_user is null or p_user = auth.uid() then return false; end if;
  if not shares_circle_with(p_user) then raise exception 'you can only add people you are connected with'; end if;
  if exists (select 1 from circle_members where user_id = p_user and family) then raise exception 'already in a family' using errcode = '23505'; end if;
  if (select count(*) from circle_members where circle_id = fid) >= 20 then raise exception 'family is full'; end if;
  insert into circle_members (circle_id, user_id) values (fid, p_user);
  return true;
end $$;

/** Leave (p_user = you) or, as the owner, take someone out. */
create or replace function public.remove_family_member(p_user uuid)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare fid uuid := my_family_id();
begin
  if fid is null or not exists (select 1 from circle_members where circle_id = fid and user_id = p_user) then return false; end if;
  if p_user <> auth.uid() and not exists (select 1 from circles where id = fid and owner_id = auth.uid()) then
    raise exception 'only the owner can take someone out';
  end if;
  delete from circle_members where circle_id = fid and user_id = p_user;  -- family_member_left tidies up
  return true;
end $$;

/** Your family (members with names) and which of your connections could join. Null family = none yet. */
create or replace function public.my_family()
returns jsonb language sql stable security definer set search_path = public as $$
  with me as (select circle_id as family_id from circle_members where user_id = auth.uid() and family),
  mine as (
    select case when c.user_a = auth.uid() then c.user_b else c.user_a end as id
    from connections c where auth.uid() in (c.user_a, c.user_b)
    union
    select b.user_id from circle_members a join circle_members b on a.circle_id = b.circle_id
    where a.user_id = auth.uid() and b.user_id <> auth.uid()
  )
  select jsonb_build_object(
    'family', (select jsonb_build_object(
        'id', f.id, 'name', f.name, 'is_owner', f.owner_id = auth.uid(),
        'members', (select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'name', member_name(m.user_id),
                                                        'is_me', m.user_id = auth.uid(), 'is_owner', m.user_id = f.owner_id) order by m.joined_at)
                    from circle_members m where m.circle_id = f.id))
      from circles f join me on me.family_id = f.id),
    'candidates', coalesce((select jsonb_agg(jsonb_build_object('user_id', x.id, 'name', member_name(x.id),
                                                                'in_a_family', exists (select 1 from circle_members fm where fm.user_id = x.id and fm.family)) order by member_name(x.id))
                            from mine x where not exists (select 1 from circle_members fm join me on fm.circle_id = me.family_id where fm.user_id = x.id)), '[]'::jsonb));
$$;

/** Presents: your circles, now saying which one is the family. */
create or replace function public.my_circles()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'is_owner', c.owner_id = auth.uid(), 'is_family', coalesce(c.kind = 'family', false),
    'invite_token', case when c.owner_id = auth.uid() then c.invite_token end,
    'members', (select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'name', member_name(m.user_id), 'is_me', m.user_id = auth.uid(), 'is_owner', m.user_id = c.owner_id) order by m.joined_at)
                from circle_members m where m.circle_id = c.id)
  ) order by (c.kind = 'family') desc nulls last, c.created_at), '[]'::jsonb)
  from circles c where exists (select 1 from circle_members m where m.circle_id = c.id and m.user_id = auth.uid());
$$;

do $$
declare f text;
begin
  foreach f in array array['create_family(uuid[])', 'add_family_member(uuid)', 'remove_family_member(uuid)', 'my_family()', 'my_circles()']
  loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------- the page switch (off by default) ----------
alter table public.profiles add column if not exists show_family boolean not null default false;
