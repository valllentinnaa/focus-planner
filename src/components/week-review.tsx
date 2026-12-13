// Sunday's week review: "A week of growth / flow / focus" (by the area finished most). On a warm blush page a flower blooms and keeps
// turning slowly; the number of things you did counts up beneath it; "Look how far you've come."
// The round arrow moves on — to planning next week if it's still empty, otherwise back to the week.
// A thin burgundy line along the bottom fills while the moment plays.
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { topArea, type WeekSummary } from "@/lib/week-review";
import { fonts, space } from "@/theme/tokens";
import { BloomingFlower } from "./week-review-flower";

const web = Platform.OS === "web";
/** How long the bottom line takes to fill. */
const MOMENT_MS = 6000;
/** About how long the centrepiece animations run (they then hold their last frame). */
const ART_MS = 6500;
// The scene keeps its own warm colours in light and dark mode.
const INK = "#2f2622";
/**
 * Each celebration's page colour, matched to its sculpture: warm blush for the burgundy bloom
 * (Personal development), cool lavender for the periwinkle flow (Personal life), cool mist grey
 * for the glass rise (Work life) — glass needs a slightly deeper, cooler page to show. The thin line along the bottom takes the accent.
 */
const SCENES: Record<ReturnType<typeof topArea>, { title: string; base: string; light: string; edge: string; accent: string }> = {
  development: { title: "A week of growth", base: "#f3e5de", light: "#fbf1ea", edge: "#ead8cf", accent: "#7d2a3a" },
  personal: { title: "A week of flow", base: "#eeeaf1", light: "#f5f3f5", edge: "#dcd5e3", accent: "#6e70a8" },
  work: { title: "A week of focus", base: "#dfe2e6", light: "#eef0f2", edge: "#cdd2d8", accent: "#6b7684" },
};
/** A classic bookish serif with a real bold, for the big number and lines. */
const EDITORIAL = web ? 'Georgia, "Times New Roman", serif' : "Georgia";

function useAppear(delay: number, ms = 700) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const a = Animated.timing(v, { toValue: 1, duration: ms, delay, easing: Easing.out(Easing.cubic), useNativeDriver: !web });
    a.start();
    return () => a.stop();
  }, [v, delay, ms]);
  return v;
}

/** A number counting up to `to` after `delay`. */
function useCountUp(to: number, delay: number, ms = 1400) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t = setTimeout(() => {
      const start = Date.now();
      const step = () => {
        const k = Math.min(1, (Date.now() - start) / ms);
        setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      step();
    }, delay);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [to, delay, ms]);
  return n;
}

/** A soft ring that keeps swelling out of the arrow: "this is the way on". */
function Halo({ color, still }: { color: string; still: boolean }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: !web }));
    loop.start();
    return () => loop.stop();
  }, [v, still]);
  const scale = v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] });
  const opacity = still ? 0.25 : v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] });
  return <Animated.View pointerEvents="none" style={[s.halo, { backgroundColor: color, opacity, transform: [{ scale: still ? 1.35 : scale }] }]} />;
}

