// "Plan next week" when the week before it isn't completed: complete it first (it then counts
// toward your 12 weeks), or go straight to planning.
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { GhostButton, GoldButton } from "./ui";

export function CompleteFirst({ thisWeek, onComplete, onSkip, onClose }: { thisWeek: boolean; onComplete: () => void; onSkip: () => void; onClose: () => void }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={s.card}>
          <Text style={s.eyebrow}>Before you plan</Text>
          <Text style={s.title}>Complete {thisWeek ? "this" : "last"} week first?</Text>
          <Text style={s.body}>
            A quick look back at what you did. Only completed weeks count toward your 12 weeks.
          </Text>
          <View style={s.actions}>
            <GhostButton onPress={onSkip}>Just plan</GhostButton>
            <GoldButton onPress={onComplete} style={{ paddingHorizontal: space.xl }}>Complete week</GoldButton>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.lg },
  card: { backgroundColor: colors.paper, borderRadius: 10, padding: space.xl, gap: space.sm, maxWidth: 440, width: "100%" },
  eyebrow: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2.5, textTransform: "uppercase", color: colors.gold },
  title: { fontFamily: fonts.displayItalic, fontSize: 30, color: colors.ink },
  body: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: colors.mutedForeground },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "center", gap: space.md, marginTop: space.md },
});
