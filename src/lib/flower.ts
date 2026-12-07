// The week-review flower: layered petals that unfold from a bud. This file holds the layout (which
// petal sits where, its size, colours and when it opens); the shape and the pearly shading are
// worked out on the GPU (src/components/week-review-flower). Palette: burgundy in place of coral,
// with magenta, dusty rose and champagne.

export type Petal = {
  /** 0 = innermost layer … 1 = outermost. */
  layer: number;
  /** Angle round the centre (radians). */
  angle: number;
  /** Bloom progress (0–1) when this petal starts to unfold. */
  delay: number;
  len: number;
  width: number;
  /** How far it leans out once open (radians from the axis). */
  tilt: number;
  /** Base and tip colours, 0–1 RGB. */
  base: [number, number, number];
  tip: [number, number, number];
};

const rgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

const BURGUNDY = "#7d2a3a";
const WINE = "#9c3550";
const MAGENTA = "#c2407a";
const ROSE = "#d98aa6";
const DUSTY = "#d9a3a8";
const CHAMPAGNE = "#f1dcc6";
const BLUSH = "#f8e6e1";

/** Base → tip pairs, cycled round each layer so neighbours differ. */
const PAIRS: [string, string][] = [
  [BURGUNDY, ROSE],
  [MAGENTA, BLUSH],
  [WINE, DUSTY],
  [MAGENTA, ROSE],
  [BURGUNDY, CHAMPAGNE],
  [MAGENTA, DUSTY],
];

/** Petals per layer, inside out. */
const LAYERS = [5, 7, 9, 11, 13];

export function flowerPetals(): Petal[] {
  const out: Petal[] = [];
  LAYERS.forEach((n, li) => {
    const layer = li / (LAYERS.length - 1);
    for (let k = 0; k < n; k++) {
      const pair = PAIRS[(k * 2 + li) % PAIRS.length]!;
      out.push({
        layer,
        // Each layer sits between the petals of the one inside it.
        angle: (k / n) * Math.PI * 2 + li * 0.37,
        // Outer petals unfold first, the heart last.
        delay: (1 - layer) * 0.45,
        len: 0.55 + 0.5 * layer,
        // Wide enough to overlap its neighbours a little.
        width: (0.42 + 0.38 * layer) * (7 / n) * 0.95,
        tilt: 0.35 + 1.45 * layer,
        base: rgb(pair[0]),
        tip: rgb(pair[1]),
      });
    }
  });
  return out;
}

/** Grid resolution of one petal (smooth surfaces, not facets). */
export const SEG_U = 28;
export const SEG_V = 14;
