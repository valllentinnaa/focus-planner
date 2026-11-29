// Every Sunday gets a "Weekly planning" task. The database adds it once per week (see
// migration 20261129200000_weekly_planning.sql), so asking again — another device, reopening the
// app, coming back to it on a new week — never makes a second one, and deleting it keeps it gone.
// From week 10 of a 12W cycle, "Plan the next 12 weeks" too (carried into each new week until done;
// see 20261129300000_cycle_planning.sql). That one isn't tied to the Sunday setting.
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";
import { env } from "@/lib/env";
import { mondayOf, toISO } from "@/lib/dates";
import { supabase } from "@/lib/supabase";

export function useWeeklyPlanning(ready: boolean, on: boolean) {
  const qc = useQueryClient();
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || env.demo) return;
    const ask = () => {
      const week = toISO(mondayOf(new Date()));
      if (asked.current === week) return;
      asked.current = week;
      const calls = [
        on ? supabase.rpc("ensure_weekly_planning" as never, { p_week: week } as never) : null,
        supabase.rpc("ensure_cycle_planning" as never, { p_week: week } as never),
      ];
      void Promise.all(calls).then((res) => {
        if (res.some((r) => r?.data)) void qc.invalidateQueries({ queryKey: ["tasks"] });
      });
    };
    ask();
    // An app left open over the weekend: check again when it comes back to the front.
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const onShow = () => document.visibilityState === "visible" && ask();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [ready, on, qc]);
}
