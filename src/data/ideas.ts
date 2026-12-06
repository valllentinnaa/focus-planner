// Ideas (a bucket per life area) and the 12W dump (goals parked without a cycle).
// Lines move between them and into the planner; each move saves the new row first and only then
// removes the old one, so a failed save never loses a line.
import { useQueryClient } from "@tanstack/react-query";
import type { GoalDumpRow, IdeaArea, IdeaRow } from "@/lib/database.types";
import { mondayOf, toISO } from "@/lib/dates";
import { rawDb } from "@/lib/supabase";
import { newId, useItems } from "./items";

export function useIdeas() {
  const list = useItems({ table: "ideas", filters: {}, orderBy: ["position", "created_at"] });
  const qc = useQueryClient();
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["ideas"] });
    await qc.invalidateQueries({ queryKey: ["goal_dump"] });
    await qc.invalidateQueries({ queryKey: ["tasks"] });
  };
  const nextPos = (rows: { area: string }[], area: string) => rows.filter((r) => r.area === area).length;

  /** Into this week's life-area list, as a task. */
  const toWeek = async (idea: IdeaRow) => {
    if (idea.area === "food") return;
    const { error } = await rawDb.from("tasks").insert({
      id: newId(),
      text: idea.text.trim(),
      done: false,
      position: 999,
      area: idea.area,
      task_date: null,
      week_start: toISO(mondayOf(new Date())),
    });
    if (error) throw error;
    list.remove(idea.id);
    await refresh();
  };

  /** Park it in the 12W dump (same life area). */
  const toDump = async (idea: IdeaRow) => {
    if (idea.area === "food") return;
    const { error } = await rawDb.from("goal_dump").insert({ id: newId(), area: idea.area, text: idea.text.trim(), position: 999 });
    if (error) throw error;
    list.remove(idea.id);
    await refresh();
  };

  return { ...list, ideas: list.items, nextPos: (area: IdeaArea) => nextPos(list.items, area), toWeek, toDump };
}

export function useGoalDump() {
  const list = useItems({ table: "goal_dump", filters: {}, orderBy: ["position", "created_at"] });
  const qc = useQueryClient();

  /** Back into the current 12W as a goal. */
  const bringIn = async (row: GoalDumpRow, quarterId: string, position: number) => {
    const { error } = await rawDb.from("goals").insert({ id: newId(), quarter_id: quarterId, area: row.area, text: row.text.trim(), position });
    if (error) throw error;
    list.remove(row.id);
    await qc.invalidateQueries({ queryKey: ["goals"] });
  };

  /** An unfinished goal from an earlier 12W goes to the dump (server: one transaction). */
  const dumpGoal = async (goalId: string) => {
    const { error } = await rawDb.rpc("dump_goal", { p_goal: goalId });
    await qc.invalidateQueries({ queryKey: ["goals"] });
    await qc.invalidateQueries({ queryKey: ["goal_dump"] });
    if (error) throw error;
  };

  return { ...list, dump: list.items, bringIn, dumpGoal };
}
