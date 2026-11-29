-- Shared shopping list.
--  * The owner picks connected people (connections / circles) to share their shopping list with.
--    Those people can add, tick and delete items on it (always the owner's current week —
--    the app asks for that week; the database allows any week of a list shared with you).
--  * A private link (like the wishlist link) lets anyone see this week's list and tick items,
--    with no account. Link visitors never touch the tables, only the two functions below.
-- Only the shopping list is shared; the cooking list stays private.

-- ---------- who can share with whom ----------
create table if not exists public.shopping_shares (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  friend_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, friend_id),
  constraint shopping_shares_not_self check (owner_id <> friend_id)
);
create index if not exists shopping_shares_friend on public.shopping_shares (friend_id);

alter table public.shopping_shares enable row level security;
alter table public.shopping_shares force row level security;
drop policy if exists "shopping_shares see mine" on public.shopping_shares;
drop policy if exists "shopping_shares owner adds a connection" on public.shopping_shares;
drop policy if exists "shopping_shares owner removes or friend leaves" on public.shopping_shares;
create policy "shopping_shares see mine" on public.shopping_shares for select to authenticated
  using (auth.uid() in (owner_id, friend_id));
-- Only with someone you're already connected to (or share a circle with).
create policy "shopping_shares owner adds a connection" on public.shopping_shares for insert to authenticated
  with check (owner_id = auth.uid() and public.shares_circle_with(friend_id));
create policy "shopping_shares owner removes or friend leaves" on public.shopping_shares for delete to authenticated
  using (auth.uid() in (owner_id, friend_id));
revoke all on public.shopping_shares from anon;
revoke update on public.shopping_shares from authenticated;

-- Is p_owner's shopping list shared with me? (security definer: used inside food_items policies)
create or replace function public.shopping_shared_with_me(p_owner uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from shopping_shares where owner_id = p_owner and friend_id = auth.uid());
$$;
revoke all on function public.shopping_shared_with_me(uuid) from public;
grant execute on function public.shopping_shared_with_me(uuid) to authenticated;

-- ---------- friends on the owner's shopping rows ----------
-- Extra policies (OR'ed with the owner-only ones). Friends write rows that stay the owner's
-- (user_id = owner) and can never turn them into cooking items or move them to someone else.
drop policy if exists "food_items shared shopping select" on public.food_items;
drop policy if exists "food_items shared shopping insert" on public.food_items;
drop policy if exists "food_items shared shopping update" on public.food_items;
drop policy if exists "food_items shared shopping delete" on public.food_items;
create policy "food_items shared shopping select" on public.food_items for select to authenticated
  using (list = 'shopping' and public.shopping_shared_with_me(user_id));
create policy "food_items shared shopping insert" on public.food_items for insert to authenticated
  with check (list = 'shopping' and public.shopping_shared_with_me(user_id));
create policy "food_items shared shopping update" on public.food_items for update to authenticated
  using (list = 'shopping' and public.shopping_shared_with_me(user_id))
  with check (list = 'shopping' and public.shopping_shared_with_me(user_id));
create policy "food_items shared shopping delete" on public.food_items for delete to authenticated
  using (list = 'shopping' and public.shopping_shared_with_me(user_id));

-- A row never changes hands (owner or list) once made — whoever edits it.
create or replace function public.food_items_keep_owner()
returns trigger language plpgsql as $$
begin
  if new.user_id <> old.user_id or new.list <> old.list then
    raise exception 'food item owner and list cannot change' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists food_items_keep_owner on public.food_items;
create trigger food_items_keep_owner before update on public.food_items
  for each row execute function public.food_items_keep_owner();

-- ---------- the link ----------
create table if not exists public.shopping_links (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  created_at timestamptz not null default now()
);
alter table public.shopping_links enable row level security;
alter table public.shopping_links force row level security;
drop policy if exists "shopping_links owner select" on public.shopping_links;
drop policy if exists "shopping_links owner insert" on public.shopping_links;
drop policy if exists "shopping_links owner delete" on public.shopping_links;
create policy "shopping_links owner select" on public.shopping_links for select to authenticated using (user_id = auth.uid());
create policy "shopping_links owner insert" on public.shopping_links for insert to authenticated with check (user_id = auth.uid());
create policy "shopping_links owner delete" on public.shopping_links for delete to authenticated using (user_id = auth.uid());
revoke all on public.shopping_links from anon;
revoke insert, update on public.shopping_links from authenticated;
grant insert (user_id) on public.shopping_links to authenticated;

-- This week's list for whoever holds the link (week = the Monday of p_today, sent by the
-- visitor's device so it matches their calendar; clamped to ±1 day of the server's date).
create or replace function public.get_shared_shopping(p_token text, p_today date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare owner uuid; d date; wk date;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then return null; end if;
  select user_id into owner from shopping_links where token = p_token;
  if owner is null then return null; end if;
  d := least(greatest(coalesce(p_today, current_date), current_date - 1), current_date + 1);
  wk := d - (extract(isodow from d)::int - 1);
  return jsonb_build_object(
    'owner', (select display_name from profiles where id = owner),
    'is_owner', coalesce(owner = auth.uid(), false),
    'week_start', wk,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'text', i.text, 'done', i.done) order by i.position, i.created_at)
      from food_items i where i.user_id = owner and i.list = 'shopping' and i.week_start = wk), '[]'::jsonb));
end $$;

-- Tick / untick one item of that list (and only that: no adding, no deleting, no other weeks).
create or replace function public.tick_shared_shopping(p_token text, p_item uuid, p_done boolean)
returns boolean language plpgsql volatile security definer set search_path = public as $$
declare owner uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' or p_item is null or p_done is null then return false; end if;
  select user_id into owner from shopping_links where token = p_token;
  if owner is null then return false; end if;
  update food_items set done = p_done
    where id = p_item and user_id = owner and list = 'shopping'
      and week_start >= current_date - 14 and week_start <= current_date + 7;
  return found;
end $$;

revoke all on function public.get_shared_shopping(text, date) from public;
revoke all on function public.tick_shared_shopping(text, uuid, boolean) from public;
grant execute on function public.get_shared_shopping(text, date) to anon, authenticated;
grant execute on function public.tick_shared_shopping(text, uuid, boolean) to anon, authenticated;

-- Who I share my list with, and whose lists are shared with me (names via member_name).
create or replace function public.my_shopping_shares()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sharing_with', coalesce((select jsonb_agg(friend_id order by created_at) from shopping_shares where owner_id = auth.uid()), '[]'::jsonb),
    'shared_with_me', coalesce((select jsonb_agg(jsonb_build_object('user_id', owner_id, 'name', member_name(owner_id)) order by created_at)
                                from shopping_shares where friend_id = auth.uid()), '[]'::jsonb));
$$;
revoke all on function public.my_shopping_shares() from public;
grant execute on function public.my_shopping_shares() to authenticated;
