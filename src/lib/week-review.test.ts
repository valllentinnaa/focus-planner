import type { TaskRow } from "./database.types";
import { canReopenWeek, completeWeekButton, openOnLastWeek, pickHighlights, topArea, weekBefore, weekSummary } from "./week-review";

const t = (id: string, over: Partial<TaskRow>): TaskRow =>
  ({ id, user_id: "u", text: id, done: false, week_start: "2026-11-30", area: null, task_date: null, position: 0, created_at: "", updated_at: "", ...over }) as TaskRow;

describe("week review", () => {
  it("Complete week: this week, highlighted on Sunday and on an unfinished last week", () => {
    const wed = new Date(2026, 11, 9, 10);
    const sun = new Date(2026, 11, 13, 10);
    expect(completeWeekButton(wed, "2026-12-07", "2026-12-07", false)).toBe("show");
    expect(completeWeekButton(sun, "2026-12-07", "2026-12-07", false)).toBe("highlight");
    expect(completeWeekButton(wed, "2026-11-30", "2026-12-07", false)).toBe("highlight");
    expect(completeWeekButton(wed, "2026-11-30", "2026-12-07", true)).toBe("hidden");
    expect(completeWeekButton(wed, "2026-12-07", "2026-12-07", true)).toBe("hidden");
    expect(completeWeekButton(wed, "2026-11-23", "2026-12-07", false)).toBe("hidden");
    expect(completeWeekButton(wed, "2026-12-14", "2026-12-07", false)).toBe("hidden");
  });

  it("Reopen week: only on a completed this week or last week", () => {
    expect(canReopenWeek("2026-12-07", "2026-12-07", true)).toBe(true);
    expect(canReopenWeek("2026-11-30", "2026-12-07", true)).toBe(true);
    expect(canReopenWeek("2026-11-23", "2026-12-07", true)).toBe(false);
    expect(canReopenWeek("2026-12-07", "2026-12-07", false)).toBe(false);
    expect(canReopenWeek("2026-12-14", "2026-12-07", true)).toBe(false);
  });

  it("weekBefore crosses months and years", () => {
    expect(weekBefore("2026-12-07")).toBe("2026-11-30");
    expect(weekBefore("2027-01-04")).toBe("2026-12-28");
  });

  it("opens on last week once a day, only when it was planned and not completed", () => {
    expect(openOnLastWeek(false, true, null, "2026-12-08")).toBe(true);
    expect(openOnLastWeek(false, true, "2026-12-08", "2026-12-08")).toBe(false);
    expect(openOnLastWeek(false, true, "2026-12-07", "2026-12-08")).toBe(true);
    expect(openOnLastWeek(true, true, null, "2026-12-08")).toBe(false);
    expect(openOnLastWeek(false, false, null, "2026-12-08")).toBe(false);
  });

  it("counts real items once, by day", () => {
    const s = weekSummary(
      [
        t("a", { done: true, task_date: "2026-11-30" }),
        t("b", { done: true, task_date: "2026-12-02" }),
        t("c", { done: false, area: "work" }),
        t("p", { area: "personal" }), // multi-day list item: counted through its days
        t("p1", { parent_id: "p", done: true, task_date: "2026-12-06" }),
        t("p2", { parent_id: "p", done: false, task_date: "2026-12-05" }),
        t("blank", { text: "  " }),
      ],
      "2026-11-30",
    );
    expect(s).toMatchObject({ done: 3, total: 5, open: 2, perDay: [1, 0, 1, 0, 0, 0, 1] });
  });
});

describe("pickHighlights", () => {
  it("12W first, then round the life areas", () => {
    const done = [
      t("w1", { area: "work", text: "Invoice" }),
      t("w2", { area: "work", text: "Outreach" }),
      t("p1", { area: "personal", text: "Call mum" }),
      t("h", { area: "development", text: "Pilates", habit_id: "g" }),
      t("d1", { area: "development", text: "Read" }),
      t("g", { area: "work", text: "Launch beta" }),
    ];
    expect(pickHighlights(done, ["Launch Beta"], 4)).toEqual(["Pilates", "Launch beta", "Invoice", "Call mum"]);
  });
});

describe("topArea", () => {
  it("picks the area with the most done", () => {
    expect(topArea([{ area: "personal" }, { area: "personal" }, { area: "work" }])).toBe("personal");
    expect(topArea([{ area: "work" }, { area: "work" }, { area: "development" }])).toBe("work");
  });
  it("tie or nothing filed: Personal development", () => {
    expect(topArea([{ area: "personal" }, { area: "development" }])).toBe("development");
    expect(topArea([{ area: null }])).toBe("development");
  });
});

describe("plan next week button", () => {
  it("shows Sat–Mon, for the coming week (Monday: this week)", () => {
    const { planWeekTarget } = jest.requireActual("./week-review");
    expect(planWeekTarget(new Date(2026, 11, 26))).toBe("2026-12-28"); // Sat
    expect(planWeekTarget(new Date(2026, 11, 27))).toBe("2026-12-28"); // Sun
    expect(planWeekTarget(new Date(2026, 11, 28))).toBe("2026-12-28"); // Mon
    expect(planWeekTarget(new Date(2026, 11, 29))).toBeNull(); // Tue
  });
});
