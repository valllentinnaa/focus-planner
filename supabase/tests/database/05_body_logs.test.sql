-- Water and bowel movements: owner-only, one row a day, off by default.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.local'),
  ('00000000-0000-4000-8000-00000000000b', 'b@test.local');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
select is((select (track_water, track_bowel, glass_ml, water_unit)::text from profiles where id = auth.uid()), '(f,f,300,ml)', 'off by default, 300 ml');
insert into body_logs (day, water_glasses, bowel_movements) values ('2026-12-17', 3, 1);
insert into body_logs (day, water_glasses) values ('2026-12-17', 4) on conflict (user_id, day) do update set water_glasses = excluded.water_glasses;
select is((select (water_glasses, glass_ml, bowel_movements)::text from body_logs), '(4,300,1)', 'one row a day, updated in place');
select throws_ok($$ insert into body_logs (day, water_glasses) values ('2026-12-18', -1) $$, '23514', null, 'negative count rejected');
select throws_ok($$ update profiles set glass_ml = 5 where id = auth.uid() $$, '23514', null, 'impossible glass rejected');
select throws_ok($$ update profiles set water_unit = 'cups' where id = auth.uid() $$, '23514', null, 'unknown unit rejected');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from body_logs), 0, 'B cannot see A''s log');
select throws_ok($$ insert into body_logs (user_id, day) values ('00000000-0000-4000-8000-00000000000a', '2026-12-19') $$, '42501', null, 'B cannot write as A');
update body_logs set water_glasses = 50;
delete from body_logs;

reset role;
set local role anon;
select throws_ok($$ select * from body_logs $$, '42501', null, 'anon has no access');
reset role;
select is((select water_glasses::int from body_logs), 4, 'B''s update and delete did nothing');

select * from finish();
rollback;
