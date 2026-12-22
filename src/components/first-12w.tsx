// For someone new: a card on the Week page inviting them to set their first 12-week goals.
// Shown until they've written at least one goal (habits don't count) or tapped "Later".
// "Set my goals" starts the 12 weeks this Monday if they haven't started yet, then opens the 12W
// page with the first goal line ready to type.
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useMyBirthday } from "@/data/my-birthday";
import { useCurrentQuarter, useGoals } from "@/data/quarter";
import { mondayOf, toISO } from "@/lib/dates";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";

/** No goal written yet in the current 12W (habits from setup don't count). */
export const needsFirstGoals = (quarter: unknown, goals: { area: string; text: string }[]) =>
  !quarter || !goals.some((g) => g.area !== "habits" && g.text.trim());

export function First12wCard() {
  const router = useRouter();
  const { quarter, loading, save } = useCurrentQuarter();
  const { goals, loading: goalsLoading } = useGoals(quarter?.id ?? null);
  const me = useMyBirthday();
  if (loading || goalsLoading || !me.birthday || me.birthday.dismissed.includes("first-12w")) return null;
  if (!needsFirstGoals(quarter, goals)) return null;

  const go = async () => {
    if (!quarter) await save({ start_date: toISO(mondayOf(new Date())) });
    router.push({ pathname: "/quarter", params: { first: "1" } });
  };
  return (
    <View style={s.box} accessibilityRole="summary">
      <View style={{ flex: 1, minWidth: 200 }}>
        <Text style={s.title}>Start your first 12 weeks</Text>
        <Text style={s.body}>
          Pick a few goals for the next 12 weeks, one or two for each part of your life. Long enough to change something, short enough to stay
          focused.
        </Text>
      </View>
      <View style={s.actions}>
        <Pressable onPress={() => me.dismiss("first-12w")} hitSlop={6} accessibilityRole="button">
          <Text style={s.later}>Later</Text>
        </Pressable>
        <Pressable onPress={go} style={({ pressed }) => [s.go, pressed && { opacity: 0.8 }]} accessibilityRole="button">
          <Text style={s.goText}>Set my goals</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.md,
    borderWidth: 1,
    borderColor: alpha("gold", "66"),
    backgroundColor: alpha("gold", "18"),
    borderRadius: 12,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    marginBottom: space.lg,
  },
  title: { fontFamily: fonts.displayItalic, fontSize: 24, lineHeight: 28, color: colors.ink },
  body: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: colors.mutedForeground, marginTop: 2 },
  actions: { flexDirection: "row", alignItems: "center", gap: space.lg },
  later: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  go: { backgroundColor: colors.gold, borderRadius: radius.pill, paddingVertical: 9, paddingHorizontal: 18 },
  goText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2.5, textTransform: "uppercase", color: colors.paper },
});
