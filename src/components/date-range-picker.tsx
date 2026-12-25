// One calendar for a date range: tap the first day, then the last, and it's saved as from → to.
// Used for trips and planned modes. Tapping a day before the first one starts over from there.
import { addDays, addMonths, endOfMonth, format, isSameMonth, startOfMonth } from "date-fns";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { fromISO, mondayOf, toISO } from "@/lib/dates";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";
import { GhostButton } from "./ui";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const label = (start: string | null, end: string | null) => {
  if (!start || !end) return "Pick dates";
  const a = fromISO(start);
  const b = fromISO(end);
  if (start === end) return format(a, "MMM d, yyyy");
  return a.getFullYear() === b.getFullYear() ? `${format(a, "MMM d")} → ${format(b, "MMM d, yyyy")}` : `${format(a, "MMM d, yyyy")} → ${format(b, "MMM d, yyyy")}`;
};

/** The button that shows the range and opens the calendar. */
export function DateRangeButton({ start, end, onChange, placeholder }: { start: string | null; end: string | null; onChange: (start: string, end: string) => void; placeholder?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Dates: ${label(start, end)}. Change`} style={({ pressed }) => [s.button, pressed && { opacity: 0.7 }]}>
        <Text style={s.buttonText}>{start && end ? label(start, end) : (placeholder ?? "Pick dates")}</Text>
      </Pressable>
      {open ? (
        <DateRangePicker
          start={start}
          end={end}
          onClose={() => setOpen(false)}
          onPick={(a, b) => {
            onChange(a, b);
            setOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

/** single: one day (tap it and it's picked), used by every date's pencil. */
export function DateRangePicker({ start, end, onPick, onClose, single = false }: { start: string | null; end: string | null; onPick: (start: string, end: string) => void; onClose: () => void; single?: boolean }) {
  const [month, setMonth] = useState(() => startOfMonth(start ? fromISO(start) : new Date()));
  const [first, setFirst] = useState<string | null>(null);
  const today = toISO(new Date());
  const from = first ?? start;
  const to = first || single ? null : end;
  const gridStart = mondayOf(startOfMonth(month));
  const last = endOfMonth(month);
  const days: Date[] = [];
  for (let d = gridStart; d <= last || days.length % 7; d = addDays(d, 1)) days.push(d);

  const tap = (iso: string) => {
    if (single) {
      onPick(iso, iso);
      return;
    }
    if (!first || iso < first) {
      setFirst(iso);
      return;
    }
    onPick(first, iso);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={s.card}>
          <Text style={s.hint}>{single ? "Tap a day" : first ? "Now tap the last day" : "Tap the first day, then the last"}</Text>
          <View style={s.head}>
            <GhostButton accessibilityLabel="Previous month" onPress={() => setMonth(addMonths(month, -1))}>
              <Text style={s.arrow}>‹</Text>
            </GhostButton>
            <Text style={s.month}>{format(month, "MMMM yyyy")}</Text>
            <GhostButton accessibilityLabel="Next month" onPress={() => setMonth(addMonths(month, 1))}>
              <Text style={s.arrow}>›</Text>
            </GhostButton>
          </View>
          <View style={s.grid}>
            {WEEKDAYS.map((w, i) => (
              <Text key={`w${i}`} style={s.weekday}>
                {w}
              </Text>
            ))}
            {days.map((d) => {
              const iso = toISO(d);
              const inMonth = isSameMonth(d, month);
              const isEdge = iso === from || iso === to;
              const between = !!from && !!to && iso > from && iso < to;
              return (
                <Pressable
                  key={iso}
                  onPress={() => tap(iso)}
                  accessibilityRole="button"
                  accessibilityLabel={format(d, "EEEE, MMMM d, yyyy")}
                  accessibilityState={{ selected: isEdge || between }}
                  style={[s.cell, between && s.between, isEdge && s.edge]}
                >
                  <Text style={[s.dayText, !inMonth && s.otherMonth, iso === today && s.today, isEdge && s.edgeText]}>{d.getDate()}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={s.foot}>
            {single ? (
              <GhostButton onPress={() => onPick(today, today)}>Today</GhostButton>
            ) : first ? (
              <GhostButton onPress={() => onPick(first, first)}>Just this day</GhostButton>
            ) : null}
            <GhostButton onPress={onClose}>Cancel</GhostButton>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  button: { borderBottomWidth: 1, borderBottomColor: colors.ruleStrong, paddingVertical: 6, paddingHorizontal: 2 },
  buttonText: { fontFamily: fonts.sans, fontSize: 15, color: colors.ink },
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.md },
  card: { backgroundColor: colors.paper, borderRadius: radius.md, padding: space.lg, gap: space.sm, width: "100%", maxWidth: 380 },
  hint: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground, textAlign: "center" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  month: { fontFamily: fonts.displayItalic, fontSize: 22, color: colors.ink },
  arrow: { fontSize: 22, color: colors.ink },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  weekday: { width: `${100 / 7}%`, textAlign: "center", fontFamily: fonts.sans, fontSize: 11, letterSpacing: 1, color: colors.mutedForeground, paddingVertical: 4 },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: "center", justifyContent: "center" },
  between: { backgroundColor: alpha("gold", "22") },
  edge: { backgroundColor: colors.gold, borderRadius: 999 },
  dayText: { fontFamily: fonts.sans, fontSize: 15, color: colors.ink },
  otherMonth: { color: colors.mutedForeground, opacity: 0.5 },
  today: { fontFamily: fonts.sansSemiBold, textDecorationLine: "underline" },
  edgeText: { color: colors.paper },
  foot: { flexDirection: "row", justifyContent: "flex-end", gap: space.sm },
});
