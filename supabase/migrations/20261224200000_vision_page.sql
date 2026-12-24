-- The vision board can have its own place in the menu (Settings → Pages). Idempotent.
alter table public.profiles drop constraint if exists profiles_menu_pages_check;
alter table public.profiles add constraint profiles_menu_pages_check
  check (menu_pages <@ array['month', 'quarter', 'vision', 'food', 'presents', 'family', 'clipboard', 'ideas']::text[]);
