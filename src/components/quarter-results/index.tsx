// The 12W results, after The Grand Finale, on its burgundy-and-plum page and in its type:
//   1. Your focus — tick it off if you got there.
//   2. What you completed — per life area, the first 5 done goals and project actions (+N more for the rest).
//   3. Your habits — what you did: times you showed up, habits that became part of your week.
//   4. Your body — water and bowel movements, if you track them.
// One step at a time; the round arrow moves on. After the last, onDone: the 12W page shows the
// next 12 weeks with the oyster opening over it (OysterReveal), then the planning dialog.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useHabitTimes } from "@/data/habits";
import { useBodyTotals } from "@/data/body-log";
import { useSettings } from "@/data/profile";
import { bowelLabel, waterLabel } from "@/lib/body-log";
import { toISO } from "@/lib/dates";
import { AREA_LABELS, type GoalWithSteps } from "@/lib/quarter-goals";
import { areaRecap, habitPace, habitTotals, weeksLived } from "@/lib/quarter-results";
import type { QuarterRow } from "@/lib/database.types";

const web = Platform.OS === "web";
const RECAP_FIRST = 5;

// The Grand Finale's palette and type.
const PAGE = "#251320";
const TEXT = "#f8e9df";
const SOFT = "#ddc1bc";
const ROSE = "#d5b5c3";
const LINE = "rgba(232,193,195,0.19)";
const SERIF = web ? "Georgia, serif" : "Georgia";
const SANS = web ? "Arial, sans-serif" : undefined;

type Step = "focus" | "goals" | "habits" | "body";

