-- Family: a circle (also in Presents), membership only with connections, shared list, and the
-- two-way sync into the assignee's week.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'a@test.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b@test.local'),
  ('00000000-0000-4000-8000-0000000000c1', 'c@test.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@test.local'),
  ('00000000-0000-4000-8000-0000000000e1', 'e@test.local');
-- A–B and A–D and D–E are connected; C is a stranger.
insert into connections (user_a, user_b) values
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000b1'),
  ('00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000d1'),
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000e1');

set local role authenticated;

-- D makes a family with E first.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}', true);
select isnt(create_family(array['00000000-0000-4000-8000-0000000000e1']::uuid[]), null, 'D starts a family with E');

-- ======================= A makes a family =======================
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select is(my_family() -> 'family', 'null'::jsonb, 'no family yet');
select throws_ok($$ select create_family(array['00000000-0000-4000-8000-0000000000c1']::uuid[]) $$, 'P0001', null, 'cannot add a stranger');
select throws_ok($$ select create_family(array['00000000-0000-4000-8000-0000000000d1']::uuid[]) $$, '23505', null, 'cannot add someone already in a family');
select isnt(create_family(array['00000000-0000-4000-8000-0000000000b1']::uuid[]), null, 'A starts a family with B');
select is(jsonb_array_length(my_family() -> 'family' -> 'members'), 2, 'two members');
select is((my_family() -> 'candidates' -> 0 ->> 'in_a_family')::boolean, true, 'D shows as already in a family');
insert into circles (name, kind) values ('Sneaky', 'family');
select is((select bool_or(c ->> 'is_family' = 'true') from jsonb_array_elements(my_circles()) c where c ->> 'name' = 'Sneaky'), false, 'a circle cannot make itself a family');
delete from circles where name = 'Sneaky';
select is((select count(*)::int from jsonb_array_elements(my_circles()) c where (c ->> 'is_family')::boolean), 1, 'the family shows in Presents as a circle');
select is((select jsonb_array_length(c -> 'members') from jsonb_array_elements(my_circles()) c where (c ->> 'is_family')::boolean), 2, '… with its members');

insert into family_tasks (id, family_id, text) values ('60000000-0000-4000-8000-000000000001', my_family_id(), 'Buy milk');
select is((select count(*)::int from tasks), 0, 'an unassigned item stays on the list');
select throws_ok($$ update family_tasks set assignee_id = '00000000-0000-4000-8000-0000000000c1' $$, '23514', null, 'only family members can be assigned');

update family_tasks set assignee_id = '00000000-0000-4000-8000-0000000000b1';
reset role;
select is((select count(*)::int from tasks), 0, 'assigned without a date: still only on the list');

set local role authenticated;
update family_tasks set due_date = '2026-12-17';
reset role;
select is((select task_date from tasks where family_task_id = '60000000-0000-4000-8000-000000000001'), '2026-12-17'::date, 'dated + assigned: a copy lands on that day');
select is((select user_id from tasks where family_task_id = '60000000-0000-4000-8000-000000000001'), '00000000-0000-4000-8000-0000000000b1'::uuid, '… in the assignee''s week');
select is((select week_start from tasks where family_task_id = '60000000-0000-4000-8000-000000000001'), '2026-12-14'::date, '… in the right week');
select is((select week_start from family_tasks), '2026-12-14'::date, 'the family item knows which week');

-- ======================= B works it from their week =======================
set local role authenticated;
select is((select count(*)::int from tasks), 0, 'A cannot see B''s tasks');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
select is((select text from tasks), 'Buy milk', 'B sees it in their week');
update tasks set done = true;
select is((select done from family_tasks), true, 'ticking it in the week ticks the family item');
update tasks set task_date = '2026-12-22', week_start = '2026-12-21';
select is((select due_date from family_tasks), '2026-12-22'::date, 'moving the day moves the family date');
select is((select week_start from family_tasks), '2026-12-21'::date, '… and its week');
update tasks set text = 'Buy oat milk';
select is((select text from family_tasks), 'Buy oat milk', 'renaming in the week renames the family item');
update tasks set family_task_id = null;
reset role;
select isnt((select family_task_id from tasks where user_id = '00000000-0000-4000-8000-0000000000b1'), null, 'a user cannot unlink the copy');
set local role authenticated;
insert into tasks (week_start, text, family_task_id) values ('2026-12-14', 'sneaky', '60000000-0000-4000-8000-000000000001');
reset role;
select is((select family_task_id from tasks where text = 'sneaky'), null, 'nor link a task of their own');
delete from tasks where text = 'sneaky';

