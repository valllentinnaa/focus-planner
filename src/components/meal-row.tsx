// A cooking-list item planned for a day, shown in day boxes and the Daily journal. It looks and
// works like a task row (same column, editable text with the dashed line, area colour, × at the
// end); a meal always counts as personal life. Ticking it here ticks it in the Food lists too
// (same row). × takes it off the day (it stays on the cooking list). While you're on it, like a
// task: the clock sets a time, ↪ moves it to the next day, ⋯ to any day (other weeks too).
import { textPx } from "@/lib/text-size";
import { addDays, format } from "date-fns";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Clock, CookingPot, X } from "lucide-react-native";
import type { FoodItemRow } from "@/lib/database.types";
import { dayChipLabel, fromISO, mondayOf, toISO } from "@/lib/dates";
import { shortTime } from "@/lib/task-time";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { CheckBox, GhostButton, RemoveButton, RuleInput } from "./ui";
import { CustomDate } from "./custom-date";
import { useMealToIdeas } from "@/data/food";
import { TimeSheet } from "./task-item";

export function MealRow({
  meal,
  onDone,
  onTime,
  compact,
  hideTime,
  lead,
  tint,
  onText,
  onRemove,
  onMove,
}: {
  /** To another day (any week). */
  onMove?: (date: string) => void;
  /** The personal-life colour, when area colours are on. */
  tint?: string | null;
  onText?: (text: string) => void;
  /** Take it off this day. */
  onRemove?: () => void;
  /** Drawn before the checkbox (a grip-sized space, so it lines up with draggable tasks). */
  lead?: ReactNode;
  /** Phone Week boxes: order by time, but don't print it. */
  hideTime?: boolean;
  meal: FoodItemRow;
  onDone: (done: boolean) => void;
  onTime?: (time: string | null) => void;
  compact?: boolean;
}) {
  const [picking, setPicking] = useState(false);
  const [moving, setMoving] = useState(false);
  const toIdeas = useMealToIdeas();
  // Like a task: the extra buttons only while you're on it (so rows line up and stay quiet).
  const [active, setActive] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);
  const showActions = active || picking || moving || !onText;
  const time = shortTime(meal.cook_time);
  const nextDay = meal.cook_date ? toISO(addDays(fromISO(meal.cook_date), 1)) : null;
  return (
    <View style={s.row}>
      {lead}
      <CheckBox size={compact ? 16 : 18} checked={meal.done} onChange={onDone} />
      {time && !hideTime ? (
        <Pressable onPress={() => onTime && setPicking(true)} hitSlop={6} accessibilityLabel={`At ${time}. Change time`}>
          <Text style={[s.time, meal.done && s.done]}>{time}</Text>
        </Pressable>
      ) : null}
      <CookingPot size={compact ? 12 : 14} color={colors.gold} strokeWidth={1.75} accessibilityLabel="Cooking" />
      {onText ? (
        <RuleInput
          value={meal.text}
          onChangeText={onText}
          autoGrow
          blurOnSubmit
          // Needed on the web for Enter to finish (not start a new line).
          onSubmitEditing={() => undefined}
          onFocus={() => {
            if (hideTimer.current) clearTimeout(hideTimer.current);
            setActive(true);
          }}
          onBlur={() => {
            hideTimer.current = setTimeout(() => setActive(false), 250);
          }}
          accessibilityLabel="Edit meal"
          // Like a task: a narrow day box keeps it to one line until you're on it.
          style={[{ flex: 1, fontSize: compact ? 13 : 14 }, !active && compact && s.oneLine, meal.done && s.done, tint ? { color: tint } : null, tint && meal.done ? { opacity: 0.65 } : null]}
        />
      ) : (
        <Text style={[s.text, compact && { fontSize: 13 }, meal.done && s.done, tint ? { color: tint } : null]} numberOfLines={2}>
          {meal.text}
        </Text>
      )}
      {showActions && onTime && !hideTime ? (
        <GhostButton accessibilityLabel={time ? "Change time" : "Add a time"} onPress={() => setPicking(true)}>
          <Clock size={14} color={colors.gold} strokeWidth={1.75} />
        </GhostButton>
      ) : null}
      {showActions && onMove && nextDay ? (
        <>
          <GhostButton accessibilityLabel="Postpone to the next day" onPress={() => onMove(nextDay)}>
            <Text style={s.act}>↪</Text>
          </GhostButton>
          <GhostButton accessibilityLabel="Move" onPress={() => setMoving(true)}>
            <Text style={s.act}>⋯</Text>
          </GhostButton>
        </>
      ) : null}
      {/* ✕ like a task's: in a tight day box only while you're on the meal. */}
      {onRemove && (showActions || !compact) ? <RemoveButton accessibilityLabel={`Take “${meal.text}” off this day`} onPress={onRemove} /> : null}
      {picking && onTime ? (
        <TimeSheet
          initial={time}
          title={meal.text}
          onClose={() => setPicking(false)}
          onSave={(t) => {
            onTime(t);
            setPicking(false);
          }}
        />
      ) : null}
      {moving && onMove ? (
        <MealMoveSheet
          meal={meal}
          onClose={() => setMoving(false)}
          onPick={(d) => {
            onMove(d);
            setMoving(false);
          }}
          onIdeas={() => {
            setMoving(false);
            void toIdeas(meal);
          }}
        />
      ) : null}
    </View>
  );
}

