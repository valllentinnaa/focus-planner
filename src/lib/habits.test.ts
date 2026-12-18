import { cycleProgress, dueOn, leftToPlace, periodRange, scheduleKind, scheduleLabel, toggleDay, vitaminDue, vitaminPeriod, weekProgress, weeklyTarget } from "./habits";

const MWF = 1 | 4 | 16; // Mon, Wed, Fri

describe("schedules", () => {
  it("knows the kind and weekly target", () => {
    expect(scheduleKind({})).toBe("daily");
    expect(scheduleKind({ habit_days: MWF })).toBe("days");
    expect(scheduleKind({ habit_per_week: 3 })).toBe("perWeek");
    expect(weeklyTarget({})).toBe(7);
    expect(weeklyTarget({ habit_days: MWF })).toBe(3);
    expect(weeklyTarget({ habit_per_week: 2 })).toBe(2);
  });
  it("labels them in plain words", () => {
    expect(scheduleLabel({})).toBe("Every day");
    expect(scheduleLabel({ habit_days: MWF })).toBe("Mon · Wed · Fri");
    expect(scheduleLabel({ habit_days: 31 })).toBe("Weekdays");
    expect(scheduleLabel({ habit_days: 96 })).toBe("Weekends");
    expect(scheduleLabel({ habit_per_week: 3 })).toBe("3× a week");
  });
  it("toggles days but never leaves none", () => {
    expect(toggleDay(MWF, 1)).toBe(MWF | 2);
    expect(toggleDay(1, 0)).toBe(1);
    expect(toggleDay(null, 2)).toBe(4);
  });
});

describe("dueOn", () => {
  // 2026-11-23 is a Monday.
  it("chosen days: only on those weekdays", () => {
    expect(dueOn({ habit_days: MWF }, "2026-11-23")).toBe(true);
    expect(dueOn({ habit_days: MWF }, "2026-11-24")).toBe(false);
  });
  it("every day: always", () => expect(dueOn({}, "2026-11-24")).toBe(true));
  it("N a week: never in Practices — placed on days from the Week page", () => {
    expect(dueOn({ habit_per_week: 3 }, "2026-11-26")).toBe(false);
  });
  it("counts what's left in the habit's period", () => {
    const h = { id: "p", habit_per_week: 2, habit_period: "month" as const };
    const placed = [
      { habit_id: "p", task_date: "2026-11-03" },
      { habit_id: "p", task_date: "2026-12-01" },
    ];
    expect(leftToPlace(h, placed, periodRange("month", "2026-11-23", "2026-11-02"))).toBe(1);
    expect(periodRange("month", "2026-11-30", "2026-11-02")).toEqual({ from: "2026-12-01", to: "2026-12-31" }); // Thu 3 Dec
    expect(periodRange("cycle", "2026-11-23", "2026-11-02")).toEqual({ from: "2026-11-02", to: "2027-01-24" });
    expect(periodRange("week", "2026-11-23", "2026-11-02")).toEqual({ from: "2026-11-23", to: "2026-11-29" });
  });
  it("labels the period", () => {
    expect(scheduleLabel({ habit_per_week: 2, habit_period: "month" })).toBe("2× a month");
    expect(scheduleLabel({ habit_per_week: 5, habit_period: "cycle" })).toBe("5× in 12 weeks");
  });
  it("counts what's left to place this week", () => {
    const h = { id: "p", habit_per_week: 3 };
    expect(leftToPlace(h, [])).toBe(3);
    expect(leftToPlace(h, [{ habit_id: "p" }, { habit_id: "x" }, { habit_id: null }])).toBe(2);
    expect(leftToPlace(h, [{ habit_id: "p" }, { habit_id: "p" }, { habit_id: "p" }, { habit_id: "p" }])).toBe(0);
    expect(leftToPlace({ id: "d" }, [])).toBe(0);
  });
});

describe("progress", () => {
  const checks = ["2026-11-23", "2026-11-25", "2026-11-30", "2026-11-16"];
  it("this week counts Monday–Sunday", () => {
    expect(weekProgress({ habit_days: MWF }, checks, "2026-11-26")).toEqual({ done: 2, target: 3 });
  });
  it("12 weeks: chosen days are due only on those weekdays, from when the habit was made", () => {
    // Created Mon 16 Nov; today Thu 26 Nov → Mon16, Wed18, Fri20, Mon23, Wed25 = 5 due.
    const p = cycleProgress({ habit_days: MWF, created_at: "2026-11-16T08:00:00Z" }, checks, "2026-11-02", "2026-11-26");
    expect(p).toEqual({ done: 3, due: 5, percent: 60 });
  });
  it("12 weeks: N a week counts N per week, capped by days elapsed this week", () => {
    // From Mon 16 Nov: week 1 → 2, this week (Mon–Thu, 4 days) → 2 → due 4.
    const p = cycleProgress({ habit_per_week: 2, created_at: "2026-11-16T08:00:00Z" }, checks, "2026-11-02", "2026-11-26");
    expect(p).toEqual({ done: 3, due: 4, percent: 75 });
  });
  it("every day from the cycle start", () => {
    expect(cycleProgress({}, ["2026-11-02"], "2026-11-02", "2026-11-03")).toEqual({ done: 1, due: 2, percent: 50 });
  });
});

describe("no reminders", () => {
  const quiet = { habit_quiet: true, habit_days: null, habit_per_week: null };
  it("is never due and has no target", () => {
    expect(scheduleKind(quiet)).toBe("none");
    expect(dueOn(quiet, "2026-12-07")).toBe(false);
    expect(weeklyTarget(quiet)).toBe(0);
    expect(scheduleLabel(quiet)).toBe("No reminders");
  });
});

describe("vitamins: a number of times", () => {
  it("counts over its week (Mon–Sun) or month", () => {
    expect(vitaminPeriod({ habit_per_week: 3 }, "2026-12-16")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(vitaminPeriod({ habit_per_week: 3 }, "2026-12-14")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(vitaminPeriod({ habit_per_week: 3 }, "2026-12-20")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(vitaminPeriod({ habit_per_week: 4, habit_period: "month" }, "2026-12-16")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });
  it("shows until done enough times; stays on the day it was ticked", () => {
    const h = { habit_per_week: 3 };
    expect(vitaminDue(h, "2026-12-16", 2, false)).toBe(true);
    expect(vitaminDue(h, "2026-12-16", 3, false)).toBe(false);
    expect(vitaminDue(h, "2026-12-16", 3, true)).toBe(true);
  });
  it("days and every day work as before", () => {
    expect(vitaminDue({}, "2026-12-16", 0, false)).toBe(true);
    expect(vitaminDue({ habit_days: 1 }, "2026-12-16", 0, false)).toBe(false); // Monday only; the 16th is a Wednesday
    expect(vitaminDue({ habit_days: 1 }, "2026-12-14", 0, false)).toBe(true);
  });
});
