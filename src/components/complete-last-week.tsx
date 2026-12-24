// On the Week page, from Tuesday: last week isn't completed yet. It stays (like the check-in
// suggestion) until you complete it or wave it away; only completed weeks count toward your 12.
// "✕" is remembered per week on this device.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { format } from "date-fns";
import { CalendarCheck, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fromISO } from "@/lib/dates";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";

const KEY = "fp.completeNudge.";

export function CompleteLastWeek({ weekKey, open, onComplete }: { weekKey: string; open: boolean; onComplete: () => void }) {
  const [hidden, setHidden] = useState<boolean | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(KEY + weekKey)
      .then((v) => setHidden(v === "1"))
      .catch(() => setHidden(false));
  }, [weekKey]);
  // Monday is still "complete last week" day (the app opens on it); this starts the day after.
  if (!open || hidden !== false || new Date().getDay() === 1) return null;
  const hide = () => {
    setHidden(true);
    AsyncStorage.setItem(KEY + weekKey, "1").catch(() => undefined);
  };
  return (
    <View style={s.row} accessibilityRole="summary">
      <CalendarCheck size={14} color={colors.gold} strokeWidth={1.8} />
      <Text style={s.text}>
        Last week ({format(fromISO(weekKey), "MMM d")}) isn&apos;t completed yet. Complete it so it counts toward your 12 weeks.
      </Text>
      <Pressable onPress={onComplete} accessibilityRole="button" style={({ pressed }) => [s.add, pressed && { opacity: 0.7 }]}>
        <Text style={s.addText}>Complete</Text>
      </Pressable>
      <Pressable onPress={hide} accessibilityLabel="Not now" hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <X size={14} color={colors.mutedForeground} strokeWidth={1.8} />
      </Pressable>
    </View>
  );
}

// Same look as the check-in suggestion.
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: space.sm,
    marginBottom: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: alpha("gold", "80"),
    backgroundColor: alpha("card", "80"),
  },
  text: { flex: 1, fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, color: colors.ink },
  add: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: colors.gold },
  addText: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 1.6, textTransform: "uppercase", color: colors.paper },
});
