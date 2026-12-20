import { isDark, isVisionColor, VISION_COLORS } from "./vision-colors";

describe("vision colours", () => {
  it("dark ones get light text", () => {
    expect(isDark("#141217")).toBe(true);
    expect(isDark("#2E3C5A")).toBe(true);
    expect(isDark("#F2EFEC")).toBe(false);
    expect(isDark("#A9C3D8")).toBe(false);
  });
  it("only palette colours are accepted", () => {
    expect(isVisionColor(VISION_COLORS[3].hex)).toBe(true);
    expect(isVisionColor("#123456")).toBe(false);
    expect(isVisionColor(null)).toBe(false);
  });
});
