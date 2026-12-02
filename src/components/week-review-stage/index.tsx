// Native fallback for the week review's party moment (the 3D pearls and sound are web-only).
import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, Text, View } from "react-native";
import { alpha, colors, fonts } from "@/theme/tokens";

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];

function Pearl({ n, max, delay, label }: { n: number; max: number; delay: number; label: string }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 650, delay, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }).start();
  }, [v, delay]);
  const size = n === 0 ? 12 : 18 + Math.round((n / Math.max(1, max)) * 18);
  return (
    <View style={{ alignItems: "center", gap: 8, width: 40 }}>
      <View style={{ height: 40, alignItems: "center", justifyContent: "center" }}>
        <Animated.View style={[s.pearl, n === 0 && s.quiet, { width: size, height: size, borderRadius: size / 2, opacity: v, transform: [{ scale: v }] }]} />
      </View>
      <Text style={s.day}>{label}</Text>
    </View>
  );
}

export function PearlStage({ perDay, start }: { perDay: number[]; start: number }) {
  const max = Math.max(...perDay);
  return (
    <View style={{ width: "100%", maxWidth: 380, flexDirection: "row", justifyContent: "space-between" }}>
      {perDay.map((n, i) => (
        <Pearl key={i} n={n} max={max} delay={start + 250 + i * 150} label={DAYS[i]!} />
      ))}
    </View>
  );
}
export function Glints(_: { start: number }) {
  return null;
}
export function Shimmer({ children }: { children: string; delay: number }) {
  return <>{children}</>;
}
export const playChime = () => false;
export const soundSupported = false;

const s = StyleSheet.create({
  pearl: { backgroundColor: colors.card, borderWidth: 1, borderColor: alpha("gold", "99") },
  quiet: { backgroundColor: alpha("rule", "99"), borderColor: colors.rule },
  day: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 1.5, color: colors.mutedForeground },
});
