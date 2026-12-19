import { foodShown, parseFoodLayout, setFoodShown } from "./food-layout";

describe("food layout", () => {
  it("shows everything by default", () => {
    for (const raw of [undefined, null, {}, [], "x", { hidden: "shopping" }]) expect(parseFoodLayout(raw)).toEqual({ hidden: [] });
  });
  it("keeps only known sections, once", () => {
    expect(parseFoodLayout({ hidden: ["shopping", "ideas", "shopping", 3, "schedule"] })).toEqual({ hidden: ["shopping", "schedule"] });
  });
  it("turns sections on and off", () => {
    const off = setFoodShown({ hidden: [] }, "cooking", false);
    expect(foodShown(off, "cooking")).toBe(false);
    expect(foodShown(off, "shopping")).toBe(true);
    expect(setFoodShown(setFoodShown(off, "cooking", false), "cooking", true)).toEqual({ hidden: [] });
  });
});
