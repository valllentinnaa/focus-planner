-- Found by the database tests now running in CI. Safe for the live app and idempotent.

-- Birthdays must be real dates (no Feb 30, Apr 31); Feb 29 is fine. NOT VALID: checked for every
-- new or changed row, while rows already saved stay as they are.
create or replace function public.valid_month_day(m smallint, d smallint)
returns boolean language sql immutable as $$
  select m is null or d is null or d <= case m when 2 then 29 when 4 then 30 when 6 then 30 when 9 then 30 when 11 then 30 else 31 end;
$$;
alter table public.people drop constraint if exists people_birthday_real;
alter table public.people add constraint people_birthday_real check (public.valid_month_day(birth_month, birth_day)) not valid;
alter table public.profiles drop constraint if exists profiles_birthday_real;
alter table public.profiles add constraint profiles_birthday_real check (public.valid_month_day(birth_month, birth_day)) not valid;

-- Signed-in only (they need auth.uid()); the database's default grants also gave them to anon.
revoke execute on function public.connect_with(text) from anon;
revoke execute on function public.mate_birthdays() from anon;
