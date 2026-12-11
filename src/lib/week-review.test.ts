import type { TaskRow } from "./database.types";
import { pickHighlights, shouldShowWeekReview, topArea, weekSummary } from "./week-review";

const t = (id: string, over: Partial<TaskRow>): TaskRow =>
  ({ id, user_id: "u", text: id, done: false, week_start: "2026-11-30", area: null, task_date: null, position: 0, created_at: "", updated_at: "", ...over }) as TaskRow;

describe("week review", () => {
  it("shows on Sunday from 8:00, once, for the current week only", () => {
    const sun9 = new Date(2026, 11, 6, 9);
    expect(shouldShowWeekReview(sun9, "2026-11-30", "2026-11-30", false)).toBe(true);
    expect(shouldShowWeekReview(new Date(2026, 11, 6, 7), "2026-11-30", "2026-11-30", false)).toBe(false);
    expect(shouldShowWeekReview(new Date(2026, 11, 5, 20), "2026-11-30", "2026-11-30", false)).toBe(false);
    expect(shouldShowWeekReview(sun9, "2026-11-30", "2026-11-30", true)).toBe(false);
    expect(shouldShowWeekReview(sun9, "2026-11-23", "2026-11-30", false)).toBe(false);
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
