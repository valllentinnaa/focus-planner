-- Google Calendar: add and delete events from the planner (opt-in per account).
--   google_connections.can_write  Google granted calendar.events for this account (asked for only
--                                 when the user turns it on; read-only accounts stay read-only).
--   calendar_sources.writable     the account may add to / delete from this calendar (owner or writer).
-- Both are set by the edge function only: the client can read them but never change them.
-- Idempotent: safe to run more than once.

alter table public.google_connections add column if not exists can_write boolean not null default false;
alter table public.calendar_sources add column if not exists writable boolean not null default false;

-- Column grants stay as they were: the client may update only enabled / area on calendar_sources,
-- and can't touch google_connections at all.
revoke update on public.calendar_sources from authenticated;
grant update (enabled, area) on public.calendar_sources to authenticated;
