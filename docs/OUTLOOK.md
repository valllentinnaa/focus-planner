# Outlook / Teams calendar

Same `google-calendar` edge function, same tables (`google_connections.provider = 'microsoft'`).

Setup (once):
1. entra.microsoft.com → App registrations → New registration. Name "Focus Planner".
   Accounts: "Any Entra ID tenant + personal Microsoft accounts".
   Redirect URI (Web): `https://<project>.supabase.co/functions/v1/google-calendar/callback`.
2. API permissions → Microsoft Graph → Delegated: `openid email profile offline_access User.Read Calendars.Read Calendars.ReadWrite`.
3. Certificates & secrets → New client secret → copy the value.
4. `npx supabase secrets set MICROSOFT_CLIENT_ID=<Application (client) ID> MICROSOFT_CLIENT_SECRET=<secret value>`
   (optional `MICROSOFT_REDIRECT_URI` if the callback URL differs).

Ship order: SQL `20261227100000_outlook_calendar.sql` → merge → `npx supabase functions deploy google-calendar`.
Teams links need a work or school account; personal accounts get the event without one.
