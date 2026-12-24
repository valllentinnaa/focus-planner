// Modes (vacation, travelling): which days you're away, and spotting a vacation in your Google Calendar.
import { addDays } from "date-fns";
import type { CalendarEvent } from "./calendar-events";
import { fromISO, toISO } from "./dates";

export type AwayKind = "vacation" | "travel";
/** end_date null: on until switched off. */
export type AwayPeriod = { id: string; kind: AwayKind; start_date: string; end_date: string | null; title: string; source_key: string | null; countries?: string[] };

/** The last day of a period (open-ended ones run on). */
export const lastDay = (p: Pick<AwayPeriod, "end_date">) => p.end_date ?? "9999-12-31";

/** The period covering a day (ISO), if any. */
export const awayOn = (periods: AwayPeriod[], iso: string) => periods.find((p) => p.start_date <= iso && iso <= lastDay(p)) ?? null;

/** The period covering most of a week (Mon ISO), if it covers at least 4 of its 7 days. */
export function awayWeek(periods: AwayPeriod[], mondayISO: string) {
  const days = Array.from({ length: 7 }, (_, i) => toISO(addDays(fromISO(mondayISO), i)));
  for (const p of periods) if (days.filter((d) => p.start_date <= d && d <= lastDay(p)).length >= 4) return p;
  return null;
}

/** Any day of the week away (for showing the strip). */
export function awayInWeek(periods: AwayPeriod[], mondayISO: string) {
  const sunday = toISO(addDays(fromISO(mondayISO), 6));
  return periods.find((p) => p.start_date <= sunday && lastDay(p) >= mondayISO) ?? null;
}

// Word edges that work for Cyrillic too (\b only knows Latin letters).
const VACATION = /(?<![\p{L}\p{N}])(vacation|vacay|holidays?|pto|ooo|out of office|time off|days? off|off work|annual leave|отпуск|ваканция|почивка)(?![\p{L}\p{N}])/iu;

/**
 * Calendar events that look like time off: an all-day (or multi-day) event titled like
 * "Vacation", "Holiday", "PTO", "OOO", "Отпуск". Returned as suggested periods (end inclusive),
 * earliest first, without ones already covered or waved away.
 */
export function vacationSuggestions(events: CalendarEvent[], periods: AwayPeriod[], dismissed: ReadonlySet<string>, todayISO: string) {
  const out: { key: string; title: string; start: string; end: string }[] = [];
  for (const e of events) {
    if (!VACATION.test(e.title) || dismissed.has(e.key)) continue;
    // Public holiday calendars ("Holidays in Bulgaria") aren't your time off.
    if (/#holiday@group\.v\.calendar\.google\.com/.test(e.key)) continue;
    const start = e.allDay ? e.start : toISO(new Date(e.start));
    // All-day ends are exclusive in Google; timed events must span at least a day to count.
    const end = e.allDay ? toISO(addDays(fromISO(e.end || e.start), e.end ? -1 : 0)) : toISO(new Date(e.end));
    // At least two days: a single day off doesn't need a different planner.
    if (end <= start) continue;
    if (end < todayISO) continue;
    if (periods.some((p) => p.source_key === e.key || (p.start_date <= start && end <= lastDay(p)))) continue;
    if (out.some((o) => o.start === start && o.end === end)) continue;
    out.push({ key: e.key, title: e.title, start, end });
  }
  return out.sort((a, b) => a.start.localeCompare(b.start));
}

/** The period of a kind that's on today, if any. */
export const activeOf = (periods: AwayPeriod[], kind: AwayKind, todayISO: string) =>
  periods.find((p) => p.kind === kind && p.start_date <= todayISO && todayISO <= lastDay(p)) ?? null;
