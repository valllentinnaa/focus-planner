// The week-review centrepiece (web): the "inner bloom" Three.js sculpture from inner-bloom.js,
// used as supplied. Three.js is loaded only when the review opens, so the rest of the app stays light.
import { createElement, useEffect, useState } from "react";

export function BloomingFlower({ size, still = false }: { size: number; delay?: number; still?: boolean }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!box) return;
    let bloom: { dispose: () => void } | null = null;
    let cancelled = false;
    Promise.all([import("three"), import("./inner-bloom")])
      .then(([THREE, { createInnerBloom }]) => {
        if (cancelled) return;
        bloom = createInnerBloom(THREE, box, { reducedMotion: still });
      })
      .catch(() => {
        /* no WebGL / failed to load: the page shows without the sculpture */
      });
    return () => {
      cancelled = true;
      bloom?.dispose();
    };
  }, [box, still]);
  return createElement("div", { ref: setBox, "aria-hidden": true, style: { width: size, height: Math.round(size * 1.05) } });
}
