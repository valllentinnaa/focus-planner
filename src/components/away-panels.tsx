// Vacation mode on the Week page: the strip while you're away, a suggestion when your Google
// Calendar shows time off (it always asks first), and "welcome back" once it's over.
import { addDays, format } from "date-fns";
import { Palmtree, Plane, Sparkles, Sun, X } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAway, useDismissedAway } from "@/data/away";
import { useCalendarEvents } from "@/data/calendar";
import { lastDay, vacationSuggestions, type AwayKind, type AwayPeriod } from "@/lib/away";
import { countryName, flagEmoji } from "@/lib/countries";
import { fromISO, toISO } from "@/lib/dates";
import { Eyebrow } from "@/components/ui";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";

const day = (iso: string) => format(fromISO(iso), "MMM d");

function Panel({ icon, text, action, onAction, onClose }: { icon: "palm" | "plane" | "spark"; text: string; action?: string; onAction?: () => void; onClose?: () => void }) {
  const Icon = icon === "palm" ? Palmtree : icon === "plane" ? Plane : Sparkles;
  return (
    <View style={s.row} accessibilityRole="summary">
      <Icon size={14} color={colors.gold} strokeWidth={1.8} />
      <Text style={s.text}>{text}</Text>
      {action ? (
        <Pressable onPress={onAction} accessibilityRole="button" style={({ pressed }) => [s.btn, pressed && { opacity: 0.7 }]}>
          <Text style={s.btnText}>{action}</Text>
        </Pressable>
      ) : null}
      {onClose ? (
        <Pressable onPress={onClose} accessibilityLabel="Not now" hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.6 }}>
          <X size={14} color={colors.mutedForeground} strokeWidth={1.8} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The words for a period in the strip. */
export function awayText(period: AwayPeriod, today: string) {
  const travel = period.kind === "travel";
  const range = `${day(period.start_date)}${period.end_date ? ` – ${day(period.end_date)}` : " on"}`;
  if (period.start_date <= today && today <= lastDay(period)) {
    const where = period.title.trim() ? ` · ${period.title.trim()}` : "";
    if (travel) return period.end_date ? `Travelling until ${day(period.end_date)}${where}. Safe trip!` : `Travelling${where}. Safe trip!`;
    return period.end_date
      ? `On vacation until ${day(period.end_date)}. Take your time; just don't forget to stretch.`
      : "On vacation. Take your time; just don't forget to stretch.";
  }
  const name = travel ? "Travelling" : "Vacation";
  return period.start_date > today ? `${name} ${range}. Your week goes simple then.` : `${name} ${range}.`;
}

/** While a mode touches this week. "End it" stops it today. */
export function AwayStrip({ period }: { period: AwayPeriod }) {
  const away = useAway();
  const today = toISO(new Date());
  const now = period.start_date <= today && today <= lastDay(period);
  return <Panel icon={period.kind === "travel" ? "plane" : "palm"} text={awayText(period, today)} action={now ? "End it" : undefined} onAction={() => away.end(period)} />;
}

/** Your calendar shows time off: offer vacation mode for those dates (looks 8 weeks ahead). */
export function VacationSuggest() {
  const today = toISO(new Date());
  const events = useCalendarEvents(today, toISO(addDays(new Date(), 56)));
  const away = useAway();
  const dismissed = useDismissedAway();
  if (away.loading) return null;
  const next = vacationSuggestions(events.events, away.periods, dismissed.keys, today)[0];
  if (!next) return null;
  return (
    <Panel
      icon="spark"
      text={`Looks like you're off ${day(next.start)} – ${day(next.end)} (“${next.title}”). Turn on vacation mode for those days?`}
      action="Turn on"
      onAction={() => away.add({ start_date: next.start, end_date: next.end, title: next.title, source_key: next.key })}
      onClose={() => dismissed.dismiss(next.key)}
    />
  );
}

/** The first two days after a vacation: back to planning. */
export function WelcomeBack({ onPlan }: { onPlan: () => void }) {
  const away = useAway();
  const dismissed = useDismissedAway();
  const today = new Date();
  const recent = away.periods.find((p) => {
    if (!p.end_date) return false;
    const after = toISO(addDays(fromISO(p.end_date), 1));
    return after <= toISO(today) && toISO(today) <= toISO(addDays(fromISO(p.end_date), 2));
  });
  if (!recent || dismissed.keys.has(`back:${recent.id}`)) return null;
  return (
    <Panel
      icon="spark"
      text="Welcome back! Start planning your week?"
      action="Start planning"
      onAction={() => {
        dismissed.dismiss(`back:${recent.id}`);
        onPlan();
      }}
      onClose={() => dismissed.dismiss(`back:${recent.id}`)}
    />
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
  btn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: colors.gold },
  btnText: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 1.6, textTransform: "uppercase", color: colors.paper },
});

/** "☀ Vacation mode" / "✈ Travelling mode" next to a page's eyebrow. */
export function VacationBadge({ kind = "vacation", countries = [] }: { kind?: AwayKind; countries?: string[] }) {
  const label = kind === "travel" ? "Travelling mode" : "Vacation mode";
  const Icon = kind === "travel" ? Plane : Sun;
  const names = countries.map(countryName).join(", ");
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }} accessibilityRole="text" accessibilityLabel={names ? `${label}: ${names}` : label}>
      <Icon size={18} color={colors.gold} strokeWidth={1.5} />
      <Eyebrow>{label}</Eyebrow>
      {/* Where you are: the trip's flags, big enough to see at a glance. */}
      {countries.length ? <Text style={{ fontSize: 22, lineHeight: 26, letterSpacing: 2 }}>{countries.slice(0, 6).map(flagEmoji).join("")}</Text> : null}
    </View>
  );
}
