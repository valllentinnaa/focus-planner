// The share card for a month's check-in: a little keepsake to screenshot or send — the open oyster,
// how far the 12 weeks have come, the month in numbers, life areas, and your note. Dark and festive
// like the 12W celebration; sized like a phone story so it shares well.
import { format } from "date-fns";
import { Image, Platform, StyleSheet, Text, View } from "react-native";
import { fromISO } from "@/lib/dates";
import { fonts, space } from "@/theme/tokens";

const INK = "#f6ede4";
const SOFT = "rgba(246,237,228,0.62)";
const GOLD = "#d9b99b";

export type MonthCardData = {
  month: string;
  name: string;
  /** 12-week goals: share done (0–100), done and total. Null = no 12W plan. */
  twelveWeeks: { percent: number; done: number; total: number } | null;
  doneCount: number;
  areas: { label: string; done: number; total: number }[];
  note: string;
};

export function MonthCard({ data }: { data: MonthCardData }) {
  const { month, name, twelveWeeks, doneCount, areas, note } = data;
  return (
    <View style={s.card} nativeID="fp-month-card">
      <Text style={s.eyebrow}>{format(fromISO(month), "MMMM yyyy")} · check-in</Text>
      <Text style={s.name}>{name ? `${name}’s ${format(fromISO(month), "MMMM")}` : format(fromISO(month), "MMMM")}</Text>

      {Platform.OS === "web" ? <Image source={{ uri: "/loader/oyster-mark.webp" }} style={s.oyster} resizeMode="contain" accessibilityIgnoresInvertColors /> : null}

      {twelveWeeks ? (
        <View style={s.center}>
          <Text style={s.pct}>{twelveWeeks.percent}%</Text>
          <Text style={s.soft}>
            of my 12-week goals · {twelveWeeks.done} of {twelveWeeks.total}
          </Text>
          <View style={[s.track, { width: 220 }]}>
            <View style={[s.fill, { width: `${twelveWeeks.percent}%` }]} />
          </View>
        </View>
      ) : null}

      <View style={s.center}>
        <Text style={s.big}>{doneCount}</Text>
        <Text style={s.soft}>things done this month</Text>
      </View>

      {areas.length ? (
        <View style={s.areas}>
          {areas.map((a) => (
            <View key={a.label} style={s.areaRow}>
              <Text style={s.areaLabel} numberOfLines={1}>
                {a.label}
              </Text>
              <View style={[s.track, { flex: 1 }]}>
                <View style={[s.fill, { width: `${a.total ? Math.round((a.done / a.total) * 100) : 0}%` }]} />
              </View>
              <Text style={s.areaN}>
                {a.done}/{a.total}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {note.trim() ? <Text style={s.note}>“{note.trim()}”</Text> : null}

      <Text style={s.brand}>Focus planner</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    width: "100%",
    maxWidth: 400,
    alignSelf: "center",
    borderRadius: 22,
    paddingVertical: space.xl,
    paddingHorizontal: space.xl,
    gap: space.lg,
    alignItems: "center",
    backgroundColor: "#2a1b25",
    overflow: "hidden",
    ...(Platform.OS === "web"
      ? ({
          backgroundImage: "radial-gradient(ellipse at 50% 18%, rgba(217,185,155,0.28), transparent 55%), linear-gradient(180deg, #3a2532 0%, #1f141c 100%)",
          boxShadow: "0 18px 40px rgba(31,20,28,0.35)",
        } as object)
      : null),
  },
  eyebrow: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 2.6, textTransform: "uppercase", color: SOFT },
  name: { fontFamily: fonts.displayItalic, fontSize: 34, lineHeight: 38, color: INK, textAlign: "center", marginTop: -8 },
  oyster: { width: 120, height: 120 },
  center: { alignItems: "center", gap: 4 },
  pct: { fontFamily: fonts.display, fontSize: 64, lineHeight: 66, color: INK },
  big: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, color: GOLD },
  soft: { fontFamily: fonts.sans, fontSize: 12, letterSpacing: 0.4, color: SOFT, textAlign: "center" },
  track: { height: 3, borderRadius: 2, backgroundColor: "rgba(246,237,228,0.18)", overflow: "hidden", marginTop: 6 },
  fill: { height: "100%", backgroundColor: GOLD, borderRadius: 2 },
  areas: { alignSelf: "stretch", gap: 10 },
  areaRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  areaLabel: { fontFamily: fonts.sans, fontSize: 12, color: INK, width: 140 },
  areaN: { fontFamily: fonts.sans, fontSize: 11, color: SOFT, width: 38, textAlign: "right" },
  note: { fontFamily: fonts.displayItalic, fontSize: 20, lineHeight: 26, color: INK, textAlign: "center" },
  brand: { fontFamily: fonts.displayItalic, fontSize: 14, color: SOFT, marginTop: space.sm },
});
