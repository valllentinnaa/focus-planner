import { mealMove, orderFoodList } from "./food";

const r = (id: string, done = false, cook_date: string | null = null) => ({ id, done, cook_date });

describe("orderFoodList", () => {
  it("undated open first, then planned by day, then done; keeps order within each", () => {
    const rows = [r("a", false, "2026-12-11"), r("b"), r("c", true), r("d", false, "2026-12-09"), r("e"), r("f", true, "2026-12-08")];
    expect(orderFoodList(rows).map((x) => x.id)).toEqual(["b", "e", "d", "a", "c", "f"]);
  });
  it("shopping (no days): open then done", () => {
    expect(orderFoodList([r("a", true), r("b"), r("c")]).map((x) => x.id)).toEqual(["b", "c", "a"]);
  });
});

describe("mealMove", () => {
  it("keeps the week when the day is in it", () => {
    expect(mealMove("2026-12-18")).toEqual({ cook_date: "2026-12-18", week_start: "2026-12-14" });
  });
  it("moves to the next week (Monday start)", () => {
    expect(mealMove("2026-12-21")).toEqual({ cook_date: "2026-12-21", week_start: "2026-12-21" });
    expect(mealMove("2026-12-27")).toEqual({ cook_date: "2026-12-27", week_start: "2026-12-21" });
  });
});
