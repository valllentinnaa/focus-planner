// The end of a 12-week cycle: what got done, a moment to enjoy it, and when the next 12 weeks start.
import { addDays, format } from "date-fns";
import { useEffect, useState } from "react";
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { ArchiveRestore } from "lucide-react-native";
import { fromISO } from "@/lib/dates";
import { AREAS, AREA_LABELS, type GoalWithSteps } from "@/lib/quarter-goals";
import { CYCLE_DAYS, cycleHeadline, cycleStats, defaultNextStart, habitsForNext, isValidNextStart, unfinishedToOffer } from "@/lib/quarter-cycle";
import type { QuarterRow } from "@/lib/database.types";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { DateNav } from "./date-nav";
import { Body, CheckBox, Display, Eyebrow, GhostButton, GoldButton, SectionLabel } from "./ui";

const native = Platform.OS !== "web";
/** Goals per life area in the planning dialog before "+N more". */
const PLAN_VISIBLE = 5;
const SPARKS = [
  { left: "8%", delay: 0, size: 14 },
  { left: "22%", delay: 900, size: 10 },
  { left: "38%", delay: 400, size: 16 },
  { left: "55%", delay: 1300, size: 11 },
  { left: "70%", delay: 200, size: 15 },
  { left: "86%", delay: 1000, size: 12 },
] as const;

