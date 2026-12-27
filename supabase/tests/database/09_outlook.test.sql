-- Outlook calendars: same tables as Google, a provider column. Old rows stay Google; users can't read tokens.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000a', 'a@test.local'),
  ('00000000-0000-4000-8000-00000000000b', 'b@test.local');

-- As the edge function (service role): old-style insert (no provider) is Google.
insert into google_connections (id, user_id, google_sub, email, refresh_token_enc)
  values ('30000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000a', 'g-1', 'a@gmail.com', 'x');
select is((select provider from google_connections where id = '30000000-0000-4000-8000-000000000001'), 'google', 'old inserts default to google');

insert into google_connections (id, user_id, google_sub, email, refresh_token_enc, provider)
  values ('30000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000a', 'ms:t:1', 'a@outlook.com', 'x', 'microsoft');
select is((select count(*)::int from google_connections where user_id = '00000000-0000-4000-8000-00000000000a'), 2, 'Google and Outlook accounts side by side');
select throws_ok($$ insert into google_connections (user_id, google_sub, email, refresh_token_enc, provider) values ('00000000-0000-4000-8000-00000000000a', 'z', 'z', 'x', 'yahoo') $$, '23514', null, 'unknown provider is rejected');

insert into calendar_sources (user_id, connection_id, calendar_id, summary)
  values ('00000000-0000-4000-8000-00000000000a', '30000000-0000-4000-8000-000000000002', 'AAMkAD=', 'Calendar');

-- ---------- as B ----------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
select is((select count(*)::int from calendar_sources), 0, 'B cannot see A''s Outlook calendars');

select * from finish();
rollback;
