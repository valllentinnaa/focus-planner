// Shown for a moment after "Start 12W": the new cycle begins and its first week loads.
import { Modal, StyleSheet, Text, View } from "react-native";
import { alpha, colors, fonts, space } from "@/theme/tokens";

export function Starting12w({ weekLabel }: { weekLabel: string }) {
  return (
    <Modal visible transparent animationType="fade">
      <View style={s.backdrop} accessibilityLiveRegion="polite">
        <View style={s.card}>
          <Text style={s.eyebrow}>Starting your 12 weeks</Text>
          <Text style={s.title}>Loading your first week…</Text>
          <Text style={s.sub}>{weekLabel}</Text>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.lg },
  card: { backgroundColor: colors.paper, borderRadius: 10, paddingVertical: space.xl, paddingHorizontal: space.xl, alignItems: "center", gap: space.sm, maxWidth: 420 },
  eyebrow: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2.5, textTransform: "uppercase", color: colors.gold },
  title: { fontFamily: fonts.displayItalic, fontSize: 32, color: colors.ink, textAlign: "center" },
  sub: { fontFamily: fonts.sans, fontSize: 14, color: colors.mutedForeground },
});
