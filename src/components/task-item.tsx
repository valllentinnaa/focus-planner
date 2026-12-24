import { addDays, format } from "date-fns";
import { textPx } from "@/lib/text-size";
import { useEffect, useRef, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { TaskRow } from "@/lib/database.types";
import { fromISO, dayChipLabel, toISO } from "@/lib/dates";
import { CustomDate } from "./custom-date";
import { multiDayState } from "@/lib/multi-day";
import { AREAS, AREA_LABELS } from "@/lib/tasks";
import type { TaskOps } from "@/data/tasks";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { CheckBox, GhostButton, OutlineButton, RuleInput, RemoveButton } from "./ui";
import { Clock, NotebookText, X } from "lucide-react-native";
import { NoteDialog } from "./note-dialog";
import { extractTime, parseHM, shortTime } from "@/lib/task-time";
import { DragHandle } from "./drag";
import { useFocusLink } from "./week-focus";
import { useDayFocusLink } from "./day-focus";
import { AddEventSheet } from "./calendar-write";
import { calendarAvailable, useCalendarOps, useCalendarStatus } from "@/data/calendar";
import { DeleteLinkedEvent } from "./delete-linked-event";

/**
 * One task line: check it off (strikes through), edit its text, postpone it to next week,
 * or open the move menu to schedule it to a day or file it under a life area. On the Week
 * screen it also carries a drag handle to drop it into a day box or life area.
 */
export function TaskItem({
  task,
  ops,
  compact,
  draggable,
  inDay,
  showDay,
  tint,
  kids,
  hideTime,
}: {
  /** Phone Week boxes: order by time, but don't print it (Today shows the hours). */
  hideTime?: boolean;
  /** The days of a multi-day list item ("limfni ×3"), each ticked on its own. */
  kids?: TaskRow[];
  /** Life-area colour for the text (Today, when colours are on). null/undefined = normal ink. */
  tint?: string | null;
  task: TaskRow;
  ops: TaskOps;
  compact?: boolean;
  draggable?: boolean;
  /** Shown inside a day box: ✕ takes a life-area task off the day instead of deleting it. */
  inDay?: boolean;
  /** In the Week's life-area lists: tag a task that's also on a day (THU). */
  showDay?: boolean;
}) {
  // Written in a blank line with "⋯": open straight on its options.
  const [menu, setMenu] = useState(() => ops.menuId === task.id);
  const [addingEvent, setAddingEvent] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  const calendarOps = useCalendarOps();
  const [noting, setNoting] = useState(false);
  const hasNote = !!task.body?.trim();
  const calendar = useCalendarStatus();
  // Any task can go into Google Calendar (Week lists too); one without a day starts on today.
  const canAddEvent = calendarAvailable && calendar.accounts.length > 0;
  // ↪ ⋯ ✕ show only while you're working on the task (clicked into it / typing). Hiding waits a
  // moment after the text loses focus, so a click on one of the buttons still lands.
  const [active, setActive] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);
  const [timeSheet, setTimeSheet] = useState(false);
  const showActions = active || menu || timeSheet;
  // "reach 13:00" on a task that's on a day: the time moves out of the text into the task's time.
  const moveTimeOut = () => {
    if (!task.task_date) return;
    const found = extractTime(task.text);
    if (found && found.rest) ops.setTime(task.id, found.time, found.rest);
  };
  const focus = useFocusLink();
  const dayFocus = useDayFocusLink();
  // Multi-day: ×open days (or ×all once done), the days as tags, and multi-select in Move.
  const multi = !!kids?.length;
  // Missed days don't count: once nothing is left to do, the list item shows ticked (never "×0").
  const md = multi ? multiDayState(task, kids!, toISO(new Date())) : null;
  const shownDone = md ? md.done : task.done;
  const pickedDays = multi ? kids!.map((k) => k.task_date!).filter(Boolean) : task.task_date ? [task.task_date] : [];
  // Several days only from the Week's life-area list (showDay). Anywhere else (Today, a day box)
  // picking a day moves the task there.
  const multiSelect = !!showDay && !!task.area && !task.parent_id && !task.habit_id;
  const toggleDay = (iso: string) =>
    ops.setDays(task, pickedDays.includes(iso) ? pickedDays.filter((d) => d !== iso) : [...pickedDays, iso]);
  const isFocus = !!focus && focus.focusTaskId === task.id;
  // The Move sheet's days: the task's week, or earlier/later weeks with ‹ ›.
  const [weekOffset, setWeekOffset] = useState(0);
  const shownMonday = addDays(fromISO(task.week_start), 7 * weekOffset);
  const days = Array.from({ length: 7 }, (_, i) => addDays(shownMonday, i));
  // Several days at once only within the task's own week.
  const pickMany = multiSelect && weekOffset === 0;


  return (
    <View style={s.row}>
      {draggable ? <DragHandle task={task} label={task.text} /> : null}
      <CheckBox size={compact ? 16 : 18} checked={shownDone} onChange={(done) => ops.setDone(task.id, done)} />
      {isFocus ? <Text style={s.star} accessibilityLabel="Week's focus">★</Text> : null}
      {dayFocus?.focusTaskId === task.id ? <Text style={s.star} accessibilityLabel="Today's focus">★</Text> : null}
      {task.task_time && !hideTime ? (
        <Pressable onPress={() => setTimeSheet(true)} hitSlop={6} accessibilityLabel={`At ${shortTime(task.task_time)}. Change time`}>
          {/* The time stays the checkbox's colour; only the text takes the area colour. */}
          <Text style={[s.time, compact && { fontSize: 11 }, shownDone && s.done]}>{shortTime(task.task_time)}</Text>
        </Pressable>
      ) : null}
      <RuleInput
        value={task.text}
        onChangeText={(text) => ops.setText(task.id, text)}
        placeholder="task…"
        autoFocus={ops.focusId === task.id}
        onFocus={(e) => {
          if (hideTimer.current) clearTimeout(hideTimer.current);
          setActive(true);
          // Just made from a blank line: keep typing after the first letter.
          if (Platform.OS === "web" && ops.focusId === task.id) {
            const el = e.target as unknown as HTMLInputElement;
            el.setSelectionRange?.(el.value.length, el.value.length);
          }
        }}
        onBlur={() => {
          moveTimeOut();
          hideTimer.current = setTimeout(() => {
            setActive(false);
            // Left empty: drop it, so blank items never pile up out of sight.
            if (!task.text.trim() && !task.habit_id) ops.remove(task.id);
          }, 250);
        }}
        onSubmitEditing={() => {
          moveTimeOut();
          // Enter: start the next item right below (same place), unless this one is still empty.
          if (task.text.trim() && !task.habit_id) ops.add(task.task_date ? { kind: "day", date: task.task_date } : task.area ? { kind: "area", area: task.area } : { kind: "loose" }, task.week_start, "", task.position + 1);
        }}
        // Long items: the whole text while you're on it. Otherwise a day box (narrow, esp. on a
        // phone) keeps each item to one line, and lists to at most two. Enter still finishes.
        autoGrow
        blurOnSubmit
        style={[
          { flex: 1, fontSize: compact ? 13 : 14 },
          !active && (compact ? s.oneLine : s.twoLines),
          shownDone && s.done,
          tint ? { color: tint } : null,
          tint && shownDone ? s.tintDone : null,
        ]}
      />
      {hasNote ? (
        <Pressable onPress={() => setNoting(true)} hitSlop={6} accessibilityLabel="Open note" style={({ pressed }) => pressed && { opacity: 0.6 }}>
          <NotebookText size={14} color={colors.gold} strokeWidth={1.7} />
        </Pressable>
      ) : null}
      {md ? <Text style={[s.count, md.done && s.done]}>×{md.done ? md.total : md.open}</Text> : null}
      {showDay && pickedDays.length ? (
        <Pressable onPress={() => { setWeekOffset(0); setMenu(true); }} hitSlop={4} accessibilityLabel={`On ${pickedDays.map((d) => format(fromISO(d), "EEEE")).join(", ")}. Change days`}>
          <Text style={s.when}>{pickedDays.map((d) => format(fromISO(d), "EEE")).join(" · ")}</Text>
        </Pressable>
      ) : null}
      {showActions ? (
        <>
          {task.task_date ? (
            <GhostButton accessibilityLabel={task.task_time ? "Change time" : "Add a time"} onPress={() => setTimeSheet(true)}>
              <Clock size={14} color={colors.gold} strokeWidth={1.75} />
            </GhostButton>
          ) : null}
          {/* ↪ A day task moves to the next day; a list item (no day) to next week. */}
          <GhostButton
            accessibilityLabel={task.task_date ? "Postpone to the next day" : "Postpone to next week"}
            onPress={() => (task.task_date ? ops.move(task, { kind: "day", date: ops.nextDay(task.task_date) }) : ops.postpone(task))}
          >
            <Text style={s.act}>↪</Text>
          </GhostButton>
          <GhostButton accessibilityLabel="Move" onPress={() => { setWeekOffset(0); setMenu(true); }}>
            <Text style={s.act}>⋯</Text>
          </GhostButton>
        </>
      ) : null}
      {/* ✕ is always there (to drop a task at once); in tight boxes only while you're on the task. */}
      {showActions || !compact ? (
        <RemoveButton
          accessibilityLabel={inDay && task.area ? "Remove from this day" : "Remove"}
          onPress={() => {
            if (inDay && task.area) ops.unschedule(task);
            // Added to Google Calendar: ask whether the event goes too.
            else if (task.gcal_key && calendarAvailable) setAskDelete(true);
            else ops.remove(task.id);
          }} />
      ) : null}

      {askDelete ? (
        <DeleteLinkedEvent
          title={task.text}
          onBoth={async () => {
            await calendarOps.deleteEvent(task.gcal_key!);
            ops.remove(task.id);
          }}
          onTaskOnly={() => ops.remove(task.id)}
          onClose={() => setAskDelete(false)}
        />
      ) : null}
      {noting ? (
        <NoteDialog
          initial={{ title: task.text, body: task.body ?? "" }}
          titlePlaceholder="Task"
          onSave={async (v) => {
            if (v.title !== task.text) ops.setText(task.id, v.title);
            await ops.setBody(task.id, v.body);
          }}
          onClose={() => setNoting(false)}
        />
      ) : null}
      {addingEvent ? (
        <AddEventSheet
          initial={{ title: task.text, date: task.task_date ?? toISO(new Date()), time: task.task_time, description: task.body ?? "" }}
          onAdded={(ev) => ops.setGcal(task.id, ev.key)}
          onClose={() => setAddingEvent(false)}
        />
      ) : null}
      {timeSheet ? (
        <TimeSheet
          initial={shortTime(task.task_time)}
          title={task.text}
          onClose={() => setTimeSheet(false)}
          onSave={(t) => {
            ops.setTime(task.id, t);
            setTimeSheet(false);
          }}
        />
      ) : null}

      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={s.backdrop} onPress={() => setMenu(false)}>
          <Pressable style={s.sheet}>
            <View style={s.sheetHead}>
              <Text style={s.sheetTitle}>Move task</Text>
              <Pressable accessibilityLabel="Close" hitSlop={10} style={({ pressed }) => [s.close, pressed && { opacity: 0.6 }]} onPress={() => setMenu(false)}>
                <X size={18} color={colors.mutedForeground} strokeWidth={1.75} />
              </Pressable>
            </View>

            {dayFocus && !task.done && dayFocus.focusTaskId !== task.id ? (
              <Pressable style={s.makeFocus} onPress={() => { dayFocus.makeFocus(task); setMenu(false); }}>
                <Text style={s.postponeText}>☀  Make this today’s focus</Text>
              </Pressable>
            ) : null}
            {focus ? (
              <Pressable
                style={[s.makeFocus, isFocus && s.chipActive, !isFocus && !focus.canChange && { opacity: 0.5 }]}
                disabled={isFocus || !focus.canChange}
                onPress={() => { focus.makeFocus(task); setMenu(false); }}
              >
                <Text style={[s.postponeText, isFocus && s.chipTextActive]}>
                  {isFocus
                    ? "★  This is the week’s focus"
                    : focus.canChange
                      ? "★  Make this the week’s focus"
                      : "★  Finish this week’s focus first"}
                </Text>
              </Pressable>
            ) : null}

            <Pressable style={s.makeFocus} onPress={() => { setMenu(false); setNoting(true); }}>
              <Text style={s.postponeText}>✎  {hasNote ? "Open note" : "Add a note"}</Text>
            </Pressable>

            {canAddEvent ? (
              <Pressable style={s.makeFocus} onPress={() => { setMenu(false); setAddingEvent(true); }}>
                <Text style={s.postponeText}>＋  Add to Google Calendar</Text>
              </Pressable>
            ) : null}

            <View style={s.groupRow}>
              <Text style={[s.group, { flex: 1 }]}>{pickMany ? "Days — one or more" : "Day"}</Text>
              <GhostButton accessibilityLabel="Earlier week" onPress={() => setWeekOffset(weekOffset - 1)}>
                <Text style={s.act}>‹</Text>
              </GhostButton>
              <Text style={s.weekLabel}>{format(shownMonday, "MMM d")} – {format(addDays(shownMonday, 6), "MMM d")}</Text>
              <GhostButton accessibilityLabel="Later week" onPress={() => setWeekOffset(weekOffset + 1)}>
                <Text style={s.act}>›</Text>
              </GhostButton>
            </View>
            <View style={s.dayGrid}>
              {days.map((d) => {
                const iso = format(d, "yyyy-MM-dd");
                const active = pickMany ? pickedDays.includes(iso) : task.task_date === iso;
                return (
                  <Pressable
                    key={iso}
                    style={[s.chip, active && s.chipActive]}
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      if (pickMany) return toggleDay(iso);
                      ops.move(task, { kind: "day", date: iso });
                      setMenu(false);
                    }}
                  >
                    <Text style={[s.chipText, active && s.chipTextActive]}>{dayChipLabel(d)}</Text>
                  </Pressable>
                );
              })}
              {/* Any date at all, from the device's date picker. */}
              <CustomDate
                style={s.chip}
                onPick={(iso) => {
                  ops.move(task, { kind: "day", date: iso });
                  setMenu(false);
                }}
              >
                <Text style={s.chipText}>Custom</Text>
              </CustomDate>
            </View>

            {pickedDays.length ? (
              <Pressable style={s.chip} onPress={() => { if (multiSelect) ops.setDays(task, []); else ops.unschedule(task); setMenu(false); }}>
                <Text style={s.chipText}>Not scheduled</Text>
              </Pressable>
            ) : null}

            <Text style={s.group}>File under</Text>
            <View style={s.dayGrid}>
              {AREAS.map((a) => {
                const active = task.area === a;
                return (
                  <Pressable key={a} style={[s.chip, active && s.chipActive]} onPress={() => { ops.move(task, { kind: "area", area: a }); setMenu(false); }}>
                    <Text style={[s.chipText, active && s.chipTextActive]}>{AREA_LABELS[a]}</Text>
                  </Pressable>
                );
              })}
              <Pressable style={[s.chip, !task.area && s.chipActive]} onPress={() => { ops.move(task, { kind: "loose" }); setMenu(false); }}>
                <Text style={[s.chipText, !task.area && s.chipTextActive]}>No area</Text>
              </Pressable>
            </View>

            <View style={[s.postpone, s.groupRow, { flexWrap: "wrap" }]}>
              <Pressable style={{ flexGrow: 1 }} onPress={() => { ops.postpone(task, -1); setMenu(false); }}>
                <Text style={s.postponeText}>↩  Back a week</Text>
              </Pressable>
              <Pressable onPress={() => { ops.postpone(task); setMenu(false); }}>
                <Text style={s.postponeText}>Postpone to next week  ↪</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const QUICK_TIMES = ["08:00", "09:00", "12:00", "14:00", "17:00", "19:00"];

