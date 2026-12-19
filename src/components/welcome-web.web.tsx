// Web welcome screen — ported from the Lovable design (src/routes/welcome.tsx + styles.css there):
// photographed paper, a still band of daylight, a staggered blur reveal, then everything holds still
// (no drifting light, floating title, shimmer or cursor parallax). No app icon — the oyster belongs to
// the loading screen. The reveal is skipped under prefers-reduced-motion.
import { useEffect, useState } from "react";
import { fonts } from "@/theme/tokens";
import { getThemePref, resolveTheme, setThemePref } from "@/theme/theme";
import { openingLoaderGone } from "@/lib/opening-loader";
import type { WebWelcomeProps } from "./welcome-web";

export type { WebWelcomeProps };

const EXIT_MS = 350;


const CSS = `
.fpw { position: fixed; inset: 0; min-height: 100svh; display: grid; place-items: center; overflow: hidden; padding: 88px 28px;
  background: var(--fp-paper); color: var(--fp-ink); }
.fpw * { box-sizing: border-box; }

/* Still daylight (as the Lovable design): a pale band of light and a soft shade, both at 115°. */
.fpw-light { position: absolute; inset: -30%; overflow: hidden; pointer-events: none; }
.fpw-light::before, .fpw-light::after { content: ""; position: absolute; inset: 0; }
.fpw-light::before { background: linear-gradient(115deg, transparent 22%, var(--fpw-light) 39%, transparent 58%); }
.fpw-light::after { background: linear-gradient(115deg, transparent 48%, var(--fpw-shade) 60%, transparent 72%); }
.fpw { --fpw-light: oklch(1 0.015 88 / 0.65); --fpw-shade: oklch(0.4 0.025 85 / 0.09);
  --fpw-button: oklch(0.69 0.035 86); --fpw-button-fg: oklch(0.98 0.012 86); }
:root[data-theme="dark"] .fpw { --fpw-light: oklch(0.8 0.045 88 / 0.09); --fpw-shade: oklch(0 0 0 / 0.25);
  --fpw-button: oklch(0.78 0.052 88); --fpw-button-fg: oklch(0.24 0.02 86); }
@media (prefers-color-scheme: dark) { :root[data-theme="system"] .fpw { --fpw-light: oklch(0.8 0.045 88 / 0.09); --fpw-shade: oklch(0 0 0 / 0.25);
  --fpw-button: oklch(0.78 0.052 88); --fpw-button-fg: oklch(0.24 0.02 86); } }

/* Paper (light mode only): the photographed paper texture, multiplied at 30%. */
.fpw-paper { position: absolute; inset: 0; pointer-events: none; background-image: url("/welcome-paper.webp");
  background-size: cover; background-position: center; opacity: 0.3; mix-blend-mode: multiply; }
:root[data-theme="dark"] .fpw-paper { display: none; }
@media (prefers-color-scheme: dark) { :root[data-theme="system"] .fpw-paper { display: none; } }

/* 6 · content parallax */
.fpw-content { position: relative; width: 100%; max-width: 480px; padding: 0 24px; }
/* 9 · exit */
.fpw-exit { transition: opacity ${EXIT_MS}ms ease, transform ${EXIT_MS}ms ease; }
.fpw-exit[data-exiting="1"] { opacity: 0; transform: translateY(-8px); }

/* 1 · staggered reveal */
.fpw-r { animation: fpw-reveal 1.2s cubic-bezier(0.22, 1, 0.36, 1) both; animation-delay: var(--d, 0ms); animation-play-state: paused; }
/* held (soft and hidden) until the oyster loader has gone, so you actually see it */
.fpw[data-ready="1"] .fpw-r { animation-play-state: running; }
@keyframes fpw-reveal { from { opacity: 0; transform: translateY(14px); filter: blur(7px); } to { opacity: 1; transform: translateY(0); filter: blur(0); } }

.fpw-brand { font-family: ${fonts.display}; font-size: 30px; line-height: 1.2; color: var(--fp-ink); margin: 0 0 32px; }
.fpw-brand em { font-family: ${fonts.displayItalic}; font-style: normal; color: var(--fp-gold); }

.fpw-h { margin: 0; font-family: ${fonts.displayItalic}; font-weight: 400; font-size: 76px; line-height: 0.98; letter-spacing: 0; color: var(--fp-gold); }
.fpw-line { display: block; }

/* "life." underline draws itself once, then stays */
.fpw-life { position: relative; display: inline-block; }
.fpw-ul { position: absolute; left: 0; right: 4%; bottom: -9px; height: 1px; background: var(--fp-gold); opacity: 0.7; }

.fpw-copy { margin: 28px 0 0; font-family: ${fonts.sans}; font-size: 16px; line-height: 1.65; color: var(--fp-mutedForeground); }

.fpw-actions { margin-top: 32px; display: flex; flex-direction: column; align-items: stretch; gap: 12px; }
/* primary button: still; hover darkens a touch, arrow nudges */
.fpw-primary { position: relative; overflow: hidden; display: flex; align-items: center; justify-content: center; height: 56px; padding: 0 24px;
  border: 0; border-radius: 6px; background: var(--fpw-button); color: var(--fpw-button-fg); cursor: pointer;
  font-family: ${fonts.sansMedium}; font-size: 11px; letter-spacing: 0.18em; text-transform: uppercase;
  transition: transform 250ms ease, opacity 250ms ease; }
.fpw-primary:hover { transform: translateY(-2px); opacity: 0.9; }
.fpw-primary:active { transform: translateY(0); }
.fpw-primary:focus-visible, .fpw-ghost:focus-visible, .fpw-theme:focus-visible { outline: 2px solid var(--fp-gold); outline-offset: 3px; }
.fpw-arrow { position: absolute; right: 22px; top: 50%; margin-top: -8px; transition: transform 200ms ease; }
.fpw-primary:hover .fpw-arrow { transform: translateX(4px); }
.fpw-ghost { align-self: stretch; height: 40px; background: none; border: 0; border-radius: 6px; padding: 0 12px; cursor: pointer;
  color: var(--fp-mutedForeground); font-family: ${fonts.sansMedium}; font-size: 12px; }
.fpw-ghost:hover { background: var(--fp-muted); color: var(--fp-ink); }

/* 5 · theme toggle */
.fpw-theme { position: absolute; top: 24px; right: 28px; width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center;
  background: transparent; border: 1px solid var(--fp-rule); color: var(--fp-gold); cursor: pointer; z-index: 2;
  transition: background 0.2s ease; }
.fpw-theme:hover { background: var(--fp-muted); }
/* three short still marks at the bottom */
.fpw-bottom { position: absolute; bottom: 32px; left: 50%; transform: translateX(-50%); display: flex; gap: 7px; align-items: center; }
.fpw-bottom span { height: 1px; width: 20px; background: var(--fp-rule); }
/* Privacy / Terms (Google's review and the app stores need them reachable from the home page) */
.fpw-legal { position: absolute; bottom: 12px; right: 20px; display: flex; gap: 14px; font-family: ${fonts.sans}; font-size: 11px; }
.fpw-legal a { color: var(--fp-mutedForeground); text-decoration: none; }
.fpw-legal a:hover { color: var(--fp-ink); text-decoration: underline; text-underline-offset: 3px; }

@media (max-width: 639px) { .fpw-content { max-width: 390px; } .fpw-h { font-size: 58px; } .fpw-brand { font-size: 26px; margin-bottom: 28px; } .fpw-copy { font-size: 14px; } }
@media (max-width: 359px) { .fpw-h { font-size: 48px; } }

@media (prefers-reduced-motion: reduce) {
  .fpw *, .fpw *::before, .fpw *::after { animation: none !important; transition: none !important; }
  .fpw-r { opacity: 1; transform: none; filter: none; }
}
`;

