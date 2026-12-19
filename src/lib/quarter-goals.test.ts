import { hasOpenGoals, isPostponed, linesFromPicks, newWeekPromptOpen, pickableGoals, type GoalWithSteps } from "./quarter-goals";

const ts = { created_at: "", updated_at: "", user_id: "u", quarter_id: "q", position: 0 };
const goal = (p: Partial<GoalWithSteps>): GoalWithSteps => ({
  id: "g",
  area: "personal",
  text: "",
  done: false,
  is_project: false,
  steps: [],
  ...ts,
  ...p,
});

describe("linesFromPicks", () => {
  const goals: GoalWithSteps[] = [
    goal({ id: "g1", area: "work", text: "Ship v1" }),
    goal({ id: "g2", area: "habits", text: "Walk daily" }),
    goal({
      id: "g3",
      area: "development",
      text: "Learn Swift",
      is_project: true,
      steps: [
        { id: "s1", goal_id: "g3", text: "Read ch. 1", done: false, ...ts },
        { id: "s2", goal_id: "g3", text: "Build toy app", done: false, ...ts },
      ],
    }),
    goal({ id: "g4", area: "work", text: "   " }),
  ];

  it("maps picked goals to week areas and habits to personal", () => {
    const out = linesFromPicks(goals, new Set(["g1", "g2", "g4"]), new Set());
    expect(out).toEqual({ personal: ["Walk daily"], work: ["Ship v1"], development: [] });
  });

  it("expands project steps as 'goal → step'", () => {
    const out = linesFromPicks(goals, new Set(), new Set(["s2"]));
    expect(out.development).toEqual(["Learn Swift → Build toy app"]);
  });
});

describe("hasOpenGoals", () => {
  it("ignores blank and done goals", () => {
    expect(hasOpenGoals([goal({ text: " " }), goal({ text: "done", done: true })])).toBe(false);
    expect(hasOpenGoals([goal({ text: "open" })])).toBe(true);
  });
});

describe("newWeekPromptOpen", () => {
  const goal = { id: "g", text: "Run 5k", done: false, area: "personal", is_project: false, steps: [] } as never;
  const base = { enabled: true, focused: true, loading: false, hasQuarter: true, goals: [goal], dismissed: false };
  it("opens on the Week page when the 12W has an open goal", () => expect(newWeekPromptOpen(base)).toBe(true));
  it("never opens while another page (e.g. 12W) is in front", () =>
    expect(newWeekPromptOpen({ ...base, focused: false })).toBe(false));
  it("stays closed once dismissed, while loading, or with no open goals", () => {
    expect(newWeekPromptOpen({ ...base, dismissed: true })).toBe(false);
    expect(newWeekPromptOpen({ ...base, loading: true })).toBe(false);
    expect(newWeekPromptOpen({ ...base, goals: [] })).toBe(false);
  });
  it("stays closed when there are only habits and they're automatic", () => {
    const habit = { ...(goal as object), area: "habits" } as never;
    expect(newWeekPromptOpen({ ...base, goals: [habit], habitsAuto: true })).toBe(false);
    expect(newWeekPromptOpen({ ...base, goals: [habit], habitsAuto: false })).toBe(true);
    expect(newWeekPromptOpen({ ...base, goals: [habit, goal], habitsAuto: true })).toBe(true);
  });
});

describe("postponed goals", () => {
  const g = (o: Partial<GoalWithSteps>) => ({ id: Math.random().toString(), area: "work", text: "x", done: false, carry_next: false, is_project: false, steps: [], ...o }) as GoalWithSteps;
  it("aren't offered for the week; habits marked → still are", () => {
    const later = g({ carry_next: true });
    const habit = g({ area: "habits", carry_next: true });
    expect(isPostponed(later)).toBe(true);
    expect(isPostponed(habit)).toBe(false);
    expect(pickableGoals([later, habit, g({})]).length).toBe(2);
  });
});
