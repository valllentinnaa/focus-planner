import { splitEventKey } from "../../supabase/functions/_shared/calendar-write";
import { msEventBody, msHasWriteScope, msIdentity, msShowEvent, msToAppEvent } from "../../supabase/functions/_shared/outlook";

const cal = { calendar_id: "AAMkADcal=", summary: "Calendar", color: "#0078d4" };

describe("Outlook calendar helpers", () => {
  it("reads Microsoft's granted scopes", () => {
    expect(msHasWriteScope("openid email Calendars.Read")).toBe(false);
    expect(msHasWriteScope("https://graph.microsoft.com/Calendars.ReadWrite https://graph.microsoft.com/User.Read")).toBe(true);
    expect(msHasWriteScope(undefined)).toBe(false);
  });

  it("Outlook event keys split back (base64 ids)", () => {
    const id = "AAMkAGI2TG93AAA+/x=";
    expect(splitEventKey(`${cal.calendar_id}|${id}`)).toEqual({ calendarId: cal.calendar_id, eventId: id });
    expect(splitEventKey("cal|../x")).toBeNull();
  });

  it("timed events come back in UTC like Google's", () => {
    const e = msToAppEvent(
      { id: "E1", subject: "Standup", start: { dateTime: "2026-12-28T09:00:00.0000000" }, end: { dateTime: "2026-12-28T09:15:00.0000000" }, webLink: "https://outlook.live.com/x" },
      cal,
      "a@outlook.com",
      true,
    );
    expect(e).toMatchObject({ key: "AAMkADcal=|E1", title: "Standup", start: "2026-12-28T09:00:00Z", end: "2026-12-28T09:15:00Z", allDay: false, canEdit: true, organizer: true });
    expect(new Date(e.start!).toISOString()).toBe("2026-12-28T09:00:00.000Z");
  });

  it("all-day events use dates; no title shows as busy", () => {
    const e = msToAppEvent({ id: "E2", isAllDay: true, start: { dateTime: "2026-12-31T00:00:00.0000000" }, end: { dateTime: "2027-01-01T00:00:00.0000000" } }, cal, "a", false);
    expect(e).toMatchObject({ start: "2026-12-31", end: "2027-01-01", allDay: true, title: "(busy)", canEdit: false });
  });

  it("skips cancelled and declined events", () => {
    expect(msShowEvent({ id: "1" })).toBe(true);
    expect(msShowEvent({ id: "1", isCancelled: true })).toBe(false);
    expect(msShowEvent({ id: "1", responseStatus: { response: "declined" } })).toBe(false);
  });

  it("builds new events, with a Teams link when asked", () => {
    const timed = msEventBody({ title: " Call ", date: "2026-12-28", allDay: false, time: "23:30", minutes: 60, timeZone: "Europe/Sofia", location: "Office", meet: true }, true);
    expect(timed).toMatchObject({
      subject: "Call",
      start: { dateTime: "2026-12-28T23:30:00", timeZone: "Europe/Sofia" },
      end: { dateTime: "2026-12-29T00:30:00", timeZone: "Europe/Sofia" },
      location: { displayName: "Office" },
      isOnlineMeeting: true,
      onlineMeetingProvider: "teamsForBusiness",
    });
    const allDay = msEventBody({ title: "Trip", date: "2026-12-31", allDay: true, timeZone: "Europe/Sofia" }, false);
    expect(allDay).toMatchObject({ isAllDay: true, start: { dateTime: "2026-12-31T00:00:00" }, end: { dateTime: "2027-01-01T00:00:00" } });
    expect(allDay).not.toHaveProperty("isOnlineMeeting");
  });

  it("account identity from the id token", () => {
    expect(msIdentity({ oid: "o1", tid: "t1", preferred_username: "a@contoso.com" })).toEqual({ sub: "ms:t1:o1", email: "a@contoso.com" });
    expect(msIdentity({})).toBeNull();
  });
});
