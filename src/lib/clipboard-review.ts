// "Book a time to go through your Clipboard?" — shown on the Week when the Clipboard is long,
// at most twice a month (two weeks after the last answer, yes or not now).
import { differenceInCalendarDays } from "date-fns";
import { fromISO } from "./dates";

/** Open Clipboard lines above which the nudge shows. */
export const CLIPBOARD_REVIEW_AT = 50;
/** Days between asks. */
export const CLIPBOARD_REVIEW_GAP = 14;

export function clipboardReviewDue(openLines: number, lastAsked: string | null, today: Date) {
  if (openLines <= CLIPBOARD_REVIEW_AT) return false;
  return !lastAsked || differenceInCalendarDays(today, fromISO(lastAsked)) >= CLIPBOARD_REVIEW_GAP;
}
