import type { GoalRow, GoalStepRow } from "./database.types";

export type Area = GoalRow["area"];
export type WeekArea = "personal" | "work" | "development";

/** 12W column → Week life area. Habits live with Personal life. */
export const AREA_FOR: Record<Area, WeekArea> = {
  personal: "personal",
  work: "work",
  development: "development",
  habits: "personal",
};

export const AREAS: Area[] = ["personal", "work", "development", "habits"];

export const AREA_LABELS: Record<Area, string> = {
  personal: "Personal Life",
  work: "Work Life",
  development: "Personal Development",
  habits: "Habits",
};

export type GoalWithSteps = GoalRow & { steps: GoalStepRow[] };

/** Picks: plain goal id → true, or project id → selected step ids. Returns lines per area. */
export function linesFromPicks(
  goals: GoalWithSteps[],
  goalPicks: Set<string>,
  stepPicks: Set<string>,
): Record<WeekArea, string[]> {
  const out: Record<WeekArea, string[]> = { personal: [], work: [], development: [] };
  for (const g of goals) {
    if (!g.text.trim()) continue;
    if (g.is_project && g.steps.some((s) => stepPicks.has(s.id))) {
      for (const s of g.steps) {
        if (stepPicks.has(s.id) && s.text.trim())
          out[AREA_FOR[g.area]].push(`${g.text.trim()} → ${s.text.trim()}`);
      }
    } else if (goalPicks.has(g.id)) {
      // A habit goes to its own life area when it has one.
      out[g.area === "habits" && g.habit_area ? g.habit_area : AREA_FOR[g.area]].push(g.text.trim());
    }
  }
  return out;
}

/** A goal set aside for the next 12W (→ on a life-area goal; habits marked → stay active). */
export const isPostponed = (g: Pick<GoalRow, "area" | "carry_next" | "done">) => g.area !== "habits" && g.carry_next && !g.done;

/** Goals to offer for this week: written, open, not postponed. */
export const pickableGoals = (goals: GoalWithSteps[]) => goals.filter((g) => g.text.trim() && !g.done && !isPostponed(g));

/** Does the quarter still have something open worth prompting about? */
export function hasOpenGoals(goals: GoalWithSteps[]) {
  return pickableGoals(goals).length > 0;
}

/**
 * The new-week prompt only opens while you are looking at the Week page. The Week page stays
 * mounted in the background, so without `focused` it popped up over 12W the moment the first
 * goal was typed there. Habits that go into every week by themselves leave nothing to pick, so
 * a 12W with only those (e.g. ticked during first-run setup) doesn't open it.
 */
export function newWeekPromptOpen(o: {
  enabled: boolean;
  focused: boolean;
  loading: boolean;
  hasQuarter: boolean;
  goals: GoalWithSteps[];
  dismissed: boolean;
  /** Settings → habits go into every week automatically. */
  habitsAuto?: boolean;
}) {
  const toPick = o.habitsAuto ? o.goals.filter((g) => g.area !== "habits" || g.habit_quiet) : o.goals;
  return o.enabled && o.focused && !o.loading && o.hasQuarter && !o.dismissed && hasOpenGoals(toPick);
}
