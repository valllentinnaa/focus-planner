// Cloudflare Worker in front of the web app (static assets in ./dist).
// One route of its own: Google's sign-in comes back to focus-planner.app/oauth/google/callback
// (a domain we own and can verify with Google), and is passed straight on to the
// google-calendar edge function. Everything else is the app's static files.

type Env = { ASSETS: { fetch: (req: Request) => Promise<Response> }; SUPABASE_FUNCTIONS: string };

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/oauth/google/callback" && req.method === "GET") {
      // Only the query (Google's code + state) is forwarded; the function checks the signed state.
      const res = await fetch(`${env.SUPABASE_FUNCTIONS}/google-calendar/callback${url.search}`, { redirect: "manual" });
      const headers = new Headers({ "cache-control": "no-store", "referrer-policy": "no-referrer" });
      const location = res.headers.get("location");
      if (location) headers.set("location", location);
      const type = res.headers.get("content-type");
      if (type) headers.set("content-type", type);
      return new Response(res.body, { status: res.status, headers });
    }
    const res = await env.ASSETS.fetch(req);
    // A code file from an older deploy: answer "not found", not the app page (which the browser
    // would try to run as code). The page then reloads itself onto the new version.
    if (url.pathname.startsWith("/_expo/") && (res.headers.get("content-type") ?? "").includes("text/html")) {
      return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
    }
    return res;
  },
};
