// The dashboard page. Plain HTML + a small script, no build step, no third-party JS.
// Colours follow the app's Paper & Ink palette (src/theme/palettes.ts).

export const PAGE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Focus Planner · Admin</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Serif&family=Work+Sans:wght@400;500;600&display=swap">
<style>
  :root {
    color-scheme: light;
    --paper: #ede9e0; --card: #faf7f0; --ink: #2b2926; --muted: #8b857a;
    --rule: #ddd8cc; --bar: #7d2a3a; --bar-soft: #c9a9ae;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      color-scheme: dark;
      --paper: #0f0d0b; --card: #1a1713; --ink: #eee8dc; --muted: #9d9587;
      --rule: #35312b; --bar: #d98a98; --bar-soft: #6b4a50;
    }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--paper); color: var(--ink);
         font: 15px/1.45 "Work Sans", system-ui, sans-serif; }
  main { max-width: 1040px; margin: 0 auto; padding: 32px 20px 64px; }
  h1, h2 { font-family: "Instrument Serif", Georgia, serif; font-weight: 400; margin: 0; }
  h1 { font-size: 40px; }
  h2 { font-size: 24px; margin-bottom: 12px; }
  .sub { color: var(--muted); margin: 4px 0 28px; font-size: 13px; }
  section { margin-top: 36px; }
  .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; }
  .tile { background: var(--card); border-radius: 14px; padding: 16px 18px; }
  .tile .label { color: var(--muted); font-size: 13px; }
  .tile .value { font-family: "Instrument Serif", Georgia, serif; font-size: 40px; line-height: 1.1; margin-top: 4px; }
  .tile .note { color: var(--muted); font-size: 12px; margin-top: 2px; }
  .card { background: var(--card); border-radius: 14px; padding: 18px; position: relative; }
  svg { display: block; width: 100%; height: auto; overflow: visible; }
  .axis { fill: var(--muted); font-size: 11px; }
  .grid { stroke: var(--rule); stroke-width: 1; }
  .bar { fill: var(--bar); }
  .bar:hover, .bar.on { fill: var(--ink); }
  .hit { fill: transparent; cursor: default; }
  .tip { position: absolute; pointer-events: none; background: var(--ink); color: var(--paper);
         padding: 6px 10px; border-radius: 8px; font-size: 12px; white-space: nowrap; display: none;
         transform: translate(-50%, -100%); }
  details { margin-top: 10px; color: var(--muted); font-size: 13px; }
  table { border-collapse: collapse; margin-top: 8px; font-size: 13px; color: var(--ink); }
  td, th { padding: 3px 14px 3px 0; text-align: left; font-weight: 400; }
  th { color: var(--muted); }
  .rows { display: grid; gap: 10px; }
  .row { display: grid; grid-template-columns: 170px 1fr 54px; align-items: center; gap: 12px; }
  .row .name { font-size: 14px; }
  .row .track { height: 10px; background: var(--paper); border-radius: 5px; overflow: hidden; }
  .row .fill { height: 100%; background: var(--bar); border-radius: 0 5px 5px 0; }
  .row .fill.soft { background: var(--bar-soft); }
  .row .n { text-align: right; font-variant-numeric: tabular-nums; }
  .pair { display: grid; gap: 4px; }
  .legend { display: flex; gap: 18px; color: var(--muted); font-size: 12px; margin-bottom: 12px; }
  .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }
  .err { background: var(--card); border-radius: 14px; padding: 18px; }
  @media (max-width: 560px) { .row { grid-template-columns: 110px 1fr 40px; } }
</style>
</head>
<body>
<main>
  <h1>Focus Planner</h1>
  <p class="sub" id="updated">Loading…</p>
  <div id="root"></div>
