# Admin dashboard — admin.focus-planner.app

A separate Cloudflare Worker that shows sign-ups, activity and feature use.
It is **not** part of the app bundle, so app users never download any of it.

Only counts leave the database (`public.admin_stats()`, migration `20261219100000_admin_stats.sql`) —
no emails, names or user content.

## One-time setup

1. **Database** — push the migration:

   ```bash
   cd ~/focus-planner && npx supabase db push
   ```

2. **Cloudflare Access** (Cloudflare dashboard → Zero Trust → Access → Applications → Add → Self-hosted)
   - Domain: `admin.focus-planner.app`
   - Policy: *Allow* → *Emails* → `val@coddess.online`
   - Login method: *One-time PIN*
   - After saving, copy the **Application Audience (AUD) Tag**, and your team domain
     (Zero Trust → Settings → Custom pages, looks like `yourteam.cloudflareaccess.com`).

3. **Create the Worker** (Workers & Pages → Create → Import a repository → `focus-planner`)
   - Project name: `focus-planner-admin`
   - Root directory: `admin`
   - Deploy command: `npx wrangler deploy`
   - It builds from `main`, and attaches `admin.focus-planner.app` itself.

4. **Add variables** (the Worker → Settings → Variables and Secrets), then redeploy:
   - `SUPABASE_URL` (text) — Supabase → Project Settings → API
   - `ACCESS_TEAM_DOMAIN` (text) — e.g. `yourteam.cloudflareaccess.com`
   - `ACCESS_AUD` (text) — the Access app's AUD tag
   - `SUPABASE_SECRET_KEY` (secret) — Supabase → Project Settings → API Keys → Secret keys

Open https://admin.focus-planner.app, enter your email, type the code you're sent — done.

## Security

- Cloudflare Access lets only the listed email through.
- The Worker re-checks Access's signed token itself (signature, audience, expiry, email), so a request
  that somehow skips Access still gets 403. `workers.dev` and preview URLs are off.
- The Supabase secret key lives only in the Worker's secrets.
- `admin_stats()` can only be run with the secret key — not by users or the app's public key.
