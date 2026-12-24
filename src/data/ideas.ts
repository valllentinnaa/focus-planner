// Ideas (a bucket per life area, plus "food" / "presents" / "family" = the Ideas boxes on those pages) and the 12W dump (goals parked
// without a cycle). Lines move between them and into the planner; each move saves the new row
// first and only then removes the old one, so a failed save never loses a line.
import { purgeClipItem } from "./clipboard";
import { useQueryClient } from "@tanstack/react-query";
import { addWeeks } from "date-fns";
import type { GoalDumpRow, IdeaArea, IdeaRow, TaskArea } from "@/lib/database.types";
import { mondayOf, toISO } from "@/lib/dates";
import { rawDb } from "@/lib/supabase";
import { newId, useItems } from "./items";
import { splitLink } from "@/lib/birthday-input";

/** Not a life area: Food / Presents / Family ideas can't go to a week's life-area list or the 12W dump. */
const isDumpOnly = (area: IdeaArea) => area === "food" || area === "presents" || area === "family";

/** Monday of this week (0) or next week (1). */
export const weekStartIn = (weeks: 0 | 1) => toISO(addWeeks(mondayOf(new Date()), weeks));

/** A task in a week's life-area list. */
async function addTask(text: string, area: TaskArea, weekStart: string, body = "") {
  const { error } = await rawDb.from("tasks").insert({ id: newId(), text: text.trim(), body, done: false, position: 999, area, task_date: null, week_start: weekStart });
  if (error) throw error;
}

/** A line on a week's Shopping or Cooking list. */
async function addFood(text: string, list: "shopping" | "cooking", weekStart: string) {
  const { error } = await rawDb.from("food_items").insert({ id: newId(), text: text.trim().slice(0, 300), list, week_start: weekStart, done: false, position: 999 });
  if (error) throw error;
}

export function useIdeas() {
  const list = useItems({ table: "ideas", filters: {}, orderBy: ["position", "created_at"] });
  const qc = useQueryClient();
  const refresh = async () => {
    for (const k of ["ideas", "goal_dump", "tasks", "food_items", "wishlist_items", "gift_ideas"]) await qc.invalidateQueries({ queryKey: [k] });
  };
  const nextPos = (rows: { area: string }[], area: string) => rows.filter((r) => r.area === area).length;

  /** Into this or next week's life-area list, as a task. */
  const toWeek = async (idea: IdeaRow, weeks: 0 | 1 = 0) => {
    if (isDumpOnly(idea.area)) return;
    await addTask(idea.text, idea.area, weekStartIn(weeks), idea.body ?? "");
    list.remove(idea.id);
    await refresh();
  };

  /** Food dump → this or next week's Shopping / Cooking list. */
  const toFood = async (idea: IdeaRow, listName: "shopping" | "cooking", weeks: 0 | 1 = 0) => {
    await addFood(idea.text, listName, weekStartIn(weeks));
    list.remove(idea.id);
    await refresh();
  };

  /** Park it in the 12W dump (same life area). */
  const toDump = async (idea: IdeaRow) => {
    if (isDumpOnly(idea.area)) return;
    const { error } = await rawDb.from("goal_dump").insert({ id: newId(), area: idea.area, text: idea.text.trim(), position: 999, clip_item_id: idea.clip_item_id ?? null });
    if (error) throw error;
    list.remove(idea.id);
    await refresh();
  };

  /** Presents dump → My wishlist (a link in the line becomes the item's link). */
  const toWishlist = async (idea: IdeaRow) => {
    const { text, link } = splitLink(idea.text);
    const { error } = await rawDb.from("wishlist_items").insert({ id: newId(), text: (text || "Gift").slice(0, 500), link, position: 999 });
    if (error) throw error;
    list.remove(idea.id);
    await refresh();
  };

  /** Presents dump → a gift idea for someone. */
  const toGiftIdea = async (idea: IdeaRow, personId: string) => {
    const { text, link } = splitLink(idea.text);
    const { error } = await rawDb.from("gift_ideas").insert({ id: newId(), person_id: personId, text: (text || "Gift").slice(0, 1000), link, position: 999 });
    if (error) throw error;
    list.remove(idea.id);
    await refresh();
  };

  /** Delete: with the images / voice notes it was filed with. */
  const remove = async (id: string) => {
    const idea = list.items.find((i) => i.id === id);
    if (idea?.clip_item_id) await purgeClipItem(idea.clip_item_id);
    list.remove(id);
  };

  /** Family ideas → the shared family to-do list. */
  const toFamily = async (idea: IdeaRow, familyId: string) => {
    const { error } = await rawDb.from("family_tasks").insert({ id: newId(), family_id: familyId, text: idea.text.trim().slice(0, 500), position: 9999 });
    if (error) throw error;
    list.remove(idea.id);
    await qc.invalidateQueries({ queryKey: ["family_tasks"] });
  };

  return { ...list, remove, ideas: list.items, nextPos: (area: IdeaArea) => nextPos(list.items, area), toWeek, toFood, toDump, toWishlist, toGiftIdea, toFamily };
}

export function useGoalDump() {
  const list = useItems({ table: "goal_dump", filters: {}, orderBy: ["position", "created_at"] });
  const qc = useQueryClient();

  /** Into a 12W cycle (this one, or the planned next one) as a goal. */
  const bringIn = async (row: GoalDumpRow, quarterId: string, position: number) => {
    const { error } = await rawDb.from("goals").insert({ id: newId(), quarter_id: quarterId, area: row.area, text: row.text.trim(), position });
    if (error) throw error;
    list.remove(row.id);
    await qc.invalidateQueries({ queryKey: ["goals"] });
  };

  /** Into this or next week's list, as a task (habits go to Personal development). */
  const toWeek = async (row: GoalDumpRow, weeks: 0 | 1 = 0) => {
    await addTask(row.text, row.area === "habits" ? "development" : row.area, weekStartIn(weeks));
    list.remove(row.id);
    await qc.invalidateQueries({ queryKey: ["tasks"] });
  };

  /** An unfinished goal from an earlier 12W goes to the dump (server: one transaction). */
  const dumpGoal = async (goalId: string) => {
    const { error } = await rawDb.rpc("dump_goal", { p_goal: goalId });
    await qc.invalidateQueries({ queryKey: ["goals"] });
    await qc.invalidateQueries({ queryKey: ["goal_dump"] });
    if (error) throw error;
  };

  /** Delete: with the images / voice notes it was filed with. */
  const remove = async (id: string) => {
    const row = list.items.find((r) => r.id === id);
    if (row?.clip_item_id) await purgeClipItem(row.clip_item_id);
    list.remove(id);
  };

  return { ...list, remove, dump: list.items, bringIn, toWeek, dumpGoal };
}
