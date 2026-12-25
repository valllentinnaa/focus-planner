import { missingColumn, saveRow } from "./document";

/** A fake table whose database doesn't have some columns yet. */
function db(known: string[]) {
  const writes: Record<string, unknown>[] = [];
  const q = (cols: Record<string, unknown>) => {
    writes.push(cols);
    const unknown = Object.keys(cols).find((c) => !known.includes(c));
    const result = unknown
      ? { data: null, error: { code: "PGRST204", message: `Could not find the '${unknown}' column of 'profiles' in the schema cache` } }
      : { data: cols, error: null };
    const chain = { eq: () => chain, select: () => chain, single: async () => result };
    return chain;
  };
  return { writes, from: () => ({ update: q, upsert: q }) };
}

describe("saving to a database that's one migration behind", () => {
  it("leaves out columns the database doesn't have yet and saves the rest", async () => {
    const d = db(["name", "theme"]);
    const row = await saveRow(d, { table: "profiles", keyColumn: "id", keyValue: "u", updateOnly: true, columns: { name: "Val", theme: "light", show_travel: true, vision_home_board: null } });
    expect(row).toEqual({ name: "Val", theme: "light" });
    expect(d.writes).toHaveLength(3);
  });
  it("still fails on real errors", async () => {
    const d = { from: () => ({ update: () => ({ eq: () => ({ select: () => ({ single: async () => ({ data: null, error: { code: "42501", message: "denied" } }) }) }) }) }) };
    await expect(saveRow(d, { table: "profiles", keyColumn: "id", keyValue: "u", updateOnly: true, columns: { name: "x" } })).rejects.toEqual({ code: "42501", message: "denied" });
  });
  it("reads the column name from the error", () => {
    expect(missingColumn({ code: "PGRST204", message: "Could not find the 'show_ideas' column of 'profiles' in the schema cache" })).toBe("show_ideas");
    expect(missingColumn({ code: "23514", message: "check" })).toBeNull();
  });
});
