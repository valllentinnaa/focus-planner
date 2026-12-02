// The week review's party moment on the web: real CSS 3D. A string of seven pearls (Mon → Sun)
// draws itself as a draped curve in perspective; each pearl drops in with a soft spin and bounce,
// lit like a pearl (highlight + iridescent sheen), sized by how full that day was; then the
// strand sways. A few gold glints rise and twinkle out. Plus a small bell chord (Web Audio).
import { useEffect, type CSSProperties } from "react";

const v = (o: Record<string, string | number>) => o as CSSProperties;
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const CSS = `
.wr-stage{position:relative;width:min(420px,92vw);height:150px;margin:0 auto;perspective:900px}
.wr-tilt{position:absolute;inset:0;transform-style:preserve-3d;transform:rotateX(16deg);animation:wr-sway 7s ease-in-out var(--sway-delay) infinite}
@keyframes wr-sway{0%,100%{transform:rotateX(16deg) rotateY(-4deg) rotateZ(-.6deg)}50%{transform:rotateX(12deg) rotateY(4deg) rotateZ(.6deg)}}
.wr-strand{position:absolute;inset:0;overflow:visible}
.wr-strand path{fill:none;stroke:var(--fp-gold);stroke-opacity:.55;stroke-width:1.2;stroke-dasharray:600;stroke-dashoffset:600;animation:wr-draw 1.2s cubic-bezier(.4,0,.2,1) var(--draw-delay) forwards}
@keyframes wr-draw{to{stroke-dashoffset:0}}
.wr-pearl{position:absolute;width:var(--d);height:var(--d);margin:calc(var(--d)/-2) 0 0 calc(var(--d)/-2);border-radius:50%;opacity:0;transform-style:preserve-3d;
  background:radial-gradient(circle at 32% 28%,#fff 0 7%,#fbf8f1 18%,#ece4d4 46%,#cfc3ab 78%,#a99a7e 100%);
  box-shadow:0 6px 14px -4px rgba(80,60,30,.35),inset -3px -5px 8px rgba(120,100,70,.28),0 0 18px rgba(200,185,149,.35);
  animation:wr-drop .9s cubic-bezier(.2,.9,.25,1.25) var(--delay) forwards}
.wr-pearl::after{content:"";position:absolute;inset:0;border-radius:50%;mix-blend-mode:soft-light;opacity:.55;
  background:conic-gradient(from 210deg,rgba(255,190,210,.7),rgba(190,220,255,.7),rgba(210,255,220,.6),rgba(255,235,190,.7),rgba(255,190,210,.7))}
.wr-pearl.wr-quiet{background:radial-gradient(circle at 35% 30%,var(--fp-card) 0 20%,var(--fp-rule) 85%);box-shadow:inset -2px -3px 5px rgba(0,0,0,.08)}
.wr-pearl.wr-quiet::after{display:none}
@keyframes wr-drop{0%{opacity:0;transform:translate3d(0,-70px,60px) rotateY(-160deg) scale(.4)}60%{opacity:1}100%{opacity:1;transform:translate3d(0,0,0) rotateY(0) scale(1)}}
.wr-day{position:absolute;transform:translateX(-50%);font:500 10px/1 'Work Sans',sans-serif;letter-spacing:1.5px;text-transform:uppercase;color:var(--fp-mutedForeground);opacity:0;animation:wr-fade .6s ease var(--delay) forwards}
@keyframes wr-fade{to{opacity:1}}
.wr-glint{position:absolute;left:50%;top:var(--y0);width:var(--s);height:var(--s);opacity:0;pointer-events:none;animation:wr-rise var(--dur) cubic-bezier(.2,.7,.3,1) var(--delay) forwards}
.wr-glint::before,.wr-glint::after{content:"";position:absolute;inset:0;background:var(--fp-gold);clip-path:polygon(50% 0,58% 42%,100% 50%,58% 58%,50% 100%,42% 58%,0 50%,42% 42%)}
.wr-glint::after{background:#fff;opacity:.7;transform:scale(.45)}
@keyframes wr-rise{0%{opacity:0;transform:translate(0,0) scale(.2) rotate(0)}20%{opacity:1}70%{opacity:.9}100%{opacity:0;transform:translate(var(--dx),var(--dy)) scale(1) rotate(160deg)}}
.wr-shimmer{background:linear-gradient(100deg,var(--fp-gold) 0 40%,#fff6dc 50%,var(--fp-gold) 60% 100%);background-size:250% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:wr-shine 3.2s ease-in-out var(--delay) infinite}
@keyframes wr-shine{0%{background-position:120% 0}55%,100%{background-position:-20% 0}}
@media (prefers-reduced-motion:reduce){.wr-tilt,.wr-pearl,.wr-strand path,.wr-day,.wr-glint,.wr-shimmer{animation-duration:1ms!important;animation-delay:0s!important;animation-iteration-count:1!important}}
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

/** Seven pearls on a draped string; start (ms) is when the oyster's pearl appears. */
export function PearlStage({ perDay, start }: { perDay: number[]; start: number }) {
  useStyles();
  const max = Math.max(1, ...perDay);
  const W = 420;
  const xs = perDay.map((_, i) => 30 + (i * (W - 60)) / 6);
  const sag = (x: number) => 40 + 34 * (1 - Math.pow((x - W / 2) / (W / 2 - 30), 2)); // catenary-ish
  // The string runs through every pearl (smoothed through the midpoints), a little past each end.
  const pts = [[8, sag(30) - 10] as const, ...xs.map((x) => [x, sag(x)] as const), [W - 8, sag(W - 30) - 10] as const];
  let path = `M ${pts[0]![0]} ${pts[0]![1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i]!;
    const [nx, ny] = pts[i + 1]!;
    path += ` Q ${x} ${y} ${(x + nx) / 2} ${(y + ny) / 2}`;
  }
  path += ` L ${pts[pts.length - 1]![0]} ${pts[pts.length - 1]![1]}`;
  return (
    <div className="wr-stage" style={v({ "--sway-delay": `${start + 1800}ms` })} aria-hidden>
      <div className="wr-tilt">
        <svg className="wr-strand" viewBox={`0 0 ${W} 150`} preserveAspectRatio="none" style={v({ "--draw-delay": `${start - 200}ms` })}>
          <path d={path} />
        </svg>
        {perDay.map((n, i) => {
          const d = n ? 20 + Math.round((n / max) * 20) : 13;
          const delay = start + 250 + i * 150;
          return (
            <span key={i}>
              <span className={`wr-pearl${n ? "" : " wr-quiet"}`} style={v({ left: `${(xs[i]! / W) * 100}%`, top: `${sag(xs[i]!)}px`, "--d": `${d}px`, "--delay": `${delay}ms` })} />
              <span className="wr-day" style={v({ left: `${(xs[i]! / W) * 100}%`, top: `${sag(xs[i]!) + 30}px`, "--delay": `${delay + 200}ms` })}>
                {DAYS[i]}
              </span>
            </span>
          );
        })}
      </div>
    </div>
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