</main>
<script src="/app.js"></script>
</body>
</html>`;

export const PAGE_JS = String.raw`(() => {
  const root = document.getElementById("root");
  const updated = document.getElementById("updated");
  const SVG = "http://www.w3.org/2000/svg";

  function el(tag, attrs, text) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = String(text);
    return n;
  }
  function s(tag, attrs, text) {
    const n = document.createElementNS(SVG, tag);
    for (const k in attrs || {}) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = String(text);
    return n;
  }
  const fmt = (n) => Number(n).toLocaleString("en-GB");
  const day = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

  function tile(label, value, note) {
    const t = el("div", { class: "tile" });
    t.append(el("div", { class: "label" }, label), el("div", { class: "value" }, value));
    if (note) t.append(el("div", { class: "note" }, note));
    return t;
  }

  function section(title, body) {
    const sec = el("section");
    sec.append(el("h2", null, title), body);
    return sec;
  }

  // Single-series bar chart with hover tooltip and a table view.
  function bars(points, labelOf, tipOf, everyNth) {
    const card = el("div", { class: "card" });
    const W = 960, H = 220, L = 32, B = 26, T = 8;
    const max = Math.max(1, ...points.map((p) => p.count));
    const step = Math.max(1, Math.ceil(max / 4));
    const top = step * 4;
    const svg = s("svg", { viewBox: "0 0 " + W + " " + H, role: "img" });
    const y = (v) => T + (H - T - B) * (1 - v / top);
    for (let v = 0; v <= top; v += step) {
      svg.append(s("line", { class: "grid", x1: L, x2: W, y1: y(v), y2: y(v) }));
      svg.append(s("text", { class: "axis", x: L - 8, y: y(v) + 4, "text-anchor": "end" }, v));
    }
    const slot = (W - L) / points.length;
    const bw = Math.max(4, Math.min(28, slot - 4));
    const tip = el("div", { class: "tip" });
    points.forEach((p, i) => {
      const x = L + slot * i + (slot - bw) / 2;
      const h = Math.max(0, y(0) - y(p.count));
      const r = Math.min(4, bw / 2, h);
      // Rounded top, square base on the axis.
      const d = h === 0 ? "" :
        "M" + x + "," + y(0) + "V" + (y(0) - h + r) + "Q" + x + "," + (y(0) - h) + " " + (x + r) + "," + (y(0) - h) +
        "H" + (x + bw - r) + "Q" + (x + bw) + "," + (y(0) - h) + " " + (x + bw) + "," + (y(0) - h + r) + "V" + y(0) + "Z";
      const bar = s("path", { class: "bar", d });
      const hit = s("rect", { class: "hit", x: L + slot * i, y: T, width: slot, height: H - T - B });
      hit.addEventListener("mouseenter", () => {
        bar.classList.add("on");
        tip.textContent = tipOf(p);
        const box = svg.getBoundingClientRect(), k = box.width / W;
        tip.style.left = (18 + (x + bw / 2) * k) + "px";
        tip.style.top = (18 + Math.min(y(p.count), y(0) - 4) * k - 6) + "px";
        tip.style.display = "block";
      });
      hit.addEventListener("mouseleave", () => { bar.classList.remove("on"); tip.style.display = "none"; });
      svg.append(bar, hit);
      if (i % everyNth === 0 || i === points.length - 1)
        svg.append(s("text", { class: "axis", x: x + bw / 2, y: H - 6, "text-anchor": "middle" }, labelOf(p)));
    });
    const details = el("details");
    details.append(el("summary", null, "Show as table"));
    const table = el("table");
    points.forEach((p) => { const tr = el("tr"); tr.append(el("th", null, tipOf(p).split(":")[0]), el("td", null, fmt(p.count))); table.append(tr); });
    details.append(table);
    card.append(svg, tip, details);
    return card;
  }

  function featureRows(f, users) {
    const card = el("div", { class: "card" });
    const legend = el("div", { class: "legend" });
    const a = el("span"); a.append(el("i", { style: "background:var(--bar-soft)" }), "Turned on");
    const b = el("span"); b.append(el("i", { style: "background:var(--bar)" }), "Actually used");
    legend.append(a, b);
    const rows = el("div", { class: "rows" });
    const items = [
      ["Food", f.food_on, null],
      ["Presents", f.presents_on, f.presents_used],
      ["Wishlist", null, f.wishlist_used],
      ["Family", f.family_on, f.family_used],
      ["Clipboard", f.clipboard_on, f.clipboard_used],
      ["Voice notes", null, f.voice_notes_used],
      ["Google Calendar", null, f.google_calendar],
    ];
    const max = Math.max(1, users);
    for (const [name, on, used] of items) {
      const row = el("div", { class: "row" });
      const pair = el("div", { class: "pair" });
      const add = (v, soft) => {
        if (v == null) return;
        const track = el("div", { class: "track" });
        track.append(el("div", { class: "fill" + (soft ? " soft" : ""), style: "width:" + Math.round((100 * v) / max) + "%" }));
        pair.append(track);
      };
      add(on, true); add(used, false);
      const n = [on, used].filter((v) => v != null).map(fmt).join(" / ");
      row.append(el("div", { class: "name" }, name), pair, el("div", { class: "n" }, n));
      rows.append(row);
    }
    card.append(legend, rows);
    return card;
  }

  function render(d) {
    const u = d.users, a = d.active, p = d.plans, total = Number(u.total);
    root.replaceChildren();
    const t1 = el("div", { class: "tiles" });
    t1.append(
      tile("Users", fmt(total)),
      tile("New today", fmt(u.today)),
      tile("New this week", fmt(u.last_7d), "last 7 days"),
      tile("New this month", fmt(u.last_30d), "last 30 days"),
      tile("Free spots taken", Math.min(total, 100), total >= 100 ? "all 100 gone" : "of 100 · " + (100 - total) + " left"),
      tile("Pro", fmt(p.pro), fmt(p.comped) + " free (comped)"),
    );
    root.append(t1);

    const t2 = el("div", { class: "tiles" });
    t2.append(
      tile("Active today", fmt(a.last_1d)),
      tile("Active this week", fmt(a.last_7d), total ? Math.round((100 * a.last_7d) / total) + "% of users" : ""),
      tile("Active this month", fmt(a.last_30d), total ? Math.round((100 * a.last_30d) / total) + "% of users" : ""),
      tile("Finished setup", fmt(u.onboarded), total ? Math.round((100 * u.onboarded) / total) + "% of users" : ""),
      tile("Calmer planner", fmt(u.calm_mode), "chose it in setup"),
    );
    root.append(section("Activity", t2));

    root.append(section("Sign-ups per day", bars(d.signups_daily, (x) => day(x.day),
      (x) => day(x.day) + ": " + fmt(x.count) + " sign-up" + (x.count === 1 ? "" : "s"), 5)));
    root.append(section("Sign-ups per week", bars(d.signups_weekly, (x) => day(x.week),
      (x) => "Week of " + day(x.week) + ": " + fmt(x.count) + " sign-up" + (x.count === 1 ? "" : "s"), 1)));
    root.append(section("Features", featureRows(d.features, total)));

    updated.textContent = "Updated " + new Date(d.generated_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
  }

  async function load() {
    try {
      const res = await fetch("/api/stats", { cache: "no-store" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Error " + res.status);
      render(body);
    } catch (e) {
      root.replaceChildren(el("div", { class: "err" }, "Couldn't load the numbers: " + e.message));
      updated.textContent = "";
    }
  }
  load();
  setInterval(load, 5 * 60 * 1000);
})();`;
