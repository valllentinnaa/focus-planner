import { rootFontSize, TEXT_SIZES } from "./text-size";

describe("text size", () => {
  it("offers the five sizes, default first", () => {
    expect(TEXT_SIZES.map((t) => t.pct)).toEqual([100, 115, 130, 150, 200]);
  });
  it("default leaves the browser's own size; others scale it", () => {
    expect(rootFontSize("default")).toBe("");
    expect(rootFontSize("large")).toBe("130%");
    expect(rootFontSize("max")).toBe("200%");
  });
});
