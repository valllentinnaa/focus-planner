-- Presents dump: gift thoughts not yet for anyone (bottom of the Presents page), kept as Ideas
-- with area 'presents' — like the Food dump ('food'). Lines can come from the Clipboard and go
-- on to My wishlist or a person's gift ideas.
-- Idempotent: safe to run more than once.

alter table public.ideas drop constraint if exists ideas_area_check;
alter table public.ideas add constraint ideas_area_check
  check (area in ('personal', 'work', 'development', 'food', 'presents'));
