import { disclose, initialDisclosure, type Disclosure, type DisclosureEvent } from "./disclosure";

const run = (events: DisclosureEvent[], from: Disclosure = initialDisclosure) => {
  let st = from;
  const timers: string[] = [];
  for (const e of events) {
    const r = disclose(st, e);
    st = r.state;
    timers.push(r.timer);
  }
  return { st, timers };
};

describe("project disclosure", () => {
  it("starts closed", () => expect(initialDisclosure.open).toBe(false));

  it("hovering doesn't open at once — only after resting 2 s", () => {
    const { st, timers } = run(["enter"]);
    expect(st.open).toBe(false);
    expect(timers).toEqual(["wait"]);
    expect(run(["dwell"], st).st.open).toBe(true);
  });

  it("passing over it (leaving before 2 s) never opens", () => {
    const { st, timers } = run(["enter", "leave"]);
    expect(timers).toEqual(["wait", "cancel"]);
    expect(run(["dwell"], st).st.open).toBe(false);
  });

  it("the cursor in the goal for 2 s opens it too", () => {
    expect(run(["focus", "dwell"]).st.open).toBe(true);
    expect(run(["focus", "blur", "dwell"]).st.open).toBe(false);
  });

  it("opened by resting, it closes 5 s after leaving; coming back keeps it open", () => {
    const { st, timers } = run(["enter", "dwell", "leave"]);
    expect(timers[2]).toBe("start");
    expect(run(["timeout"], st).st.open).toBe(false);
    const back = run(["enter", "timeout"], st);
    expect(back.timers[0]).toBe("cancel");
    expect(back.st.open).toBe(true);
  });

  it("the arrow opens at once and pins it: leaving doesn't close it", () => {
    const { st, timers } = run(["enter", "toggle", "leave", "timeout"]);
    expect(st).toMatchObject({ open: true, pinned: true });
    expect(timers[2]).toBe("none");
  });

  it("a second click closes it, even while hovering, and unpins", () => {
    expect(run(["enter", "toggle", "toggle"]).st).toMatchObject({ open: false, pinned: false, hover: true });
    expect(run(["toggle", "toggle"]).st).toMatchObject({ open: false, pinned: false });
  });

  it("stays open while typing inside, then closes 5 s after", () => {
    const { st, timers } = run(["enter", "dwell", "focus", "leave", "timeout"]);
    expect(timers[3]).toBe("none");
    expect(st.open).toBe(true);
    const after = run(["blur"], st);
    expect(after.timers).toEqual(["start"]);
    expect(run(["timeout"], after.st).st.open).toBe(false);
  });
});
