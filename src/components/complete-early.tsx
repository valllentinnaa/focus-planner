// Completing a 12W before its 12 weeks are done: a quick check first, then the usual finale.
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { CYCLE_WEEKS } from "@/lib/cycle-weeks";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { GhostButton, GoldButton } from "./ui";

export function CompleteEarly({ done, onComplete, onClose }: { done: number; onComplete: () => void; onClose: () => void }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={s.card}>
          <Text style={s.title}>Complete your 12W now?</Text>
          <Text style={s.body}>
            You&apos;ve completed {done} of {CYCLE_WEEKS} weeks. Finishing early is fine: you&apos;ll review your goals and can plan the next 12W
            straight away.
          </Text>
          <GoldButton
            onPress={() => {
              onClose();
              onComplete();
            }}
          >
            Complete 12W
          </GoldButton>
          <View style={s.row}>
            <GhostButton onPress={onClose}>Keep going</GhostButton>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.lg },
  card: { backgroundColor: colors.paper, borderRadius: 10, padding: space.xl, gap: space.md, maxWidth: 440, width: "100%" },
  title: { fontFamily: fonts.displayItalic, fontSize: 26, color: colors.ink },
  body: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: colors.mutedForeground },
  row: { flexDirection: "row", justifyContent: "center" },
});
