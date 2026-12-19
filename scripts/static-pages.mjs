// Runs after `expo export -p web`: writes the public pages as plain HTML — dist/about.html,
// dist/privacy.html, dist/terms.html — from src/lib/legal-content.json. They're readable without
// JavaScript or signing in (Google's OAuth review and crawlers need that). Cloudflare serves
// /about, /privacy and /terms from these files.
import { readFileSync, writeFileSync } from "node:fs";

const c = JSON.parse(readFileSync("src/lib/legal-content.json", "utf8"));
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const linkify = (s) =>
  esc(s).replace(/([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi, '<a href="mailto:$1">$1</a>').replace(/\bcpdp\.bg\b/g, '<a href="https://cpdp.bg">cpdp.bg</a>');

const css = `
:root{color-scheme:light dark;--paper:#ede9e0;--ink:#2a2620;--muted:#7a7366;--gold:#a39882;--rule:#d8d2c4}
@media (prefers-color-scheme:dark){:root{--paper:#0f0d0b;--ink:#eee8dc;--muted:#a39d90;--gold:#c8b995;--rule:#35312b}}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 "Work Sans","Helvetica Neue",Arial,sans-serif}
main{max-width:680px;margin:0 auto;padding:40px 24px 80px}
nav{display:flex;justify-content:space-between;gap:16px;font-size:12px;letter-spacing:.18em;text-transform:uppercase}
nav a{color:var(--muted);text-decoration:none}nav a:hover{color:var(--ink)}
h1{font:italic 400 44px/1.1 "Instrument Serif",Georgia,serif;color:var(--gold);margin:32px 0 6px}
.updated{font-size:12px;letter-spacing:.15em;text-transform:uppercase;color:var(--muted);margin:0 0 24px}
h2{font-size:13px;letter-spacing:.17em;text-transform:uppercase;color:var(--muted);margin:32px 0 8px}
p{margin:0 0 12px}a{color:inherit}.cta{display:inline-block;margin-top:20px;padding:12px 22px;border-radius:6px;background:var(--gold);color:var(--paper);text-decoration:none;letter-spacing:.12em;text-transform:uppercase;font-size:13px}
footer{margin-top:48px;padding-top:16px;border-top:1px solid var(--rule);font-size:13px;color:var(--muted)}footer a{margin-right:16px}`;

function page(doc, file, path, extra = "") {
  const title = file === "about" ? "Focus Planner — a calm planner for your week, day and 12-week goals" : `${doc.title} — Focus Planner`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(doc.intro)}">
<link rel="canonical" href="https://focus-planner.app${path}"><link rel="icon" href="/icons/icon-192.png"><style>${css}</style></head>
<body><main>
<nav><a href="/">‹ Open Focus Planner</a><span><a href="/about">About</a> &nbsp; <a href="/privacy">Privacy</a> &nbsp; <a href="/terms">Terms</a></span></nav>
<h1>${esc(doc.title)}</h1>${doc.updated ? `<p class="updated">Last updated ${esc(doc.updated)}</p>` : ""}
<p>${linkify(doc.intro)}</p>${extra}
${doc.sections.map((s) => `<h2>${esc(s.heading)}</h2>\n${s.paragraphs.map((p) => `<p>${linkify(p)}</p>`).join("\n")}`).join("\n")}
<footer><a href="/about">About</a><a href="/privacy">Privacy policy</a><a href="/terms">Terms of service</a><a href="mailto:${c.CONTACT_EMAIL}">${c.CONTACT_EMAIL}</a></footer>
</main></body></html>
`;
  writeFileSync(`dist/${file}.html`, html);
}

page(c.ABOUT, "about", "/about", `<p><a class="cta" href="/">Open Focus Planner →</a></p>`);
page(c.PRIVACY, "privacy", "/privacy");
page(c.TERMS, "terms", "/terms");
console.log("static-pages: about, privacy, terms");
