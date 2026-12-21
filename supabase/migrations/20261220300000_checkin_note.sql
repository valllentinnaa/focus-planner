-- Monthly check-in v1.1: the Reflect step is gone; instead you can add one short note when you
-- share your month. The note is private like everything else unless 'note' is in share_fields,
-- and friends see it through mates_checkins() only (unchanged rules: finished check-ins, shared
-- circles). Old answers (went_well / felt_heavy / try_next) stay as they were.
-- Idempotent: ADD COLUMN IF NOT EXISTS / DROP CONSTRAINT IF EXISTS / CREATE OR REPLACE.

alter table public.month_checkins add column if not exists note text not null default '';
alter table public.month_checkins drop constraint if exists month_checkins_note_length;
alter table public.month_checkins add constraint month_checkins_note_length check (char_length(note) <= 1000);

alter table public.month_checkins drop constraint if exists month_checkins_share_fields_check;
alter table public.month_checkins drop constraint if exists month_checkins_share_fields_known;
alter table public.month_checkins add constraint month_checkins_share_fields_known
  check (share_fields <@ array['went_well', 'felt_heavy', 'try_next', 'note']);

create or replace function public.mates_checkins(p_month date)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'user_id', c.user_id,
    'name', member_name(c.user_id),
    'went_well', case when 'went_well' = any(c.share_fields) then c.went_well end,
    'felt_heavy', case when 'felt_heavy' = any(c.share_fields) then c.felt_heavy end,
    'try_next', case when 'try_next' = any(c.share_fields) then c.try_next end,
    'note', case when 'note' = any(c.share_fields) then c.note end,
    'went_well_audio', case when 'went_well' = any(c.share_fields) then c.went_well_audio end,
    'felt_heavy_audio', case when 'felt_heavy' = any(c.share_fields) then c.felt_heavy_audio end,
    'try_next_audio', case when 'try_next' = any(c.share_fields) then c.try_next_audio end,
    'cheers', (select count(*) from checkin_cheers h where h.checkin_id = c.id),
    'cheered', exists (select 1 from checkin_cheers h where h.checkin_id = c.id and h.user_id = auth.uid())
  ) order by c.done_at desc), '[]'::jsonb)
  from month_checkins c
  where c.month = p_month and c.done_at is not null and cardinality(c.share_fields) > 0 and shares_circle_with(c.user_id);
$$;
revoke all on function public.mates_checkins(date) from public, anon;
grant execute on function public.mates_checkins(date) to authenticated;
