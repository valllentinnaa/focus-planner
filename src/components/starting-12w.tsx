// Shown for a moment after "Start 12W": the new cycle begins and its first week loads.
import { Modal, StyleSheet, Text, View } from "react-native";
import { alpha, colors, fonts, space } from "@/theme/tokens";

/** ahead: week 1 is the coming week (started on a weekend), so it's planned now and starts Monday. */
export function Starting12w({ weekLabel, ahead = false }: { weekLabel: string; ahead?: boolean }) {
  return (
    <Modal visible transparent animationType="fade">
      <View style={s.backdrop} accessibilityLiveRegion="polite">
        <View style={s.card}>
          <Text style={s.eyebrow}>{ahead ? "Your 12 weeks begin Monday" : "Your 12 weeks have begun"}</Text>
          <Text style={s.title}>{ahead ? "Let\u2019s plan your first week" : "This week is week 1"}</Text>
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
