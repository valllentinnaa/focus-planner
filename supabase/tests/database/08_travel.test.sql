-- Travel: a dated to-do or plan item sits in your week as a task, kept in step both ways; packing
-- items never do; nobody sees anyone else's trips.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.local'),
  ('00000000-0000-4000-8000-00000000000b', 'b@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
insert into trips (id, destination, countries, start_date, end_date) values ('00000000-0000-4000-8000-0000000000e1', 'Lisbon', '{PT}', '2027-05-10', '2027-05-16');
insert into trip_items (id, trip_id, kind, text) values
  ('00000000-0000-4000-8000-0000000000d1', '00000000-0000-4000-8000-0000000000e1', 'pack', 'Sunscreen'),
  ('00000000-0000-4000-8000-0000000000d2', '00000000-0000-4000-8000-0000000000e1', 'todo', 'Book museum');
select is((select count(*)::int from tasks), 0, 'undated items and packing stay on the trip');

update trip_items set item_date = '2027-05-03' where id = '00000000-0000-4000-8000-0000000000d2';
select is((select week_start::text || ' ' || task_date::text || ' ' || text from tasks), '2027-05-03 2027-05-03 Book museum', 'a date puts it in that week, on that day');

insert into trip_items (trip_id, kind, text, item_date, item_time) values ('00000000-0000-4000-8000-0000000000e1', 'plan', 'Tram 28', '2027-05-12', '10:00');
select is((select task_time::text from tasks where text = 'Tram 28'), '10:00:00', 'plan items come with their time');

update tasks set done = true, text = 'Book Gulbenkian' where text = 'Book museum';
select is((select done::text || ' ' || text from trip_items where id = '00000000-0000-4000-8000-0000000000d2'), 'true Book Gulbenkian', 'ticking and renaming in the week updates the trip');

update tasks set task_date = '2027-05-05', week_start = '2027-05-03' where text = 'Book Gulbenkian';
select is((select item_date::text from trip_items where id = '00000000-0000-4000-8000-0000000000d2'), '2027-05-05', 'moving it in the week moves the trip date');

delete from tasks where text = 'Book Gulbenkian';
select is((select item_date from trip_items where id = '00000000-0000-4000-8000-0000000000d2'), null, 'deleting it in the week only takes the date off');

update trip_items set item_date = null where text = 'Tram 28';
select is((select count(*)::int from tasks), 0, 'taking the date off on the trip removes it from the week');

update trip_items set item_date = '2027-05-04' where id = '00000000-0000-4000-8000-0000000000d1';
select is((select count(*)::int from tasks), 0, 'packing items never go into the week');

update trip_items set item_date = '2027-05-04' where id = '00000000-0000-4000-8000-0000000000d2';
insert into tasks (text, week_start, trip_item_id) values ('sneaky', '2027-05-03', '00000000-0000-4000-8000-0000000000d1');
select is((select trip_item_id from tasks where text = 'sneaky'), null, 'you can''t link a task to a trip item yourself');
delete from trips where id = '00000000-0000-4000-8000-0000000000e1';
select is((select count(*)::int from tasks where text <> 'sneaky'), 0, 'deleting the trip takes its dated items out of the week');

select throws_ok($$ insert into trips (destination, start_date, end_date) values ('x', '2027-05-10', '2027-05-01') $$, '23514', null, 'a trip can''t end before it starts');

select lives_ok($$ insert into trips (destination, countries) values ('Someday', '{europe,JP}') $$, 'a trip without dates, with a continent and a country');
select throws_ok($$ insert into trips (destination, countries) values ('x', '{Portugal}') $$, '23514', null, 'flags are country codes or continents');
select throws_ok($$ insert into trips (destination, start_date) values ('x', '2027-01-01') $$, '23514', null, 'both dates or neither');
insert into trips (id, destination, start_date, end_date) values ('00000000-0000-4000-8000-0000000000e2', 'Rome', '2027-06-01', '2027-06-03');
insert into trip_people (trip_id, name) values ('00000000-0000-4000-8000-0000000000e2', 'Ana');
select throws_ok($$ insert into trip_people (trip_id, email) values ('00000000-0000-4000-8000-0000000000e2', 'not-an-email') $$, '23514', null, 'emails must look like emails');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from trips), 0, 'B can''t see A''s trips');
select is((select count(*)::int from trip_people), 0, 'B can''t see who''s on A''s trips');
select throws_ok($$ insert into trip_items (trip_id, kind, text) values ('00000000-0000-4000-8000-0000000000e2', 'todo', 'x') $$, '42501', null, 'B can''t add to A''s trip');

select * from finish();
rollback;
