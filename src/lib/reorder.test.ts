import { reorder } from "./reorder";

const o = ["a", "b", "c", "d"];
describe("reorder", () => {
  it("drops onto an item: takes its place", () => {
    expect(reorder(o, "a", { before: "c" })).toEqual(["b", "c", "a", "d"]);
    expect(reorder(o, "d", { before: "b" })).toEqual(["a", "d", "b", "c"]);
  });
  it("steps one left or right, stopping at the ends", () => {
    expect(reorder(o, "b", { step: -1 })).toEqual(["b", "a", "c", "d"]);
    expect(reorder(o, "b", { step: 1 })).toEqual(["a", "c", "b", "d"]);
    expect(reorder(o, "a", { step: -1 })).toEqual(o);
    expect(reorder(o, "d", { step: 1 })).toEqual(o);
  });
  it("ignores unknown ids and dropping on itself", () => {
    expect(reorder(o, "x", { step: 1 })).toEqual(o);
    expect(reorder(o, "a", { before: "x" })).toEqual(o);
    expect(reorder(o, "b", { before: "b" })).toEqual(o);
  });
});
