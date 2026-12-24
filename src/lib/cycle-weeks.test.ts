import { completeCycleButton, cycleProgress, cycleWeek, cycleWeekLabel, firstWeekStart } from "./cycle-weeks";

const start = "2026-11-02"; // Monday
const wk = (i: number) => {
  const d = new Date(2026, 10, 2 + i * 7);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

describe("12W counts completed weeks", () => {
  // Completed weeks 0, 1, 3 (week 2 skipped); now in week 5 (week 4 also skipped).
  const done = [wk(0), wk(1), wk(3)];
  const now = wk(5);
  it("numbers completed weeks in order and skips the ones you didn't complete", () => {
    expect(cycleWeek(wk(0), start, done, now)).toEqual({ kind: "week", n: 1 });
    expect(cycleWeek(wk(3), start, done, now)).toEqual({ kind: "week", n: 3 });
    expect(cycleWeek(wk(2), start, done, now)).toEqual({ kind: "skipped" });
    expect(cycleWeekLabel(cycleWeek(wk(4), start, done, now))).toBe("Not completed yet"); // last week: still can be
    expect(cycleWeekLabel(cycleWeek(wk(2), start, done, now))).toBe("Not counted");
  });
  it("this week and next are the next numbers", () => {
    expect(cycleWeek(wk(5), start, done, now)).toEqual({ kind: "week", n: 4 });
    expect(cycleWeek(wk(6), start, done, now)).toEqual({ kind: "week", n: 5 });
    expect(cycleWeek(wk(5), start, [...done, wk(5)], now)).toEqual({ kind: "week", n: 4 });
    expect(cycleWeek(wk(6), start, [...done, wk(5)], now)).toEqual({ kind: "week", n: 5 });
  });
  it("before the start, and past 12", () => {
    expect(cycleWeek("2026-10-26", start, done, now)).toEqual({ kind: "before" });
    const twelve = Array.from({ length: 12 }, (_, i) => wk(i));
    expect(cycleWeekLabel(cycleWeek(wk(12), start, twelve, wk(12)))).toBe("Extra week");
  });
  it("progress and the estimated last week", () => {
    const p = cycleProgress(start, done, new Date(2026, 11, 9)); // Wed of wk(5)
    expect(p.done).toBe(3);
    expect(p.left).toBe(9);
    // This week + 8 more: the 12th is 8 weeks after this Monday.
    expect(p.lastWeek?.getDate()).toBe(new Date(2026, 11, 7 + 56).getDate());
  });
  it("Complete shows from the 11th week, red from the 12th", () => {
    expect(completeCycleButton(0)).toBe("early");
    expect(completeCycleButton(9)).toBe("early");
    expect(completeCycleButton(10)).toBe("show");
    expect(completeCycleButton(11)).toBe("highlight");
  });
  it("starting on a weekend begins with the coming week", () => {
    expect(firstWeekStart(new Date(2026, 11, 23))).toBe("2026-12-21"); // Wednesday
    expect(firstWeekStart(new Date(2026, 11, 26))).toBe("2026-12-28"); // Saturday
    expect(firstWeekStart(new Date(2026, 11, 27))).toBe("2026-12-28"); // Sunday
  });
});
