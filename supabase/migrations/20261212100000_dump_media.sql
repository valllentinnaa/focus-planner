-- Images and voice notes on lines filed from the Clipboard into Ideas / the Food dump / the 12W dump.
-- The media stays with its Clipboard line; the filed line points at it (clip_item_id), so the dump
-- can show the pictures. Deleting the Clipboard line clears the link only (the filed line stays).
-- Idempotent: safe to run more than once.

alter table public.ideas add column if not exists clip_item_id uuid;
alter table public.goal_dump add column if not exists clip_item_id uuid;

-- Same owner only (composite key), and ON DELETE clears just the link column, never user_id.
alter table public.ideas drop constraint if exists ideas_clip_item;
alter table public.ideas add constraint ideas_clip_item foreign key (clip_item_id, user_id)
  references public.clipboard_items (id, user_id) on delete set null (clip_item_id);
alter table public.goal_dump drop constraint if exists goal_dump_clip_item;
alter table public.goal_dump add constraint goal_dump_clip_item foreign key (clip_item_id, user_id)
  references public.clipboard_items (id, user_id) on delete set null (clip_item_id);

-- For the FK's delete check on clipboard_items.
create index if not exists ideas_clip_item on public.ideas (clip_item_id) where clip_item_id is not null;
create index if not exists goal_dump_clip_item on public.goal_dump (clip_item_id) where clip_item_id is not null;
