// Runs after `expo export -p web` (output: single), which doesn't use +html.tsx:
//  1. injects PWA + iOS install tags into dist/index.html;
//  2. inlines the oyster opening loader, so it shows the moment the page arrives — before any
//     JavaScript loads. The app fades it out once it's ready (src/lib/opening-loader.web.ts).
import { readFileSync, writeFileSync } from "node:fs";

const file = "dist/index.html";
const base = process.env.EXPO_BASE_URL || ""; // "" at a root host (Cloudflare)
const tags = [
  `<link rel="manifest" href="${base}/manifest.webmanifest"/>`,
  `<meta name="theme-color" content="#ede9e0"/>`,
  `<meta name="mobile-web-app-capable" content="yes"/>`,
  `<meta name="apple-mobile-web-app-capable" content="yes"/>`,
  `<meta name="apple-mobile-web-app-status-bar-style" content="default"/>`,
  `<meta name="apple-mobile-web-app-title" content="Focus Planner"/>`,
  `<link rel="apple-touch-icon" href="${base}/icons/apple-touch-icon.png"/>`,
].join("");

let html = readFileSync(file, "utf8");
if (html.includes('rel="manifest"')) {
  console.log("pwa-head: already present");
  process.exit(0);
}

// The exported page ignores +html.tsx, so set the viewport here. No maximum-scale: people must be
// able to pinch-zoom (WCAG 1.4.4); viewport-fit=cover keeps the notch / home-bar padding.
html = html.replace(
  /<meta name="viewport"[^>]*>/,
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />',
);

// ---------- opening loader ----------
const css = readFileSync("src/components/oyster-loader/oyster-loader.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
const { ambient, burst } = JSON.parse(readFileSync("src/components/oyster-loader/sparks.json", "utf8"));
// The loader's text uses the app's own fonts, loaded here straight away (same family names the app
// registers), and waits for them instead of flashing a fallback font first.
const FONTS = [
  ["InstrumentSerif_400Regular", "InstrumentSerif_400Regular"],
  ["InstrumentSerif_400Regular_Italic", "InstrumentSerif_400Regular_Italic"],
  ["WorkSans_400Regular", "WorkSans_400Regular"],
];
const fontFaces = FONTS.map(([family, file]) => `@font-face{font-family:${family};src:url(${base}/loader/fonts/${file}.woff2) format("woff2");font-display:block}`).join("");
const bootCss = [
  fontFaces,
  // the app's own font names (loaded by the app); Georgia until then
  `#fp-boot{--font-display:InstrumentSerif_400Regular,"Instrument Serif",Georgia,serif;--font-sans:WorkSans_400Regular,"Work Sans","Helvetica Neue",Arial,sans-serif;z-index:2147483000;transition:opacity .45s ease}`,
  `#fp-boot .oyster-loader__label em{font-family:InstrumentSerif_400Regular_Italic,"Instrument Serif",Georgia,serif}`,
  `#fp-boot.is-leaving{opacity:0;pointer-events:none}`,
  `html[data-fp-boot="dark"],html[data-fp-boot="dark"] body{background:#0f0d0b}`,
  `html[data-fp-boot="dark"] #fp-boot{--paper:#0f0d0b;--ink:#eee8dc;--gold:#c8b995;--rule:#35312b}`,
].join("");
const img = (name, cls) => `<img src="${base}/loader/${name}.webp" class="oyster-loader__${cls}" alt="" draggable="false"/>`;
const sparks = ambient
  .map(([x, y, s, d, u]) => `<span class="oyster-loader__spark" style="--sx:${x}%;--sy:${y}%;--ss:${s};--sdl:${d}s;--sd:${u}s"></span>`)
  .join("");
const glints = burst
  .map(([dx, dy, s, d, u]) => `<span class="oyster-loader__bspark" style="--dx:${dx};--dy:${dy};--ss:${s};--bdl:${d}s;--bd:${u}s"></span>`)
  .join("");
// Dark theme before the app's CSS arrives; and never leave the loader up if the app fails to start.
// Text size (Settings → Accessibility) too, so the first frame is already the right size.
const bootJs = `(function(){try{var p=localStorage.getItem("fp.theme");if(p==="dark"||(p==="system"&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.setAttribute("data-fp-boot","dark");var t={medium:"115%",large:"130%",xl:"150%",max:"200%"}[localStorage.getItem("fp.textSize")];if(t)document.documentElement.style.fontSize=t;if(localStorage.getItem("fp.colorBlind")==="1")document.documentElement.setAttribute("data-cvd","1")}catch(e){}setTimeout(function(){var b=document.getElementById("fp-boot");if(b)b.remove()},15000);var stale=function(m){return /Unexpected token '<'|Requiring unknown module|Loading chunk|Failed to fetch dynamically imported module|error loading dynamically imported module/.test(m||"")};var reload=function(){try{var k="fp.staleReload",t=+sessionStorage.getItem(k)||0;if(Date.now()-t<30000)return;sessionStorage.setItem(k,String(Date.now()))}catch(e){}location.reload()};addEventListener("error",function(e){if(stale(e&&e.message)||(e&&e.target&&e.target.tagName==="SCRIPT"))reload()},true);addEventListener("unhandledrejection",function(e){var r=e&&e.reason;if(stale(r&&(r.message||String(r))))reload()})})()`;
// After a new deploy, a page loaded from an older index.html asks for code files that no longer
// exist and the app stays blank. The boot script spots that and reloads once (at most every 30 s).
const loader =
  `<div id="fp-boot" role="status" aria-label="Loading" class="oyster-loader oyster-loader--full" style="--ol-size:196px">` +
  `<div class="oyster-loader__stage"><span class="oyster-loader__lines"></span>${img("oyster-mark", "mark")}${img("oyster-mark", "rings")}` +
  `<span class="oyster-loader__ripple" style="--rd:2.6s"></span><span class="oyster-loader__ripple" style="--rd:5.2s"></span>${img("oyster-closed", "lid")}` +
  `<span class="oyster-loader__glow"><span class="oyster-loader__bloom"></span><span class="oyster-loader__spread"></span><span class="oyster-loader__halo"></span><span class="oyster-loader__sparks">${sparks}</span></span>` +
  `<span class="oyster-loader__burst">${glints}</span></div>` +
  `<p class="oyster-loader__label">Focus <em>planner</em></p><span class="oyster-loader__rule"></span><p class="oyster-loader__hint">gathering focus</p></div>` +
  `<script>${bootJs}</script>`;
const preload = FONTS.map(([, file]) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${base}/loader/fonts/${file}.woff2"/>`).join("") + `<link rel="preload" as="image" href="${base}/loader/oyster-closed.webp"/><link rel="preload" as="image" href="${base}/loader/oyster-mark.webp"/>`;

html = html.replace("</head>", `${tags}${preload}<style id="fp-boot-css">${css}${bootCss}</style></head>`);
if (!/<body[^>]*>/.test(html)) throw new Error("pwa-head: no <body> in index.html");
html = html.replace(/<body[^>]*>/, (m) => m + loader);
writeFileSync(file, html);
console.log("pwa-head: injected PWA tags and the opening loader into", file);
