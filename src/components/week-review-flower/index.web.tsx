// The week-review centrepiece (web): the supplied "inner bloom" animation, played once over the page
// with its transparency, then holding on the last frame. The text, count and buttons are separate.
// - Chrome, Edge, Firefox: the original transparent WebM.
// - Safari / iPhone (no transparent WebM): the same frames as a transparent animated WebP.
// - Reduce motion: the final frame as a still picture.
import { createElement } from "react";

const SRC = "/week-review/bloom.webm";
const SAFARI_SRC = "/week-review/bloom.webp";
const STILL_SRC = "/week-review/bloom-still.png";

/** Safari (Mac and every iPhone browser) can't show a transparent WebM. */
function needsFallback() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const safari = /^((?!chrome|chromium|crios|fxios|android|edg).)*safari/i.test(ua);
  return ios || safari;
}

export function BloomingFlower({ size, still = false }: { size: number; delay?: number; still?: boolean }) {
  const style = { width: size, height: size, display: "block", objectFit: "contain" as const, background: "transparent", pointerEvents: "none" as const };
  if (still) return createElement("img", { src: STILL_SRC, alt: "", "aria-hidden": true, style });
  if (needsFallback()) return createElement("img", { src: SAFARI_SRC, alt: "", "aria-hidden": true, style });
  return createElement("video", {
    src: SRC,
    autoPlay: true,
    muted: true,
    playsInline: true,
    preload: "auto",
    disablePictureInPicture: true,
    "aria-hidden": true,
    style,
  });
}
