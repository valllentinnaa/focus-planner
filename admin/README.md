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

3. **Fill in `admin/wrangler.toml`** `[vars]`: `SUPABASE_URL`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`.
   These aren't secret.

4. **Deploy** (the Supabase secret key is from Supabase → Project Settings → API Keys → Secret keys):

   ```bash
   cd ~/focus-planner/admin && npm install
   cd ~/focus-planner/admin && npx wrangler secret put SUPABASE_SECRET_KEY
   cd ~/focus-planner/admin && npx wrangler deploy
   ```

   `wrangler deploy` also attaches the `admin.focus-planner.app` custom domain.

Open https://admin.focus-planner.app, enter your email, type the code you're sent — done.

## Security

- Cloudflare Access lets only the listed email through.
- The Worker re-checks Access's signed token itself (signature, audience, expiry, email), so a request
  that somehow skips Access still gets 403. `workers.dev` and preview URLs are off.
- The Supabase secret key lives only in the Worker's secrets.
- `admin_stats()` can only be run with the secret key — not by users or the app's public key.
