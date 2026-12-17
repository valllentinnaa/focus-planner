// Water and bowel movements on Today: a row of outlined icons that fill in as you tap them.
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { BOWEL_ICONS, iconCount, MAX_BOWEL, MAX_GLASSES, tapIcon, WATER_ICONS } from "@/lib/body-log";
import { colors, fonts } from "@/theme/tokens";
import { SectionLabel } from "@/components/ui";

const SIZE = 26;

function GlassIcon({ filled }: { filled: boolean }) {
  const line = filled ? colors.sky : colors.mutedForeground;
  return (
    <Svg width={SIZE} height={SIZE} viewBox="0 0 24 24" fill="none">
      {filled ? <Path d="M5.6 7.5h12.8l-1.1 12a1.7 1.7 0 0 1-1.7 1.5H8.4a1.7 1.7 0 0 1-1.7-1.5z" fill={colors.sky} /> : null}
      <Path d="M5 3h14l-1.6 16.4A1.8 1.8 0 0 1 15.6 21H8.4a1.8 1.8 0 0 1-1.8-1.6z" stroke={line} strokeWidth={1.4} strokeLinejoin="round" />
    </Svg>
  );
}

function PoopIcon({ filled }: { filled: boolean }) {
  return (
    <Svg width={SIZE} height={SIZE} viewBox="0 0 24 24" fill="none">
      <Path
        d="M11.3 2.8c3 .5 4.9 2.4 4.3 4.9 2 .5 3 2.4 2.2 4.4 2.3.4 3.7 2 3.7 4.1 0 2.6-2 4.3-4.7 4.3H7.2c-2.7 0-4.7-1.7-4.7-4.3 0-2.1 1.4-3.7 3.7-4.1-.8-2 .2-3.9 2.3-4.4 2.2-.5 3.5-2.3 2.8-4.9z"
        fill={filled ? colors.terracotta : "none"}
        stroke={filled ? colors.terracotta : colors.mutedForeground}
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      {/* The folds: cut into the filled shape, drawn on the empty one. */}
      <Path d="M9 7.9c2 .7 4.3.6 6.3-.1M6.6 12.2c3.3 1 7.5 1 10.8 0" stroke={filled ? colors.paper : colors.mutedForeground} strokeWidth={1.2} strokeLinecap="round" />
    </Svg>
  );
}

function IconRow({ filled, base, max, name, icon, onChange }: { filled: number; base: number; max: number; name: string; icon: "glass" | "poop"; onChange: (n: number) => void }) {
  const Icon = icon === "glass" ? GlassIcon : PoopIcon;
  return (
    <View style={s.icons}>
      {Array.from({ length: iconCount(filled, base, max) }, (_, i) => (
        <Pressable
          key={i}
          onPress={() => onChange(tapIcon(filled, i))}
          accessibilityRole="checkbox"
          accessibilityLabel={`${name} ${i + 1}`}
          accessibilityState={{ checked: i < filled }}
          style={({ pressed }) => [s.icon, pressed && { opacity: 0.6 }]}
        >
          <Icon filled={i < filled} />
        </Pressable>
      ))}
    </View>
  );
}

export function WaterTracker({ glasses, amount, onChange }: { glasses: number; amount: string; onChange: (n: number) => void }) {
  return (
    <View style={s.field}>
      <SectionLabel right={glasses ? <Text style={s.amount}>{amount}</Text> : null}>Water</SectionLabel>
      <IconRow filled={glasses} base={WATER_ICONS} max={MAX_GLASSES} name="Glass" icon="glass" onChange={onChange} />
    </View>
  );
}

export function BowelTracker({ count, onChange }: { count: number; onChange: (n: number) => void }) {
  return (
    <View style={s.field}>
      <SectionLabel right={count ? <Text style={s.amount}>{count}</Text> : null}>Bowel movements</SectionLabel>
      <IconRow filled={count} base={BOWEL_ICONS} max={MAX_BOWEL} name="Bowel movement" icon="poop" onChange={onChange} />
    </View>
  );
}

const s = StyleSheet.create({
  field: { flex: 1, minWidth: 0 },
  icons: { flexDirection: "row", flexWrap: "wrap", marginLeft: -4 },
  // 34 × 40: eight glasses fit one row in a laptop column, still an easy tap on a phone.
  icon: { width: 34, height: 40, alignItems: "center", justifyContent: "center" },
  amount: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground, fontVariant: ["tabular-nums"] },
});
