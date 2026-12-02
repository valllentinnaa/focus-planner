// The week review's party moment on the web (CSS 3D): slow light rays turning behind the oyster,
// gold dust drifting up and twinkling, a burst of glints as the pearl appears, a star that spins
// in and keeps breathing, a shimmering "completed" — and a small bell chord (Web Audio).
import { useEffect, type CSSProperties } from "react";

const v = (o: Record<string, string | number>) => o as CSSProperties;

const CSS = `
.wr-aurora{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.wr-rays{position:absolute;left:50%;top:150px;width:1600px;height:1600px;margin:-800px 0 0 -800px;opacity:0;
  background:repeating-conic-gradient(from 0deg,rgba(200,185,149,.16) 0deg 4deg,transparent 4deg 18deg);
  -webkit-mask:radial-gradient(circle,#000 0,rgba(0,0,0,.6) 18%,transparent 52%);mask:radial-gradient(circle,#000 0,rgba(0,0,0,.6) 18%,transparent 52%);
  animation:wr-in 2.4s ease 1.6s forwards,wr-turn 80s linear infinite}
.wr-rays2{background:repeating-conic-gradient(from 9deg,rgba(255,255,255,.22) 0deg 2deg,transparent 2deg 23deg);animation:wr-in 2.4s ease 2s forwards,wr-turn 120s linear infinite reverse}
@keyframes wr-turn{to{rotate:360deg}}
@keyframes wr-in{to{opacity:1}}
.wr-dust{position:absolute;bottom:-12px;width:var(--s);height:var(--s);border-radius:50%;background:radial-gradient(circle,#fff8e2 0,var(--fp-gold) 60%,transparent 70%);
  box-shadow:0 0 8px rgba(200,185,149,.8);opacity:0;animation:wr-float var(--dur) linear var(--delay) infinite}
@keyframes wr-float{0%{transform:translate(0,0);opacity:0}10%{opacity:.85}50%{opacity:.35}60%{opacity:.9}100%{transform:translate(var(--drift),-105vh);opacity:0}}
.wr-glint{position:absolute;left:50%;top:var(--y0);width:var(--s);height:var(--s);opacity:0;pointer-events:none;animation:wr-rise var(--dur) cubic-bezier(.2,.7,.3,1) var(--delay) forwards}
.wr-glint::before,.wr-glint::after{content:"";position:absolute;inset:0;background:var(--fp-gold);clip-path:polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%)}
.wr-glint::after{background:#fff;opacity:.7;transform:scale(.45)}
@keyframes wr-rise{0%{opacity:0;transform:translate(0,0) scale(.2) rotate(0)}20%{opacity:1}70%{opacity:.9}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(1) rotate(160deg)}}
.wr-shimmer{background:linear-gradient(100deg,var(--fp-gold) 0 40%,#fff6dc 50%,var(--fp-gold) 60% 100%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:wr-shine 3.2s ease-in-out var(--delay) infinite}
@keyframes wr-shine{0%{background-position:120% 0}55%,100%{background-position:-20% 0}}
.wr-star{position:relative;display:inline-block;font-size:44px;line-height:48px;color:var(--fp-gold);opacity:0;transform-style:preserve-3d;
  text-shadow:0 0 18px rgba(200,185,149,.55);animation:wr-spin 1.3s cubic-bezier(.2,.8,.25,1.2) var(--delay) forwards,wr-breathe 3.4s ease-in-out calc(var(--delay) + 1.3s) infinite}
.wr-star-open{color:transparent;-webkit-text-stroke:1.4px var(--fp-gold);text-shadow:none}
@keyframes wr-spin{0%{opacity:0;transform:perspective(400px) rotateY(-540deg) scale(.3)}70%{opacity:1}100%{opacity:1;transform:perspective(400px) rotateY(0) scale(1)}}
@keyframes wr-breathe{0%,100%{transform:scale(1);text-shadow:0 0 14px rgba(200,185,149,.45)}50%{transform:scale(1.08);text-shadow:0 0 26px rgba(200,185,149,.85)}}
.wr-star-twinkle{position:absolute;right:-2px;top:4px;width:10px;height:10px;background:#fff;opacity:0;
  clip-path:polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%);animation:wr-tw 2.6s ease-in-out calc(var(--delay) + 1.6s) infinite}
@keyframes wr-tw{0%,60%,100%{opacity:0;transform:scale(.3) rotate(0)}75%{opacity:1;transform:scale(1) rotate(45deg)}}
@media (prefers-reduced-motion:reduce){.wr-rays,.wr-dust,.wr-glint,.wr-shimmer,.wr-star,.wr-star-twinkle{animation-duration:1ms!important;animation-delay:0s!important;animation-iteration-count:1!important}}
`;