/** Any day, with ‹ › for other weeks, or a date from the picker. */
function MealMoveSheet({ meal, onClose, onPick, onIdeas }: { meal: FoodItemRow; onClose: () => void; onPick: (date: string) => void; onIdeas: () => void }) {
  const [weekOffset, setWeekOffset] = useState(0);
  const monday = addDays(mondayOf(meal.cook_date ? fromISO(meal.cook_date) : new Date()), 7 * weekOffset);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={s.sheet}>
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>Move meal</Text>
            <Pressable accessibilityLabel="Close" hitSlop={10} style={({ pressed }) => [s.close, pressed && { opacity: 0.6 }]} onPress={onClose}>
              <X size={18} color={colors.mutedForeground} strokeWidth={1.75} />
            </Pressable>
          </View>
          <Text style={s.what} numberOfLines={2}>{meal.text}</Text>
          <View style={s.groupRow}>
            <Text style={[s.group, { flex: 1 }]}>Day</Text>
            <GhostButton accessibilityLabel="Earlier week" onPress={() => setWeekOffset(weekOffset - 1)}>
              <Text style={s.act}>‹</Text>
            </GhostButton>
            <Text style={s.weekLabel}>{format(monday, "MMM d")} – {format(addDays(monday, 6), "MMM d")}</Text>
            <GhostButton accessibilityLabel="Later week" onPress={() => setWeekOffset(weekOffset + 1)}>
              <Text style={s.act}>›</Text>
            </GhostButton>
          </View>
          <View style={s.dayGrid}>
            {days.map((d) => {
              const iso = toISO(d);
              const on = meal.cook_date === iso;
              return (
                <Pressable key={iso} style={[s.chip, on && s.chipActive]} accessibilityState={{ selected: on }} onPress={() => (on ? onClose() : onPick(iso))}>
                  <Text style={[s.chipText, on && s.chipTextActive]}>{dayChipLabel(d)}</Text>
                </Pressable>
              );
            })}
            <CustomDate style={s.chip} onPick={onPick}>
              <Text style={s.chipText}>Custom</Text>
            </CustomDate>
          </View>
          {/* Not cooking it after all: back to Food ideas (off the cooking list). */}
          <Pressable style={[s.chip, { alignSelf: "flex-start" }]} onPress={onIdeas}>
            <Text style={s.chipText}>Back to Food ideas</Text>
          </Pressable>
          {/* Meals always count as personal life (colour and area); shown so it's clear. */}
          <Text style={s.group}>Life area</Text>
          <View style={s.groupRow}>
            <View style={[s.chip, s.chipActive]}>
              <Text style={[s.chipText, s.chipTextActive]}>Personal life</Text>
            </View>
            <Text style={s.what}>Food always counts here.</Text>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  oneLine: { maxHeight: textPx(29), overflow: "hidden", ...(Platform.OS === "web" ? ({ whiteSpace: "nowrap" } as object) : null) },
  text: { flex: 1, fontFamily: fonts.sans, fontSize: 14, color: colors.ink },
  time: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.5, color: colors.gold, fontVariant: ["tabular-nums"] },
  act: { fontFamily: fonts.sans, fontSize: 15, color: colors.gold },
  what: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: { width: "100%", maxWidth: 420, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.rule, borderRadius: 6, padding: space.lg, gap: space.sm },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  close: { width: 32, height: 32, borderRadius: 6, alignItems: "center", justifyContent: "center", marginRight: -6 },
  sheetTitle: { fontFamily: fonts.display, fontSize: 24, color: colors.gold, fontStyle: "italic" },
  group: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground, marginTop: space.sm },
  groupRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  weekLabel: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.ink, fontVariant: ["tabular-nums"] },
  dayGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: 6, paddingVertical: 6, paddingHorizontal: 12 },
  chipActive: { borderColor: colors.gold, backgroundColor: alpha("gold", "22") },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.ink },
  chipTextActive: { color: colors.gold },
  done: { textDecorationLine: "line-through", color: colors.mutedForeground },
});
