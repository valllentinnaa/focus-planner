// The Grand Finale: the celebration when a 12 Week Year is complete. Fireworks on a dark burgundy
// and plum page, "YOU DID IT / Your 12 Week Year is complete." It plays the approved 12-second
// sequence once, then hands over to the 12W results (onDone) and fades out on top of them — so the
// 12W page never flashes in between. Tap, click or Esc skips.
// The markup, styles and fireworks below are the approved design, used as given: the CSS is only
// scoped under .gf-finale (so it can't touch the app) and the loop is played once instead of forever.
import { useEffect, useRef } from "react";

/** One run of the approved sequence. */
export const FINALE_MS = 12000;
/** The fade from the finale into the results. */
const FADE_MS = 700;

const CSS = `
.gf-finale,.gf-finale *{box-sizing:border-box}
.gf-finale{position:fixed;inset:0;z-index:2147483000;height:100vh;height:100dvh;overflow:hidden;background:radial-gradient(ellipse at 50% 42%,#432334 0%,#251320 48%,#100c16 100%);color:#f8e9df;font-family:Georgia,serif;cursor:pointer;transition:opacity ${FADE_MS}ms ease}
.gf-finale.gf-out{opacity:0}
.gf-finale canvas{position:absolute;inset:0;width:100%;height:100%}
.gf-finale .brand,.gf-finale .week{position:absolute;top:24px;font:9px Arial,sans-serif;letter-spacing:1.6px;color:#dac2c4}
.gf-finale .brand{left:24px}.gf-finale .week{right:24px}
.gf-finale .achievement{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;pointer-events:none;animation:gf-arrival 12s 1 both;padding:24px;will-change:opacity,transform,filter}
.gf-finale .eyebrow{font:10px Arial,sans-serif;letter-spacing:4px;color:#ddc1bc;margin-bottom:20px}
.gf-finale .headline{font-size:clamp(34px,7vw,62px);line-height:1.12;letter-spacing:-1.5px;background:linear-gradient(145deg,#fffdf1,#e9cbb9 50%,#b08797);background-clip:text;-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 0 25px #f2c8a83d)}
.gf-finale .message{font-size:19px;font-style:italic;margin-top:24px;color:#d5b5c3;letter-spacing:.5px}
.gf-finale .footer{position:absolute;bottom:25px;left:25px;right:25px;border-top:1px solid #e8c1c330;padding-top:18px;font:9px Arial;letter-spacing:3px;color:#c5a5b8;display:flex;justify-content:space-between}
.gf-finale .footer span{font-size:22px}
@keyframes gf-arrival{0%,20%{opacity:0;transform:scale(.94);filter:blur(8px)}35%,94%{opacity:1;transform:scale(1);filter:blur(0)}100%{opacity:0}}
@media(prefers-reduced-motion:reduce){.gf-finale .achievement{animation:none}}
`;

const HTML = `<canvas></canvas><div class="brand">F O C U S &nbsp; P L A N N E R</div><div class="week">WEEK 12 / 12</div><div class="achievement" role="status"><div class="eyebrow">YOU DID IT</div><div class="headline">Your 12 Week Year<br>is complete.</div><div class="message">Take a moment to celebrate ♡</div></div><div class="footer">YOUR MOMENT TO SHINE <span>✧</span></div>`;

type Particle = { x: number; y: number; vx: number; vy: number; age: number; life: number; col: string; size: number; phase: number };

const palette = ["#f8dfb2", "#fff4da", "#bba5d6", "#e8bdc6", "#a64a68", "#d9d4e5"];
// [time s, x, y, radius, colour] — the original explosion sequence.
const events: [number, number, number, number, number][] = [
  [0.5, 0.25, 0.32, 130, 0], [1.35, 0.76, 0.25, 145, 2], [2.25, 0.48, 0.19, 190, 1], [3.1, 0.15, 0.57, 110, 4], [3.8, 0.85, 0.58, 120, 3],
  [5.3, 0.24, 0.31, 120, 5], [6.4, 0.78, 0.28, 150, 0], [8.1, 0.54, 0.22, 180, 2], [9.2, 0.15, 0.4, 100, 3], [9.6, 0.88, 0.4, 100, 0],
];

