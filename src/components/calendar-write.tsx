// Changing Google Calendar from the planner: deleting an event (× asks first: delete in Google, or
// only hide it here) and adding one (pick the calendar when there's more than one). Both need the
// account to have allowed edits; until then they offer to ask Google for it.
import { addDays, format } from "date-fns";
import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { X } from "lucide-react-native";
import { calendarAvailable, providerName, providerOf, useCalendarOps, useCalendarStatus, writableCalendars, writeError } from "@/data/calendar";
import type { CalendarEvent , DayEvent } from "@/lib/calendar-events";
import { dayChipLabel, fromISO, toISO } from "@/lib/dates";
import { parseHM } from "@/lib/task-time";
import { colors, fonts, radius, space } from "@/theme/tokens";
import { GhostButton, RuleInput } from "./ui";

/** A repeating event's one occurrence (Google instance ids end in _YYYYMMDD or _YYYYMMDDTHHMMSSZ). */
const isOccurrence = (key: string) => /_\d{8}(T\d{6}Z?)?$/.test(key);

/** × on a calendar event: delete it in Google (if allowed), or only take it off the planner. */
export function RemoveEventDialog({ event, onHide, onClose }: { event: DayEvent; onHide: () => void; onClose: () => void }) {
  const ops = useCalendarOps();
  const status = useCalendarStatus();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fromGoogle = !!event.account;
  const where = providerName(providerOf(status.accounts, event.account));
  const del = async () => {
    setBusy(true);
    setError(null);
    try {
      await ops.deleteEvent(event.key);
      onClose();
    } catch (e) {
      setError(await writeError(e));
      setBusy(false);
    }
  };
  return (
    <Sheet title={event.title} onClose={onClose}>
      {event.canEdit ? (
        <Text style={s.hint}>
          {event.organizer === false
            ? `Delete it from your ${where}? You're a guest, so it stays on the organiser's calendar.`
            : `Delete it from ${where}? Anyone invited is told it's cancelled.`}
          {isOccurrence(event.key) ? " Only this time — the rest of the series stays." : ""}
        </Text>
      ) : (
        <Text style={s.hint}>Take it off the planner? It stays in {fromGoogle ? where : "Presents"}.</Text>
      )}
      {error ? <Text style={s.error}>{error}</Text> : null}
      <View style={s.buttons}>
        {event.canEdit ? (
          <Pressable disabled={busy} onPress={del} accessibilityRole="button" style={({ pressed }) => [s.danger, (pressed || busy) && { opacity: 0.6 }]}>
            <Text style={s.dangerText}>{busy ? "Deleting…" : `Delete in ${where}`}</Text>
          </Pressable>
        ) : null}
        <Pressable
          disabled={busy}
          onPress={() => {
            onHide();
            onClose();
          }}
          accessibilityRole="button"
          style={({ pressed }) => [s.plain, pressed && { opacity: 0.6 }]}
        >
          <Text style={s.plainText}>{event.canEdit ? "Only hide it in the planner" : "Take it off the planner"}</Text>
        </Pressable>
        <GhostButton onPress={onClose} style={{ alignSelf: "center" }}>Keep it</GhostButton>
      </View>
      {fromGoogle && !event.canEdit ? <AllowEdits emails={[event.account!]} note={`To delete events in ${where} from here too:`} /> : null}
    </Sheet>
  );
}

/** Next full hour if the day is today (until 22:00), else 09:00. */
function defaultStart(date: string, now = new Date()) {
  if (date !== toISO(now) || now.getHours() >= 22) return "09:00";
  return `${String(now.getHours() + 1).padStart(2, "0")}:00`;
}

const LENGTHS: [number, string][] = [
  [30, "30 min"],
  [60, "1 h"],
  [90, "1 h 30"],
  [120, "2 h"],
];

