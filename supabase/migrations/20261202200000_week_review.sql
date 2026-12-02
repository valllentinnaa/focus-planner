-- The Sunday "Week N, completed" review shows once per week, remembered across devices.
alter table public.weeks add column if not exists review_seen boolean not null default false;
