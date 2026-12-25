import { useState } from "react";
import { Pencil, Printer } from "lucide-react-native";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, space } from "@/theme/tokens";
import { useIsPhone } from "./app-header";
import { DateRangePicker } from "./date-range-picker";
import { GhostButton } from "./ui";

/** ‹ label › with a pencil (or tap the label) that opens a calendar to pick the day. */
export function DateNav({
  label,
  isoValue,
  onPrev,
  onNext,
  onPick,
  onToday,
  todayLabel = "Today",
  printable,
}: {
  label: string;
  isoValue: string;
  onPrev?: () => void;
  onNext?: () => void;
  onPick: (iso: string) => void;
  onToday?: () => void;
  todayLabel?: string;
  /** Show a print button at the end (web/PWA; native printing comes later). */
  printable?: boolean;
}) {
  const [picking, setPicking] = useState(false);
  // Phones: no print button (more room; printing is a desk thing).
  const phone = useIsPhone();
  return (
    <View style={s.row}>
      {onToday ? <GhostButton onPress={onToday}><Text style={s.gold}>{todayLabel}</Text></GhostButton> : null}
      {onPrev ? <GhostButton accessibilityLabel="Previous" onPress={onPrev}><Text style={s.arrow}>‹</Text></GhostButton> : null}
      <Pressable onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel={`${label}. Pick a date`}>
        <Text style={s.label}>{label}</Text>
      </Pressable>
      <GhostButton accessibilityLabel="Edit date" style={s.edit} onPress={() => setPicking(true)}>
        <Pencil size={15} color={colors.gold} strokeWidth={1.75} />
      </GhostButton>
      {picking ? (
        <DateRangePicker
          single
          start={isoValue}
          end={isoValue}
          onClose={() => setPicking(false)}
          onPick={(iso) => {
            setPicking(false);
            onPick(iso);
          }}
        />
      ) : null}
      {onNext ? <GhostButton accessibilityLabel="Next" onPress={onNext}><Text style={s.arrow}>›</Text></GhostButton> : null}
      {printable && Platform.OS === "web" && !phone ? (
        <GhostButton nativeID="fp-print-btn" accessibilityLabel="Print" onPress={() => window.print()}>
          <Printer size={15} color={colors.gold} strokeWidth={1.75} />
        </GhostButton>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.xs, flexWrap: "wrap" },
  label: { fontFamily: fonts.sans, fontSize: 13, letterSpacing: 0.5, color: colors.ink },
  arrow: { fontFamily: fonts.sans, fontSize: 18, color: colors.mutedForeground, paddingHorizontal: 2 },
  edit: { padding: 6 },
  gold: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.gold, letterSpacing: 1 },
});
