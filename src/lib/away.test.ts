import { activeOf, awayInWeek, awayOn, awayWeek, vacationSuggestions, type AwayPeriod } from "./away";
import type { CalendarEvent } from "./calendar-events";

const p: AwayPeriod = { id: "a", kind: "vacation", start_date: "2027-01-05", end_date: "2027-01-12", title: "", source_key: null };
const ev = (o: Partial<CalendarEvent>): CalendarEvent => ({ key: "c|1", title: "Vacation", start: "2027-02-01", end: "2027-02-06", allDay: true, calendar: "", color: "", link: null, ...o });

describe("vacation mode", () => {
  it("knows which days and weeks you're away", () => {
    expect(awayOn([p], "2027-01-05")?.id).toBe("a");
    expect(awayOn([p], "2027-01-13")).toBeNull();
    expect(awayWeek([p], "2027-01-04")?.id).toBe("a"); // Tue–Sun: 6 days
    expect(awayWeek([p], "2027-01-11")).toBeNull(); // Mon–Tue: 2 days
    expect(awayInWeek([p], "2027-01-11")?.id).toBe("a");
  });
  it("spots time off in the calendar (all-day end is exclusive)", () => {
    const s = vacationSuggestions([ev({}), ev({ key: "c|2", title: "Dentist" }), ev({ key: "c|3", title: "Отпуск", start: "2027-03-01", end: "2027-03-03" }), ev({ key: "x#holiday@group.v.calendar.google.com|9", title: "Bank holiday" }), ev({ key: "c|4", title: "Day off", start: "2027-04-01", end: "2027-04-02" })], [], new Set(), "2027-01-01");
    expect(s.map((x) => [x.start, x.end])).toEqual([["2027-02-01", "2027-02-05"], ["2027-03-01", "2027-03-02"]]);
  });
  it("skips covered, waved away and past ones", () => {
    expect(vacationSuggestions([ev({ start: "2027-01-06", end: "2027-01-08" })], [p], new Set(), "2027-01-01")).toEqual([]);
    expect(vacationSuggestions([ev({})], [], new Set(["c|1"]), "2027-01-01")).toEqual([]);
    expect(vacationSuggestions([ev({})], [], new Set(), "2027-03-01")).toEqual([]);
  });
});

describe("open-ended modes", () => {
  const open = { id: "o", kind: "travel" as const, start_date: "2027-01-04", end_date: null, title: "", source_key: null };
  it("runs on with no end date", () => {
    expect(awayOn([open], "2027-06-01")?.id).toBe("o");
    expect(awayOn([open], "2027-01-03")).toBeNull();
  });
  it("covers whole weeks after it starts", () => expect(awayWeek([open], "2027-02-01")?.id).toBe("o"));
  it("finds the active mode by kind", () => {
    expect(activeOf([open], "travel", "2027-01-05")?.id).toBe("o");
    expect(activeOf([open], "vacation", "2027-01-05")).toBeNull();
  });
});