/** Runs the approved fireworks on `cv`; returns a stop function. */
export function fireworks(cv: HTMLCanvasElement) {
  const ctx = cv.getContext("2d");
  if (!ctx) return () => {};
  let w = 0, h = 0, dpr = 1;
  function resize() {
    w = cv.clientWidth; h = cv.clientHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = w * dpr; cv.height = h * dpr; ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(cv);
  let particles: Particle[] = [];
  let prev = 0;
  const start = performance.now();
  const launched = new Set<number>();
  let seed = 37;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  function burst(x: number, y: number, r: number, col: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const v = r * (0.25 + 0.75 * Math.sqrt(rand()));
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, age: 0, life: 2.4 + rand() * 2.2, col: rand() < 0.25 ? "#fff5dc" : col, size: 0.4 + rand() * 1.25, phase: rand() * 8 });
    }
  }
  // A soft glowing dot per colour, drawn once. Stamping it is far cheaper than shadowBlur on every
  // particle every frame (that's what made the finale stutter on big, high-density screens).
  const SPR = 32;
  const sprites = new Map<string, HTMLCanvasElement>();
  const sprite = (col: string) => {
    let c = sprites.get(col);
    if (c) return c;
    c = document.createElement("canvas");
    c.width = c.height = SPR;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(SPR / 2, SPR / 2, 0, SPR / 2, SPR / 2, SPR / 2);
    grad.addColorStop(0, col);
    grad.addColorStop(0.18, col);
    grad.addColorStop(0.32, col + "88");
    grad.addColorStop(1, col + "00");
    g.fillStyle = grad;
    g.fillRect(0, 0, SPR, SPR);
    sprites.set(col, c);
    return c;
  };
  // The twinkling background stars never move: their positions are worked out once.
  const stars = Array.from({ length: 60 }, (_, i) => [((i * 173.7) % 100) / 100, ((i * 73.9) % 100) / 100] as const);
  let raf = 0;
  function draw(now: number) {
    const elapsed = (now - start) / 1000, t = elapsed, dt = Math.min((now - prev) / 1000 || 0.016, 0.035);
    prev = now;
    ctx!.clearRect(0, 0, w, h);
    ctx!.globalCompositeOperation = "lighter";
    events.forEach((e, i) => {
      if (t > e[0] && !launched.has(i)) { launched.add(i); burst(w * e[1], h * e[2], e[3] * Math.min(1, w / 450), palette[e[4]]!, i === 2 ? 210 : 135); }
    });
    particles = particles.filter((p) => p.age < p.life);
    const drag = Math.exp(-0.65 * dt);
    for (const p of particles) {
      p.age += dt;
      const fade = Math.pow(Math.max(0, 1 - p.age / p.life), 1.45);
      p.vx *= drag; p.vy = p.vy * drag + 15 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const shimmer = 0.75 + 0.25 * Math.sin(p.age * 12 + p.phase);
      ctx!.globalAlpha = fade * shimmer * 0.65;
      ctx!.strokeStyle = p.col; ctx!.lineWidth = p.size * 0.55;
      ctx!.beginPath(); ctx!.moveTo(p.x - p.vx * 0.085, p.y - p.vy * 0.085); ctx!.lineTo(p.x, p.y); ctx!.stroke();
      ctx!.globalAlpha = fade * shimmer;
      const d = p.size * 5.5;
      ctx!.drawImage(sprite(p.col), p.x - d / 2, p.y - d / 2, d, d);
    }
    ctx!.globalAlpha = 1;
    ctx!.globalCompositeOperation = "source-over";
    ctx!.fillStyle = "#ffe6ce";
    stars.forEach(([sx, sy], i) => {
      ctx!.globalAlpha = 0.13 + 0.1 * Math.sin(elapsed * 0.6 + i);
      ctx!.fillRect(sx * w - 0.55, sy * h - 0.55, 1.1, 1.1);
    });
    ctx!.globalAlpha = 1;
    raf = requestAnimationFrame(draw);
  }
  raf = requestAnimationFrame(draw);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); };
}

export function GrandFinale({ onDone }: { onDone: () => void }) {
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    const style = document.createElement("style");
    style.textContent = CSS;
    const root = document.createElement("div");
    root.className = "gf-finale";
    root.setAttribute("aria-label", "Your 12 Week Year is complete. Tap to continue.");
    root.innerHTML = HTML;
    document.head.appendChild(style);
    document.body.appendChild(root);
    const stop = fireworks(root.querySelector("canvas")!);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      // The results go up underneath right away; this page then fades off them.
      root.classList.add("gf-out");
      done.current();
    };
    const playTimer = setTimeout(finish, FINALE_MS);
    // Skipping needs a fresh tap or key press: the click that opened the finale lands on it too.
    const opened = performance.now();
    const skip = () => { if (performance.now() - opened > 600) finish(); };
    const onKey = (e: KeyboardEvent) => { if (!e.repeat && (e.key === "Escape" || e.key === "Enter" || e.key === " ")) skip(); };
    root.addEventListener("pointerdown", skip);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(playTimer);
      window.removeEventListener("keydown", onKey);
      root.removeEventListener("pointerdown", skip);
      root.style.pointerEvents = "none";
      // Unmounted because it handed over: let the fade finish on top of the results first.
      const gone = () => {
        stop();
        root.remove();
        style.remove();
      };
      if (finished) setTimeout(gone, FADE_MS);
      else gone();
    };
  }, []);
  return null;
}
