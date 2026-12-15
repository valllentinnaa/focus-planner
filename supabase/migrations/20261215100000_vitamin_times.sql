-- Vitamins can repeat "a number of times" (a week or a month), like 12W habits.
-- Idempotent: safe to run more than once.
alter table public.routines add column if not exists habit_per_week smallint check (habit_per_week between 1 and 31);
alter table public.routines add column if not exists habit_period text check (habit_period in ('week', 'month'));
