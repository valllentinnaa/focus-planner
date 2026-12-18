-- Family ideas: the Ideas box at the bottom of the Family page, kept as Ideas with area 'family'
-- (like 'food' and 'presents'). Private to you, like every Ideas box; a line can go on to the
-- shared family to-do list. Idempotent: safe to run more than once.

alter table public.ideas drop constraint if exists ideas_area_check;
alter table public.ideas add constraint ideas_area_check
  check (area in ('personal', 'work', 'development', 'food', 'presents', 'family'));
