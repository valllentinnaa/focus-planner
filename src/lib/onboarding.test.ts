import { SUGGESTED } from "./area-colors";
import { chosenHabits, defaultDaily, NO_ANSWERS, onboardingSetup, setupPages, stepsFor, themeForGender } from "./onboarding";

const layout = { hidden: ["steps" as const], custom: [{ id: "a", label: "Mood", size: "short" as const }] };

describe("stepsFor", () => {
  it("asks for colours only after calm, and about the calendar last", () => {
    expect(stepsFor({ calm: false }, true)).toEqual(["food", "presents", "travel", "name", "gender", "habits", "calm", "today", "shared", "calendar", "done"]);
    expect(stepsFor({ calm: true }, true)).toContain("colors");
    expect(stepsFor({ calm: false }, false)).not.toContain("calendar");
    expect(stepsFor({ calm: false }, false)).not.toContain("textSize");
    expect(stepsFor({ calm: false }, false, true)[0]).toBe("textSize");
  });
});

describe("chosenHabits", () => {
  it("keeps the list's order, then your own, without blanks or repeats", () => {
    expect(chosenHabits(new Set(["Read", "Move my body"]), [" Piano ", "", "read"])).toEqual(["Move my body", "Read", "Piano"]);
  });
});

describe("onboardingSetup", () => {
  it("everything optional is off unless asked for", () => {
    const x = onboardingSetup(NO_ANSWERS);
    expect(x).toMatchObject({ food: false, presents: false, family: false, calm: false, habits: [], colors: null });
    expect(x.menu).toEqual(["quarter", "clipboard"]);
    expect(setupPages(x)).toEqual(["Today", "Week", "12 weeks"]);
  });

  it("chosen extras go into the main menu; Family stays under More", () => {
    const x = onboardingSetup({ ...NO_ANSWERS, food: true, presents: true, shareFamily: true });
    expect(x.menu).toEqual(["quarter", "clipboard", "food", "presents"]);
    expect(x.family).toBe(true);
  });

  it("sharing the shopping list needs Food, so it switches it on", () => {
    // A shared shopping list turns on Family (to-dos + shopping), not Food.
    expect(onboardingSetup({ ...NO_ANSWERS, shareShopping: true }).family).toBe(true);
    expect(onboardingSetup({ ...NO_ANSWERS, shareShopping: true }).food).toBe(false);
  });

  it("calm: a bare menu, a short Today and soft colours, keeping what they asked for", () => {
    const x = onboardingSetup({ ...NO_ANSWERS, calm: true, food: true });
    expect(x.menu).toEqual(["clipboard"]);
    expect(x.food).toBe(true);
    expect(x.colors).toEqual({ value: SUGGESTED, on: true });
    expect(x.layout.hidden).toEqual(expect.arrayContaining(["sleep", "vitamins", "practices"]));
    expect(x.layout.hidden).not.toContain("tasks");
  });

  it("calm with habits keeps Practices, where habits are ticked", () => {
    expect(onboardingSetup({ ...NO_ANSWERS, calm: true, habits: ["Read"] }).layout.hidden).not.toContain("practices");
  });

  it("calm with no colours picked leaves them off", () => {
    expect(onboardingSetup({ ...NO_ANSWERS, calm: true, colors: {} }).colors?.on).toBe(false);
  });

  it("running setup again keeps your own journal fields and choices", () => {
    expect(onboardingSetup(NO_ANSWERS, { calm: false, layout }).layout).toEqual(layout);
    expect(onboardingSetup({ ...NO_ANSWERS, calm: true }, { calm: false, layout }).layout.custom).toEqual(layout.custom);
    expect(onboardingSetup(NO_ANSWERS, { calm: true, layout }).layout).toEqual({ ...layout, hidden: [] });
  });

  it("the Today question decides which sections show; your own fields stay", () => {
    const x = onboardingSetup({ ...NO_ANSWERS, daily: ["sleep", "notes"] }, { calm: false, layout });
    expect(x.layout.hidden).toEqual(["gratitude", "start", "vitamins", "screenTime", "steps"]);
    expect(x.layout.custom).toEqual(layout.custom);
    expect(onboardingSetup({ ...NO_ANSWERS, calm: true, daily: [] }).layout.hidden).toContain("practices");
    expect(defaultDaily(true)).toEqual(["gratitude"]);
    expect(stepsFor({ calm: false }, false)).toContain("today");
  });

  it("trims and caps the name to what the database allows", () => {
    expect(onboardingSetup({ ...NO_ANSWERS, name: "  " + "x".repeat(100) }).name).toHaveLength(80);
  });
});

describe("themeForGender", () => {
  it("dark for men, light otherwise", () => {
    expect(themeForGender("man")).toBe("dark");
    expect(themeForGender("woman")).toBe("light");
    expect(themeForGender("undisclosed")).toBe("light");
  });
});

describe("body tracking in setup", () => {
  it("leaves tracking alone when not asked", () => expect(onboardingSetup({ ...NO_ANSWERS }).body).toBeNull());
  it("turns on what they picked", () => expect(onboardingSetup({ ...NO_ANSWERS, body: ["water"] }).body).toEqual({ water: true, bowel: false }));
});
