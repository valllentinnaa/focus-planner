-- Notes: any Clipboard line can hold long text (a note); it travels with the line when the line
-- becomes a task or an idea. Idempotent.
alter table public.clipboard_items add column if not exists body text not null default '';
alter table public.ideas add column if not exists body text not null default '';
alter table public.tasks add column if not exists body text not null default '';

alter table public.clipboard_items drop constraint if exists clipboard_items_body_len;
alter table public.clipboard_items add constraint clipboard_items_body_len check (char_length(body) <= 20000);
alter table public.ideas drop constraint if exists ideas_body_len;
alter table public.ideas add constraint ideas_body_len check (char_length(body) <= 20000);
alter table public.tasks drop constraint if exists tasks_body_len;
alter table public.tasks add constraint tasks_body_len check (char_length(body) <= 20000);
