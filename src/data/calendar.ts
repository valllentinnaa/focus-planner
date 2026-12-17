// Google Calendar (read-only). Talks to the `google-calendar` edge function, which holds the Google
// tokens; the client only ever sees event data. "Remove" hides an event in the planner — Google is
// never changed. Not available in demo mode (there is no backend to hold the tokens).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { useCallback, useMemo } from "react";
import { Platform } from "react-native";
import { eventsByDay, rangeBounds, type CalendarEvent } from "@/lib/calendar-events";
import { env } from "@/lib/env";
import { CACHE_MAX_AGE } from "@/lib/query-cache";
import { rawDb, supabase } from "@/lib/supabase";
import { birthdayEvents } from "@/lib/birthdays";
import { calendarOf, eventArea, eventAreaKey, guessArea, type EventArea } from "@/lib/calendar-areas";
import { useMateBirthdays, withFriendBirthday } from "./my-birthday";
import { useUserId } from "./auth";
import { useItems } from "./items";
import { useSettings } from "./profile";

/** Events/calendars count as fresh for 30 min: no refetch within that; afterwards the cached
 * copy shows instantly while a fresh one loads in the background. */
const FRESH_MS = 30 * 60_000;

export const calendarAvailable = !env.demo;

export type CalendarSource = { id: string; connection_id: string; calendar_id: string; summary: string; color: string; enabled: boolean };
export type CalendarAccount = { id: string; email: string; calendars: CalendarSource[] };
/** reconnect: the sign-in stopped working; gone: a calendar no longer exists (it's been switched off); failed: try again later. */
type AccountError = { account: string; error: "reconnect" | "failed" | "gone"; calendar?: string };

export async function call<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke(`google-calendar/${action}`, { body });
  if (error) throw error;
  return data as T;
}

export function useCalendarStatus() {
  const userId = useUserId();
  const q = useQuery({
    queryKey: ["gcal", userId, "status"],
    enabled: calendarAvailable && !!userId,
    queryFn: () => call<{ accounts: CalendarAccount[] }>("status"),
    staleTime: FRESH_MS,
    gcTime: CACHE_MAX_AGE,
  });
  return { accounts: q.data?.accounts ?? [], loading: q.isLoading, error: q.error };
}

function useHidden() {
  const userId = useUserId();
  return useQuery({
    queryKey: ["gcal", userId, "hidden"],
    enabled: calendarAvailable && !!userId,
    queryFn: async () => {
      const { data, error } = await rawDb.from("hidden_calendar_events").select("event_key");
      if (error) throw error;
      // A plain array (not a Set) so it can be cached on the device as JSON.
      return (data ?? []).map((r: { event_key: string }) => r.event_key) as string[];
    },
    staleTime: Infinity,
    gcTime: CACHE_MAX_AGE,
  });
}

/** Events from the enabled calendars for a range of days, grouped by day, minus removed ones. */
export function useCalendarEvents(firstISO: string, lastISO: string) {
  const userId = useUserId();
  const hidden = useHidden();
  const status = useCalendarStatus();
  const connected = status.accounts.length > 0;
  const q = useQuery({
    queryKey: ["gcal", userId, "events", firstISO, lastISO],
    enabled: calendarAvailable && !!userId && connected,
    queryFn: () => call<{ events: CalendarEvent[]; errors: AccountError[] }>("events", rangeBounds(firstISO, lastISO)),
    staleTime: FRESH_MS,
    gcTime: CACHE_MAX_AGE,
  });
  // Birthdays from Presents ride along as all-day events (they work without Google, too).
  const { settings } = useSettings();
  const people = useItems({ table: "people", filters: {}, orderBy: ["name"], enabled: settings.showPresents });
  // Friends linked in People bring their own birthday.
  const mateBirthdays = useMateBirthdays();
  const birthdays = useMemo(
    () => (settings.showPresents ? birthdayEvents(people.items.map((p) => withFriendBirthday(p, mateBirthdays)), firstISO, lastISO) : []),
    [settings.showPresents, people.items, mateBirthdays, firstISO, lastISO],
  );
  const byDay = useMemo(
    () => eventsByDay([...birthdays, ...(q.data?.events ?? [])], new Set(Array.isArray(hidden.data) ? hidden.data : [])),
    [birthdays, q.data, hidden.data],
  );
  // First load only (no cached copy yet): screens show a placeholder where events go.
  return { byDay, errors: q.data?.errors ?? [], connected, loading: connected && q.isLoading };
}

