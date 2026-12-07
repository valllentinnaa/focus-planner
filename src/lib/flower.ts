// The week-review flower: a low-poly bloom built from curved petals, drawn on a 2D canvas with a
// tiny 3D pipeline (rotate → perspective → sort far-to-near → flat-shade). No 3D library needed.
// Faceted on purpose: each quad is one flat-shaded tile, like folded paper.

export type Vec = [number, number, number];
export type Tri = { a: Vec; b: Vec; c: Vec; color: [number, number, number] };

/** Petal palettes, base → tip. Burgundy in place of orange. */
const PALETTES: [string, string, string][] = [
  ["#7d2a3a", "#c63d7a", "#f6c3d8"], // burgundy → magenta → pink
  ["#a8325e", "#de6a9f", "#fbe3ec"], // raspberry → rose → blush
  ["#7d2a3a", "#b0425e", "#f1bcc6"], // burgundy → wine → dusty pink
  ["#c04a86", "#eeaacb", "#fdf1ee"], // magenta → pink → cream
  ["#94304e", "#d4558c", "#fad5e2"], // deep rose → magenta → shell
];

const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: number[], b: number[], k: number) => a.map((x, i) => x + (b[i]! - x) * k) as [number, number, number];
const ease = (k: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);

function rotY([x, y, z]: Vec, a: number): Vec {
  const c = Math.cos(a), s = Math.sin(a);
  return [x * c + z * s, y, -x * s + z * c];
}
function rotX([x, y, z]: Vec, a: number): Vec {
  const c = Math.cos(a), s = Math.sin(a);
  return [x, y * c - z * s, y * s + z * c];
}
function rotZ([x, y, z]: Vec, a: number): Vec {
  const c = Math.cos(a), s = Math.sin(a);
  return [x * c - y * s, x * s + y * c, z];
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
export const PETALS = 64;
const SEG_U = 10;
const SEG_V = 5;

/**
 * The flower at bloom progress p (0 closed bud → 1 open), turned by `spin` around its own axis.
 * Returns flat-shaded triangles in view space (y up, z towards the viewer), far ones first.
 */
export function flowerTriangles(p: number, spin: number): Tri[] {
  const tris: (Tri & { depth: number })[] = [];
  const light: Vec = norm([-0.55, 0.75, 0.6]);
  for (let i = 0; i < PETALS; i++) {
    const t = i / (PETALS - 1); // 0 inner → 1 outer
    // Inner petals open a little later than outer ones.
    const open = ease((p - (1 - t) * 0.3) / 0.7);
    const grow = 0.2 + 0.8 * ease(p * 1.25 - t * 0.15);
    const len = (0.42 + 0.5 * Math.sqrt(t)) * grow;
    const wide = (0.3 + 0.32 * t) * grow;
    // Inner petals stand up and hug the centre; outer ones fold right round, making a ball.
    const tilt = (0.1 + t * 2.25) * (0.3 + 0.7 * open);
    const twist = 1.6 + 0.4 * (((i * 7) % 5) / 5); // the swirl, a little different per petal
    const cup = 0.75 + 0.3 * Math.sin(i * 1.7);
    const az = i * GOLDEN + spin;
    const pal = PALETTES[(i * 5) % PALETTES.length]!.map(hex);

    const pt = (u: number, v: number): Vec => {
      // Broad petal with a rounded tip (the sine never reaches zero at the end).
      const w = wide * Math.pow(Math.sin(Math.PI * (0.06 + u * 0.8)), 0.6);
      let q: Vec = [v * w, len * u, -cup * v * v * w - 0.45 * len * u * u * open];
      q = rotY(q, twist * u * (0.5 + open)); // the curl that makes it swirl
      q = rotX(q, tilt); // lean away from the axis
      return rotY(q, az); // round the axis
    };
    const colorAt = (u: number) => (u < 0.45 ? mix(pal[0]!, pal[1]!, u / 0.45) : mix(pal[1]!, pal[2]!, (u - 0.45) / 0.55));

    for (let a = 0; a < SEG_U; a++) {
      for (let b = 0; b < SEG_V; b++) {
        const u0 = a / SEG_U, u1 = (a + 1) / SEG_U;
        const v0 = -1 + (2 * b) / SEG_V, v1 = -1 + (2 * (b + 1)) / SEG_V;
        const quad = [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)].map(view);
        const base = colorAt((u0 + u1) / 2);
        for (const [x, y, z] of [[0, 1, 2], [0, 2, 3]] as const) {
          const A = quad[x]!, B = quad[y]!, C = quad[z]!;
          const n = norm(cross(sub(B, A), sub(C, A)));
          const lit = 0.5 + 0.5 * Math.abs(dot(n, light)); // two-sided paper
          // Strong light and shade: deep folds, near-white where the light hits.
          const shade = mix(base, [255, 246, 244], Math.max(0, lit - 0.78) * 2.2).map((c) => Math.min(255, c * (0.42 + 0.7 * lit))) as [number, number, number];
          tris.push({ a: A, b: B, c: C, color: shade, depth: (A[2] + B[2] + C[2]) / 3 });
        }
      }
    }
  }
  tris.sort((m, n) => m.depth - n.depth);
  return tris;
}

/** Flower axis → view: lean the bloom towards the viewer so we look into it. */
function view(q: Vec): Vec {
  return rotZ(rotX(q, 1.05), -0.25);
}

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function norm(a: Vec): Vec {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/** Perspective onto a canvas centred at (cx, cy), `size` px per unit. */
export function project([x, y, z]: Vec, cx: number, cy: number, size: number): [number, number] {
  const k = 3.2 / (3.2 - z);
  return [cx + x * size * k, cy - y * size * k];
}
