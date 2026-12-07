import { flowerPetals } from "./flower";

describe("flowerPetals", () => {
  const petals = flowerPetals();
  it("layers inside out: outer petals are longer, lean further and open first", () => {
    const inner = petals.filter((p) => p.layer === 0);
    const outer = petals.filter((p) => p.layer === 1);
    expect(inner.length).toBeLessThan(outer.length);
    expect(outer[0]!.len).toBeGreaterThan(inner[0]!.len);
    expect(outer[0]!.tilt).toBeGreaterThan(inner[0]!.tilt);
    expect(outer[0]!.delay).toBeLessThan(inner[0]!.delay);
  });
  it("uses no orange or coral", () => {
    for (const p of petals)
      for (const [r, g, b] of [p.base, p.tip]) {
        // orange/coral: strong red, green well above blue, little blue
        expect(r > 0.85 && g > 0.35 && g - b > 0.25).toBe(false);
      }
  });
});