function Sun() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}
function Moon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}

const isDarkNow = () =>
  resolveTheme(getThemePref(), window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light") === "dark";

export function WebWelcome({ onStart, onSignIn }: WebWelcomeProps) {
  const [exiting, setExiting] = useState(false);
  // The blur-in waits for the oyster loader to fade out (it covers the screen until then).
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void openingLoaderGone.then(() => live && setReady(true));
    const fallback = setTimeout(() => live && setReady(true), 6000); // never stay hidden
    return () => {
      live = false;
      clearTimeout(fallback);
    };
  }, []);
  const [dark, setDark] = useState(isDarkNow);

  useEffect(() => {
    if (!document.getElementById("fpw-css")) {
      const style = document.createElement("style");
      style.id = "fpw-css";
      style.textContent = CSS;
      document.head.appendChild(style);
    }
  }, []);

  // 9 · exit: fade + slide up, then go.
  const leave = (go: () => void) => {
    if (exiting) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setExiting(true);
    setTimeout(go, reduce ? 0 : EXIT_MS);
  };

  const toggleTheme = () => {
    const next = dark ? "light" : "dark";
    void setThemePref(next);
    setDark(!dark);
  };

  return (
    <div className="fpw" data-ready={ready ? "1" : "0"}>
      <div className="fpw-paper" aria-hidden />
      <div className="fpw-light" aria-hidden />
      <button type="button" className="fpw-theme" onClick={toggleTheme} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
        {dark ? <Sun /> : <Moon />}
      </button>

      <main className="fpw-content">
        <div className="fpw-exit" data-exiting={exiting ? "1" : "0"}>
          <div className="fpw-brand fpw-r" style={{ ["--d" as string]: "0ms" }}>
            Focus <em>planner</em>
          </div>
          <h1 className="fpw-h">
            <span className="fpw-line fpw-r" style={{ ["--d" as string]: "180ms" }}>
              Be on top
            </span>
            <span className="fpw-line fpw-r" style={{ ["--d" as string]: "440ms" }}>
              of your{" "}
              <span className="fpw-life">
                life.
                <i className="fpw-ul" aria-hidden />
              </span>
            </span>
          </h1>
          <p className="fpw-copy fpw-r" style={{ ["--d" as string]: "750ms" }}>
            Organisation that’s actually simple.
            <br />
            Don’t get overwhelmed.
          </p>
          <div className="fpw-actions fpw-r" style={{ ["--d" as string]: "950ms" }}>
            <button type="button" className="fpw-primary" onClick={() => leave(onStart)}>
              <span>Get started</span>
              <svg className="fpw-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
            <button type="button" className="fpw-ghost" onClick={() => leave(onSignIn)}>
              Open my planner
            </button>
          </div>
        </div>
      </main>
      <nav className="fpw-legal" aria-label="About and legal">
        <a href="/about">About</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
      </nav>
      <div className="fpw-bottom" aria-hidden>
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}