/** Add an event to Google Calendar (optionally from a task: its text, day and time). */
export function AddEventSheet({
  initial,
  onClose,
  onAdded,
}: {
  initial: { title?: string; date: string; time?: string | null; description?: string };
  onClose: () => void;
  /** After it's in Google (e.g. link it to the task it came from). */
  onAdded?: (event: CalendarEvent) => void;
}) {
  const ops = useCalendarOps();
  const status = useCalendarStatus();
  const cals = writableCalendars(status.accounts);
  // The account's own (primary) calendar first: its id is the address.
  const sorted = [...cals].sort((a, b) => Number(b.calendar_id === b.email) - Number(a.calendar_id === a.email));
  const [title, setTitle] = useState(initial.title ?? "");
  const [date, setDate] = useState(initial.date);
  // At a time by default (the task's, else the next full hour today, else 09:00); "All day" is a tap away.
  const [allDay, setAllDay] = useState(false);
  const [timeText, setTimeText] = useState(initial.time ? initial.time.slice(0, 5) : defaultStart(initial.date));
  const [minutes, setMinutes] = useState(60);
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState(initial.description ?? "");
  const [meet, setMeet] = useState(false);
  const [calId, setCalId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = sorted.find((c) => c.id === calId) ?? sorted[0];
  // Google and Outlook accounts both connected: "your calendar"; one kind: its name.
  const kinds = new Set(status.accounts.map((a) => a.provider ?? "google"));
  const sheetName = kinds.size > 1 ? "your calendar" : providerName([...kinds][0]);
  const teams = chosen?.provider === "microsoft";
  const time = parseHM(timeText);
  const ready = !!title.trim() && !!chosen && (allDay || !!time) && !busy;
  const days = Array.from({ length: 7 }, (_, i) => addDays(fromISO(initial.date), i));

  const add = async () => {
    if (!ready || !chosen) return;
    setBusy(true);
    setError(null);
    try {
      const event = await ops.createEvent({
        calendarSourceId: chosen.id,
        title: title.trim(),
        date,
        allDay,
        time: allDay ? null : time,
        minutes: allDay ? null : minutes,
        location: location.trim(),
        description: description.trim(),
        meet,
      });
      onAdded?.(event);
      onClose();
    } catch (e) {
      setError(await writeError(e));
      setBusy(false);
    }
  };

  return (
    <Sheet title={`Add to ${sheetName}`} onClose={onClose}>
      {!status.loading && !cals.length ? (
        status.accounts.length ? (
          <AllowEdits emails={status.accounts.map((a) => a.email)} note="First, let the planner add events to your calendar:" path="today?gcal=add" />
        ) : (
          <Text style={s.hint}>Connect a Google or Outlook calendar in Settings first.</Text>
        )
      ) : (
        <>
          <RuleInput value={title} onChangeText={setTitle} placeholder="What…" accessibilityLabel="Event title" style={{ fontSize: 16 }} autoFocus={!initial.title} />
          <Text style={s.group}>Day</Text>
          <View style={s.chips}>
            {days.map((d) => {
              const iso = toISO(d);
              return <Chip key={iso} on={date === iso} label={dayChipLabel(d)} onPress={() => setDate(iso)} />;
            })}
          </View>
          {!days.some((d) => toISO(d) === date) ? <Text style={s.hint}>{format(fromISO(date), "EEEE d MMMM")}</Text> : null}
          <Text style={s.group}>Time</Text>
          <View style={[s.chips, { alignItems: "center" }]}>
            <Chip on={allDay} label="All day" onPress={() => setAllDay(true)} />
            <Chip on={!allDay} label="At a time" onPress={() => setAllDay(false)} />
            {!allDay ? (
              <RuleInput
                value={timeText}
                onChangeText={setTimeText}
                placeholder="10:00"
                accessibilityLabel="Start time"
                inputMode="numeric"
                style={[s.time, timeText && !time ? { color: colors.wineText } : null]}
              />
            ) : null}
          </View>
          {!allDay ? (
            <View style={s.chips}>
              {LENGTHS.map(([m, label]) => (
                <Chip key={m} on={minutes === m} label={label} onPress={() => setMinutes(m)} />
              ))}
            </View>
          ) : null}
          <Text style={s.group}>Where</Text>
          <RuleInput value={location} onChangeText={setLocation} placeholder="Address or place (optional)" accessibilityLabel="Location" maxLength={500} />
          <Text style={s.group}>Details</Text>
          <RuleInput value={description} onChangeText={setDescription} placeholder="Notes for the invite (optional)" accessibilityLabel="Description" autoGrow maxLength={8000} />
          <View style={s.chips}>
            <Chip on={meet} label={`${meet ? "✓" : "+"} ${teams ? "Teams meeting link" : "Google Meet link"}`} onPress={() => setMeet(!meet)} />
          </View>
          {sorted.length > 1 ? (
            <>
              <Text style={s.group}>Calendar</Text>
              <View style={s.chips}>
                {sorted.map((c) => (
                  <Chip key={c.id} on={chosen?.id === c.id} label={c.summary || c.email} dot={c.color} onPress={() => setCalId(c.id)} />
                ))}
              </View>
            </>
          ) : chosen ? (
            <Text style={s.hint}>Goes to {chosen.summary || chosen.email}.</Text>
          ) : null}
          {error ? <Text style={s.error}>{error}</Text> : null}
          <View style={s.buttons}>
            <Pressable disabled={!ready} onPress={add} accessibilityRole="button" style={({ pressed }) => [s.primary, (!ready || pressed) && { opacity: 0.5 }]}>
              <Text style={s.primaryText}>{busy ? "Adding…" : chosen ? `Add to ${providerName(chosen.provider)}` : "Add"}</Text>
            </Pressable>
            <GhostButton onPress={onClose} style={{ alignSelf: "center" }}>Cancel</GhostButton>
          </View>
        </>
      )}
    </Sheet>
  );
}

/** Accounts that haven't allowed edits yet: one button each (Google asks, on that account). */
function AllowEdits({ emails, note, path = "today" }: { emails: string[]; note: string; path?: string }) {
  const ops = useCalendarOps();
  const status = useCalendarStatus();
  const need = emails.filter((e) => !status.accounts.find((a) => a.email === e)?.canWrite);
  if (!need.length) return null;
  return (
    <View style={s.allow}>
      <Text style={s.hint}>{note}</Text>
      {need.map((email) => (
        <GhostButton key={email} onPress={() => void ops.connect({ write: true, email, path, provider: providerOf(status.accounts, email) })} style={{ alignSelf: "flex-start" }}>
          <Text style={s.link}>Allow edits for {email} →</Text>
        </GhostButton>
      ))}
    </View>
  );
}

function Chip({ on, label, onPress, dot }: { on: boolean; label: string; onPress: () => void; dot?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[s.chip, on && s.chipOn]}>
      {dot ? <View style={[s.dot, { backgroundColor: dot }]} /> : null}
      <Text style={[s.chipText, on && s.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={s.sheet}>
          <View style={s.head}>
            <Text style={s.title} numberOfLines={2}>{title}</Text>
            <Pressable accessibilityLabel="Close" hitSlop={10} onPress={onClose} style={({ pressed }) => [s.close, pressed && { opacity: 0.6 }]}>
              <X size={18} color={colors.mutedForeground} strokeWidth={1.75} />
            </Pressable>
          </View>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.3)", alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: { width: "100%", maxWidth: 440, backgroundColor: colors.paper, borderRadius: 10, borderWidth: 1, borderColor: colors.rule, padding: space.lg, gap: space.sm },
  head: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  title: { flex: 1, fontFamily: fonts.displayItalic, fontSize: 24, color: colors.gold },
  close: { width: 32, height: 32, alignItems: "center", justifyContent: "center", marginRight: -6 },
  hint: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: colors.mutedForeground },
  error: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.wineText },
  group: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground, marginTop: space.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.rule, borderRadius: 6, paddingVertical: 6, paddingHorizontal: 12 },
  chipOn: { borderColor: colors.gold, backgroundColor: colors.muted },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.ink },
  chipTextOn: { color: colors.gold },
  dot: { width: 7, height: 7, borderRadius: 4 },
  time: { width: 70, fontSize: 15, fontVariant: ["tabular-nums"] },
  buttons: { gap: space.sm, marginTop: space.md },
  danger: { backgroundColor: colors.wineFill, borderRadius: radius.pill, paddingVertical: 11, alignItems: "center" },
  dangerText: { fontFamily: fonts.sansMedium, fontSize: 13, letterSpacing: 1, textTransform: "uppercase", color: colors.onWine },
  primary: { backgroundColor: colors.ink, borderRadius: radius.pill, paddingVertical: 11, alignItems: "center" },
  primaryText: { fontFamily: fonts.sansMedium, fontSize: 13, letterSpacing: 1, textTransform: "uppercase", color: colors.paper },
  plain: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.pill, paddingVertical: 10, alignItems: "center" },
  plainText: { fontFamily: fonts.sansMedium, fontSize: 13, letterSpacing: 1, textTransform: "uppercase", color: colors.ink },
  allow: { gap: 2, marginTop: space.sm, borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: space.sm },
  link: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.gold },
});

