// Types for inner-bloom.js (the Three.js centrepiece, kept exactly as supplied).
export type InnerBloom = { replay: () => void; dispose: () => void; scene: unknown; renderer: unknown; group: unknown };
export function createInnerBloom(
  THREE: unknown,
  container: HTMLElement,
  options?: { duration?: number; autoplay?: boolean; reducedMotion?: boolean; onComplete?: () => void; palette?: string[] },
): InnerBloom;
