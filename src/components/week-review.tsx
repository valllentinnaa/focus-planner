// Sunday's "Week N, completed": the oyster opens on the Get-started glows, with light rays slowly
// turning and gold dust drifting behind it; glints burst as the pearl shows. Then the count of
// what you did counts up, the week's-focus star spins in and keeps breathing, a few highlights
// (12W first, then round the life areas), and a kind word for what's left: there's still
// Sunday, and it'll wait for you. If next week is still empty, it invites you to plan it.
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { WeekSummary } from "@/lib/week-review";
import { colors, fonts, space } from "@/theme/tokens";
import { OysterLoader } from "./oyster-loader";
import { Aurora, Glints, LiveStar, Shimmer, playChime, soundSupported } from "./week-review-stage";
import { Glows } from "./welcome-intro";
import { GoldButton, GhostButton } from "./ui";

const web = Platform.OS === "web";
/** The pearl shows ~2.3 s into the oyster opening (web); phones have no oyster animation. */
const PEARL_MS = web ? 2300 : 300;
const SOUND_KEY = "fp.reviewSound";

function useAppear(delay: number, ms = 600, run = true) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!run) return;
    const a = Animated.timing(v, { toValue: 1, duration: ms, delay, easing: Easing.out(Easing.cubic), useNativeDriver: !web });
    a.start();
    return () => a.stop();
  }, [v, delay, ms, run]);
  return v;
}