export function QuarterComplete({
  visible,
  quarter,
  goals,
  onClose,
  onStartNext,
  onDump,
  planOnly = false,
}: {
  /** Only the planning part (leftovers, next dates): the results were shown before it. */
  planOnly?: boolean;
  visible: boolean;
  quarter: QuarterRow;
  goals: GoalWithSteps[];
  onClose: () => void;
  /** Start the next cycle; `carry` = ids of this cycle's unfinished goals to take along. */
  onStartNext: (startISO: string, carry: string[]) => Promise<unknown>;
  /** Park an unfinished goal in the 12W dump instead. */
  onDump?: (goalId: string) => Promise<unknown>;
}) {
  const st = cycleStats(goals);
  const carried = habitsForNext(goals).length;
  const [dumped, setDumped] = useState<ReadonlySet<string>>(() => new Set());
  const offer = unfinishedToOffer(goals).filter((g) => !dumped.has(g.id));
  const dump = (id: string) => {
    if (!onDump) return;
    setDumped((d) => new Set(d).add(id));
    setPicked((p) => {
      const n = new Set(p);
      n.delete(id);
      return n;
    });
    onDump(id).catch(() => {
      setDumped((d) => {
        const n = new Set(d);
        n.delete(id);
        return n;
      });
      setError("Couldn't move that to the 12W Bucket. Try again.");
    });
  };
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const flip = (id: string) => {
    const n = new Set(picked);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setPicked(n);
  };
  const [next, setNext] = useState(() => defaultNextStart(quarter.start_date, new Date()));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [enter] = useState(() => new Animated.Value(0));

  useEffect(() => {
    // Mounted fresh each time it opens, so state starts clean; this only runs the entrance.
    if (!visible) return;
    Animated.timing(enter, { toValue: 1, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: native }).start();
  }, [visible, enter]);

  const pick = (iso: string) => {
    setNext(iso);
    setError(isValidNextStart(quarter.start_date, iso) ? "" : "Pick a date after this cycle started.");
  };
  const start = async () => {
    if (!isValidNextStart(quarter.start_date, next)) return;
    setBusy(true);
    try {
      await onStartNext(next, [...picked]);
      onClose();
    } catch {
      setError("Couldn't start the next 12 weeks. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const nextStart = fromISO(next);
  const theme = quarter.theme?.trim();

  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const areas = AREAS.map((a) => ({ area: a, list: offer.filter((g) => g.area === a) })).filter((x) => x.list.length);

  if (planOnly) {
    // The planning dialog: laid out like "+ From my 12W" — the life areas as columns (stacked on a
    // phone), 5 goals each before "+N more". Tick = take it along; the bucket = 12W Bucket.
    return (
      <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
        <View style={[s.backdrop, s.backdropPlan]}>
          <View style={[s.sheet, s.sheetPlan, { borderColor: colors.rule }]}>
            <ScrollView contentContainerStyle={s.planBody}>
              <Animated.View style={{ opacity: enter }}>
                <Eyebrow>Your next 12 weeks</Eyebrow>
                <Display italic style={s.planTitle}>{offer.length ? "What comes with you?" : "Ready for the next 12 weeks"}</Display>
                {offer.length ? (
                  <Body muted style={{ marginTop: 6 }}>
                    Tick what you&apos;re taking into the next 12 weeks. The bucket icon puts a goal in the 12W Bucket for later. What you leave unticked waits under “Unfinished from before”.
                  </Body>
                ) : null}
              </Animated.View>

              {areas.length ? (
                <View style={[s.cols, wide && s.colsWide]}>
                  {areas.map(({ area, list }) => {
                    const all = expanded.has(area);
                    const shown = all ? list : list.slice(0, PLAN_VISIBLE);
                    return (
                      <View key={area} style={[s.col, wide && s.colWide]}>
                        <SectionLabel>{AREA_LABELS[area]}</SectionLabel>
                        <View style={{ gap: 6, marginTop: space.sm }}>
                          {shown.map((g) => {
                            const actions = g.is_project ? g.steps.filter((x) => x.text.trim() && !x.done).length : 0;
                            return (
                              <View key={g.id} style={s.row}>
                                <Pressable style={[s.row, { flex: 1 }]} onPress={() => flip(g.id)} accessibilityRole="checkbox" accessibilityState={{ checked: picked.has(g.id) }}>
                                  <CheckBox size={16} checked={picked.has(g.id)} onChange={() => flip(g.id)} />
                                  <Text style={s.pickText}>
                                    {g.text.trim()}
                                    {actions ? <Text style={s.pickMeta}>  · {actions} open action{actions === 1 ? "" : "s"}</Text> : null}
                                  </Text>
                                </Pressable>
                                {onDump ? (
                                  <Pressable
                                    hitSlop={6}
                                    onPress={() => dump(g.id)}
                                    accessibilityRole="button"
                                    accessibilityLabel={`Put “${g.text.trim()}” in the 12W Bucket`}
                                    style={({ pressed }) => [s.icon, pressed && { opacity: 0.5 }]}
                                  >
                                    <ArchiveRestore size={15} color={colors.mutedForeground} strokeWidth={1.6} />
                                  </Pressable>
                                ) : null}
                              </View>
                            );
                          })}
                          {list.length > PLAN_VISIBLE ? (
                            <Pressable
                              onPress={() => setExpanded((cur) => { const n = new Set(cur); if (n.has(area)) n.delete(area); else n.add(area); return n; })}
                              accessibilityRole="button"
                              accessibilityState={{ expanded: all }}
                              style={({ pressed }) => [{ alignSelf: "flex-end" }, pressed && { opacity: 0.6 }]}
                            >
                              <Text style={s.more}>{all ? "Show less ↑" : `+${list.length - PLAN_VISIBLE} more →`}</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    );
                  })}
                </View>
              ) : null}

              {offer.length ? (
                <GhostButton
                  style={{ alignSelf: "flex-start" }}
                  onPress={() => setPicked(picked.size === offer.length ? new Set() : new Set(offer.map((g) => g.id)))}
                >
                  {picked.size === offer.length ? "Clear" : "Take all"}
                </GhostButton>
              ) : null}

              <View style={s.footer}>
                <View style={{ gap: 6, flexShrink: 1 }}>
                  <Eyebrow>Next 12 weeks</Eyebrow>
                  <DateNav
                    label={`${format(nextStart, "MMM d")}  →  ${format(addDays(nextStart, CYCLE_DAYS), "MMM d, yyyy")}`}
                    isoValue={next}
                    onPick={pick}
                  />
                  {carried ? (
                    <Body muted style={s.hint}>
                      {carried} habit{carried === 1 ? "" : "s"} marked → come{carried === 1 ? "s" : ""} with you.
                    </Body>
                  ) : null}
                  {error ? <Text style={s.error}>{error}</Text> : null}
                </View>
                <View style={s.actions}>
                  <GhostButton onPress={onClose}>Not yet</GhostButton>
                  <GoldButton disabled={busy || !!error} onPress={start} style={{ paddingHorizontal: space.xl }}>
                    {busy ? "Starting…" : "Start next 12 weeks"}
                  </GoldButton>
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={[s.backdrop, planOnly && s.backdropPlan]}>
        <View style={[s.sheet, planOnly && s.sheetPlan]}>
          {planOnly ? null : SPARKS.map((sp, i) => (
            <Spark key={i} left={sp.left} delay={sp.delay} size={sp.size} active={visible} />
          ))}
          <ScrollView contentContainerStyle={s.body}>
            {planOnly ? (
              <Animated.View style={{ opacity: enter, alignItems: "center" }}>
                <Eyebrow>Your next 12 weeks</Eyebrow>
              </Animated.View>
            ) : (
            <Animated.View
              style={{
                opacity: enter,
                transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
                alignItems: "center",
              }}
            >
              <Eyebrow>12 weeks · complete</Eyebrow>
              <Display italic style={s.headline}>{cycleHeadline(st)}</Display>
              <View style={s.ring}>
                <Text style={s.big}>{st.goalsDone}</Text>
                <Text style={s.of}>of {st.goals} goals</Text>
              </View>
              {st.steps ? <Body muted>{st.stepsDone} of {st.steps} project actions</Body> : null}
              {theme ? (
                <Text style={s.theme}>
                  <Text style={s.themeLabel}>Your focus  </Text>
                  {theme}
                </Text>
              ) : null}
            </Animated.View>
            )}

            {st.goals && !planOnly ? (
              <View style={s.areas}>
                {AREAS.filter((a) => st.byArea[a].total).map((a) => {
                  const { done, total } = st.byArea[a];
                  return (
                    <View key={a} style={s.areaRow}>
                      <Text style={s.areaLabel}>{AREA_LABELS[a]}</Text>
                      <View style={s.bar}>
                        <View style={[s.barFill, { width: `${Math.round((done / total) * 100)}%` }]} />
                      </View>
                      <Text style={s.areaCount}>{done}/{total}</Text>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {offer.length ? (
              <View style={s.next}>
                <Eyebrow>Not finished · take into the next 12 weeks, or put in the 12W Bucket?</Eyebrow>
                <View style={{ gap: 6 }}>
                  {offer.map((g) => {
                    const actions = g.is_project ? g.steps.filter((x) => x.text.trim() && !x.done).length : 0;
                    return (
                      <Pressable key={g.id} style={s.pick} onPress={() => flip(g.id)} accessibilityRole="checkbox" accessibilityState={{ checked: picked.has(g.id) }}>
                        <CheckBox size={16} checked={picked.has(g.id)} onChange={() => flip(g.id)} />
                        <Text style={s.pickArea}>{AREA_LABELS[g.area]}</Text>
                        <Text style={s.pickText} numberOfLines={2}>
                          {g.text.trim()}
                          {actions ? <Text style={s.pickMeta}>  · {actions} open action{actions === 1 ? "" : "s"}</Text> : null}
                        </Text>
                        {onDump ? (
                          <GhostButton accessibilityLabel={`Put “${g.text.trim()}” in the 12W Bucket`} onPress={() => dump(g.id)}>
                            To 12W Bucket
                          </GhostButton>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
                <GhostButton
                  style={{ alignSelf: "flex-start" }}
                  onPress={() => setPicked(picked.size === offer.length ? new Set() : new Set(offer.map((g) => g.id)))}
                >
                  {picked.size === offer.length ? "Clear" : "Take all"}
                </GhostButton>
              </View>
            ) : null}

            <View style={s.next}>
              <Eyebrow>Next 12 weeks</Eyebrow>
              <DateNav
                label={`${format(nextStart, "MMM d")}  →  ${format(addDays(nextStart, CYCLE_DAYS), "MMM d, yyyy")}`}
                isoValue={next}
                onPick={pick}
              />
              {carried ? (
                <Body muted style={s.hint}>
                  {carried} marked → come{carried === 1 ? "s" : ""} with you.
                </Body>
              ) : null}
              {offer.length > picked.size ? (
                <Body muted style={s.hint}>What you leave unticked waits under “Unfinished from before”.</Body>
              ) : null}
              {error ? <Text style={s.error}>{error}</Text> : null}
            </View>

            <View style={s.actions}>
              <GhostButton onPress={onClose}>Not yet</GhostButton>
              <GoldButton disabled={busy || !!error} onPress={start}>
                {busy ? "Starting…" : "Start next 12 weeks"}
              </GoldButton>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** A small gold star that drifts up and fades, on a loop. */
function Spark({ left, delay, size, active }: { left: string; delay: number; size: number; active: boolean }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(t, { toValue: 1, duration: 3200, easing: Easing.out(Easing.quad), useNativeDriver: native }),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: native }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, delay, t]);
  return (
    <Animated.Text
      pointerEvents="none"
      style={[
        s.spark,
        {
          left: left as `${number}%`,
          fontSize: size,
          opacity: t.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 0.9, 0.6, 0] }),
          transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -140] }) }],
        },
      ]}
    >
      ✦
    </Animated.Text>
  );
}

const s = StyleSheet.create({
  // Over the new 12 weeks: a light veil (the plan stays readable) and a large dialog.
  backdropPlan: { backgroundColor: "rgba(0,0,0,0.18)" },
  sheetPlan: { maxWidth: 1180, maxHeight: "92%" },
  planBody: { padding: space.xl, gap: space.lg },
  planTitle: { fontSize: 34, lineHeight: 38, marginTop: 4 },
  cols: { gap: space.xl },
  colsWide: { flexDirection: "row", alignItems: "flex-start", gap: space.xl },
  col: { minWidth: 0 },
  colWide: { flex: 1, flexBasis: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  icon: { padding: 4 },
  more: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.6, color: colors.gold },
  footer: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: space.lg, borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: space.lg },
  backdrop: { flex: 1, backgroundColor: alpha("ink", "66"), alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: {
    width: "100%",
    maxWidth: 560,
    maxHeight: "92%",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.gold,
    borderRadius: 6,
    overflow: "hidden",
  },
  body: { padding: space.xl, gap: space.lg },
  headline: { fontSize: 40, lineHeight: 46, marginTop: 6, textAlign: "center" },
  ring: {
    width: 150,
    height: 150,
    borderRadius: 75,
    borderWidth: 1,
    borderColor: colors.gold,
    alignItems: "center",
    justifyContent: "center",
    marginVertical: space.lg,
    backgroundColor: alpha("gold", "18"),
  },
  big: { fontFamily: fonts.displayItalic, fontSize: 64, lineHeight: 70, color: colors.gold },
  of: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  theme: { fontFamily: fonts.displayItalic, fontSize: 19, color: colors.ink, marginTop: space.md, textAlign: "center" },
  themeLabel: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  areas: { gap: 10 },
  areaRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  areaLabel: { width: 150, fontFamily: fonts.sans, fontSize: 10, letterSpacing: 1.6, textTransform: "uppercase", color: colors.mutedForeground },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.rule, overflow: "hidden" },
  barFill: { height: 4, backgroundColor: colors.gold },
  areaCount: { width: 36, textAlign: "right", fontFamily: fonts.sans, fontSize: 12, color: colors.ink },
  next: { gap: 8, borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: space.lg },
  hint: { fontSize: 13 },
  pick: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 4 },
  pickArea: { width: 120, fontFamily: fonts.sans, fontSize: 9, letterSpacing: 1.4, textTransform: "uppercase", color: colors.mutedForeground },
  pickText: { flex: 1, fontFamily: fonts.sans, fontSize: 14, color: colors.ink },
  pickMeta: { fontSize: 12, color: colors.mutedForeground },
  error: { fontFamily: fonts.sans, fontSize: 12, color: colors.destructive },
  actions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: space.md },
  spark: { position: "absolute", bottom: 40, color: colors.gold },
});
