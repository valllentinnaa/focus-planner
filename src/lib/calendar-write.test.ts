import { addMinutes, hasWriteScope, isWritableRole, newEventBody, splitEventKey } from "../../supabase/functions/_shared/calendar-write";

describe("hasWriteScope", () => {
  it("reads Google's granted scopes", () => {
    expect(hasWriteScope("openid email https://www.googleapis.com/auth/calendar.readonly")).toBe(false);
    expect(hasWriteScope("openid https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly")).toBe(true);
    expect(hasWriteScope("https://www.googleapis.com/auth/calendar")).toBe(true);
    expect(hasWriteScope(undefined)).toBe(false);
  });
  it("only owner / writer calendars", () => {
    expect(isWritableRole("owner")).toBe(true);
    expect(isWritableRole("writer")).toBe(true);
    expect(isWritableRole("reader")).toBe(false);
  });
});

describe("splitEventKey", () => {
  it("splits at the last |", () => {
    expect(splitEventKey("me@gmail.com|abc123_20261217T100000Z")).toEqual({ calendarId: "me@gmail.com", eventId: "abc123_20261217T100000Z" });
    expect(splitEventKey("a|b|c9")).toEqual({ calendarId: "a|b", eventId: "c9" });
  });
  it("rejects anything odd", () => {
    for (const k of ["", "|x", "cal|", "cal|../x", "cal|a b", 5, null]) expect(splitEventKey(k)).toBeNull();
  });
});

describe("newEventBody", () => {
  it("location, description and a Meet link", () => {
    const r = newEventBody({ title: "Sync", date: "2026-12-31", allDay: true, location: " Office ", description: "Agenda", meet: true });
    expect("body" in r && r.body.location).toBe("Office");
    expect("body" in r && r.body.description).toBe("Agenda");
    expect("body" in r && (r.body.conferenceData as { createRequest: { conferenceSolutionKey: { type: string } } }).createRequest.conferenceSolutionKey.type).toBe("hangoutsMeet");
    expect("meet" in r && r.meet).toBe(true);
  });
  it("all-day: end is the next day", () => {
    expect(newEventBody({ title: " Dentist ", date: "2026-12-31", allDay: true })).toEqual({ meet: false, body: { summary: "Dentist", start: { date: "2026-12-31" }, end: { date: "2027-01-01" } } });
  });
  it("timed: wall-clock times in the zone, across midnight", () => {
    expect(newEventBody({ title: "Late call", date: "2026-12-17", allDay: false, time: "23:30", minutes: 60, timeZone: "Europe/Sofia" })).toEqual({
      meet: false,
      body: {
        summary: "Late call",
        start: { dateTime: "2026-12-17T23:30:00", timeZone: "Europe/Sofia" },
        end: { dateTime: "2026-12-18T00:30:00", timeZone: "Europe/Sofia" },
      },
    });
  });
  it("rejects bad input", () => {
    expect(newEventBody({ title: "", date: "2026-12-17", allDay: true })).toEqual({ error: "Bad title" });
    expect(newEventBody({ title: "x", date: "2026-02-30", allDay: true })).toEqual({ error: "Bad date" });
    expect(newEventBody({ title: "x", date: "2026-12-17", allDay: false, time: "25:00", timeZone: "Europe/Sofia" })).toEqual({ error: "Bad time" });
    expect(newEventBody({ title: "x", date: "2026-12-17", allDay: false, time: "10:00", minutes: 2, timeZone: "Europe/Sofia" })).toEqual({ error: "Bad length" });
    expect(newEventBody({ title: "x", date: "2026-12-17", allDay: false, time: "10:00", timeZone: "Mars/Base" })).toEqual({ error: "Bad time zone" });
  });
  it("adds minutes over a month end", () => {
    expect(addMinutes("2026-01-31", "23:00", 120)).toEqual({ date: "2026-02-01", time: "01:00" });
  });
});