-- ======================= A edits the family item =======================
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
update family_tasks set text = 'Milk + bread', done = false;
reset role;
select is((select text || '|' || done from tasks where family_task_id = '60000000-0000-4000-8000-000000000001'), 'Milk + bread|false', 'family edits reach the week copy');

set local role authenticated;
update family_tasks set assignee_id = auth.uid();
reset role;
select is((select user_id from tasks where family_task_id = '60000000-0000-4000-8000-000000000001'), '00000000-0000-4000-8000-0000000000a1'::uuid, 'reassigning moves it to the new person''s week');
select is((select count(*)::int from tasks where user_id = '00000000-0000-4000-8000-0000000000b1'), 0, '… and out of the old one');

set local role authenticated;
update family_tasks set due_date = null;
reset role;
select is((select task_date from tasks where family_task_id = '60000000-0000-4000-8000-000000000001'), null, 'date taken off: the copy stays in that week, loose');
select is((select week_start from family_tasks), '2026-12-21'::date, '… and the family item still shows the week');

set local role authenticated;
delete from tasks where family_task_id = '60000000-0000-4000-8000-000000000001';
select is((select coalesce(due_date::text, 'none') || '|' || coalesce(week_start::text, 'none') || '|' || coalesce(assignee_id::text, 'none') from family_tasks),
  'none|none|00000000-0000-4000-8000-0000000000a1', 'deleting the week copy keeps the item on the list, undated');

update family_tasks set due_date = '2026-12-18';
delete from family_tasks;
reset role;
select is((select count(*)::int from tasks), 0, 'deleting the family item deletes the week copy');

-- ======================= outsiders, leaving =======================
create temp table fam on commit drop as select id from circles where kind = 'family' and owner_id = '00000000-0000-4000-8000-0000000000a1';
grant select on fam to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000c1","role":"authenticated"}', true);
select is((select count(*)::int from family_tasks), 0, 'strangers see no family items');
select is((select count(*)::int from circle_members where family), 0, 'nor members');
select throws_ok($$ insert into family_tasks (family_id, text) values ((select id from fam), 'x') $$, '42501', null, 'nor can add to it');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}', true);
insert into family_tasks (family_id, text, assignee_id, due_date) values (my_family_id(), 'Walk the dog', auth.uid(), '2026-12-19');
select throws_ok($$ select remove_family_member('00000000-0000-4000-8000-0000000000a1') $$, 'P0001', null, 'only the owner takes others out');
-- B leaves the circle from Presents (a plain circle_members delete): same tidy-up.
delete from circle_members where user_id = auth.uid() and circle_id = my_family_id();
reset role;
select is((select count(*)::int from tasks where user_id = '00000000-0000-4000-8000-0000000000b1'), 0, 'leaving clears your family copies');
select is((select assignee_id from family_tasks where text = 'Walk the dog'), null, '… and your assignments');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select is(remove_family_member(auth.uid()), true, 'the last member leaves');
reset role;
select is((select count(*)::int from circles where kind = 'family' and owner_id = '00000000-0000-4000-8000-0000000000a1'), 0, 'an empty family is removed');
select is((select count(*)::int from family_tasks), 0, '… with its list');

-- Joining a family circle through its invite link still means one family per person.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}', true);
select isnt(create_family('{}'::uuid[]), null, 'A starts a new family alone');
reset role;
select throws_ok(format($$ insert into circle_members (circle_id, user_id) values ('%s', '00000000-0000-4000-8000-0000000000e1') $$,
  (select id from circles where kind = 'family' and owner_id = '00000000-0000-4000-8000-0000000000a1')), '23505', null, 'someone already in a family cannot join a second one');
insert into circles (id, owner_id, name, kind) values ('30000000-0000-4000-8000-0000000000f9', '00000000-0000-4000-8000-0000000000a1', 'Other fam', null);
update circles set kind = 'family' where id = '30000000-0000-4000-8000-0000000000f9';
select is((select kind from circles where id = '30000000-0000-4000-8000-0000000000f9'), null, 'kind cannot be switched on later');

select * from finish();
rollback;
