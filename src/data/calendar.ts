// Google Calendar. Talks to the `google-calendar` edge function, which holds the Google tokens; the
// client only ever sees event data. "Hide" takes an event off the planner only. Adding and deleting
// events in Google works once the user allows it for an account (asked for then, not before).
// Not available in demo mode (there is no backend to hold the tokens).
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

/** Calendars and account status count as fresh for 30 min: no refetch within that; afterwards the cached
 * copy shows instantly while a fresh one loads in the background. */
const FRESH_MS = 30 * 60_000;
/** Events go stale fast: coming back to the tab (e.g. after deleting one in Google Calendar)
 * reloads them, while the cached copy keeps showing meanwhile. */
const EVENTS_FRESH_MS = 15_000;

export const calendarAvailable = !env.demo;

export type CalendarSource = { id: string; connection_id: string; calendar_id: string; summary: string; color: string; enabled: boolean; writable?: boolean };
/** Older servers send no provider: those accounts are Google. */
export type CalendarProvider = "google" | "microsoft";
export type CalendarAccount = { id: string; email: string; canWrite?: boolean; provider?: CalendarProvider; calendars: CalendarSource[] };
/** "Google Calendar" / "Outlook" for a provider. */
export const providerName = (p: CalendarProvider | undefined) => (p === "microsoft" ? "Outlook" : "Google Calendar");
/** Which service an account (by address) is on. */
export const providerOf = (accounts: CalendarAccount[], email: string | undefined): CalendarProvider =>
  accounts.find((a) => a.email === email)?.provider ?? "google";
/** A calendar new events can go to: on, writable, on an account that allowed edits. */
export type WritableCalendar = CalendarSource & { email: string; provider: CalendarProvider };
export const writableCalendars = (accounts: CalendarAccount[]): WritableCalendar[] =>
  accounts.flatMap((a) =>
    a.canWrite ? a.calendars.filter((c) => c.enabled && c.writable).map((c) => ({ ...c, email: a.email, provider: a.provider ?? "google" })) : [],
  );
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
const NO_EVENTS: CalendarEvent[] = [];
export function useCalendarEvents(firstISO: string, lastISO: string) {
  const userId = useUserId();
  const hidden = useHidden();
  const status = useCalendarStatus();
  const connected = status.accounts.length > 0;
  const q = useQuery({
    queryKey: ["gcal", userId, "events", firstISO, lastISO],
    enabled: calendarAvailable && !!userId && connected,
    queryFn: () => call<{ events: CalendarEvent[]; errors: AccountError[] }>("events", rangeBounds(firstISO, lastISO)),
    staleTime: EVENTS_FRESH_MS,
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
  return { byDay, events: q.data?.events ?? NO_EVENTS, errors: q.data?.errors ?? [], connected, loading: connected && q.isLoading };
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

  const eventsKey = ["gcal", userId, "events"];
  /** Add an event in Google; it shows in the planner right away. */
  const createEvent = useMutation({
    mutationFn: (input: {
      calendarSourceId: string;
      title: string;
      date: string;
      allDay: boolean;
      time?: string | null;
      minutes?: number | null;
      location?: string;
      description?: string;
      meet?: boolean;
    }) =>
      call<{ event: CalendarEvent }>("create", { ...input, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
    onSuccess: ({ event }) => {
      // Into every cached range (the screens recalc days from it); a refetch confirms.
      qc.setQueriesData<{ events: CalendarEvent[]; errors: AccountError[] }>({ queryKey: eventsKey }, (cur) => cur && { ...cur, events: [...cur.events, event] });
      void qc.invalidateQueries({ queryKey: eventsKey });
    },
  });
  /** Delete (cancel) an event in Google. Gone from the planner at once; back if it fails. */
  const deleteEvent = useMutation({
    mutationFn: (key: string) => call("delete", { key }),
    onMutate: async (key) => {
      await qc.cancelQueries({ queryKey: eventsKey });
      const before = qc.getQueriesData<{ events: CalendarEvent[]; errors: AccountError[] }>({ queryKey: eventsKey });
      qc.setQueriesData<{ events: CalendarEvent[]; errors: AccountError[] }>({ queryKey: eventsKey }, (cur) => cur && { ...cur, events: cur.events.filter((e) => e.key !== key) });
      return { before };
    },
    onError: (_e, _k, ctx) => ctx?.before.forEach(([k, v]) => qc.setQueryData(k, v)),
    onSettled: () => qc.invalidateQueries({ queryKey: eventsKey }),
  });

  const disconnect = useMutation({ mutationFn: (connectionId: string) => call("disconnect", { connectionId }), onSettled: refreshAll });
  const resync = useMutation({ mutationFn: () => call("refresh"), onSettled: refreshAll });

  /**
   * Send the user to Google (or Microsoft, for Outlook) to connect an account. Web: full-page
   * redirect back to `path`. `contacts` also asks for read-only contacts (Presents import, Google).
   */
  const connect = useCallback(async (opts?: { contacts?: boolean; path?: string; write?: boolean; email?: string; provider?: CalendarProvider }) => {
    const path = opts?.path ?? "settings";
    const returnTo = Platform.OS === "web" ? `${window.location.origin}/${path}` : Linking.createURL(path);
    const { url } = await call<{ url: string }>("auth-url", {
      returnTo,
      contacts: !!opts?.contacts,
      write: !!opts?.write,
      loginHint: opts?.email,
      ...(opts?.provider === "microsoft" ? { provider: "microsoft" } : {}),
    });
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
    /** Resolves with the new event; rejects with the reason (see writeError). */
    createEvent: (input: Parameters<typeof createEvent.mutateAsync>[0]) => createEvent.mutateAsync(input).then((r) => r.event),
    deleteEvent: (key: string) => deleteEvent.mutateAsync(key),
    creating: createEvent.isPending,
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

/** What went wrong adding / deleting, in plain words. */
export async function writeError(e: unknown): Promise<string> {
  // supabase-js FunctionsHttpError: the function's JSON is on .context (a Response).
  const ctx = (e as { context?: Response } | null)?.context;
  const body = ctx && typeof ctx.json === "function" ? ((await ctx.json().catch(() => ({}))) as { error?: string }) : {};
  if (body.error === "not_allowed") return "You're not allowed to change this calendar.";
  if (body.error === "google_token_error" || body.error === "microsoft_token_error" || ctx?.status === 409) return "The calendar needs you to sign in again — reconnect the account in Settings.";
  return "Couldn't reach your calendar — please try again.";
}
