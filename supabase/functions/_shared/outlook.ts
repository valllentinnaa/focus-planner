// Pure helpers for Outlook / Microsoft 365 calendars (Microsoft Graph), shared by the edge function
// and the app's tests. No I/O here.
// Self-contained (no imports) so the app's tests and type check load it as is.

type NewEvent = {
  title: string;
  date: string;
  allDay: boolean;
  time?: string | null;
  minutes?: number | null;
  timeZone?: string | null;
  location?: string | null;
  description?: string | null;
};

const pad = (n: number) => String(n).padStart(2, "0");
/** Wall-clock date + time plus minutes (same as calendar-write's). */
function addMinutes(date: string, time: string, minutes: number) {
  const [y, mo, d] = date.split("-").map(Number) as [number, number, number];
  const [h, mi] = time.split(":").map(Number) as [number, number];
  const t = new Date(Date.UTC(y, mo - 1, d, h, mi) + minutes * 60_000);
  return { date: `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`, time: `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}` };
}

export const MS_AUTH = "https://login.microsoftonline.com/common/oauth2/v2.0/authorize";
export const MS_TOKEN = "https://login.microsoftonline.com/common/oauth2/v2.0/token";
export const GRAPH = "https://graph.microsoft.com/v1.0";
/** Read-only unless the user allows adding/deleting (then Calendars.ReadWrite, asked for only then). */
export const MS_READ_SCOPES = ["openid", "email", "profile", "offline_access", "User.Read", "Calendars.Read"];
export const MS_WRITE_SCOPE = "Calendars.ReadWrite";

/** Did Microsoft grant event writing? (`scope` from the token response, space-separated.) */
export function msHasWriteScope(scope: unknown): boolean {
  if (typeof scope !== "string") return false;
  return scope.split(/\s+/).some((s) => s.toLowerCase().endsWith("calendars.readwrite"));
}

export type MsCalendar = { id: string; name?: string; hexColor?: string; canEdit?: boolean; isDefaultCalendar?: boolean };
export type MsEvent = {
  id: string;
  subject?: string;
  isAllDay?: boolean;
  isCancelled?: boolean;
  isOrganizer?: boolean;
  webLink?: string;
  showAs?: string;
  responseStatus?: { response?: string };
  // With `Prefer: outlook.timezone="UTC"`: "2026-12-24T09:00:00.0000000" in UTC (no "Z").
  start?: { dateTime?: string; timeZone?: string };
  end?: { dateTime?: string; timeZone?: string };
};

const utc = (s: string | undefined) => (s ? `${s.replace(/\.\d+$/, "")}${/Z|[+-]\d\d:\d\d$/.test(s) ? "" : "Z"}` : undefined);

/** A Graph event in the app's shape (the same shape Google events take). */
export function msToAppEvent(ev: MsEvent, cal: { calendar_id: string; summary: string; color: string }, account: string, canEdit: boolean) {
  const allDay = !!ev.isAllDay;
  return {
    key: `${cal.calendar_id}|${ev.id}`,
    title: (ev.subject?.trim() || "(busy)").slice(0, 300),
    // All-day: the date part (Graph sends midnight to midnight; end is the next day, like Google).
    start: allDay ? ev.start?.dateTime?.slice(0, 10) : utc(ev.start?.dateTime),
    end: allDay ? ev.end?.dateTime?.slice(0, 10) : utc(ev.end?.dateTime),
    allDay,
    calendar: cal.summary,
    color: cal.color,
    link: ev.webLink ?? null,
    account,
    canEdit,
    organizer: ev.isOrganizer !== false,
  };
}

/** Skip cancelled events and ones you declined (as with Google). */
export const msShowEvent = (ev: MsEvent) => !ev.isCancelled && ev.responseStatus?.response !== "declined";

/**
 * The Graph body for a new event, from the same input the Google one takes (already validated by
 * newEventBody). `teams` asks for a Teams meeting link (work and school accounts).
 */
export function msEventBody(e: NewEvent & { meet?: boolean }, teams: boolean) {
  const tz = typeof e.timeZone === "string" && e.timeZone ? e.timeZone : "UTC";
  const location = typeof e.location === "string" ? e.location.trim() : "";
  const description = typeof e.description === "string" ? e.description.trim() : "";
  const base = {
    subject: e.title.trim(),
    ...(location ? { location: { displayName: location } } : {}),
    ...(description ? { body: { contentType: "text", content: description } } : {}),
    ...(teams ? { isOnlineMeeting: true, onlineMeetingProvider: "teamsForBusiness" } : {}),
  };
  if (e.allDay) {
    const next = addMinutes(e.date, "00:00", 24 * 60).date;
    return { ...base, isAllDay: true, start: { dateTime: `${e.date}T00:00:00`, timeZone: tz }, end: { dateTime: `${next}T00:00:00`, timeZone: tz } };
  }
  const end = addMinutes(e.date, e.time as string, e.minutes ?? 60);
  return { ...base, start: { dateTime: `${e.date}T${e.time}:00`, timeZone: tz }, end: { dateTime: `${end.date}T${end.time}:00`, timeZone: tz } };
}

/** The account id and address from Microsoft's id_token claims. */
export function msIdentity(claims: { oid?: string; sub?: string; tid?: string; email?: string; preferred_username?: string }) {
  const id = claims.oid ?? claims.sub;
  if (!id) return null;
  return { sub: `ms:${claims.tid ?? "common"}:${id}`, email: (claims.email ?? claims.preferred_username ?? "").slice(0, 320) };
}
