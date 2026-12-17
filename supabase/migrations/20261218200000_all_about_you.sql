-- "All about you": the first-run questions set the planner up in one go.
--
-- profiles.calm_mode — the person asked for a calmer planner. It's a choice about the app, on
-- purpose: no health information is asked for or stored. New features should check it and start
-- hidden (or under "More") for these people.

alter table public.profiles add column if not exists calm_mode boolean not null default false;
comment on column public.profiles.calm_mode is
  'Prefers a calmer planner. New features start quiet for these users. An app preference, not health data.';

-- Family can sit in the main menu too (Settings → Pages).
alter table public.profiles drop constraint if exists profiles_menu_pages_check;
alter table public.profiles add constraint profiles_menu_pages_check
  check (menu_pages <@ array['month', 'quarter', 'food', 'presents', 'family', 'clipboard', 'ideas']::text[]);

-- Saves every answer as one transaction, so a dropped connection can't leave a half-set-up account.
-- Safe to call twice (double tap, retry, "Run setup again"): a habit already in the current 12W
-- isn't added again. SECURITY INVOKER: row-level security applies to everything it touches.
-- p_week is the Monday of the person's current week, from their device.
create or replace function public.finish_onboarding(
  p_name text,
  p_show_food boolean,
  p_show_presents boolean,
  p_show_family boolean,
  p_calm boolean,
  p_menu_pages text[],
  p_daily_layout jsonb,
  p_area_colors jsonb,
  p_show_area_colors boolean,
  p_habits text[],
  p_week date
) returns public.profiles language plpgsql security invoker set search_path = public as $$
declare
  v_profile profiles;
  v_quarter uuid;
begin
  if coalesce(cardinality(p_habits), 0) > 20 then
    raise exception 'Too many habits' using errcode = '22023';
  end if;

  -- Takes the profile's row lock first, so two calls at once run one after the other.
  update profiles set
    display_name = left(btrim(coalesce(p_name, '')), 80),
    show_daily = true,
    show_food = p_show_food,
    show_presents = p_show_presents,
    show_family = p_show_family,
    calm_mode = p_calm,
    menu_pages = p_menu_pages,
    daily_layout = p_daily_layout,
    area_colors = p_area_colors,
    show_area_colors = p_show_area_colors,
    onboarded_at = now()
  where id = auth.uid()
  returning * into v_profile;
  if v_profile.id is null then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;

  if exists (select 1 from unnest(p_habits) h where btrim(h) <> '') then
    select id into v_quarter from quarters
      where user_id = auth.uid() and not planned
      order by start_date desc limit 1;
    if v_quarter is null then
      insert into quarters (start_date) values (p_week) returning id into v_quarter;
    end if;

    insert into goals (quarter_id, area, text, position)
    select v_quarter, 'habits', n.text,
           (select coalesce(max(g.position) + 1, 0) from goals g
             where g.user_id = auth.uid() and g.quarter_id = v_quarter and g.area = 'habits')
           + (row_number() over (order by n.ord))::int - 1
    from (
      select distinct on (lower(btrim(h.text))) left(btrim(h.text), 500) as text, h.ord
      from unnest(p_habits) with ordinality as h(text, ord)
      where btrim(h.text) <> ''
      order by lower(btrim(h.text)), h.ord
    ) n
    where not exists (
      select 1 from goals g
      where g.user_id = auth.uid() and g.quarter_id = v_quarter and g.area = 'habits' and not g.archived
        and lower(btrim(g.text)) = lower(n.text));
  end if;

  return v_profile;
end $$;
revoke all on function public.finish_onboarding(text, boolean, boolean, boolean, boolean, text[], jsonb, jsonb, boolean, text[], date) from public, anon;
grant execute on function public.finish_onboarding(text, boolean, boolean, boolean, boolean, text[], jsonb, jsonb, boolean, text[], date) to authenticated;
