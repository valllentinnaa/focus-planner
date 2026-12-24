-- Modes (vacation, travelling): a switch with optional dates, so a period can run with no end date
-- until you switch it off. Idempotent.
alter table public.away_periods alter column end_date drop not null;
alter table public.away_periods drop constraint if exists away_periods_dates;
alter table public.away_periods add constraint away_periods_dates
  check (end_date is null or (end_date >= start_date and end_date - start_date <= 366));
