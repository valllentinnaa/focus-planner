// First-run setup ("All about you"): what each answer switches on. Today, Week and 12W always
// exist; Food, Presents and Family are off unless asked for.
import { SUGGESTED, hasAreaColors, type AreaColors } from "./area-colors";
import { parseLayout, type BuiltinKey, type DailyLayout } from "./daily-layout";
import { DEFAULT_MENU, type MenuPage } from "./menu";

export type Gender = "woman" | "man" | "undisclosed";
export const GENDERS: { value: Gender; label: string }[] = [
  { value: "woman", label: "Woman" },
  { value: "man", label: "Man" },
  { value: "undisclosed", label: "Prefer not to say" },
];

/** The planner's look picked from the answer: dark for men, light otherwise (changeable in Settings). */
export const themeForGender = (g: Gender): "light" | "dark" => (g === "man" ? "dark" : "light");

export type Step = "food" | "presents" | "name" | "gender" | "habits" | "calm" | "colors" | "shared" | "calendar" | "done";

export type Answers = {
  food: boolean;
  presents: boolean;
  name: string;
  /** null: skipped. */
  gender: Gender | null;
  habits: string[];
  /** Prefers a calmer planner: fewer menus, a shorter Today, soft colours. Never a health question. */
  calm: boolean;
  colors: AreaColors;
  /** Shared lists: the shopping list (lives in Food) and the family to-dos (the Family page). */
  shareShopping: boolean;
  shareFamily: boolean;
};

export const NO_ANSWERS: Answers = {
  food: false, presents: false, name: "", gender: null, habits: [], calm: false, colors: SUGGESTED, shareShopping: false, shareFamily: false,
};

/** Colours come only after "keep it calm"; the calendar question only where it can be connected. */
export function stepsFor(a: Pick<Answers, "calm">, calendar: boolean): Step[] {
  return [
    "food", "presents", "name", "gender", "habits", "calm",
    ...(a.calm ? (["colors"] as const) : []),
    "shared",
    ...(calendar ? (["calendar"] as const) : []),
    "done",
  ];
}

export const HABIT_IDEAS = ["Move my body", "Drink enough water", "Read", "Walk outside", "Meditate", "Stretch", "Sleep on time"];
export const MAX_HABITS = 20;

/** Ticked ideas, then your own lines: trimmed, no blanks, no repeats. */
export function chosenHabits(ticked: ReadonlySet<string>, own: readonly string[]): string[] {
  const seen = new Set<string>();
  return [...HABIT_IDEAS.filter((h) => ticked.has(h)), ...own.map((t) => t.trim())]
    .filter((t) => {
      const k = t.toLowerCase();
      return t && !seen.has(k) && !!seen.add(k);
    })
    .slice(0, MAX_HABITS);
}

/** What a calm Today leaves out: just gratitude, calendar and tasks (and Practices, with habits). */
const CALM_HIDDEN: BuiltinKey[] = ["start", "sleep", "vitamins", "screenTime", "steps", "notes"];

/** What to save when setup finishes. `current` matters when setup is run again. */
export function onboardingSetup(a: Answers, current: { calm: boolean; layout: DailyLayout } = { calm: false, layout: parseLayout(null) }) {
  const food = a.food || a.shareShopping;
  // Calm: everything but Week, Today and the + button sits under "More".
  const menu: MenuPage[] = a.calm ? ["clipboard"] : [...DEFAULT_MENU, ...(food ? (["food"] as const) : []), ...(a.presents ? (["presents"] as const) : [])];
  // Their own journal fields always stay. Leaving calm brings the hidden sections back.
  const layout: DailyLayout = a.calm
    ? { ...current.layout, hidden: [...CALM_HIDDEN, ...(a.habits.length ? [] : (["practices"] as const))] }
    : current.calm ? { ...current.layout, hidden: [] } : current.layout;
  return {
    name: a.name.trim().slice(0, 80),
    gender: a.gender,
    food,
    presents: a.presents,
    family: a.shareFamily,
    calm: a.calm,
    menu,
    layout,
    habits: a.habits,
    /** null: not asked, so leave their colours alone. */
    colors: a.calm ? { value: a.colors, on: hasAreaColors(a.colors) } : null,
  };
}
export type Setup = ReturnType<typeof onboardingSetup>;

/** The pages to list on the last screen. */
export const setupPages = (x: Pick<Setup, "food" | "presents" | "family">) => [
  "Today", "Week", "12 weeks", ...(x.food ? ["Food"] : []), ...(x.presents ? ["Presents"] : []), ...(x.family ? ["Family"] : []),
];
