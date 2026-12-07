import { flowerTriangles, PETALS } from "./flower";

describe("flowerTriangles", () => {
  it("builds every petal, sorted far to near", () => {
    const tris = flowerTriangles(1, 0);
    expect(tris.length).toBe(PETALS * 10 * 5 * 2);
    const depth = (t: (typeof tris)[number]) => (t.a[2] + t.b[2] + t.c[2]) / 3;
    for (let i = 1; i < tris.length; i++) expect(depth(tris[i]!)).toBeGreaterThanOrEqual(depth(tris[i - 1]!));
  });
  it("grows as it blooms", () => {
    const span = (p: number) => Math.max(...flowerTriangles(p, 0).flatMap((t) => [t.a, t.b, t.c].map((v) => Math.hypot(v[0], v[1]))));
    expect(span(1)).toBeGreaterThan(span(0.1));
  });
  it("uses no orange", () => {
    for (const t of flowerTriangles(1, 0)) {
      const [r, g, b] = t.color;
      // orange = lots of red, mid green, little blue
      expect(r > 200 && g > 90 && g < 170 && b < 80).toBe(false);
    }
  });
});