function useStyles() {
  useEffect(() => {
    if (document.getElementById("wr-css")) return;
    const el = document.createElement("style");
    el.id = "wr-css";
    el.textContent = CSS;
    document.head.appendChild(el);
  }, []);
}

/** The living background: soft light rays slowly turning from the oyster, and drifting gold dust. */
export function Aurora() {
  useStyles();
  const dust = Array.from({ length: 22 }, (_, i) => ({
    left: (i * 47) % 100,
    s: 3 + ((i * 7) % 5),
    dur: 9 + ((i * 13) % 9),
    delay: -((i * 1.7) % 12),
    drift: ((i % 5) - 2) * 18,
  }));
  return (
    <div className="wr-aurora" aria-hidden>
      <div className="wr-rays" />
      <div className="wr-rays wr-rays2" />
      {dust.map((d, i) => (
        <span
          key={i}
          className="wr-dust"
          style={v({ left: `${d.left}%`, "--s": `${d.s}px`, "--dur": `${d.dur}s`, "--delay": `${d.delay}s`, "--drift": `${d.drift}px` })}
        />
      ))}
    </div>
  );
}

/** The week's-focus star: spins in (3D), then keeps breathing with a soft glow and a twinkle. */
export function LiveStar({ done, delay }: { done: boolean; delay: number }) {
  useStyles();
  return (
    <span className={`wr-star${done ? "" : " wr-star-open"}`} style={v({ "--delay": `${delay}ms` })} aria-hidden>
      ★<span className="wr-star-twinkle" />
    </span>
  );
}

/** A few gold glints rising from the oyster and twinkling out. */
export function Glints({ start }: { start: number }) {
  useStyles();
  const g = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI - Math.PI; // upward half-circle
    const r = 90 + ((i * 37) % 70);
    return { dx: Math.cos(a) * r, dy: Math.sin(a) * r - 20, s: 7 + ((i * 5) % 8), delay: start + 80 * (i % 7), dur: 1600 + ((i * 131) % 900) };
  });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 0 }} aria-hidden>
      {g.map((p, i) => (
        <span key={i} className="wr-glint" style={v({ "--y0": "60px", "--s": `${p.s}px`, "--dx": `${p.dx}px`, "--dy": `${p.dy}px`, "--delay": `${p.delay}ms`, "--dur": `${p.dur}ms` })} />
      ))}
    </div>
  );
}

/** "completed" with a slow gold shimmer. */
export function Shimmer({ children, delay }: { children: string; delay: number }) {
  useStyles();
  return (
    <span className="wr-shimmer" style={v({ "--delay": `${delay}ms` })}>
      {children}
    </span>
  );
}

/** A short, warm bell chord (Cmaj9, rolled) with a soft pad under it. Web Audio, no files. */
export function playChime() {
  try {
    const Ctx = (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext)!;
    const ctx = new Ctx();
    const out = ctx.createGain();
    out.gain.value = 0.18;
    out.connect(ctx.destination);
    const now = ctx.currentTime + 0.05;
    const bell = (freq: number, at: number, len = 2.6) => {
      for (const [mult, vol] of [[1, 1], [2.01, 0.25], [3.99, 0.08]] as const) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.value = freq * mult;
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(vol, at + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, at + len / mult);
        o.connect(g).connect(out);
        o.start(at);
        o.stop(at + len);
      }
    };
    [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((f, i) => bell(f, now + i * 0.11));
    bell(1567.98, now + 0.75, 3.2);
    // Soft pad (C + G an octave down), swelling in and out.
    for (const f of [130.81, 196.0, 261.63]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = f;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.12, now + 0.8);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 4);
      o.connect(g).connect(out);
      o.start(now);
      o.stop(now + 4.1);
    }
    setTimeout(() => void ctx.close(), 4500);
    return true;
  } catch {
    return false;
  }
}
export const soundSupported = true;
