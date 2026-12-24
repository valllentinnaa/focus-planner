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

export type Step = "textSize" | "food" | "presents" | "travel" | "name" | "gender" | "habits" | "calm" | "colors" | "today" | "shared" | "calendar" | "done";

export type Answers = {
  food: boolean;
  presents: boolean;
  /** Travels: the Travel page goes under More. */
  travel: boolean;
  name: string;
  /** null: skipped. */
  gender: Gender | null;
  habits: string[];
  /** Prefers a calmer planner: fewer menus, a shorter Today, soft colours. Never a health question. */
  calm: boolean;
  colors: AreaColors;
  /** Sections picked for the Today page; null: not asked (keep the current ones). */
  daily: BuiltinKey[] | null;
  /** Body section on Today: water and/or bowel tracking (null: not asked). */
  body: BodyKey[] | null;
  /** Shared lists: the shopping list (lives in Food) and the family to-dos (the Family page). */
  shareShopping: boolean;
  shareFamily: boolean;
};

export const NO_ANSWERS: Answers = {
  food: false, presents: false, travel: false, name: "", gender: null, habits: [], calm: false, colors: SUGGESTED, daily: null, body: null, shareShopping: false, shareFamily: false,
};

/** Colours come only after "keep it calm"; the calendar question only where it can be connected. */
/** textSize: they're zoomed in (or use bigger browser text), so setup first offers bigger text. */
export function stepsFor(a: Pick<Answers, "calm">, calendar: boolean, textSize = false): Step[] {
  return [
    ...(textSize ? (["textSize"] as const) : []),
    "food", "presents", "travel", "name", "gender", "habits", "calm",
    ...(a.calm ? (["colors"] as const) : []),
    "today",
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

/** The Today sections setup asks about. Tasks and the calendar are always on. */
export const DAILY_CHOICES: { key: BuiltinKey; label: string; note: string }[] = [
  { key: "gratitude", label: "Gratitude", note: "What you're grateful for today" },
  { key: "start", label: "Start of the day", note: "When your day began" },
  { key: "sleep", label: "Sleep", note: "How you slept" },
  { key: "vitamins", label: "Vitamins", note: "Tick off the ones you took" },
  { key: "screenTime", label: "Screen time", note: "Time on your phone" },
  { key: "steps", label: "Steps", note: "Steps you walked" },
  { key: "notes", label: "Diary", note: "A few lines about the day" },
];

export type BodyKey = "water" | "bowel";
export const BODY_CHOICES: { key: BodyKey; label: string; note: string }[] = [
  { key: "water", label: "Water", note: "Tap a glass each time you drink" },
  { key: "bowel", label: "Bowel movements", note: "A quick tick, private to you" },
];

/** Pre-ticked on the Today question: everything, or just gratitude for a calm planner. */
export const defaultDaily = (calm: boolean): BuiltinKey[] => (calm ? ["gratitude"] : DAILY_CHOICES.map((c) => c.key));

/** What a calm Today leaves out: just gratitude, calendar and tasks (and Practices, with habits). */
const CALM_HIDDEN: BuiltinKey[] = ["start", "sleep", "vitamins", "screenTime", "steps", "notes"];

/** What to save when setup finishes. `current` matters when setup is run again. */
export function onboardingSetup(a: Answers, current: { calm: boolean; layout: DailyLayout } = { calm: false, layout: parseLayout(null) }) {
  // The shared shopping list lives on the Family page (with the family to-dos); Food shows the same
  // list too, but only if they chose Food.
  const food = a.food;
  // Calm: everything but Week, Today and the + button sits under "More".
  const menu: MenuPage[] = a.calm ? ["clipboard"] : [...DEFAULT_MENU, ...(food ? (["food"] as const) : []), ...(a.presents ? (["presents"] as const) : [])];
  // Their own journal fields always stay. Leaving calm brings the hidden sections back.
  // Practices (habits) shows when there are habits, or when not calm (as before).
  const practices: BuiltinKey[] = a.calm && !a.habits.length ? ["practices"] : [];
  const layout: DailyLayout = a.daily
    ? { ...current.layout, hidden: [...DAILY_CHOICES.map((c) => c.key).filter((k) => !a.daily!.includes(k)), ...practices] }
    : a.calm
      ? { ...current.layout, hidden: [...CALM_HIDDEN, ...practices] }
      : current.calm ? { ...current.layout, hidden: [] } : current.layout;
  return {
    name: a.name.trim().slice(0, 80),
    gender: a.gender,
    food,
    presents: a.presents,
    travel: a.travel,
    family: a.shareFamily || a.shareShopping,
    calm: a.calm,
    menu,
    layout,
    habits: a.habits,
    /** null: not asked, so leave tracking as it is. */
    body: a.body ? { water: a.body.includes("water"), bowel: a.body.includes("bowel") } : null,
    /** null: not asked, so leave their colours alone. */
    colors: a.calm ? { value: a.colors, on: hasAreaColors(a.colors) } : null,
  };
}
export type Setup = ReturnType<typeof onboardingSetup>;

/** The pages to list on the last screen. */
export const setupPages = (x: Pick<Setup, "food" | "presents" | "family"> & { travel?: boolean }) => [
  "Today", "Week", "12 weeks", ...(x.food ? ["Food"] : []), ...(x.presents ? ["Presents"] : []), ...(x.travel ? ["Travel"] : []), ...(x.family ? ["Family"] : []),
];
