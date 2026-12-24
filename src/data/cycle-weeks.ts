// The weeks you completed ("Complete week") in the current 12W: they're what counts toward the 12.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { cycleWeek, type CycleWeek } from "@/lib/cycle-weeks";
import { weekKey } from "@/lib/dates";
import { rawDb } from "@/lib/supabase";
import { useUserId } from "./auth";
import { useCurrentQuarter } from "./quarter";

const KEY = "cycle-weeks";

export function useCompletedWeeks(startISO: string | null | undefined) {
  const userId = useUserId();
  const qc = useQueryClient();
  const queryKey = useMemo(() => [KEY, userId, startISO] as const, [userId, startISO]);
  const q = useQuery({
    queryKey,
    enabled: !!userId && !!startISO,
    queryFn: async () => {
      const { data, error } = await rawDb.from("weeks").select("week_start").eq("review_seen", true).gte("week_start", startISO!);
      if (error) throw error;
      return (data ?? []).map((r: { week_start: string }) => r.week_start);
    },
  });
  /** Right away after "Complete week" / "Reopen" (the save itself goes through the week doc). */
  const mark = useCallback(
    (week: string, done: boolean) => {
      qc.setQueriesData<string[]>({ queryKey: [KEY, userId] }, (old) =>
        old ? (done ? [...new Set([...old, week])] : old.filter((w) => w !== week)) : old,
      );
    },
    [qc, userId],
  );
  return { weeks: q.data ?? [], loading: q.isPending && !!startISO, mark };
}

/** Which week of the current 12W a week is (see cycleWeek). */
export function useCycleWeek(weekISO: string): CycleWeek | null {
  const { quarter } = useCurrentQuarter();
  const { weeks } = useCompletedWeeks(quarter?.start_date);
  if (!quarter) return null;
  return cycleWeek(weekISO, quarter.start_date, weeks, weekKey(new Date()));
}
