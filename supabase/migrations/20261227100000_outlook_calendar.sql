-- Outlook / Microsoft 365 calendars live next to Google ones: same tables, a provider column.
-- Additive and safe to run twice. Existing rows (and the deployed function) stay Google.
alter table public.google_connections add column if not exists provider text not null default 'google';

do $$ begin
  alter table public.google_connections add constraint google_connections_provider_check check (provider in ('google', 'microsoft'));
exception when duplicate_object then null;
end $$;
