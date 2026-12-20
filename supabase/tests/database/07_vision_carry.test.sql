-- Completing a 12W can take vision board items along; copies share the image file.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.local'),
  ('00000000-0000-4000-8000-00000000000b', 'b@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
insert into quarters (id, start_date, vision_bg) values ('00000000-0000-4000-8000-0000000000a1', '2026-09-15', '#141217');
insert into vision_items (id, quarter_id, kind, file_path, text, position) values
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000a1', 'image', '00000000-0000-4000-8000-00000000000a/one.jpg', '', 0),
  ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000a1', 'text', null, 'Rich in peace', 1),
  ('00000000-0000-4000-8000-0000000000f3', '00000000-0000-4000-8000-0000000000a1', 'image', '00000000-0000-4000-8000-00000000000a/two.jpg', '', 2),
  ('00000000-0000-4000-8000-0000000000f4', '00000000-0000-4000-8000-0000000000a1', 'text', null, ' ', 3);

select start_next_quarter('2026-12-14', '{}', array[
  '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000f4']::uuid[]);
select is(
  (select string_agg(coalesce(file_path, text), ',' order by position) from vision_items v join quarters q on q.id = v.quarter_id where q.start_date = '2026-12-14'),
  '00000000-0000-4000-8000-00000000000a/one.jpg,Rich in peace',
  'picked items copied in order; empty words and unpicked items stay behind');
select is((select count(*)::int from vision_items where quarter_id = '00000000-0000-4000-8000-0000000000a1'), 4, 'the old board is untouched');
select is((select vision_bg from quarters where start_date = '2026-12-14'), '#141217', 'the background comes along');

select ok(vision_file_in_use('00000000-0000-4000-8000-00000000000a/one.jpg', '00000000-0000-4000-8000-0000000000f1'), 'removing the original: the copy still uses the file');
select ok(not vision_file_in_use('00000000-0000-4000-8000-00000000000a/two.jpg', '00000000-0000-4000-8000-0000000000f3'), 'removing the only item using a file: free to delete');
delete from vision_items where file_path = '00000000-0000-4000-8000-00000000000a/one.jpg';
select ok(not vision_file_in_use('00000000-0000-4000-8000-00000000000a/one.jpg'), 'file free once no item uses it');

select throws_ok($$ update quarters set vision_bg = 'red' $$, '23514', null, 'background must be #RRGGBB');
select throws_ok($$ update vision_items set color = 'blue' $$, '23514', null, 'text colour must be #RRGGBB');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
select ok(not vision_file_in_use('00000000-0000-4000-8000-00000000000a/two.jpg'), 'B can''t probe A''s files');
select start_next_quarter('2027-01-01', '{}', array['00000000-0000-4000-8000-0000000000f3']::uuid[]);
select is((select count(*)::int from vision_items), 0, 'B can''t copy A''s board items');

select * from finish();
rollback;
