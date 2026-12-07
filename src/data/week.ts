import { useDocument } from "./document";

export type WeekDoc = {
  focus: string;
  notes: string;
  promptDismissed: boolean;
  /** The Sunday "Week N, completed" review was shown for this week. */
  reviewSeen: boolean;
  /** The task this week's focus is (tick either, both are done). */
  focusTaskId: string | null;
  /** Done state of a typed focus that isn't linked to a task. */
  focusDone: boolean;
  /** Habits picked for this week (used when habits aren't automatic). */
  habitsPicked: string[];
};

export const emptyWeek = (): WeekDoc => ({ focus: "", notes: "", promptDismissed: false, reviewSeen: false, focusTaskId: null, focusDone: false, habitsPicked: [] });

export function useWeek(weekStart: string) {
  return useDocument<"weeks", WeekDoc>({
    table: "weeks",
    keyColumn: "week_start",
    keyValue: weekStart,
    fromRow: (r) =>
      r
        ? {
            focus: r.focus,
            notes: r.notes,
            promptDismissed: r.prompt_dismissed,
            reviewSeen: r.review_seen ?? false,
            focusTaskId: r.focus_task_id ?? null,
            focusDone: r.focus_done ?? false,
            habitsPicked: r.habits_picked ?? [],
          }
        : emptyWeek(),
    toRow: (w) => ({
      focus: w.focus,
      notes: w.notes,
      prompt_dismissed: w.promptDismissed,
      review_seen: w.reviewSeen,
      focus_task_id: w.focusTaskId,
      focus_done: w.focusDone,
      habits_picked: w.habitsPicked,
    }),
  });
}