/**
 * Back from Google on Today (after allowing edits): says how it went, and reopens the add sheet
 * if that's where you came from. Events are added from a task's menu ("Add to Google Calendar").
 */
export function CalendarReturn({ date }: { date: string }) {
  const status = useCalendarStatus();
  const ops = useCalendarOps();
  const router = useRouter();
  // Back from Google on Today (after allowing edits): say how it went, and reopen the add sheet
  // if that's where you came from (state is set once, from the link Google sent you back with).
  const { calendar: result, gcal } = useLocalSearchParams<{ calendar?: string; gcal?: string }>();
  const [open, setOpen] = useState(result === "connected" && gcal === "add");
  const [notice] = useState<string | null>(() =>
    !result || (result === "connected" && gcal === "add")
      ? null
      : result === "connected"
        ? "Done — you can now delete events in Google from here."
        : result === "cancelled"
          ? "Google wasn't changed (cancelled)."
          : "Couldn't reach Google. Please try again.",
  );
  // …and reload what the accounts may do now.
  const { refreshAll } = ops;
  useEffect(() => {
    if (!result) return;
    refreshAll();
    router.setParams({ calendar: undefined, gcal: undefined });
  }, [result, refreshAll, router]);
  if (!calendarAvailable || !status.accounts.length) return null;
  return (
    <>
      {notice ? <Text style={[s.hint, { alignSelf: "center" }]}>{notice}</Text> : null}
      {open ? <AddEventSheet initial={{ date }} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
