// Sunday's "Week N, completed": the oyster opens on the Get-started glows, its pearl becomes a
// string of seven pearls (Mon → Sun) that light up one by one, each as big as that day was full.
// Then what you finished, the week's focus, and a kind word for what's left: there's still
// Sunday, and they'll wait for you. If next week is still empty, it invites you to plan it.
import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import type { WeekSummary } from "@/lib/week-review";
import { colors, fonts, space } from "@/theme/tokens";
import { OysterLoader } from "./oyster-loader";
import { Glints, PearlStage, Shimmer, playChime, soundSupported } from "./week-review-stage";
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
  nextWeekEmpty,
  onPlanNext,
  onClose,
}: {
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
  const afterPearls = t0 + 250 + 7 * 150 + 400;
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
  const listed = summary.doneTexts.slice(0, 5);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        {reduce ? null : <Glows big={big} />}
        <ScrollView contentContainerStyle={s.scroll}>
          <View style={s.inner}>
            <View style={s.oyster}>
              {reduce ? null : <OysterLoader size={big ? 120 : 104} hint={false} />}
              {reduce ? null : <Glints start={t0 - 150} />}
            </View>

            {/* The week as a string of pearls. */}
            <PearlStage perDay={summary.perDay} start={t0} />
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
                <Text style={s.statN}>{summary.done}</Text>
                <Text style={s.statL}>{summary.done === 1 ? "thing done" : "things done"}</Text>
              </View>
              {focus?.text ? (
                <View style={[s.stat, { flexShrink: 1 }]}>
                  <Text style={[s.statN, !focus.done && { color: colors.mutedForeground }]}>{focus.done ? "★" : "☆"}</Text>
                  <Text style={s.statL} numberOfLines={2}>
                    {focus.done ? "Week’s focus — done" : "Week’s focus — still going"}
                  </Text>
                </View>
              ) : null}
            </Rise>

            {listed.length ? (
              <Rise delay={afterPearls + 550} style={s.list}>
                {listed.map((text, i) => (
                  <Text key={i} style={s.item} numberOfLines={1}>
                    ✓ {text}
                  </Text>
                ))}
                {summary.doneTexts.length > listed.length ? <Text style={s.more}>…and {summary.doneTexts.length - listed.length} more</Text> : null}
              </Rise>
            ) : null}

            <Rise delay={afterPearls + 800} style={s.note}>
              <Text style={s.noteText}>
                {summary.open > 0
                  ? `${summary.open} still open — and it’s only Sunday. Finish what feels right; the rest will wait for you.`
                  : "Everything ticked off. Enjoy your Sunday."}
              </Text>
            </Rise>

            <Rise delay={afterPearls + 1000} style={s.actions}>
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
  list: { alignSelf: "stretch", gap: 6, paddingHorizontal: space.md },
  item: { fontFamily: fonts.sans, fontSize: 14, color: colors.ink },
  more: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground },
  note: { paddingHorizontal: space.md },
  noteText: { fontFamily: fonts.displayItalic, fontSize: 19, lineHeight: 26, color: colors.ink, textAlign: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.md, justifyContent: "center", alignItems: "center" },
  close: { position: "absolute", top: space.lg, right: space.lg, padding: 6 },
  sound: { position: "absolute", top: space.lg, left: space.lg, padding: 6 },
  closeX: { fontSize: 16, color: colors.mutedForeground },
});
