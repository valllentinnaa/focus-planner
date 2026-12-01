-- A week task on several days, ticked like a habit: "limfni ×3" sits in its life-area list (the
-- parent: area set, no day) and has one linked copy on each chosen day (children: parent_id set,
-- no area). Each day is ticked on its own; the parent is done once every day is. Renaming the
-- parent renames its days; deleting it deletes them.
alter table public.tasks add column if not exists parent_id uuid;
alter table public.tasks drop constraint if exists tasks_parent_fk;
alter table public.tasks add constraint tasks_parent_fk
  foreign key (parent_id, user_id) references public.tasks (id, user_id) on delete cascade;
alter table public.tasks drop constraint if exists tasks_parent_not_self;
alter table public.tasks add constraint tasks_parent_not_self check (parent_id is null or parent_id <> id);
create index if not exists tasks_parent on public.tasks (parent_id) where parent_id is not null;

-- Parent done = all its days done (recomputed whenever a day is added, ticked or removed).
create or replace function public.tasks_sync_parent_done()
returns trigger language plpgsql set search_path = public as $$
declare p uuid := coalesce(new.parent_id, old.parent_id);
begin
  if p is null then return null; end if;
  update tasks t set done = not exists (select 1 from tasks c where c.parent_id = p and not c.done)
    where t.id = p and exists (select 1 from tasks c where c.parent_id = p)
      and t.done is distinct from (not exists (select 1 from tasks c where c.parent_id = p and not c.done));
  -- A day moved to another parent: fix the old one too.
  if tg_op = 'UPDATE' and old.parent_id is distinct from new.parent_id and old.parent_id is not null then
    update tasks t set done = not exists (select 1 from tasks c where c.parent_id = old.parent_id and not c.done)
      where t.id = old.parent_id and exists (select 1 from tasks c where c.parent_id = old.parent_id);
  end if;
  return null;
end $$;
drop trigger if exists tasks_sync_parent_done on public.tasks;
create trigger tasks_sync_parent_done after insert or delete or update of done, parent_id on public.tasks
  for each row when (pg_trigger_depth() < 2) execute function public.tasks_sync_parent_done();

-- Renaming the parent renames its days.
create or replace function public.tasks_sync_children_text()
returns trigger language plpgsql set search_path = public as $$
begin
  update tasks set text = new.text where parent_id = new.id and text is distinct from new.text;
  return null;
end $$;
drop trigger if exists tasks_sync_children_text on public.tasks;
create trigger tasks_sync_children_text after update of text on public.tasks
  for each row when (old.text is distinct from new.text and new.parent_id is null and pg_trigger_depth() < 2)
  execute function public.tasks_sync_children_text();
