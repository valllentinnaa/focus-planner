-- The day's focus can be one of the day's tasks (linked, not moved): the task stays in "Your day"
-- at its time with a ★, and ticking or renaming either one updates both (done in the app).
-- Deleting the task just unlinks the focus.
alter table public.daily_entries add column if not exists focus_task_id uuid references public.tasks (id) on delete set null;
create index if not exists daily_entries_focus_task on public.daily_entries (focus_task_id) where focus_task_id is not null;