/** Pick a time for a task (or a planned meal) on a day, or remove it. */
export function TimeSheet({ initial, title, onClose, onSave }: { initial: string; title: string; onClose: () => void; onSave: (t: string | null) => void }) {
  const [text, setText] = useState(initial);
  const parsed = parseHM(text);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={[s.sheet, { maxWidth: 360 }]}>
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>Time</Text>
            <Pressable accessibilityLabel="Close" hitSlop={10} style={({ pressed }) => [s.close, pressed && { opacity: 0.6 }]} onPress={onClose}>
              <X size={18} color={colors.mutedForeground} strokeWidth={1.75} />
            </Pressable>
          </View>
          {title.trim() ? <Text style={s.timeFor} numberOfLines={1}>{title.trim()}</Text> : null}
          <RuleInput
            autoFocus
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => parsed && onSave(parsed)}
            placeholder="13:00"
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            style={[s.timeInput, !!text && !parsed && { color: colors.destructive }]}
          />
          <View style={s.dayGrid}>
            {QUICK_TIMES.map((t) => (
              <Pressable key={t} style={[s.chip, parsed === t && s.chipActive]} onPress={() => onSave(t)}>
                <Text style={[s.chipText, parsed === t && s.chipTextActive]}>{t}</Text>
              </Pressable>
            ))}
          </View>
          <View style={s.timeActions}>
            {initial ? <GhostButton onPress={() => onSave(null)}>Remove time</GhostButton> : <View />}
            <OutlineButton gold disabled={!parsed} onPress={() => parsed && onSave(parsed)}>Save</OutlineButton>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  // Text box is 20px lines + 8px padding + 1px rule.
  oneLine: { maxHeight: textPx(29), overflow: "hidden", ...(Platform.OS === "web" ? ({ whiteSpace: "nowrap" } as object) : null) },
  twoLines: { maxHeight: textPx(49), overflow: "hidden" },
  count: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.gold, fontVariant: ["tabular-nums"] },
  tintDone: { opacity: 0.65 },
  time: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.5, color: colors.gold, fontVariant: ["tabular-nums"] },
  timeFor: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
  timeInput: { fontSize: 22, fontVariant: ["tabular-nums"], marginTop: space.sm },
  timeActions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: space.md },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  done: { textDecorationLine: "line-through", color: colors.mutedForeground },
  when: { fontFamily: fonts.sans, fontSize: 9, letterSpacing: 1.4, textTransform: "uppercase", color: colors.gold, borderWidth: 1, borderColor: colors.gold, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  star: { fontFamily: fonts.sans, fontSize: 13, color: colors.gold, marginLeft: -2 },
  makeFocus: { borderWidth: 1, borderColor: colors.gold, borderRadius: 6, paddingVertical: 10, paddingHorizontal: 12, marginTop: space.sm },
  act: { fontFamily: fonts.sans, fontSize: 15, color: colors.gold },
  x: { fontFamily: fonts.sans, fontSize: 11, color: colors.mutedForeground },
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: { width: "100%", maxWidth: 420, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.rule, borderRadius: 6, padding: space.lg, gap: space.sm },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  close: { width: 32, height: 32, borderRadius: 6, alignItems: "center", justifyContent: "center", marginRight: -6 },
  sheetTitle: { fontFamily: fonts.display, fontSize: 24, color: colors.gold, fontStyle: "italic" },
  group: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground, marginTop: space.sm },
  dayGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: 6, paddingVertical: 6, paddingHorizontal: 12 },
  chipActive: { borderColor: colors.gold, backgroundColor: alpha("gold", "22") },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.ink },
  chipTextActive: { color: colors.gold },
  postpone: { marginTop: space.md, borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: space.md },
  postponeText: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.ink },
  groupRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  weekLabel: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.ink, fontVariant: ["tabular-nums"] },
});
