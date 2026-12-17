import { bodyTotals, bowelLabel, glassValue, iconCount, parseGlass, tapIcon, waterLabel } from "./body-log";

describe("icons", () => {
  it("shows the usual number, and one more once they're all filled", () => {
    expect(iconCount(0, 8, 60)).toBe(8);
    expect(iconCount(7, 8, 60)).toBe(8);
    expect(iconCount(8, 8, 60)).toBe(9);
    expect(iconCount(60, 8, 60)).toBe(60);
  });
  it("an empty one fills up to it, a filled one takes one off", () => {
    expect(tapIcon(0, 0)).toBe(1);
    expect(tapIcon(2, 4)).toBe(5);
    expect(tapIcon(5, 4)).toBe(4);
    expect(tapIcon(5, 0)).toBe(4);
  });
});

describe("glass size", () => {
  it("reads ml and ounces", () => {
    expect(parseGlass("300", "ml")).toBe(300);
    expect(parseGlass(" 8,5 ", "oz")).toBe(251);
    expect(glassValue(parseGlass("10", "oz")!, "oz")).toBe("10");
  });
  it("refuses nonsense", () => {
    for (const bad of ["", "abc", "0", "5000", "-3"]) expect(parseGlass(bad, "ml")).toBeNull();
  });
});

describe("totals", () => {
  it("keeps each day's own glass size", () => {
    expect(
      bodyTotals([
        { glasses: 4, glassMl: 300, bowel: 1 },
        { glasses: 2, glassMl: 500, bowel: 2 },
      ]),
    ).toEqual({ waterMl: 2200, bowel: 3 });
    expect(bodyTotals([])).toEqual({ waterMl: 0, bowel: 0 });
  });
  it("labels", () => {
    expect(waterLabel(900, "ml")).toBe("900 ml");
    expect(waterLabel(2400, "ml")).toBe("2.4 L");
    expect(waterLabel(300, "oz")).toBe("10 oz");
    expect(bowelLabel(1)).toBe("1 bowel movement");
    expect(bowelLabel(84)).toBe("84 bowel movements");
  });
});
