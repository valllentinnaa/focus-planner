// Shared shopping list: the people you pick can add, tick and delete on your list; a private link
// lets anyone see this week's list and tick things off, no account needed. Only the shopping list
// is shared (never cooking). See supabase/migrations/20261129100000_shared_shopping.sql.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import type { FoodItemRow } from "@/lib/database.types";
import { buildLink } from "@/lib/links";
import { rawDb, supabase } from "@/lib/supabase";
import { useUserId } from "./auth";
import { circlesAvailable } from "./circles";
import { shareBase } from "./wishlist";

export const shoppingSharingAvailable = circlesAvailable;
export const shoppingUrl = (token: string) => buildLink(shareBase(), "s", token);
/** Friends' lists change while you look at them: check again this often. */
const LIVE_MS = 15_000;

const rpc = async <T>(fn: string, args: Record<string, unknown> = {}) => {
  const { data, error } = await supabase.rpc(fn as never, args as never);
  if (error) throw error;
  return data as unknown as T;
};

type Shares = { sharing_with: string[]; shared_with_me: { user_id: string; name: string }[] };

/** Who I share my list with, and whose lists are shared with me. */
export function useShoppingShares() {
  const userId = useUserId();
  const qc = useQueryClient();
  const key = ["shopping_shares", userId];
  const q = useQuery({
    queryKey: key,
    enabled: shoppingSharingAvailable && !!userId,
    refetchInterval: LIVE_MS,
    queryFn: () => rpc<Shares>("my_shopping_shares"),
  });
  const set = useMutation({
    mutationFn: async ({ friendId, on }: { friendId: string; on: boolean }) => {
      const { error } = on
        ? await rawDb.from("shopping_shares").insert({ friend_id: friendId } as never)
        : await rawDb.from("shopping_shares").delete().eq("owner_id", userId!).eq("friend_id", friendId);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
  const leave = useMutation({
    mutationFn: async (ownerId: string) => {
      const { error } = await rawDb.from("shopping_shares").delete().eq("owner_id", ownerId).eq("friend_id", userId!);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
  return {
    sharingWith: new Set(q.data?.sharing_with ?? []),
    sharedWithMe: q.data?.shared_with_me ?? [],
    setShared: (friendId: string, on: boolean) => set.mutate({ friendId, on }),
    leave: (ownerId: string) => leave.mutate(ownerId),
    error: set.error ?? leave.error,
  };
}

/** My list's private link. Turning it off and on again makes a new link (the old one stops working). */
export function useShoppingLink() {
  const userId = useUserId();
  const qc = useQueryClient();
  const key = ["shopping_link", userId];
  const q = useQuery({
    queryKey: key,
    enabled: shoppingSharingAvailable && !!userId,
    queryFn: async () => {
      const { data, error } = await rawDb.from("shopping_links").select("token").maybeSingle();
      if (error) throw error;
      return (data?.token as string | undefined) ?? null;
    },
  });
  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await rawDb.from("shopping_links").insert({ user_id: userId } as never).select("token").single();
      if (error) throw error;
      return (data as { token: string }).token;
    },
    onSuccess: (token) => qc.setQueryData(key, token),
  });
  const turnOff = useMutation({
    mutationFn: async () => {
      const { error } = await rawDb.from("shopping_links").delete().eq("user_id", userId!);
      if (error) throw error;
    },
    onSuccess: () => qc.setQueryData(key, null),
  });
  return {
    token: q.data ?? null,
    create: () => create.mutate(),
    turnOff: () => turnOff.mutate(),
    busy: create.isPending || turnOff.isPending,
    error: create.error ?? turnOff.error,
  };
}

/** A friend's shopping list for a week: add, tick, delete (rows stay theirs). */
export function useFriendShopping(ownerId: string, weekStart: string) {
  const qc = useQueryClient();
  const key = ["food_items", "friend", ownerId, weekStart];
  const q = useQuery({
    queryKey: key,
    refetchInterval: LIVE_MS,
    queryFn: async () => {
      const { data, error } = await rawDb
        .from("food_items")
        .select("*")
        .eq("user_id", ownerId)
        .eq("list", "shopping")
        .eq("week_start", weekStart)
        .order("position")
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as unknown as FoodItemRow[];
    },
  });
  const items = q.data ?? [];
  const patchCache = (fn: (rows: FoodItemRow[]) => FoodItemRow[]) => qc.setQueryData<FoodItemRow[]>(key, (rows) => fn(rows ?? []));
  const write = useMutation({
    mutationFn: async (run: () => PromiseLike<{ error: unknown }>) => {
      const { error } = await run();
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
  return {
    items,
    loading: q.isLoading,
    add: (text: string) => {
      const t = text.trim().slice(0, 300);
      if (!t) return;
      const row = { id: Crypto.randomUUID(), user_id: ownerId, week_start: weekStart, list: "shopping" as const, text: t, done: false, position: items.length };
      patchCache((rows) => [...rows, { ...row, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }]);
      write.mutate(() => rawDb.from("food_items").insert(row as never));
    },
    setDone: (id: string, done: boolean) => {
      patchCache((rows) => rows.map((r) => (r.id === id ? { ...r, done } : r)));
      write.mutate(() => rawDb.from("food_items").update({ done } as never).eq("id", id));
    },
    remove: (id: string) => {
      patchCache((rows) => rows.filter((r) => r.id !== id));
      write.mutate(() => rawDb.from("food_items").delete().eq("id", id));
    },
  };
}

// ---------- public page (anyone with the link) ----------
export type SharedShopping = { owner: string; is_owner: boolean; week_start: string; items: { id: string; text: string; done: boolean }[] };

export function useSharedShopping(token: string, today: string) {
  const qc = useQueryClient();
  const key = ["shared_shopping", token, today];
  const q = useQuery({
    queryKey: key,
    enabled: shoppingSharingAvailable && !!token,
    refetchInterval: LIVE_MS,
    queryFn: () => rpc<SharedShopping | null>("get_shared_shopping", { p_token: token, p_today: today }),
  });
  const tick = useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) => rpc<boolean>("tick_shared_shopping", { p_token: token, p_item: id, p_done: done }),
    onMutate: ({ id, done }) =>
      qc.setQueryData<SharedShopping | null>(key, (l) => (l ? { ...l, items: l.items.map((i) => (i.id === id ? { ...i, done } : i)) } : l)),
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
  return { list: q.data ?? null, loading: q.isLoading, error: q.error, tick: (id: string, done: boolean) => tick.mutate({ id, done }) };
}