export function useCalendarOps() {
  const qc = useQueryClient();
  const userId = useUserId();
  const refreshAll = useCallback(() => qc.invalidateQueries({ queryKey: ["gcal"] }), [qc]);

  const hide = useMutation({
    mutationFn: async (key: string) => {
      const { error } = await rawDb.from("hidden_calendar_events").upsert({ event_key: key }, { onConflict: "user_id,event_key", ignoreDuplicates: true });
      if (error) throw error;
    },
    onMutate: (key) => qc.setQueryData<string[]>(["gcal", userId, "hidden"], (cur) => [...(Array.isArray(cur) ? cur : []), key]),
    onError: () => qc.invalidateQueries({ queryKey: ["gcal", userId, "hidden"] }),
  });

  const restoreHidden = useMutation({
    mutationFn: async () => {
      const { error } = await rawDb.from("hidden_calendar_events").delete().eq("user_id", userId);
      if (error) throw error;
    },
    onSuccess: () => qc.setQueryData<string[]>(["gcal", userId, "hidden"], []),
  });

  const setEnabled = useMutation({
    mutationFn: async ({ id, enabled }: { id: string; enabled: boolean }) => {
      const { error } = await rawDb.from("calendar_sources").update({ enabled }).eq("id", id);
      if (error) throw error;
    },
    onMutate: ({ id, enabled }) =>
      qc.setQueryData<{ accounts: CalendarAccount[] }>(["gcal", userId, "status"], (cur) =>
        cur && { accounts: cur.accounts.map((a) => ({ ...a, calendars: a.calendars.map((c) => (c.id === id ? { ...c, enabled } : c)) })) },
      ),
    onSettled: refreshAll,
  });

  const disconnect = useMutation({ mutationFn: (connectionId: string) => call("disconnect", { connectionId }), onSettled: refreshAll });
  const resync = useMutation({ mutationFn: () => call("refresh"), onSettled: refreshAll });

  /**
   * Send the user to Google to connect an account. Web: full-page redirect back to `path`.
   * `contacts` also asks for read-only contacts (Presents import).
   */
  const connect = useCallback(async (opts?: { contacts?: boolean; path?: "settings" | "presents" }) => {
    const path = opts?.path ?? "settings";
    const returnTo = Platform.OS === "web" ? `${window.location.origin}/${path}` : Linking.createURL(path);
    const { url } = await call<{ url: string }>("auth-url", { returnTo, contacts: !!opts?.contacts });
    if (Platform.OS === "web") {
      window.location.assign(url);
      return;
    }
    await WebBrowser.openAuthSessionAsync(url, returnTo);
    await refreshAll();
  }, [refreshAll]);

  return {
    connect,
    hide: (key: string) => hide.mutate(key),
    restoreHidden: () => restoreHidden.mutate(),
    setEnabled: (id: string, enabled: boolean) => setEnabled.mutate({ id, enabled }),
    disconnect: (connectionId: string) => disconnect.mutate(connectionId),
    /** Re-read the calendars; onDone(ok) so the screen can say what happened. */
    resync: (onDone?: (ok: boolean) => void) => resync.mutate(undefined, { onSuccess: () => onDone?.(true), onError: () => onDone?.(false) }),
    refreshAll,
    busy: disconnect.isPending || resync.isPending,
  };
}

/**
 * Life areas for calendar events (area colours): each calendar's (set in Settings, or guessed from
 * the account's address) and single events filed under another area.
 */
