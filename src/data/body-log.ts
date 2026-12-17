// Water and bowel movements: one row per day (body_logs), and the 12-week totals.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays } from "date-fns";
import { useCallback, useMemo } from "react";
import { bodyTotals, DEFAULT_GLASS_ML, type BodyDay } from "@/lib/body-log";
import { fromISO, toISO } from "@/lib/dates";
import type { BodyLogRow } from "@/lib/database.types";
import { rawDb } from "@/lib/supabase";
import { useUserId } from "./auth";
import { useDocument } from "./document";

const toDay = (r: Pick<BodyLogRow, "water_glasses" | "glass_ml" | "bowel_movements">): BodyDay => ({
  glasses: r.water_glasses,
  glassMl: r.glass_ml,
  bowel: r.bowel_movements,
});

/** One day's counts. A day with no water yet takes the current glass size. */
export function useBodyLog(day: string, glassMl: number, enabled: boolean) {
  const { doc, patch, error } = useDocument<"body_logs", BodyDay>({
    table: "body_logs",
    keyColumn: "day",
    keyValue: day,
    enabled,
    fromRow: (r) => (r ? toDay(r) : { glasses: 0, glassMl: DEFAULT_GLASS_ML, bowel: 0 }),
    toRow: (d) => ({ water_glasses: d.glasses, glass_ml: d.glassMl, bowel_movements: d.bowel }),
  });
  return {
    glasses: doc.glasses,
    bowel: doc.bowel,
    waterMl: doc.glasses * doc.glassMl,
    error,
    setGlasses: (glasses: number) => patch((cur) => ({ ...cur, glasses, glassMl: cur.glasses ? cur.glassMl : glassMl })),
    setBowel: (bowel: number) => patch({ bowel }),
  };
}

/** A new glass size also applies to what's already logged today; earlier days keep theirs. */
export function useResizeTodaysGlasses() {
  const userId = useUserId();
  const qc = useQueryClient();
  return useCallback(
    async (glassMl: number) => {
      if (!userId) return;
      await rawDb.from("body_logs").update({ glass_ml: glassMl }).eq("user_id", userId).eq("day", toISO(new Date()));
      await qc.invalidateQueries({ queryKey: ["body_logs", userId] });
    },
    [qc, userId],
  );
}

/** Totals for a 12W cycle: its 12 weeks, or up to today if it's still open after that. */
export function useBodyTotals(cycleStart: string, enabled: boolean) {
  const userId = useUserId();
  const end = toISO(addDays(fromISO(cycleStart), 83));
  const today = toISO(new Date());
  const to = end > today ? end : today;
  const q = useQuery({
    // "range": refreshed whenever a day is saved (see useDocument).
    queryKey: ["body_logs", userId, "range", cycleStart, to],
    enabled: !!userId && enabled,
    queryFn: async () => {
      const { data, error } = await rawDb
        .from("body_logs")
        .select("water_glasses, glass_ml, bowel_movements")
        .eq("user_id", userId!)
        .gte("day", cycleStart)
        .lte("day", to);
      if (error) throw error;
      return ((data ?? []) as BodyLogRow[]).map(toDay);
    },
  });
  const totals = useMemo(() => bodyTotals(q.data ?? []), [q.data]);
  return { ...totals, ready: q.isSuccess };
}
