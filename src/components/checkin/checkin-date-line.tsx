// A suggestion on the week page, under Personal Life, in the week a monthly check-in falls in:
// "Plan your November check-in with Ana or Mira — a quick call, a spa, a nice dinner?" Highlighted
// so it stands apart from your own lines. "Add" turns it into a real task this week; ✕ hides it.
// Either way it doesn't come back for that month (remembered on this device). Shown only when you
// have friends here and haven't checked in for that month yet.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { format } from "date-fns";
import { Sparkles, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { togetherAvailable, useCheckinsBetween } from "@/data/checkins";
import { useMates } from "@/data/connections";
import { checkinMonthForWeek, friendsLine } from "@/lib/checkin";
import { fromISO } from "@/lib/dates";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";

const KEY = "fp.checkinDate.";

export function CheckinDateLine({ weekStart, onAdd }: { weekStart: string; onAdd: (text: string) => void }) {
  const month = checkinMonthForWeek(weekStart);
  const mates = useMates();
  const { checkins, loading } = useCheckinsBetween(month ?? "1970-01-01", month ?? "1970-01-01");
  const [hidden, setHidden] = useState<boolean | null>(null);
  useEffect(() => {
    if (!month) return;
    AsyncStorage.getItem(KEY + month)
      .then((v) => setHidden(v === "1"))
      .catch(() => setHidden(false));
  }, [month]);

  const names = friendsLine(mates.map((m) => m.name));
  const done = checkins.some((c) => !!c.done_at);
  if (!togetherAvailable || !month || !names || loading || done || hidden !== false) return null;

  const monthName = format(fromISO(month), "MMMM");
  const hide = () => {
    setHidden(true);
    AsyncStorage.setItem(KEY + month, "1").catch(() => undefined);
  };
  return (
    <View style={s.row} accessibilityRole="summary">
      <Sparkles size={14} color={colors.gold} strokeWidth={1.8} />
      <Text style={s.text}>
        Plan your {monthName} check-in with {names} — a quick call, a spa, a nice dinner?
      </Text>
      <Pressable
        onPress={() => {
          onAdd(`${monthName} check-in with ${names}`);
          hide();
        }}
        accessibilityRole="button"
        style={({ pressed }) => [s.add, pressed && { opacity: 0.7 }]}
      >
        <Text style={s.addText}>Add</Text>
      </Pressable>
      <Pressable onPress={hide} accessibilityLabel="Not now" hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <X size={14} color={colors.mutedForeground} strokeWidth={1.8} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  // Highlighted like the week's focus: soft card, gold edge.
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: space.sm,
    marginBottom: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: alpha("gold", "80"),
    backgroundColor: alpha("card", "80"),
  },
  text: { flex: 1, fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, color: colors.ink },
  add: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: colors.gold },
  addText: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 1.6, textTransform: "uppercase", color: colors.paper },
});