/** A number counting up to `to` after `delay`. */
function useCountUp(to: number, delay: number, ms = 1100) {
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

function Rise({ delay, children, style }: { delay: number; children: React.ReactNode; style?: object }) {
  const v = useAppear(delay, 700);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

export function WeekReview({
  weekNo,
  summary,
  focus,
  highlights,
  nextWeekEmpty,
  onPlanNext,
  onClose,
}: {
  /** 3–4 wins to list (12W first, then round the life areas). */
  highlights: string[];
  weekNo: number | null;
  summary: WeekSummary;
  /** The week's focus and whether it's done. */
  focus: { text: string; done: boolean } | null;
  nextWeekEmpty: boolean;
  onPlanNext: () => void;
  onClose: () => void;
}) {
  const big = useWindowDimensions().width >= 720;
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => undefined);
  }, []);
  const t0 = reduce ? 0 : PEARL_MS;
  const afterPearls = t0 + 300;
  // Sound: phones only allow it after a tap, so it's a small ♪ button; once on, it's remembered
  // (and plays on its own next time, where the browser allows).
  const [soundOn, setSoundOn] = useState(() => {
    try {
      return soundSupported && localStorage.getItem(SOUND_KEY) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (!soundOn) return;
    const t = setTimeout(() => playChime(), t0);
    return () => clearTimeout(t);
    // only on open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? "1" : "0");
    } catch {
      /* private mode */
    }
    if (next) playChime();
  };
  const count = useCountUp(summary.done, afterPearls + 450, 1200);
  const pop = useAppear(afterPearls + 450 + 1200, 500);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        {reduce ? null : <Glows big={big} />}
        {reduce ? null : <Aurora />}
        <ScrollView contentContainerStyle={s.scroll}>
          <View style={s.inner}>
            <View style={s.oyster}>
              {reduce ? null : <OysterLoader size={big ? 120 : 104} hint={false} />}
              {reduce ? null : <Glints start={t0 - 150} />}
            </View>

            <Rise delay={afterPearls} style={{ alignItems: "center" }}>
              <Text style={s.eyebrow}>{weekNo ? `Week ${weekNo} of 12` : "This week"}</Text>
              <Text style={s.title}>
                {weekNo ? `Week ${weekNo}` : "Your week"}{" "}
                <Text style={s.titleItalic}>
                  <Shimmer delay={afterPearls + 400}>completed</Shimmer>
                </Text>
              </Text>
            </Rise>

            <Rise delay={afterPearls + 300} style={s.stats}>
              <View style={s.stat}>
                <Animated.Text
                  style={[s.statN, { transform: [{ scale: pop.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.25, 1] }) }] }]}
                >
                  {count}
                </Animated.Text>
                <Text style={s.statL}>{summary.done === 1 ? "thing done" : "things done"}</Text>
              </View>
              {focus?.text ? (
                <View style={[s.stat, { flexShrink: 1 }]}>
                  <View style={s.starSlot}>
                    <LiveStar done={focus.done} delay={afterPearls + 700} />
                  </View>
                  <Text style={s.statL} numberOfLines={2}>
                    {focus.done ? "Week’s focus — done" : "Week’s focus — still going"}
                  </Text>
                </View>
              ) : null}
            </Rise>

            {highlights.length ? (
              <View style={s.list}>
                {highlights.map((text, i) => (
                  <Rise key={i} delay={afterPearls + 1500 + i * 220}>
                    <Text style={s.item} numberOfLines={1}>
                      <Text style={{ color: colors.gold }}>✓ </Text>
                      {text}
                    </Text>
                  </Rise>
                ))}
                {summary.done > highlights.length ? (
                  <Rise delay={afterPearls + 1500 + highlights.length * 220}>
                    <Text style={s.more}>and {summary.done - highlights.length} more</Text>
                  </Rise>
                ) : null}
              </View>
            ) : null}

            <Rise delay={afterPearls + 2200} style={s.note}>
              <Text style={s.noteText}>
                {summary.open > 0
                  ? `${summary.open} still open — and it’s only Sunday. Finish what feels right; the rest will wait for you.`
                  : "Everything ticked off. Enjoy your Sunday."}
              </Text>
            </Rise>

            <Rise delay={afterPearls + 2400} style={s.actions}>
              {nextWeekEmpty ? (
                <GoldButton onPress={onPlanNext}>Plan next week →</GoldButton>
              ) : null}
              <GhostButton onPress={onClose}>{summary.open > 0 ? "Back to my week" : "Close"}</GhostButton>
            </Rise>
          </View>
        </ScrollView>
        {soundSupported ? (
          <Pressable accessibilityLabel={soundOn ? "Sound on. Turn off" : "Play the sound"} onPress={toggleSound} hitSlop={12} style={s.sound}>
            <Text style={[s.closeX, soundOn && { color: colors.gold }]}>{soundOn ? "♪ on" : "♪"}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityLabel="Close" onPress={onClose} hitSlop={12} style={s.close}>
          <Text style={s.closeX}>✕</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.paper, overflow: "hidden" },
  scroll: { flexGrow: 1, justifyContent: "center", paddingVertical: space.xxl, paddingHorizontal: space.lg },
  inner: { width: "100%", maxWidth: 520, alignSelf: "center", alignItems: "center", gap: space.lg },
  oyster: { minHeight: 110, alignItems: "center", justifyContent: "center" },
  eyebrow: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 2.6, textTransform: "uppercase", color: colors.mutedForeground },
  title: { fontFamily: fonts.display, fontSize: 44, lineHeight: 50, color: colors.ink, textAlign: "center", marginTop: 6 },
  titleItalic: { fontFamily: fonts.displayItalic, color: colors.gold },
  stats: { flexDirection: "row", gap: space.xl, justifyContent: "center", alignItems: "flex-start" },
  stat: { alignItems: "center", maxWidth: 180 },
  statN: { fontFamily: fonts.display, fontSize: 40, lineHeight: 44, color: colors.gold },
  statL: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground, textAlign: "center" },
  starSlot: { height: 44, justifyContent: "center", alignItems: "center" },
  list: { alignItems: "center", gap: 8, maxWidth: 340 },
  item: { fontFamily: fonts.sans, fontSize: 15, color: colors.ink, textAlign: "center" },
  more: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground, textAlign: "center" },
  note: { paddingHorizontal: space.md },
  noteText: { fontFamily: fonts.displayItalic, fontSize: 19, lineHeight: 26, color: colors.ink, textAlign: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.md, justifyContent: "center", alignItems: "center" },
  close: { position: "absolute", top: space.lg, right: space.lg, padding: 6 },
  sound: { position: "absolute", top: space.lg, left: space.lg, padding: 6 },
  closeX: { fontSize: 16, color: colors.mutedForeground },
});
