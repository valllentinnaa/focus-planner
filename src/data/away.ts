// Vacation mode: your away dates, and what's true today.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { awayInWeek, awayOn, awayWeek, type AwayPeriod } from "@/lib/away";
import { toISO } from "@/lib/dates";
import { useItems } from "./items";

export function useAway() {
  const list = useItems({ table: "away_periods", filters: {}, orderBy: ["start_date"] });
  const periods: AwayPeriod[] = list.items;
  const today = toISO(new Date());
  return {
    periods,
    loading: list.loading,
    /** Away today. */
    now: awayOn(periods, today),
    on: (iso: string) => awayOn(periods, iso),
    /** Away for most of the week: the simple week. */
    week: (mondayISO: string) => awayWeek(periods, mondayISO),
    /** Away any day of the week: the strip. */
    inWeek: (mondayISO: string) => awayInWeek(periods, mondayISO),
    add: (p: { start_date: string; end_date: string; title?: string; source_key?: string | null; kind?: "vacation" | "travel" }) =>
      list.add({ kind: "vacation", title: "", source_key: null, ...p }),
    update: (id: string, change: Partial<Pick<AwayPeriod, "start_date" | "end_date" | "title">>) => list.update(id, change),
    remove: list.remove,
  };
}

const DISMISSED = "fp.awayDismissed";

/** Calendar suggestions waved away (by event), remembered on this device. */
export function useDismissedAway() {
  const [keys, setKeys] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    AsyncStorage.getItem(DISMISSED)
      .then((v) => setKeys(new Set(v ? (JSON.parse(v) as string[]) : [])))
      .catch(() => undefined);
  }, []);
  const dismiss = (key: string) =>
    setKeys((cur) => {
      const next = new Set(cur).add(key);
      AsyncStorage.setItem(DISMISSED, JSON.stringify([...next].slice(-100))).catch(() => undefined);
      return next;
    });
  return { keys, dismiss };
}
