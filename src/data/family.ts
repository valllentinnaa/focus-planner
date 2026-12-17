// Family: your family circle (people you're connected with) and its shared to-do list.
// A to-do with an assignee and a date shows up in that person's week; the database keeps the
// two in step (see the family migration), so here we only read/write family_tasks.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import type { FamilyTaskRow } from "@/lib/database.types";
import { fromISO, weekKey } from "@/lib/dates";
import { rawDb, supabase } from "@/lib/supabase";
import { useUserId } from "./auth";
import { circlesAvailable } from "./circles";
import { newId } from "./items";

/** Needs accounts (other people), so not in the local demo. */
export const familyAvailable = circlesAvailable;

export type FamilyMember = { user_id: string; name: string; is_me: boolean; is_owner: boolean };
export type Family = { id: string; name: string; is_owner: boolean; members: FamilyMember[] };
export type FamilyCandidate = { user_id: string; name: string; in_a_family: boolean };

const rpc = async <T>(fn: string, args: Record<string, unknown> = {}) => {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw error;
  return data as unknown as T;
};

export function familyErrorText(e: unknown) {
  const err = (e ?? {}) as { code?: string; message?: string };
  const msg = err.message ?? String(e);
  if (err.code === "42P01" || err.code === "PGRST202" || err.code === "PGRST205" || /does not exist|schema cache/i.test(msg))
    return "The database isn't updated for Family yet. Run: cd ~/focus-planner && npx supabase db push --remote";
  if (/already in a family/i.test(msg)) return "They’re already in a family.";
  if (/connected with/i.test(msg)) return "You can only add people you’re connected with.";
  if (/only the owner/i.test(msg)) return "Only the person who made the family can take someone out.";
  return `Something went wrong: ${msg}`;
}

/** Your family + which of your connections could join it. */
export function useFamily() {
  const userId = useUserId();
  const qc = useQueryClient();
  const key = ["family", userId];
  const q = useQuery({
    queryKey: key,
    enabled: familyAvailable && !!userId,
    queryFn: () => rpc<{ family: Family | null; candidates: FamilyCandidate[] }>("my_family"),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["family_tasks"] });
    qc.invalidateQueries({ queryKey: ["tasks"] });
  };
  const create = useMutation({ mutationFn: (members: string[]) => rpc<string>("create_family", { p_members: members }), onSettled: refresh });
  const add = useMutation({ mutationFn: (user: string) => rpc<boolean>("add_family_member", { p_user: user }), onSettled: refresh });
  const remove = useMutation({ mutationFn: (user: string) => rpc<boolean>("remove_family_member", { p_user: user }), onSettled: refresh });
  return {
    family: q.data?.family ?? null,
    candidates: q.data?.candidates ?? [],
    loading: q.isLoading,
    error: q.error,
    create: create.mutateAsync,
    add: add.mutateAsync,
    remove: remove.mutateAsync,
    busy: create.isPending || add.isPending || remove.isPending,
  };
}

/** The shared list. Re-checked every 20s while open (others edit it too). */
export function useFamilyTasks(familyId: string | null) {
  const userId = useUserId();
  const qc = useQueryClient();
  const key = useMemo(() => ["family_tasks", userId, familyId] as const, [userId, familyId]);
  const q = useQuery({
    queryKey: key,
    enabled: familyAvailable && !!userId && !!familyId,
    refetchInterval: 20_000,
    queryFn: async () => {
      const { data, error } = await rawDb
        .from("family_tasks")
        .select("*")
        .eq("family_id", familyId!)
        .order("position", { ascending: true })
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as FamilyTaskRow[];
    },
  });
  const setLocal = (fn: (cur: FamilyTaskRow[]) => FamilyTaskRow[]) => qc.setQueryData<FamilyTaskRow[]>(key, (cur) => fn(cur ?? []));
  const settle = () => {
    qc.invalidateQueries({ queryKey: key });
    // An item may have just landed in (or left) my week.
    qc.invalidateQueries({ queryKey: ["tasks"] });
  };

  const add = useMutation({
    mutationFn: async (row: { id: string; text: string; position: number }) => {
      const { error } = await rawDb.from("family_tasks").insert({ ...row, family_id: familyId! });
      if (error) throw error;
    },
    onMutate: (row) => {
      const now = new Date().toISOString();
      setLocal((cur) => [
        ...cur,
        { ...row, family_id: familyId!, done: false, assignee_id: null, due_date: null, week_start: null, created_by: userId ?? null, created_at: now, updated_at: now },
      ]);
    },
    onSettled: settle,
  });
  const update = useMutation({
    mutationFn: async ({ id, ...change }: { id: string } & Partial<Pick<FamilyTaskRow, "text" | "done" | "assignee_id" | "due_date" | "position">>) => {
      const { error } = await rawDb.from("family_tasks").update(change).eq("id", id);
      if (error) throw error;
    },
    onMutate: ({ id, ...change }) =>
      setLocal((cur) =>
        cur.map((t) => {
          if (t.id !== id) return t;
          const next = { ...t, ...change };
          // Mirror the database: a dated, assigned item sits in that week; unassigned sits nowhere.
          if (!next.assignee_id) next.week_start = null;
          else if (next.due_date) next.week_start = weekKey(fromISO(next.due_date));
          else if ("assignee_id" in change && change.assignee_id !== t.assignee_id) next.week_start = null;
          return next;
        }),
      ),
    onSettled: settle,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await rawDb.from("family_tasks").delete().eq("id", id);
      if (error) throw error;
    },
    onMutate: (id) => setLocal((cur) => cur.filter((t) => t.id !== id)),
    onSettled: settle,
  });

  const tasks = q.data ?? [];
  return {
    tasks,
    loading: q.isLoading,
    error: q.error ?? add.error ?? update.error ?? remove.error,
    add: (text: string) => {
      const t = text.trim().slice(0, 500);
      if (!t) return;
      add.mutate({ id: newId(), text: t, position: tasks.reduce((m, x) => Math.max(m, x.position), -1) + 1 });
    },
    update: (id: string, change: Partial<Pick<FamilyTaskRow, "text" | "done" | "assignee_id" | "due_date" | "position">>) => update.mutate({ id, ...change }),
    remove: (id: string) => remove.mutate(id),
  };
}
