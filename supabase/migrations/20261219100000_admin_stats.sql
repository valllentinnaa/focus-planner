-- Admin dashboard numbers (admin.focus-planner.app).
--
-- One function returns everything the dashboard shows, as COUNTS ONLY: no emails, names or
-- any other row of anyone's data ever leaves the database through it.
--
-- Who can call it: only the server (service role / secret key), which the admin Worker holds
-- as a secret behind Cloudflare Access. Users, anon and the app's publishable key cannot.
--
-- Cost: a handful of counts over indexed columns, run when the founder opens the page. If the
-- user base grows into the millions, move these into a nightly rollup table and read that
-- instead; the dashboard's API shape can stay the same. A statement timeout keeps a slow run
-- from tying up the database.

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
      'family_used',      (select count(*) from public.family_members),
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