export function useCalendarAreas() {
  const qc = useQueryClient();
  const userId = useUserId();
  const status = useCalendarStatus();
  const on = calendarAvailable && !!userId && status.accounts.length > 0;
  const sourcesKey = ["gcal", userId, "areas", "calendars"];
  const eventsKey = ["gcal", userId, "areas", "events"];
  const sources = useQuery({
    queryKey: sourcesKey,
    enabled: on,
    queryFn: async () => {
      const { data, error } = await rawDb.from("calendar_sources").select("id, calendar_id, area");
      if (error) throw error;
      return (data ?? []) as { id: string; calendar_id: string; area: EventArea | null }[];
    },
    staleTime: FRESH_MS,
    gcTime: CACHE_MAX_AGE,
  });
  const own = useQuery({
    queryKey: eventsKey,
    enabled: on,
    queryFn: async () => {
      const { data, error } = await rawDb.from("calendar_event_areas").select("event_key, area");
      if (error) throw error;
      return (data ?? []) as { event_key: string; area: EventArea }[];
    },
    staleTime: Infinity,
    gcTime: CACHE_MAX_AGE,
  });

  const calendars = useMemo(() => {
    const m = new Map<string, { area: EventArea | null; email: string; sourceId: string }>();
    for (const a of status.accounts)
      for (const c of a.calendars) m.set(c.calendar_id, { area: sources.data?.find((s) => s.id === c.id)?.area ?? null, email: a.email, sourceId: c.id });
    return m;
  }, [status.accounts, sources.data]);
  const ownMap = useMemo(() => new Map((own.data ?? []).map((r) => [r.event_key, r.area] as const)), [own.data]);

  const setCalendarArea = useMutation({
    mutationFn: async ({ id, area }: { id: string; area: EventArea | null }) => {
      const { error } = await rawDb.from("calendar_sources").update({ area }).eq("id", id);
      if (error) throw error;
    },
    onMutate: ({ id, area }) => qc.setQueryData<{ id: string; calendar_id: string; area: EventArea | null }[]>(sourcesKey, (cur) => (cur ?? []).map((s) => (s.id === id ? { ...s, area } : s))),
    onError: () => qc.invalidateQueries({ queryKey: sourcesKey }),
  });
  const setEventArea = useMutation({
    mutationFn: async ({ key, area }: { key: string; area: EventArea | null }) => {
      const event_key = eventAreaKey(key);
      const { error } = area
        ? await rawDb.from("calendar_event_areas").upsert({ event_key, area }, { onConflict: "user_id,event_key" })
        : await rawDb.from("calendar_event_areas").delete().eq("event_key", event_key);
      if (error) throw error;
    },
    onMutate: ({ key, area }) => {
      const event_key = eventAreaKey(key);
      qc.setQueryData<{ event_key: string; area: EventArea }[]>(eventsKey, (cur) => [...(cur ?? []).filter((r) => r.event_key !== event_key), ...(area ? [{ event_key, area }] : [])]);
    },
    onError: () => qc.invalidateQueries({ queryKey: eventsKey }),
  });

  return {
    /** The area an event counts as, or null (unknown calendar, e.g. birthdays). */
    areaOf: (eventKey: string) => eventArea(eventKey, ownMap, calendars),
    /** Whether the event has its own area (not its calendar's). */
    hasOwnArea: (eventKey: string) => ownMap.has(eventAreaKey(eventKey)),
    /** A calendar's area as set (null: not set), and its guess. */
    calendarArea: (calendarId: string) => ({ set: calendars.get(calendarId)?.area ?? null, guess: guessArea(calendars.get(calendarId)?.email) }),
    calendarDefault: (eventKey: string) => {
      const c = calendars.get(calendarOf(eventKey));
      return c ? (c.area ?? guessArea(c.email)) : null;
    },
    setCalendarArea: (id: string, area: EventArea | null) => setCalendarArea.mutate({ id, area }),
    setEventArea: (key: string, area: EventArea | null) => setEventArea.mutate({ key, area }),
  };
}
