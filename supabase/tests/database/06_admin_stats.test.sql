-- Admin dashboard numbers: only the server can read them, and they are counts only.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email, created_at) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.local', now()),
  ('00000000-0000-4000-8000-00000000000b', 'b@test.local', now() - interval '10 days');

-- Nobody but the server may call it.
set local role anon;
select throws_ok($$ select public.admin_stats() $$, '42501', null, 'anon cannot read admin stats');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);
select throws_ok($$ select public.admin_stats() $$, '42501', null, 'a signed-in user cannot read admin stats');

set local role service_role;
select lives_ok($$ select public.admin_stats() $$, 'the server can read admin stats');
select ok((public.admin_stats() -> 'users' ->> 'total')::int >= 2, 'counts users');
select ok((public.admin_stats() -> 'users' ->> 'last_7d')::int >= 1, 'counts recent sign-ups');
select is(jsonb_array_length(public.admin_stats() -> 'signups_daily'), 30, '30 days of sign-ups');
select is(jsonb_array_length(public.admin_stats() -> 'signups_weekly'), 12, '12 weeks of sign-ups');
select ok(position('@' in public.admin_stats()::text) = 0, 'no email addresses in the output');

select * from finish();
rollback;
