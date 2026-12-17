// Which life area a calendar event counts as (for the area colours).
// An event's own choice wins; then its calendar's (Settings); then a guess from the account:
// a personal Google address (gmail.com) reads as personal life, a company address as work life.
export type EventArea = "personal" | "work" | "development";

const PERSONAL_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

/** Guess from the Google account's address. */
export function guessArea(email: string | null | undefined): EventArea | null {
  const domain = (email ?? "").split("@")[1]?.trim().toLowerCase();
  if (!domain) return null;
  return PERSONAL_DOMAINS.has(domain) ? "personal" : "work";
}

/**
 * The key an event's own area is saved under: "<calendar>|<event>". A repeating event's
 * occurrences ("<id>_20261217T090000Z" or "<id>_20261217") share their series' key.
 */
export function eventAreaKey(eventKey: string): string {
  const bar = eventKey.indexOf("|");
  if (bar < 0) return eventKey;
  const id = eventKey.slice(bar + 1).replace(/_\d{8}(T\d{6}Z?)?$/, "");
  return `${eventKey.slice(0, bar)}|${id}`;
}

/** The calendar part of an event key. */
export const calendarOf = (eventKey: string) => eventKey.split("|")[0] ?? "";

export function eventArea(
  eventKey: string,
  own: ReadonlyMap<string, EventArea>,
  calendars: ReadonlyMap<string, { area: EventArea | null; email: string }>,
): EventArea | null {
  const mine = own.get(eventAreaKey(eventKey));
  if (mine) return mine;
  const cal = calendars.get(calendarOf(eventKey));
  if (!cal) return null;
  return cal.area ?? guessArea(cal.email);
}
