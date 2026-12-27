// Pure helpers for adding / deleting Google Calendar events (shared by the edge function and the
// app's tests). No I/O here.

export const WRITE_SCOPE = "https://www.googleapis.com/auth/calendar.events";
/** Full calendar access also allows writing events. */
const FULL_SCOPE = "https://www.googleapis.com/auth/calendar";

/** Did Google grant event writing? (`scope` from the token response, space-separated.) */
export function hasWriteScope(scope: unknown): boolean {
  if (typeof scope !== "string") return false;
  const granted = scope.split(/\s+/);
  return granted.includes(WRITE_SCOPE) || granted.includes(FULL_SCOPE);
}

/** Calendars you may add to / delete from. */
export const isWritableRole = (accessRole: unknown) => accessRole === "owner" || accessRole === "writer";

/** "<calendar id>|<event instance id>" → its parts. Event ids never hold "|", so split at the last one. */
export function splitEventKey(key: unknown): { calendarId: string; eventId: string } | null {
  if (typeof key !== "string" || key.length > 1200) return null;
  const at = key.lastIndexOf("|");
  if (at <= 0 || at === key.length - 1) return null;
  const calendarId = key.slice(0, at);
  const eventId = key.slice(at + 1);
  // Google event ids: base32hex letters, digits, "_" for a recurring instance. Outlook ids are
  // base64: also "-", "=", "+", "/".
  if (!/^[a-zA-Z0-9_\-=+/]{1,1024}$/.test(eventId)) return null;
  return { calendarId, eventId };
}

export type NewEvent = {
  title: string;
  date: string;
  allDay: boolean;
  time?: string | null;
  minutes?: number | null;
  timeZone?: string | null;
  /** Where (shown as the event's location in Google). */
  location?: string | null;
  /** The event's description. */
  description?: string | null;
  /** Ask Google for a Meet link (needs conferenceDataVersion=1 on the request). */
  meet?: boolean;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const pad = (n: number) => String(n).padStart(2, "0");

/** A real calendar date (rejects 2026-02-30). */
function validDate(iso: string) {
  if (!DATE.test(iso)) return false;
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** Wall-clock date + time plus minutes (crosses midnight correctly; no time zone maths needed). */
export function addMinutes(date: string, time: string, minutes: number) {
  const [y, mo, d] = date.split("-").map(Number) as [number, number, number];
  const [h, mi] = time.split(":").map(Number) as [number, number];
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi) + minutes * 60_000);
  return { date: `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`, time: `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}` };
}

function validTimeZone(tz: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** The Google event body for a new event, or an error message for bad input. */
export function newEventBody(e: NewEvent): { body: Record<string, unknown>; meet: boolean } | { error: string } {
  const made = timing(e);
  if ("error" in made) return made;
  const location = typeof e.location === "string" ? e.location.trim() : "";
  const description = typeof e.description === "string" ? e.description.trim() : "";
  if (location.length > 500) return { error: "Bad location" };
  if (description.length > 8000) return { error: "Bad description" };
  const meet = e.meet === true;
  return {
    meet,
    body: {
      ...made.body,
      ...(location ? { location } : {}),
      ...(description ? { description } : {}),
      // requestId: any unique string; Google makes the Meet link and returns it on the event.
      ...(meet ? { conferenceData: { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } } } : {}),
    },
  };
}

function timing(e: NewEvent): { body: Record<string, unknown> } | { error: string } {
  const title = typeof e.title === "string" ? e.title.trim() : "";
  if (!title || title.length > 300) return { error: "Bad title" };
  if (typeof e.date !== "string" || !validDate(e.date)) return { error: "Bad date" };
  if (e.allDay) {
    const next = addMinutes(e.date, "00:00", 24 * 60).date;
    return { body: { summary: title, start: { date: e.date }, end: { date: next } } };
  }
  if (typeof e.time !== "string" || !TIME.test(e.time)) return { error: "Bad time" };
  const minutes = e.minutes ?? 60;
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 24 * 60) return { error: "Bad length" };
  if (typeof e.timeZone !== "string" || e.timeZone.length > 100 || !validTimeZone(e.timeZone)) return { error: "Bad time zone" };
  const end = addMinutes(e.date, e.time, minutes);
  return {
    body: {
      summary: title,
      start: { dateTime: `${e.date}T${e.time}:00`, timeZone: e.timeZone },
      end: { dateTime: `${end.date}T${end.time}:00`, timeZone: e.timeZone },
    },
  };
}
