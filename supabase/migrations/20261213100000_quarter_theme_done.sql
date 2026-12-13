-- The 12W focus can be ticked off, like a goal (on the 12W page and in the 12W results).
-- Idempotent: safe to run more than once.
alter table public.quarters add column if not exists theme_done boolean not null default false;
