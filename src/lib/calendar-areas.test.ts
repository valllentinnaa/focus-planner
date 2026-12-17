import { eventArea, eventAreaKey, guessArea } from "./calendar-areas";

describe("calendar areas", () => {
  it("guesses from the account address", () => {
    expect(guessArea("val@gmail.com")).toBe("personal");
    expect(guessArea("Val@GoogleMail.com")).toBe("personal");
    expect(guessArea("val@coddess.online")).toBe("work");
    expect(guessArea("")).toBeNull();
  });
  it("a repeating event's occurrences share one key", () => {
    expect(eventAreaKey("cal@x.com|abc123_20261217T090000Z")).toBe("cal@x.com|abc123");
    expect(eventAreaKey("cal@x.com|abc123_20261217")).toBe("cal@x.com|abc123");
    expect(eventAreaKey("cal@x.com|abc123")).toBe("cal@x.com|abc123");
    expect(eventAreaKey("cal@x.com|a_b")).toBe("cal@x.com|a_b");
  });
  it("event's own choice, then its calendar's, then the guess", () => {
    const cals = new Map([
      ["home", { area: null, email: "val@gmail.com" }],
      ["job", { area: null, email: "val@acme.io" }],
      ["gym", { area: "development" as const, email: "val@gmail.com" }],
    ]);
    const own = new Map([["home|meet", "work" as const]]);
    expect(eventArea("home|dinner", own, cals)).toBe("personal");
    expect(eventArea("home|meet_20261217T090000Z", own, cals)).toBe("work");
    expect(eventArea("job|standup", own, cals)).toBe("work");
    expect(eventArea("gym|yoga", own, cals)).toBe("development");
    expect(eventArea("unknown|x", own, cals)).toBeNull();
  });
});
