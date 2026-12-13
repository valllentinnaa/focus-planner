// The oyster opening over the page (the new 12 weeks, seen through a light veil), then fading
// away to leave the page in full view; onDone once it's gone.
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Modal, Platform, StyleSheet, View } from "react-native";
import { OysterLoader } from "@/components/oyster-loader";
import { alpha } from "@/theme/tokens";

const web = Platform.OS === "web";
/** The lid is off and the pearl glows ~2.4 s in; it stays a moment, then fades. */
const HOLD_MS = web ? 3300 : 200;
const FADE_MS = 700;

export function OysterReveal({ onDone }: { onDone: () => void }) {
  const [fade] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let alive = true;
    let t: ReturnType<typeof setTimeout> | undefined;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!alive) return;
        t = setTimeout(
          () => Animated.timing(fade, { toValue: 0, duration: reduce ? 1 : FADE_MS, easing: Easing.in(Easing.quad), useNativeDriver: !web }).start(() => alive && onDone()),
          reduce ? 600 : HOLD_MS,
        );
      });
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [fade, onDone]);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDone}>
      <Animated.View style={[s.veil, { opacity: fade }]}>
        <View accessibilityLabel="Opening your next 12 weeks">
          <OysterLoader size={web ? 240 : 160} hint={false} bare />
        </View>
      </Animated.View>
    </Modal>
  );
}

const s = StyleSheet.create({
  veil: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: alpha("paper", "99") },
});
