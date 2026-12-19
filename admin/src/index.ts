// Focus Planner admin dashboard — admin.focus-planner.app
//
// A separate Cloudflare Worker, so none of this code ships inside the public app.
//
// Security, in layers:
//   1. Cloudflare Access sits in front of the domain: only allowed emails get a one-time code.
//   2. This Worker checks Access's signed token itself on every request (signature, audience,
//      issuer, expiry, email on ADMIN_EMAILS). So even a request that skipped Access — e.g. a
//      misconfigured route — gets 403. workers.dev is turned off in wrangler.toml for the same reason.
//   3. The Supabase secret key lives only in this Worker's secrets, never in the browser.
//   4. The database function it calls returns counts only — no emails or user content.

import { PAGE_HTML, PAGE_JS } from "./page";

export interface Env {
  SUPABASE_URL: string; // https://<ref>.supabase.co
  SUPABASE_SECRET_KEY: string; // secret: sb_secret_… (or legacy service_role key)
  ACCESS_TEAM_DOMAIN: string; // <team>.cloudflareaccess.com
  ACCESS_AUD: string; // the Access application's "Application Audience (AUD) Tag"
  ADMIN_EMAILS: string; // comma-separated, e.g. "val@coddess.online"
}

const SECURITY_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; connect-src 'self'; img-src 'self' data:; " +
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; " +
    "base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "X-Robots-Tag": "noindex, nofollow",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
};

function respond(body: BodyInit | null, status: number, type: string, extra: Record<string, string> = {}) {
  return new Response(body, { status, headers: { ...SECURITY_HEADERS, "Content-Type": type, ...extra } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== "GET") return respond("Method not allowed", 405, "text/plain", { Allow: "GET" });

    const who = await verifyAccess(request, env).catch(() => null);
    if (!who) return respond("Forbidden", 403, "text/plain");

    switch (url.pathname) {
      case "/":
        return respond(PAGE_HTML, 200, "text/html; charset=utf-8");
      case "/app.js":
        return respond(PAGE_JS, 200, "text/javascript; charset=utf-8");
      case "/api/stats":
        return stats(env);
      default:
        return respond("Not found", 404, "text/plain");
    }
  },
};

async function stats(env: Env): Promise<Response> {
  const missing = (["SUPABASE_URL", "SUPABASE_SECRET_KEY"] as const).filter((k) => !env[k]);
  if (missing.length) {
    console.error("admin_stats failed: missing", missing.join(", "));
    return respond(JSON.stringify({ error: `Missing in Worker settings: ${missing.join(", ")}` }), 500, "application/json");
  }
  const key = env.SUPABASE_SECRET_KEY;
  // New sb_secret_ keys go in `apikey` only; legacy service_role JWTs also go in Authorization.
  const headers: Record<string, string> = { apikey: key, "Content-Type": "application/json" };
  if (!key.startsWith("sb_secret_")) headers.Authorization = `Bearer ${key}`;

  let res: Response;
  try {
    res = await fetch(`${env.SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/rpc/admin_stats`, {
      method: "POST",
      headers,
      body: "{}",
    });
  } catch (e) {
    console.error("admin_stats failed: can't reach SUPABASE_URL", String(e));
    return respond(JSON.stringify({ error: "Can't reach SUPABASE_URL — check it in Worker settings" }), 502, "application/json");
  }
  if (!res.ok) {
    console.error("admin_stats failed", res.status, await res.text());
    const hint = res.status === 401 || res.status === 403 ? "Supabase rejected the key — check SUPABASE_SECRET_KEY"
      : res.status === 404 ? "admin_stats() not found — run the database migration"
      : `Supabase error ${res.status}`;
    return respond(JSON.stringify({ error: hint }), 502, "application/json");
  }
  return respond(await res.text(), 200, "application/json");
}

// ---------- Cloudflare Access token check ----------

type Jwk = JsonWebKey & { kid: string };
let certCache: { keys: Jwk[]; at: number } | null = null;

async function accessKeys(team: string, force = false): Promise<Jwk[]> {
  if (!force && certCache && Date.now() - certCache.at < 3600_000) return certCache.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error("certs");
  const { keys } = (await res.json()) as { keys: Jwk[] };
  certCache = { keys, at: Date.now() };
  return keys;
}

function b64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

function cookie(request: Request, name: string): string | null {
  const raw = request.headers.get("Cookie") ?? "";
  for (const part of raw.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

async function verifyAccess(request: Request, env: Env): Promise<string | null> {
  const { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: aud, ADMIN_EMAILS } = env;
  if (!team || !aud || !ADMIN_EMAILS) return null; // fail closed if not configured

  const token = request.headers.get("Cf-Access-Jwt-Assertion") ?? cookie(request, "CF_Authorization");
  if (!token) return null;
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return null;

  const header = JSON.parse(new TextDecoder().decode(b64url(h))) as { alg: string; kid: string };
  if (header.alg !== "RS256") return null;

  let jwk = (await accessKeys(team)).find((k) => k.kid === header.kid);
  if (!jwk) jwk = (await accessKeys(team, true)).find((k) => k.kid === header.kid); // key rotated
  if (!jwk) return null;

  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, [
    "verify",
  ]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(s), new TextEncoder().encode(`${h}.${p}`));
  if (!ok) return null;

  const claims = JSON.parse(new TextDecoder().decode(b64url(p))) as {
    aud: string | string[];
    iss: string;
    exp: number;
    nbf?: number;
    email?: string;
  };
  const now = Math.floor(Date.now() / 1000);
  const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!auds.includes(aud)) return null;
  if (claims.iss !== `https://${team}`) return null;
  if (claims.exp <= now || (claims.nbf ?? 0) > now + 60) return null;

  const allowed = ADMIN_EMAILS.split(",").map((e) => e.trim().toLowerCase());
  const email = claims.email?.toLowerCase();
  if (!email || !allowed.includes(email)) return null;
  return email;
}
