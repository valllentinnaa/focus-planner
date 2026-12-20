import { areaRecap, habitPace, habitTotals, weeksLived } from "./quarter-results";

describe("areaRecap", () => {
  it("counts per life area without habits, done text in order, blanks ignored", () => {
    const r = areaRecap([
      { area: "work", text: "Ship it", done: true },
      { area: "work", text: "Hire", done: false },
      { area: "work", text: "  ", done: true },
      { area: "habits", text: "Run", done: true },
      { area: "personal", text: "Paint", done: true },
    ]);
    expect(r.map((x) => x.area)).toEqual(["personal", "work", "development"]);
    expect(r[1]).toEqual({ area: "work", done: 1, total: 2, doneGoals: ["Ship it"] });
    expect(r[2]).toEqual({ area: "development", done: 0, total: 0, doneGoals: [] });
  });
  it("a project's actions count as things done (blank ones don't)", () => {
    const r = areaRecap([
      { area: "personal", text: "Tattoos", done: false, steps: [{ text: "hands", done: true }, { text: "stone", done: false }, { text: " ", done: true }] },
      { area: "personal", text: "Paint", done: true },
    ]);
    expect(r[0]).toEqual({ area: "personal", done: 2, total: 4, doneGoals: ["Paint", "hands · Tattoos"] });
  });
});

describe("habit pace", () => {
  it("rounds to times a week, with the edges in words", () => {
    expect(habitPace(0, 12)).toBe("Not ticked off yet");
    expect(habitPace(36, 12)).toBe("About 3× a week");
    expect(habitPace(80, 12)).toBe("Almost every day");
    expect(habitPace(4, 12)).toBe("4× in 12 weeks");
    expect(habitPace(10, 12)).toBe("About 1× a week");
  });
  it("weeks lived: 1 to 12", () => {
    expect(weeksLived("2026-09-21", new Date(2026, 8, 21, 10))).toBe(1);
    expect(weeksLived("2026-09-21", new Date(2026, 8, 28, 10))).toBe(2);
    expect(weeksLived("2026-09-21", new Date(2026, 11, 13, 10))).toBe(12);
    expect(weeksLived("2026-09-21", new Date(2027, 2, 1))).toBe(12);
  });
});

describe("habitTotals", () => {
  it("adds up what was done, most kept first; skips untouched habits", () => {
    const r = habitTotals([{ id: "a", times: 3 }, { id: "b", times: 0 }, { id: "c", times: 30 }], 12);
    expect(r.total).toBe(33);
    expect(r.kept.map((h) => h.id)).toEqual(["c", "a"]);
    expect(r.adopted).toBe(1); // 30 in 12 weeks is weekly-plus; 3 isn't
  });
  it("nothing done: zero", () => expect(habitTotals([{ times: 0 }], 12)).toEqual({ total: 0, adopted: 0, kept: [] }));
});
