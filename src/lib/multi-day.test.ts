import { multiDayState } from "./multi-day";

const kid = (task_date: string, done = false) => ({ task_date, done });

describe("multiDayState", () => {
  it("counts days still to do", () => {
    expect(multiDayState({ done: false }, [kid("2026-12-01", true), kid("2026-12-06"), kid("2026-12-07")], "2026-12-06")).toEqual({ open: 2, done: false, total: 3 });
  });
  it("a missed day doesn't keep it open: done once nothing is left", () => {
    expect(multiDayState({ done: false }, [kid("2026-12-01", true), kid("2026-12-02")], "2026-12-06")).toEqual({ open: 0, done: true, total: 2 });
  });
  it("every day ticked: done", () => {
    expect(multiDayState({ done: false }, [kid("2026-12-08", true), kid("2026-12-09", true)], "2026-12-06").done).toBe(true);
  });
});
