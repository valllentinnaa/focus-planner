-- Family becomes a real circle (FOC-53): the same circle you see in Presents, with wishlists,
-- marked circles.kind = 'family'. Replaces the separate families / family_members tables from
-- 20261218100000_family.sql (existing families and members are moved over, keeping their ids, so
-- the shared list and week copies stay as they are).
--
-- circles.kind           'family' for the family circle; null for every other circle. Set only by
--                        create_family (a guard trigger ignores it anywhere else).
-- circle_members.family  copied from the circle on insert, so "one family per person" is a plain
--                        partial unique index (no race between check and insert).
-- Leaving (from Settings, the Family page or Presents) goes through one trigger: the leaver's
-- assignments and week copies go, ownership passes on, an empty family is removed.
--
-- Idempotent: safe to run more than once.

-- ---------- the family circle ----------
alter table public.circles add column if not exists kind text;
alter table public.circles drop constraint if exists circles_kind_check;
alter table public.circles add constraint circles_kind_check check (kind is null or kind = 'family');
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

-- ---------- move existing families over (only while the old tables exist) ----------
do $$
begin
  if to_regclass('public.families') is null then return; end if;
  perform set_config('fp.family_create', 'on', true);
  -- Same id, so family_tasks.family_id keeps pointing at the right family. The owner joins
  -- through circles_add_owner (flagged as family by circle_members_family_flag).
  insert into public.circles (id, owner_id, name, kind, created_at)
    select f.id, f.owner_id, f.name, 'family', f.created_at from public.families f
    on conflict (id) do nothing;
  insert into public.circle_members (circle_id, user_id, joined_at)
    select m.family_id, m.user_id, m.joined_at from public.family_members m
    on conflict (circle_id, user_id) do update set joined_at = excluded.joined_at;
  perform set_config('fp.family_create', '', true);
end $$;

-- family_tasks now belong to the family circle.
alter table public.family_tasks drop constraint if exists family_tasks_family_id_fkey;
alter table public.family_tasks add constraint family_tasks_family_id_fkey
  foreign key (family_id) references public.circles (id) on delete cascade;

drop function if exists public.family_drop_member(uuid, uuid);
drop table if exists public.family_members;
drop table if exists public.families;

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

-- ---------- family_tasks: an assignee must be in the family ----------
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

-- ---------- admin dashboard: "family used" now counts family-circle members ----------
create or replace function public.admin_stats()
returns jsonb
language sql
stable
security definer
set search_path = ''
set statement_timeout = '10s'
as $$
  with
    u as (select id, created_at, last_sign_in_at from auth.users),
    -- "Active" = signed in, or the app refreshed its session (it does this while in use).
    active as (
      select user_id as id, max(updated_at) as seen_at from auth.sessions group by user_id
      union all
      select id, last_sign_in_at from u where last_sign_in_at is not null
    ),
    last_seen as (select id, max(seen_at) as seen_at from active group by id),
    days as (
      select d::date as day
      from generate_series((now() at time zone 'utc')::date - 29, (now() at time zone 'utc')::date, interval '1 day') d
    ),
    weeks as (
      select w::date as week
      from generate_series(date_trunc('week', now() at time zone 'utc')::date - 77,
                           date_trunc('week', now() at time zone 'utc')::date, interval '1 week') w
    )
  select jsonb_build_object(
    'generated_at', now(),
    'users', jsonb_build_object(
      'total',      (select count(*) from u),
      'today',      (select count(*) from u where created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc'),
      'last_7d',    (select count(*) from u where created_at >= now() - interval '7 days'),
      'last_30d',   (select count(*) from u where created_at >= now() - interval '30 days'),
      'onboarded',  (select count(*) from public.profiles where onboarded_at is not null),
      'calm_mode',  (select count(*) from public.profiles where calm_mode)
    ),
    'active', jsonb_build_object(
      'last_1d',  (select count(*) from last_seen where seen_at >= now() - interval '1 day'),
      'last_7d',  (select count(*) from last_seen where seen_at >= now() - interval '7 days'),
      'last_30d', (select count(*) from last_seen where seen_at >= now() - interval '30 days')
    ),
    'plans', jsonb_build_object(
      'pro',    (select count(*) from public.entitlements where plan = 'pro' and not comped),
      'comped', (select count(*) from public.entitlements where comped)
    ),
    'signups_daily', (
      select jsonb_agg(jsonb_build_object('day', d.day,
               'count', (select count(*) from u where (u.created_at at time zone 'utc')::date = d.day))
             order by d.day)
      from days d
    ),
    'signups_weekly', (
      select jsonb_agg(jsonb_build_object('week', w.week,
               'count', (select count(*) from u
                         where u.created_at >= w.week::timestamp at time zone 'utc'
                           and u.created_at <  (w.week + 7)::timestamp at time zone 'utc'))
             order by w.week)
      from weeks w
    ),
    -- Pages people have switched on, and pages they've actually put something in.
    'features', jsonb_build_object(
      'food_on',          (select count(*) from public.profiles where show_food),
      'presents_on',      (select count(*) from public.profiles where show_presents),
      'family_on',        (select count(*) from public.profiles where show_family),
      'clipboard_on',     (select count(*) from public.profiles where show_clipboard),
      'presents_used',    (select count(distinct user_id) from public.people),
      'wishlist_used',    (select count(distinct user_id) from public.wishlist_items),
      'family_used',      (select count(*) from public.circle_members where family),
      'clipboard_used',   (select count(distinct user_id) from public.clipboard_items),
      'voice_notes_used', (select count(distinct (storage.foldername(o.name))[1])
                             from storage.objects o where o.bucket_id = 'clipboard-voice'),
      'google_calendar',  (select count(distinct user_id) from public.google_connections)
    )
  );
$$;

comment on function public.admin_stats() is
  'Counts for the admin dashboard. Service role only; returns aggregates, never personal data.';

revoke all on function public.admin_stats() from public, anon, authenticated;
grant execute on function public.admin_stats() to service_role;