export function QuarterResults({
  quarter,
  goals,
  onThemeDone,
  onDone,
  onClose,
}: {
  quarter: QuarterRow;
  goals: GoalWithSteps[];
  onThemeDone: (done: boolean) => void;
  /** Past the last step: on to the next 12 weeks. */
  onDone: () => void;
  onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const theme = quarter.theme?.trim() ?? "";
  const habits = useMemo(() => goals.filter((g) => g.area === "habits" && g.text.trim()), [goals]);
  const { settings } = useSettings();
  const bodyTotals = useBodyTotals(quarter.start_date, settings.trackWater || settings.trackBowel);
  const bodyLines = [
    ...(settings.trackWater && bodyTotals.waterMl ? [`${waterLabel(bodyTotals.waterMl, settings.waterUnit)} of water`] : []),
    ...(settings.trackBowel && bodyTotals.bowel ? [bowelLabel(bodyTotals.bowel)] : []),
  ];
  const hasBody = bodyLines.length > 0;
  const steps = useMemo<Step[]>(() => [...(theme ? (["focus"] as Step[]) : []), "goals", ...(habits.length ? (["habits"] as Step[]) : []), ...(hasBody ? (["body"] as Step[]) : [])], [theme, habits.length, hasBody]);
  const [i, setI] = useState(0);
  const step = steps[Math.min(i, steps.length - 1)]!;

  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => undefined);
  }, []);
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    fade.setValue(0);
    Animated.timing(fade, { toValue: 1, duration: reduce ? 1 : 650, easing: Easing.out(Easing.cubic), useNativeDriver: !web }).start();
  }, [i, fade, reduce]);
  const last = i >= steps.length - 1;
  const next = () => {
    Animated.timing(fade, { toValue: 0, duration: reduce ? 1 : 220, useNativeDriver: !web }).start(() => (last ? onDone() : setI((n) => n + 1)));
  };


  const [themeDone, setThemeDone] = useState(!!quarter.theme_done);
  const today = new Date();
  const weeks = weeksLived(quarter.start_date, today);
  const { times } = useHabitTimes(
    habits.map((h) => h.id),
    quarter.start_date,
    toISO(today),
  );
  const habitWins = useMemo(() => habitTotals(habits.map((h) => ({ id: h.id, text: h.text.trim(), times: times.get(h.id) ?? 0 })), weeks), [habits, times, weeks]);
  const recap = areaRecap(goals);
  const totalDone = recap.reduce((n, a) => n + a.done, 0);
  const total = recap.reduce((n, a) => n + a.total, 0);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());

  return (
    // It goes up under the fading Grand Finale (same page colours), so the 12W page never shows
    // through in between. On the web it's a fixed full-page layer rather than a Modal: a Modal
    // only appears a few frames after it mounts, long enough for the 12W page to flash.
    <Layer onRequestClose={onClose}>
      <View style={[s.page, web ? ({ backgroundImage: "radial-gradient(ellipse at 50% 42%,#432334 0%,#251320 48%,#100c16 100%)" } as object) : null]}>
        <View style={s.top}>
          <Text style={s.brand}>F O C U S {"  "} P L A N N E R</Text>
          <Text style={s.brand}>12 WEEKS · COMPLETE</Text>
        </View>

        <Animated.View style={[s.stage, { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
          <ScrollView
            contentContainerStyle={[s.scroll, step === "goals" && wide && { maxWidth: 1000 }]}
            showsVerticalScrollIndicator={false}
          >
            {step === "focus" ? (
              <View style={s.center}>
                <Text style={s.eyebrow}>YOUR FOCUS</Text>
                <Text style={[s.headline, wide && s.headlineWide, themeDone && s.struck]}>{theme}</Text>
                <Pressable
                  onPress={() => {
                    const v = !themeDone;
                    setThemeDone(v);
                    onThemeDone(v);
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: themeDone }}
                  style={({ pressed }) => [s.tickRow, pressed && { opacity: 0.7 }]}
                >
                  <View style={[s.box, themeDone && s.boxOn]}>{themeDone ? <Text style={s.tick}>✓</Text> : null}</View>
                  <Text style={s.message}>{themeDone ? "You got there." : "Got there? Tick it off."}</Text>
                </Pressable>
              </View>
            ) : null}

            {step === "goals" ? (
              <View style={s.center}>
                <Text style={s.eyebrow}>WHAT YOU COMPLETED</Text>
                <Text style={[s.headline, wide && s.headlineWide]}>{total ? `${totalDone} of ${total} done` : "Twelve weeks, lived."}</Text>
                <View style={[s.areas, wide && s.areasWide]}>
                  {recap.map((a) => {
                    const all = open.has(a.area);
                    const shown = all ? a.doneGoals : a.doneGoals.slice(0, RECAP_FIRST);
                    const more = a.doneGoals.length - RECAP_FIRST;
                    return (
                      <View key={a.area} style={[s.area, wide && s.areaWide]}>
                        <View style={s.areaHead}>
                          <Text style={s.areaLabel}>{AREA_LABELS[a.area].toUpperCase()}</Text>
                          <Text style={s.areaCount}>
                            {a.done}
                            <Text style={s.areaOf}> / {a.total}</Text>
                          </Text>
                        </View>
                        {shown.length ? (
                          shown.map((t, k) => (
                            <Text key={k} style={s.goal}>
                              <Text style={s.goalTick}>✓ </Text>
                              {t}
                            </Text>
                          ))
                        ) : (
                          <Text style={s.none}>{a.total ? "Not this time." : "No goals here."}</Text>
                        )}
                        {more > 0 ? (
                          <Pressable
                            onPress={() =>
                              setOpen((cur) => {
                                const n = new Set(cur);
                                if (n.has(a.area)) n.delete(a.area);
                                else n.add(a.area);
                                return n;
                              })
                            }
                            accessibilityRole="button"
                            accessibilityState={{ expanded: all }}
                            hitSlop={6}
                          >
                            <Text style={s.more}>{all ? "Show less" : `+${more} more`}</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {step === "habits" ? (
              <View style={s.center}>
                <Text style={s.eyebrow}>YOUR HABITS</Text>
                {habitWins.total ? (
                  <>
                    <Text style={[s.headline, wide && s.headlineWide]}>
                      You showed up {habitWins.total} time{habitWins.total === 1 ? "" : "s"}.
                    </Text>
                    <Text style={[s.message, { marginTop: 14 }]}>
                      {habitWins.adopted
                        ? `${habitWins.adopted} habit${habitWins.adopted === 1 ? "" : "s"} became part of your week.`
                        : `Across ${habitWins.kept.length} habit${habitWins.kept.length === 1 ? "" : "s"}, in 12 weeks.`}
                    </Text>
                    <View style={s.habits}>
                      {habitWins.kept.map((h) => (
                        <View key={h.id} style={s.habit}>
                          <Text style={s.habitName}>{h.text}</Text>
                          <Text style={s.habitPace}>
                            {h.times / Math.max(1, weeks) >= 0.75 ? `${h.times}× · ${habitPace(h.times, weeks)}` : `${h.times}×`}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </>
                ) : (
                  <Text style={[s.headline, wide && s.headlineWide]}>A fresh start for your habits.</Text>
                )}
              </View>
            ) : null}

            {step === "body" ? (
              <View style={s.center}>
                <Text style={s.eyebrow}>YOUR BODY</Text>
                {bodyLines.map((line) => (
                  <Text key={line} style={[s.headline, wide && s.headlineWide]}>{line}</Text>
                ))}
                <Text style={[s.message, { marginTop: 28 }]}>In twelve weeks.</Text>
              </View>
            ) : null}
          </ScrollView>
        </Animated.View>

        <View style={s.footer}>
          <View style={s.dots}>
            {steps.map((st, k) => (
              <View key={st} style={[s.dot, k === i && s.dotOn]} />
            ))}
          </View>
          <Pressable onPress={next} accessibilityRole="button" accessibilityLabel={last ? "On to the next 12 weeks" : "Continue"} style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [s.arrow, (pressed || hovered) && s.arrowOn]}>
              <Text style={s.arrowText}>→</Text>
            </Pressable>
        </View>
      </View>
    </Layer>
  );
}

function Layer({ children, onRequestClose }: { children: ReactNode; onRequestClose: () => void }) {
  if (web) return <View style={s.layer}>{children}</View>;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onRequestClose}>
      {children}
    </Modal>
  );
}

const s = StyleSheet.create({
  layer: { position: "fixed" as "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 9000 },
  page: { flex: 1, backgroundColor: PAGE, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 24 },
  top: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  brand: { fontFamily: SANS, fontSize: 9, letterSpacing: 1.6, color: "#dac2c4" },
  stage: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center", alignSelf: "center", width: "100%", maxWidth: 760, paddingVertical: 32 },
  center: { alignItems: "center" },
  eyebrow: { fontFamily: SANS, fontSize: 10, letterSpacing: 4, color: SOFT, marginBottom: 20, textAlign: "center" },
  headline: {
    fontFamily: SERIF,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -1,
    color: "#f1dccd",
    textAlign: "center",
    ...(web
      ? ({ backgroundImage: "linear-gradient(145deg,#fffdf1,#e9cbb9 50%,#b08797)", backgroundClip: "text", WebkitBackgroundClip: "text", color: "transparent", filter: "drop-shadow(0 0 25px #f2c8a83d)" } as object)
      : null),
  },
  headlineWide: { fontSize: 54, lineHeight: 62, letterSpacing: -1.5 },
  struck: { textDecorationLine: "line-through", opacity: 0.75 },
  message: { fontFamily: SERIF, fontStyle: "italic", fontSize: 18, lineHeight: 26, color: ROSE, textAlign: "center", letterSpacing: 0.4 },
  tickRow: { flexDirection: "row", alignItems: "center", gap: 14, marginTop: 30, paddingVertical: 6 },
  box: { width: 28, height: 28, borderRadius: 4, borderWidth: 1, borderColor: "rgba(248,233,223,0.55)", alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: "rgba(248,233,223,0.14)", borderColor: TEXT },
  tick: { color: TEXT, fontSize: 18, lineHeight: 20 },
  areas: { width: "100%", marginTop: 32, gap: 28 },
  areasWide: { flexDirection: "row", gap: 36, alignItems: "flex-start" },
  area: { borderTopWidth: 1, borderTopColor: LINE, paddingTop: 14, gap: 8 },
  areaWide: { flex: 1 },
  areaHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 },
  areaLabel: { fontFamily: SANS, fontSize: 9, letterSpacing: 2.4, color: SOFT },
  areaCount: { fontFamily: SERIF, fontSize: 30, color: TEXT },
  areaOf: { fontSize: 16, color: ROSE },
  goal: { fontFamily: SERIF, fontSize: 16, lineHeight: 22, color: TEXT },
  goalTick: { color: SOFT },
  none: { fontFamily: SERIF, fontStyle: "italic", fontSize: 15, color: ROSE },
  more: { fontFamily: SANS, fontSize: 10, letterSpacing: 2, color: SOFT, marginTop: 4 },
  habits: { width: "100%", marginTop: 28 },
  habit: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", gap: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: LINE, flexWrap: "wrap" },
  habitName: { flex: 1, minWidth: 160, fontFamily: SERIF, fontSize: 20, color: TEXT },
  habitPace: { fontFamily: SERIF, fontStyle: "italic", fontSize: 16, color: ROSE },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: 1, borderTopColor: LINE, paddingTop: 16 },
  dots: { flexDirection: "row", gap: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(232,193,195,0.25)" },
  dotOn: { backgroundColor: TEXT },
  arrow: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "rgba(248,233,223,0.55)",
    alignItems: "center",
    justifyContent: "center",
    ...(web ? ({ boxShadow: "0 0 24px rgba(242,200,168,0.25)", transitionDuration: "200ms", transitionProperty: "background-color, transform", outlineStyle: "none" } as object) : null),
  },
  arrowOn: { backgroundColor: "rgba(248,233,223,0.1)", transform: [{ scale: 1.05 }] },
  arrowText: { color: TEXT, fontSize: 20 },
});
