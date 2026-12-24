-- A task added to Google Calendar remembers its event ("calendarId|eventId"), so deleting the task
-- can offer to delete the event too. Idempotent.
alter table public.tasks add column if not exists gcal_key text;
alter table public.tasks drop constraint if exists tasks_gcal_key_len;
alter table public.tasks add constraint tasks_gcal_key_len check (gcal_key is null or char_length(gcal_key) <= 1100);
