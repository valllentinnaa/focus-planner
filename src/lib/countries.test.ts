import { flagEmoji, guessCountries, guessCountry } from "./countries";

describe("trip flags", () => {
  it("makes a flag from a country code", () => {
    expect(flagEmoji("PT")).toBe("🇵🇹");
    expect(flagEmoji("bg")).toBe("🇧🇬");
    expect(flagEmoji(null)).toBe("");
    expect(flagEmoji("XYZ")).toBe("");
  });
  it("guesses the country from a city, a country or a phrase", () => {
    expect(guessCountry("Lisbon")).toBe("PT");
    expect(guessCountry("Portugal")).toBe("PT");
    expect(guessCountry("Weekend in New York")).toBe("US");
    expect(guessCountry("Barcelona, Spain")).toBe("ES");
    expect(guessCountry("Тасос")).toBe("GR");
    expect(guessCountry("Zürich")).toBe("CH");
  });
  it("says nothing when it can't tell", () => {
    expect(guessCountry("")).toBeNull();
    expect(guessCountry("grandma's")).toBeNull();
  });
});

describe("several places", () => {
  it("finds every country and continent", () => {
    expect(guessCountries("Lisbon, Madrid & Morocco")).toEqual(["PT", "ES", "MA"]);
    expect(guessCountries("Europe")).toEqual(["europe"]);
    expect(flagEmoji("europe")).toBe("🇪🇺");
    expect(guessCountries("Рим и Атина")).toEqual(["IT", "GR"]);
  });
});
