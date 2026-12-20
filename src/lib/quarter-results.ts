// The 12W results: what got done per life area, and how often each habit was kept.
import { AREAS, type Area, type GoalWithSteps } from "./quarter-goals";

export type AreaRecap = { area: Exclude<Area, "habits">; done: number; total: number; doneGoals: string[] };

/**
 * Goals per life area (habits apart): how many done of how many, and the done ones' text. A project's
 * written actions count too (each one done is something you finished), listed as "action · project".
 */
export function areaRecap(goals: (Pick<GoalWithSteps, "area" | "text" | "done"> & { steps?: Pick<GoalWithSteps["steps"][number], "text" | "done">[] })[]): AreaRecap[] {
  return AREAS.filter((a): a is AreaRecap["area"] => a !== "habits").map((area) => {
    const mine = goals.filter((g) => g.area === area && g.text.trim());
    const steps = mine.flatMap((g) => (g.steps ?? []).filter((st) => st.text.trim()).map((st) => ({ ...st, project: g.text.trim() })));
    const doneGoals = mine.filter((g) => g.done).map((g) => g.text.trim());
    const doneSteps = steps.filter((st) => st.done).map((st) => `${st.text.trim()} · ${st.project}`);
    return { area, done: doneGoals.length + doneSteps.length, total: mine.length + steps.length, doneGoals: [...doneGoals, ...doneSteps] };
  });
}

/** Whole weeks of the cycle lived so far (1–12). */
export function weeksLived(cycleStartISO: string, today: Date): number {
  const start = new Date(`${cycleStartISO}T00:00:00`);
  const days = Math.floor((today.getTime() - start.getTime()) / 86400000) + 1;
  return Math.min(12, Math.max(1, Math.ceil(days / 7)));
}

/** "About 3× a week" — roughly how often a habit was done over the weeks lived. */
export function habitPace(timesDone: number, weeks: number): string {
  if (timesDone <= 0) return "Not ticked off yet";
  const perWeek = timesDone / Math.max(1, weeks);
  if (perWeek >= 6.5) return "Almost every day";
  if (perWeek >= 0.75) return `About ${Math.round(perWeek)}× a week`;
  return `${timesDone}× in ${weeks} weeks`;
}

/**
 * The habits step celebrates what was done: every time you showed up, the habits kept at least
 * about weekly ("became part of your week"), and the ones you did at all, most kept first.
 */
export function habitTotals<H extends { times: number }>(habits: H[], weeks: number) {
  const kept = habits.filter((h) => h.times > 0).sort((a, b) => b.times - a.times);
  return {
    total: kept.reduce((n, h) => n + h.times, 0),
    adopted: kept.filter((h) => h.times / Math.max(1, weeks) >= 0.75).length,
    kept,
  };
}
