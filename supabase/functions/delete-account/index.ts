// delete-account — permanently delete the signed-in user's account (Settings → Delete account).
//
//   POST /functions/v1/delete-account   Authorization: Bearer <the user's session>   { "confirm": "delete" }
//   → { ok: true }
//
// Deletes the user's files in every storage bucket (all stored under "<user id>/…"), then the auth
// user — every table references auth.users with on delete cascade / set null, so the rest goes
// with it. Google access is revoked by the app first (Settings → disconnect each account), so
// Google tokens are never left behind. Only the caller can delete themselves: the user id comes
// from their verified session, never from the request body.
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";

const BUCKETS = ["clipboard-voice", "clipboard-images", "checkin-voice", "gift-files", "vision-board"];
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json", "cache-control": "no-store" } });

const env = (k: string) => {
  const v = Deno.env.get(k);
  if (!v) throw new Error(`Missing secret ${k}`);
  return v;
};
function serviceKey() {
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacy) return legacy;
  const keys = JSON.parse(env("SUPABASE_SECRET_KEYS")) as Record<string, string>;
  return keys.default ?? Object.values(keys)[0]!;
}
const admin = (): SupabaseClient =>
  createClient(env("SUPABASE_URL"), serviceKey(), { auth: { persistSession: false, autoRefreshToken: false } });

/** Every file path under a folder (storage lists one level at a time). */
async function allFiles(db: SupabaseClient, bucket: string, folder: string): Promise<string[]> {
  const out: string[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from(bucket).list(folder, { limit: 1000, offset });
    if (error) throw error;
    for (const f of data ?? []) {
      const path = `${folder}/${f.name}`;
      // Folders have no id.
      if (f.id) out.push(path);
      else out.push(...(await allFiles(db, bucket, path)));
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method" });
  try {
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    if (!token) return json(401, { error: "unauthorized" });
    const db = admin();
    const { data: who, error: authError } = await db.auth.getUser(token);
    if (authError || !who.user) return json(401, { error: "unauthorized" });
    const body = (await req.json().catch(() => ({}))) as { confirm?: unknown };
    if (body.confirm !== "delete") return json(400, { error: "confirm" });
    const userId = who.user.id;

    for (const bucket of BUCKETS) {
      const files = await allFiles(db, bucket, userId);
      for (let i = 0; i < files.length; i += 500) {
        const { error } = await db.storage.from(bucket).remove(files.slice(i, i + 500));
        if (error) throw error;
      }
    }
    const { error } = await db.auth.admin.deleteUser(userId);
    if (error) throw error;
    return json(200, { ok: true });
  } catch (e) {
    console.error("delete-account", e);
    return json(500, { error: "failed" });
  }
});
