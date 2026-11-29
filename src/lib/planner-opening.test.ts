import { claimLaunchOpening, launchDestination, noteLaunchPath, resetLaunchForTests } from "./planner-opening";

describe("launchDestination", () => {
  it("phone: Today when it's enabled, the Week otherwise", () => {
    expect(launchDestination(true, false)).toBe("today");
    expect(launchDestination(false, false)).toBe("week");
  });
  it("computer (wide screen): always the Week", () => {
    expect(launchDestination(true, true)).toBe("week");
    expect(launchDestination(false, true)).toBe("week");
  });
});

describe("claimLaunchOpening", () => {
  beforeEach(resetLaunchForTests);

  it("applies once when the app launched on Week, never again (tapping Week later)", () => {
    noteLaunchPath("/");
    expect(claimLaunchOpening(false)).toBe(true);
    expect(claimLaunchOpening(false)).toBe(false);
  });

  it("never applies on a reload: you stay on the page you were on", () => {
    noteLaunchPath("/");
    expect(claimLaunchOpening(true)).toBe(false);
    expect(claimLaunchOpening(false)).toBe(false);
  });

  it("never applies when the app launched on another page", () => {
    noteLaunchPath("/settings");
    noteLaunchPath("/"); // later navigation to Week
    expect(claimLaunchOpening(false)).toBe(false);
  });
});
