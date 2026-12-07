// The blooming flower (web): drawn each frame on a canvas from src/lib/flower.ts. It opens over
// a few seconds, then keeps turning slowly. A soft shadow on the "floor" grows with it.
import { createElement, useEffect, useState } from "react";
import { flowerTriangles, project } from "@/lib/flower";

const BLOOM_MS = 3600;

export function BloomingFlower({ size, delay = 0, still = false }: { size: number; delay?: number; still?: boolean }) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const dpr = typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);
  useEffect(() => {
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const W = size, H = size * 1.25;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const start = performance.now() + delay;
    let raf = 0;
    const draw = (now: number) => {
      const ms = Math.max(0, now - start);
      const p = still ? 1 : Math.min(1, ms / BLOOM_MS);
      const spin = still ? 0.6 : 0.6 + ms / 5200;
      const bob = still ? 0 : Math.sin(ms / 1400) * 4 * p;
      ctx.clearRect(0, 0, W, H);
      // Floor shadow.
      const sh = ctx.createRadialGradient(W / 2, H * 0.86, 0, W / 2, H * 0.86, W * 0.42);
      sh.addColorStop(0, `rgba(90, 50, 45, ${0.22 * (0.4 + 0.6 * p)})`);
      sh.addColorStop(1, "rgba(90, 50, 45, 0)");
      ctx.save();
      ctx.translate(W / 2, H * 0.86);
      ctx.scale(1, 0.18);
      ctx.translate(-W / 2, -H * 0.86);
      ctx.fillStyle = sh;
      ctx.fillRect(0, H * 0.86 - W * 0.42, W, W * 0.84);
      ctx.restore();
      // Petals, far to near.
      const cx = W / 2, cy = H * 0.42 + bob, unit = W * 0.4;
      for (const t of flowerTriangles(p, spin)) {
        const [ax, ay] = project(t.a, cx, cy, unit);
        const [bx, by] = project(t.b, cx, cy, unit);
        const [qx, qy] = project(t.c, cx, cy, unit);
        const [r, g, b] = t.color;
        ctx.fillStyle = ctx.strokeStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
        ctx.lineWidth = 0.6; // closes hairline gaps between tiles
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.lineTo(qx, qy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      if (!still) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [canvas, dpr, size, delay, still]);
  return createElement("canvas", { ref: setCanvas, width: Math.round(size * dpr), height: Math.round(size * 1.25 * dpr), "aria-hidden": true, style: { width: size, height: size * 1.25, display: "block" } });
}
