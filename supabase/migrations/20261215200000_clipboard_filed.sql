-- A Clipboard line with images / voice notes moved into Ideas, the Food dump or the 12W dump leaves
-- the Clipboard (filed_at set) but keeps its media for that line to show. If the line it was filed
-- into goes away (moved on to a week, deleted with its media first), and nothing else links it,
-- it comes back to the Clipboard rather than staying hidden for good.
-- Idempotent: safe to run more than once.

alter table public.clipboard_items add column if not exists filed_at timestamptz;

create or replace function public._unfile_clip_item()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if old.clip_item_id is not null
     and not exists (select 1 from public.ideas i where i.clip_item_id = old.clip_item_id and i.user_id = old.user_id)
     and not exists (select 1 from public.goal_dump d where d.clip_item_id = old.clip_item_id and d.user_id = old.user_id)
  then
    update public.clipboard_items set filed_at = null where id = old.clip_item_id and user_id = old.user_id;
  end if;
  return null;
end;
$$;

drop trigger if exists ideas_unfile_clip on public.ideas;
create trigger ideas_unfile_clip after delete on public.ideas for each row execute function public._unfile_clip_item();
drop trigger if exists goal_dump_unfile_clip on public.goal_dump;
create trigger goal_dump_unfile_clip after delete on public.goal_dump for each row execute function public._unfile_clip_item();