function Rise({ delay, children, style }: { delay: number; children: React.ReactNode; style?: object }) {
  const v = useAppear(delay);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

export function WeekReview({
  weekNo,
  summary,
  nextWeekEmpty,
  onPlanNext,
  onClose,
}: {
  weekNo: number | null;
  summary: WeekSummary;
  nextWeekEmpty: boolean;
  onPlanNext: () => void;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => undefined);
  }, []);
  // On a phone the art is bigger than the screen is wide (it may run off the sides, never over the
  // text): the frames have empty margins around the shape.
  const phone = width < 600;
  const flower = phone ? Math.min(width * 1.4, height * 0.52) : Math.min(width * 0.8, height * 0.6, 560);
  // Once the animation has played (it then holds on its full last frame), the arrow lights up.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), reduce ? 400 : ART_MS);
    return () => clearTimeout(t);
  }, [reduce]);
  const count = useCountUp(summary.done, reduce ? 0 : 900);
  const line = useAppear(0, reduce ? 1 : MOMENT_MS);
  const next = nextWeekEmpty ? onPlanNext : onClose;
  const area = topArea(summary.doneItems);
  const scene = SCENES[area];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={[
          s.page,
          { backgroundColor: scene.base },
          web ? ({ backgroundImage: `radial-gradient(ellipse at 50% 30%, ${scene.light} 0%, ${scene.base} 45%, ${scene.edge} 100%)` } as object) : null,
        ]}
      >
        <View style={s.top}>
          <Text style={s.brand}>Focus Planner</Text>
          {weekNo ? <Text style={s.brand}>{weekNo} / 12</Text> : null}
        </View>

        <View style={s.stage}>
          <Text style={s.eyebrow}>{scene.title}</Text>
          <BloomingFlower size={flower} still={reduce} delay={200} area={area} />
        </View>

        <View style={s.bottom}>
          <Rise delay={reduce ? 0 : 700} style={s.countRow}>
            <Text style={s.count}>{count}</Text>
            <Text style={s.countLabel}>
              {summary.done === 1 ? "thing" : "things"}
              {"\n"}accomplished
            </Text>
          </Rise>
          <View style={s.rule} />
          <Rise delay={reduce ? 0 : 1500} style={s.footer}>
            <Text style={s.line}>Look how far you&apos;ve come.</Text>
            <View style={s.arrowWrap}>
            {ready ? <Halo color={scene.accent} still={reduce} /> : null}
            <Pressable
              onPress={next}
              accessibilityRole="button"
              accessibilityLabel={nextWeekEmpty ? "Plan next week" : "Back to my week"}
              style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                s.arrow,
                ready && { backgroundColor: scene.accent, borderColor: scene.accent },
                (hovered || pressed) && s.arrowOn,
              ]}
            >
              <Text style={[s.arrowText, ready && { color: "#fff" }]}>↗</Text>
            </Pressable>
            </View>
          </Rise>
        </View>

        <Animated.View style={[s.progress, { backgroundColor: scene.accent }, { width: line.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]} />
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  page: {
    flex: 1,
    overflow: "hidden",
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    paddingBottom: space.xl,
  },
  top: { flexDirection: "row", justifyContent: "space-between" },
  brand: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 3, textTransform: "uppercase", color: INK },
  stage: { flex: 1, alignItems: "center", justifyContent: "center" },
  eyebrow: { marginBottom: space.sm, fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 3.2, textTransform: "uppercase", color: INK },
  bottom: { width: "100%", maxWidth: 1100, alignSelf: "center" },
  countRow: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  // Big, heavy editorial serif for the number.
  count: { fontFamily: EDITORIAL, fontWeight: "700", fontSize: 104, lineHeight: 100, letterSpacing: -4, color: INK, fontVariant: ["tabular-nums"] },
  countLabel: { fontFamily: EDITORIAL, fontStyle: "italic", fontSize: 30, lineHeight: 32, color: INK, marginBottom: 12 },
  rule: { height: 1, backgroundColor: "rgba(47,38,34,0.18)", marginVertical: space.md },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  line: { flex: 1, fontFamily: EDITORIAL, fontStyle: "italic", fontSize: 28, lineHeight: 34, color: INK },
  arrow: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: "rgba(47,38,34,0.35)",
    alignItems: "center",
    justifyContent: "center",
    ...(web ? ({ outlineStyle: "none", transitionDuration: "400ms", transitionProperty: "background-color, border-color, transform" } as object) : null),
  },
  arrowWrap: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
  halo: { position: "absolute", width: 46, height: 46, borderRadius: 23 },
  arrowOn: { backgroundColor: "rgba(47,38,34,0.06)", transform: [{ scale: 1.05 }] },
  arrowText: { fontSize: 20, color: INK },
  progress: { position: "absolute", left: 0, bottom: 0, height: 2 },
});
