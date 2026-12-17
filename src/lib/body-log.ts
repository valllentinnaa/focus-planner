// Water and bowel movements: counts per day, added up over the 12 weeks. Amounts are kept in
// millilitres; ounces are only a way of showing them.
export type WaterUnit = "ml" | "oz";
export type BodyDay = { glasses: number; glassMl: number; bowel: number };

export const DEFAULT_GLASS_ML = 300;
export const GLASS_MIN_ML = 50;
export const GLASS_MAX_ML = 2000;
export const MAX_GLASSES = 60;
export const MAX_BOWEL = 30;
/** How many empty icons a fresh day shows. */
export const WATER_ICONS = 8;
export const BOWEL_ICONS = 3;
const ML_PER_OZ = 29.5735; // US fluid ounce

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Icons to draw: the usual number, plus always one empty one to tap when they're all filled. */
export const iconCount = (filled: number, base: number, max: number) => Math.min(max, Math.max(base, filled + 1));

/** Tapping an empty icon fills up to it; tapping a filled one takes one off (never wipes the day). */
export const tapIcon = (filled: number, index: number) => (index < filled ? filled - 1 : index + 1);

/** The glass size as typed in Settings ("250", "8,5"), in ml; null if it isn't a sensible size. */
export function parseGlass(raw: string, unit: WaterUnit): number | null {
  const t = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const ml = Math.round(Number(t) * (unit === "oz" ? ML_PER_OZ : 1));
  return ml >= GLASS_MIN_ML && ml <= GLASS_MAX_ML ? ml : null;
}

/** The glass size as a number to show in Settings. */
export const glassValue = (ml: number, unit: WaterUnit) => String(unit === "oz" ? round1(ml / ML_PER_OZ) : ml);

/** "900 ml", "2.4 L", "81 oz". */
export function waterLabel(ml: number, unit: WaterUnit): string {
  if (unit === "oz") return `${Math.round(ml / ML_PER_OZ).toLocaleString("en-US")} oz`;
  return ml < 1000 ? `${ml} ml` : `${round1(ml / 1000).toLocaleString("en-US")} L`;
}

/** Each day counts with the glass size it was logged with. */
export function bodyTotals(days: BodyDay[]) {
  return days.reduce((t, d) => ({ waterMl: t.waterMl + d.glasses * d.glassMl, bowel: t.bowel + d.bowel }), { waterMl: 0, bowel: 0 });
}

export const bowelLabel = (n: number) => `${n} bowel movement${n === 1 ? "" : "s"}`;
