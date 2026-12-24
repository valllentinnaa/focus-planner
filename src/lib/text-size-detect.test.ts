import { readingScale, suggestedTextSize } from "./text-size";

const env = { rootPx: 16, outerWidth: 1280, innerWidth: 1280, finePointer: true, viewportScale: 1 };

describe("readingScale", () => {
  it("is 1 at normal zoom and text", () => expect(readingScale(env)).toBe(1));
  it("reads desktop zoom from the window widths", () => expect(readingScale({ ...env, innerWidth: 1024 })).toBeCloseTo(1.25));
  it("multiplies in the browser's own bigger text", () => expect(readingScale({ ...env, rootPx: 20, innerWidth: 1024 })).toBeCloseTo(1.5625));
  it("uses pinch-zoom on phones", () => expect(readingScale({ ...env, finePointer: false, viewportScale: 1.6 })).toBeCloseTo(1.6));
  it("ignores odd readings (a page narrower than the window)", () => expect(readingScale({ ...env, innerWidth: 2000 })).toBe(1));
});

describe("suggestedTextSize", () => {
  it("offers nothing up to ~110%", () => {
    expect(suggestedTextSize(1)).toBeNull();
    expect(suggestedTextSize(1.1)).toBeNull();
  });
  it("matches the closest size at or below", () => {
    expect(suggestedTextSize(1.15)).toBe("medium");
    expect(suggestedTextSize(1.25)).toBe("medium");
    expect(suggestedTextSize(1.3)).toBe("large");
    expect(suggestedTextSize(1.5)).toBe("xl");
    expect(suggestedTextSize(1.75)).toBe("xl");
    expect(suggestedTextSize(2)).toBe("max");
    expect(suggestedTextSize(3)).toBe("max");
  });
});
