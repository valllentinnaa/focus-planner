-- Vision boards: completing a 12W can keep boards (linked to the next 12W, nothing copied); a board
-- can sit on several 12Ws; files are freed only when nothing uses them.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.local'),
  ('00000000-0000-4000-8000-00000000000b', 'b@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
insert into quarters (id, start_date) values ('00000000-0000-4000-8000-0000000000a1', '2026-09-15');
insert into vision_boards (id, title, bg) values
  ('00000000-0000-4000-8000-0000000000b1', '2027', '#141217'),
  ('00000000-0000-4000-8000-0000000000b2', 'Autumn', null);
insert into vision_boards (id, kind, image_path) values ('00000000-0000-4000-8000-0000000000b3', 'image', '00000000-0000-4000-8000-00000000000a/board.jpg');
insert into vision_board_links (board_id, quarter_id) values
  ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000a1');
insert into vision_items (id, board_id, kind, file_path, text, position) values
  ('00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000b1', 'image', '00000000-0000-4000-8000-00000000000a/one.jpg', '', 0),
  ('00000000-0000-4000-8000-0000000000f2', '00000000-0000-4000-8000-0000000000b1', 'text', null, 'Rich in peace', 1);

select start_next_quarter('2026-12-14', '{}', array['00000000-0000-4000-8000-0000000000b1']::uuid[]);
select is(
  (select string_agg(b.title, ',') from vision_board_links l join vision_boards b on b.id = l.board_id join quarters q on q.id = l.quarter_id where q.start_date = '2026-12-14'),
  '2027', 'the kept board is linked to the next 12W, the other isn''t');
select is((select count(*)::int from vision_board_links where board_id = '00000000-0000-4000-8000-0000000000b1'), 2, 'the kept board now sits on both 12Ws');
select is((select count(*)::int from vision_items), 2, 'nothing is copied');

select ok(vision_file_in_use('00000000-0000-4000-8000-00000000000a/board.jpg'), 'an uploaded board uses its file');
select ok(not vision_file_in_use('00000000-0000-4000-8000-00000000000a/board.jpg', '00000000-0000-4000-8000-0000000000b3'), 'deleting that board frees the file');
select ok(not vision_file_in_use('00000000-0000-4000-8000-00000000000a/one.jpg', '00000000-0000-4000-8000-0000000000f1'), 'removing the only item using a file: free to delete');

select throws_ok($$ update vision_boards set bg = 'red' $$, '23514', null, 'background must be #RRGGBB');
select throws_ok($$ update vision_items set color = 'blue' $$, '23514', null, 'text colour must be #RRGGBB');
select throws_ok($$ insert into vision_boards (kind) values ('image') $$, '23514', null, 'an uploaded board needs its image');

update profiles set vision_home_board = '00000000-0000-4000-8000-0000000000b1';
delete from vision_boards where id = '00000000-0000-4000-8000-0000000000b1';
select is((select vision_home_board from profiles), null, 'deleting the Vision page board clears the choice');
select is((select count(*)::int from vision_items), 0, 'and its items go with it');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
select ok(not vision_file_in_use('00000000-0000-4000-8000-00000000000a/board.jpg'), 'B can''t probe A''s files');
select is((select count(*)::int from vision_boards), 0, 'B can''t see A''s boards');
select start_next_quarter('2027-01-01', '{}', array['00000000-0000-4000-8000-0000000000b2']::uuid[]);
select is((select count(*)::int from vision_board_links), 0, 'B can''t link A''s board');
select throws_ok($$ insert into vision_items (board_id, kind, text) values ('00000000-0000-4000-8000-0000000000b2', 'text', 'x') $$, '42501', null, 'B can''t add to A''s board');

select * from finish();
rollback;
