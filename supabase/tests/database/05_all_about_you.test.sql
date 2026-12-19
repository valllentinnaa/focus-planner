-- First-run setup: saves everything at once, never duplicates habits, only touches your own account.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.local'),
  ('00000000-0000-4000-8000-00000000000b', 'b@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

select lives_ok($$ select finish_onboarding('  Val ', true, false, true, true, '{clipboard}', '{"hidden":["sleep"]}', '{"work":"sky"}', true,
  array['Read', ' read ', '', 'Walk outside'], date '2026-12-14') $$, 'A finishes setup');
select is((select display_name from profiles), 'Val', 'name is trimmed');
select ok((select calm_mode and show_food and not show_presents and show_family and show_area_colors and onboarded_at is not null from profiles), 'answers are saved');
select is((select count(*)::int from quarters), 1, 'a 12W is opened for the habits');
select results_eq($$ select text, position from goals where area = 'habits' order by position $$,
  $$ values ('Read', 0), ('Walk outside', 1) $$, 'habits are added once, in order');

select finish_onboarding('Val', false, false, false, false, '{quarter,clipboard}', '{}', '{}', false, array['READ', 'Stretch'], date '2026-12-14');
select is((select count(*)::int from quarters), 1, 'running setup again keeps the same 12W');
select results_eq($$ select text, position from goals where area = 'habits' order by position $$,
  $$ values ('Read', 0), ('Walk outside', 1), ('Stretch', 2) $$, 'only the new habit is added');
select lives_ok($$ update profiles set menu_pages = '{family}' $$, 'Family can be in the main menu');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
select finish_onboarding('Bo', false, false, false, false, '{quarter}', '{}', '{}', false, '{}', date '2026-12-14');
select is((select count(*)::int from quarters), 0, 'no habits: no 12W is opened');

reset role;
select is((select display_name from profiles where id = '00000000-0000-4000-8000-00000000000a'), 'Val', 'B''s setup did not touch A');
set local role anon;
select set_config('request.jwt.claims', '', true);
select throws_ok($$ select finish_onboarding('x', false, false, false, false, '{}', '{}', '{}', false, '{}', date '2026-12-14') $$, '42501', null, 'signed-out visitors cannot call it');

reset role;
select * from finish();
rollback;
