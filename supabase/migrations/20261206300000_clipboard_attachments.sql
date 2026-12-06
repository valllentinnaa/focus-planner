-- Clipboard lines can hold several voice notes and images (plus their text). Each one is a row
-- here, pointing at a file in the existing private buckets (clipboard-voice / clipboard-images),
-- under the owner's folder. The older single audio_path / image_path on clipboard_items still
-- work (shared-in lines write image_path); the app shows both.
-- Idempotent: safe to run more than once.

-- The attachment must belong to a line of the same user (composite key below).
do $$ begin
  alter table public.clipboard_items add constraint clipboard_items_id_user unique (id, user_id);
exception when duplicate_object or duplicate_table then null; end $$;

create table if not exists public.clipboard_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_id uuid not null,
  kind text not null check (kind in ('voice', 'image')),
  path text not null check (char_length(path) <= 300),
  seconds integer check (seconds between 0 and 600),
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clipboard_attachments_item foreign key (item_id, user_id)
    references public.clipboard_items (id, user_id) on delete cascade,
  constraint clipboard_attachments_own_folder check (split_part(path, '/', 1) = user_id::text or path like 'demo:%'),
  constraint clipboard_attachments_voice_seconds check ((kind = 'voice') = (seconds is not null))
);
create index if not exists clipboard_attachments_item on public.clipboard_attachments (item_id, position, created_at);
create index if not exists clipboard_attachments_user_kind on public.clipboard_attachments (user_id, kind);

drop trigger if exists clipboard_attachments_updated_at on public.clipboard_attachments;
create trigger clipboard_attachments_updated_at before update on public.clipboard_attachments
  for each row execute function public.set_updated_at();

alter table public.clipboard_attachments enable row level security;
alter table public.clipboard_attachments force row level security;
drop policy if exists "clipboard_attachments owner select" on public.clipboard_attachments;
drop policy if exists "clipboard_attachments owner insert" on public.clipboard_attachments;
drop policy if exists "clipboard_attachments owner update" on public.clipboard_attachments;
drop policy if exists "clipboard_attachments owner delete" on public.clipboard_attachments;
create policy "clipboard_attachments owner select" on public.clipboard_attachments for select to authenticated using (user_id = auth.uid());
create policy "clipboard_attachments owner insert" on public.clipboard_attachments for insert to authenticated with check (user_id = auth.uid());
create policy "clipboard_attachments owner update" on public.clipboard_attachments for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "clipboard_attachments owner delete" on public.clipboard_attachments for delete to authenticated using (user_id = auth.uid());
revoke all on public.clipboard_attachments from anon;
grant select, insert, update, delete on public.clipboard_attachments to authenticated;

-- Voice-note limit counts both places (old column and attachments). Same per-user lock as the
-- clipboard_items trigger, so two saves at once can't both slip under the limit.
create or replace function public.clipboard_attachment_voice_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'voice' then
    perform pg_advisory_xact_lock(hashtextextended('clipboard-voice:' || new.user_id::text, 0));
    if (select count(*) from public.clipboard_items c where c.user_id = new.user_id and c.audio_path is not null)
       + (select count(*) from public.clipboard_attachments a where a.user_id = new.user_id and a.kind = 'voice')
       >= public.voice_note_limit(new.user_id) then
      raise exception 'voice_note_limit' using errcode = 'P0001', hint = 'Delete a voice note or upgrade to Pro.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists clipboard_attachments_voice_limit on public.clipboard_attachments;
create trigger clipboard_attachments_voice_limit before insert on public.clipboard_attachments
  for each row execute function public.clipboard_attachment_voice_limit();
