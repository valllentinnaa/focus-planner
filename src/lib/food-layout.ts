// Which sections the Food page shows (profiles.food_layout). Food ideas always show.

export const FOOD_SECTIONS = [
  { key: "shopping", label: "Shopping list" },
  { key: "cooking", label: "Cooking list" },
  { key: "schedule", label: "Cooking schedule" },
] as const;

export type FoodSection = (typeof FOOD_SECTIONS)[number]["key"];
export type FoodLayout = { hidden: FoodSection[] };
const KEYS = new Set<string>(FOOD_SECTIONS.map((f) => f.key));

/** Whatever is stored, keeping only known sections (no dupes). */
export function parseFoodLayout(raw: unknown): FoodLayout {
  const h = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as { hidden?: unknown }).hidden : null;
  return { hidden: Array.isArray(h) ? [...new Set(h.filter((k): k is FoodSection => typeof k === "string" && KEYS.has(k)))] : [] };
}

export const foodShown = (l: FoodLayout, key: FoodSection) => !l.hidden.includes(key);

export function setFoodShown(l: FoodLayout, key: FoodSection, on: boolean): FoodLayout {
  const hidden = l.hidden.filter((k) => k !== key);
  return { hidden: on ? hidden : [...hidden, key] };
}
