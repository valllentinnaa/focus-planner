import { format } from "date-fns";
import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { Animated, Linking, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import type { EventArea } from "@/lib/calendar-areas";
import { isPast, type AgendaItem, type DayEvent } from "@/lib/calendar-events";
import { fromISO } from "@/lib/dates";
import { colors, fonts, space } from "@/theme/tokens";
import { Tag } from "lucide-react-native";
import { GhostButton, RemoveButton } from "./ui";
import { RemoveEventDialog } from "./calendar-write";

const dayLabel = (iso: string) => format(fromISO(iso), "EEE d").toUpperCase();

/**
 * Shell for a Google event line. ✕ stays out of the way: it shows on hover (desktop) or after a
 * long-press (touch), and asks first — delete it in Google (if allowed) or only hide it here.
 * Tapping opens the event.
 */
function EventLine({
  event,
  onRemove,
  children,
  inList,
  tint,
  onArea,
}: {
  event: DayEvent;
  onRemove: (key: string) => void;
  children: React.ReactNode;
  /** Today's list: line up with task rows. */ inList?: boolean;
  /** Its life area's colour (area colours on). */ tint?: string | null;
  /** Change which life area it counts as. */ onArea?: () => void;
}) {
  const [hover, setHover] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [asking, setAsking] = useState(false);
  const showX = hover || revealed;
  return (
    <>
    <Pressable
      style={s.row}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      onLongPress={() => setRevealed((v) => !v)}
      onPress={() => {
        if (revealed) setRevealed(false);
        else if (event.appHref) router.push(event.appHref as Href);
        else if (event.link) Linking.openURL(event.link);
      }}
      accessibilityLabel={`${event.title}, ${event.label}, from ${event.calendar}`}
      accessibilityHint="Long-press to show remove"
      accessibilityActions={[{ name: "remove", label: "Remove…" }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === "remove" && setAsking(true)}
    >
      {inList ? (
        // Same slots as a task row: an (invisible) drag grip, then the dot where the checkbox sits.
        <>
          <Text style={s.gripSpace} aria-hidden>⠿</Text>
          <View style={s.boxSlot}>
            <View style={[s.dot, { backgroundColor: tint || event.color || colors.calendar, marginLeft: 0 }]} />
          </View>
        </>
      ) : (
        <View style={[s.dot, { backgroundColor: event.color || colors.calendar }]} />
      )}
      <View style={s.body}>{children}</View>
      <View style={[s.xWrap, !showX && s.hidden]} pointerEvents={showX ? "auto" : "none"}>
        {onArea ? (
          <Pressable onPress={onArea} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Life area of ${event.title}`} style={s.areaBtn}>
            <Tag size={13} color={colors.mutedForeground} strokeWidth={1.75} />
          </Pressable>
        ) : null}
        <RemoveButton accessibilityLabel={`Remove ${event.title}…`} onPress={() => setAsking(true)} />
      </View>
    </Pressable>
    {/* Outside the row: taps in the dialog must not reach the row (which opens the event). */}
    {asking ? <RemoveEventDialog event={event} onHide={() => onRemove(event.key)} onClose={() => setAsking(false)} /> : null}
    </>
  );
}

/** Placeholder lines (gently pulsing) where calendar events will appear while they load. */
export function EventsLoading({ rows = 2 }: { rows?: number }) {
  const [pulse] = useState(() => new Animated.Value(0.35));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.8, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.35, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View style={[s.skeleton, { opacity: pulse }]} accessibilityLabel="Loading calendar events" accessibilityRole="progressbar">
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={s.skeletonRow}>
          <View style={s.skeletonDot} />
          <View style={[s.skeletonBar, { width: `${[72, 52, 64, 45][i % 4]}%` }]} />
        </View>
      ))}
    </Animated.View>
  );
}

/** Week day box: time + title, up to two lines. */
export function CalendarEventRow({
  event,
  day,
  onRemove,
  hideTime,
  inList,
  tint,
  onArea,
}: {
  /** Its life area's colour (area colours on). */
  tint?: string | null;
  /** Change which life area it counts as. */
  onArea?: () => void;
  event: DayEvent;
  /** The day box it sits in. */ day?: string;
  onRemove: (key: string) => void;
  /** Phone Week boxes: order by time, but don't print it. */ hideTime?: boolean;
  /** Today's list: same size and columns as the task rows around it. */ inList?: boolean;
}) {
  const past = isPast(event, undefined, day);
  if (inList)
    return (
      <EventLine event={event} onRemove={onRemove} inList tint={tint} onArea={onArea}>
        <View style={s.listLine}>
          {event.allDay || hideTime ? null : <Text style={[s.listTime, past && s.past]}>{event.label}</Text>}
          <Text style={[s.listText, tint ? { color: tint } : null, past && s.past]} numberOfLines={2}>
            {event.title}
          </Text>
        </View>
      </EventLine>
    );
  return (
    <EventLine event={event} onRemove={onRemove}>
      <Text style={[s.text, past && s.past]} numberOfLines={2}>
        {event.allDay || hideTime ? null : <Text style={s.when}>{event.label}  </Text>}
        {event.title}
      </Text>
    </EventLine>
  );
}

/**
 * Month week box: events grouped under a day label (shown once per day), one line each, multi-day
 * events merged into a single line with their range. Shows `limit` lines, then "+N more".
 */
export function MonthAgenda({ agenda, onRemove, limit = 4 }: { agenda: { day: string; items: AgendaItem[] }[]; onRemove: (key: string) => void; limit?: number }) {
  const [expanded, setExpanded] = useState(false);
  const rows = agenda.flatMap(({ day, items }) => items.map((item, i) => ({ day, item, firstOfDay: i === 0 })));
  if (!rows.length) return null;
  const visible = expanded ? rows : rows.slice(0, limit);
  const hiddenCount = rows.length - visible.length;

  return (
    <View style={s.agenda}>
      {visible.map(({ day, item, firstOfDay }, i) => {
        const { event, firstISO, lastISO } = item;
        // A day label repeats at the top of a collapsed list's continuation only if it's a new day.
        const showDay = firstOfDay || i === 0;
        return (
          <View key={`${day}|${event.key}`} style={s.agendaRow}>
            <Text style={[s.dayCol, !showDay && s.hidden]}>{dayLabel(day)}</Text>
            <View style={s.agendaMain}>
              <EventLine event={event} onRemove={onRemove}>
                <Text style={[s.text, isPast(event, undefined, lastISO) && s.past]} numberOfLines={1}>
                  {lastISO > firstISO ? <Text style={s.when}>→ {dayLabel(lastISO)}  </Text> : null}
                  {!event.allDay && lastISO === firstISO ? <Text style={s.when}>{event.label}  </Text> : null}
                  {event.title}
                </Text>
              </EventLine>
            </View>
          </View>
        );
      })}
      {hiddenCount > 0 || expanded ? (
        <GhostButton onPress={() => setExpanded((v) => !v)} style={s.more}>
          <Text style={s.moreText}>{expanded ? "Show less" : `+${hiddenCount} more`}</Text>
        </GhostButton>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 22, minWidth: 0 },
  dot: { width: 6, height: 6, borderRadius: 3, marginLeft: 2 },
  body: { flex: 1, minWidth: 0 },
  // Today list: match TaskItem (drag grip 14px + 2px padding, 18px checkbox, 12px time, 14px text on a dashed rule).
  gripSpace: { fontFamily: fonts.sans, fontSize: 14, paddingHorizontal: 2, paddingVertical: 4, opacity: 0 },
  boxSlot: { width: 18, height: 18, alignItems: "center", justifyContent: "center" },
  listLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  listTime: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.5, color: colors.calendar, fontVariant: ["tabular-nums"] },
  listText: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 20,
    color: colors.mutedForeground,
    paddingVertical: 4,
    paddingHorizontal: 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
    borderStyle: "dashed",
  },
  text: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
  skeleton: { gap: 8, paddingVertical: 4, marginBottom: 4 },
  skeletonRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  skeletonDot: { width: 6, height: 6, borderRadius: 3, marginLeft: 2, backgroundColor: colors.rule },
  skeletonBar: { height: 9, borderRadius: 5, backgroundColor: colors.rule },
  // Over: struck through and faded, like a ticked-off task.
  past: { textDecorationLine: "line-through", opacity: 0.55 },
  when: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 1, color: colors.calendar },
  xWrap: { marginLeft: 2, flexDirection: "row", alignItems: "center", gap: 4 },
  areaBtn: { padding: 4 },
  hidden: { opacity: 0 },
  x: { fontFamily: fonts.sans, fontSize: 11, color: colors.mutedForeground },
  agenda: { gap: 1, marginBottom: space.sm },
  agendaMain: { flex: 1, minWidth: 0 },
  agendaRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  dayCol: { width: 46, fontFamily: fonts.sansMedium, fontSize: 9, letterSpacing: 1.2, color: colors.mutedForeground },
  more: { alignSelf: "flex-start", marginLeft: 52, marginTop: 2 },
  moreText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 0.5, color: colors.gold },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.3)", alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: { width: "100%", maxWidth: 420, backgroundColor: colors.paper, borderRadius: 10, borderWidth: 1, borderColor: colors.rule, padding: space.lg, gap: space.md },
  sheetTitle: { fontFamily: fonts.displayItalic, fontSize: 24, color: colors.gold },
  sheetHint: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: 8, paddingVertical: 8, paddingHorizontal: 14 },
  chipOn: { borderColor: colors.gold, backgroundColor: colors.muted },
  chipText: { fontFamily: fonts.sans, fontSize: 14, color: colors.ink },
  chipTextOn: { fontFamily: fonts.sansMedium },
});

/** "Counts as": file a calendar event under a life area, or back to its calendar's. */
export function EventAreaSheet({
  title,
  current,
  calendarDefault,
  own,
  onPick,
  onClose,
}: {
  title: string;
  current: EventArea | null;
  /** Its calendar's area (or the guess). */
  calendarDefault: EventArea | null;
  /** It has its own area now (not its calendar's). */
  own: boolean;
  onPick: (area: EventArea | null) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={s.sheet}>
          <Text style={s.sheetTitle} numberOfLines={2}>{title}</Text>
          <Text style={s.sheetHint}>Counts as — for its colour. A repeating event changes every time it repeats.</Text>
          <View style={s.chips}>
            {(["personal", "work", "development"] as const).map((a) => (
              <Pressable key={a} onPress={() => onPick(a)} accessibilityRole="radio" accessibilityState={{ selected: current === a }} style={[s.chip, current === a && s.chipOn]}>
                <Text style={[s.chipText, current === a && s.chipTextOn]}>{AREA_NAMES[a]}</Text>
              </Pressable>
            ))}
          </View>
          {own ? (
            <GhostButton onPress={() => onPick(null)} style={{ alignSelf: "flex-start" }}>
              <Text style={s.moreText}>{calendarDefault ? `Back to its calendar's (${AREA_NAMES[calendarDefault]})` : "Back to its calendar's"}</Text>
            </GhostButton>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export const AREA_NAMES: Record<EventArea, string> = { personal: "Personal life", work: "Work life", development: "Personal development" };
