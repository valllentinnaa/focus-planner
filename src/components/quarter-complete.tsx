// Planning the next 12 weeks, at the end of the completion flow (after the results and the oyster):
// laid out like "+ From my 12W" — the life areas as columns (stacked on a phone), 5 goals each
// before "+N more". Every unfinished goal gets a choice: into the next 12W, into the 12W Bucket,
// or removed. Nothing happens until "Start next 12 weeks"; undecided goals wait under
// "Unfinished from before".
import { addDays, format } from "date-fns";
import { useEffect, useState } from "react";
import { Animated, Easing, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { ArchiveRestore, ArrowRight, X } from "lucide-react-native";
import { fromISO } from "@/lib/dates";
import { AREAS, AREA_LABELS, type GoalWithSteps } from "@/lib/quarter-goals";
import { firstWeekStart } from "@/lib/cycle-weeks";
import { CYCLE_DAYS, defaultNextStart, habitsForNext, isValidNextStart, leftoverPlan, unfinishedToOffer, type LeftoverChoice } from "@/lib/quarter-cycle";
import type { QuarterRow } from "@/lib/database.types";
import { colors, fonts, space } from "@/theme/tokens";
import { DateNav } from "./date-nav";
import { Body, Display, Eyebrow, GhostButton, GoldButton, SectionLabel } from "./ui";

const native = Platform.OS !== "web";
/** Goals per life area before "+N more". */
const PLAN_VISIBLE = 5;

const CHOICES: { value: LeftoverChoice; label: string; tag: string; Icon: typeof ArrowRight }[] = [
  { value: "next", label: "Into the next 12W", tag: "→ Next 12W", Icon: ArrowRight },
  { value: "bucket", label: "Into the 12W Bucket", tag: "12W Bucket", Icon: ArchiveRestore },
  { value: "remove", label: "Remove", tag: "Removed", Icon: X },
];

export function QuarterComplete({
  visible,
  quarter,
  goals,
  onClose,
  onStartNext,
  onStarted,
  onDump,
  onRemove,
  vision = [],
}: {
  /** Kept for callers; this is always the planning dialog now. */
  planOnly?: boolean;
  visible: boolean;
  quarter: QuarterRow;
  goals: GoalWithSteps[];
  onClose: () => void;
  /** Start the next cycle; `carry` = unfinished goals to take along, `vision` = boards to keep on the next 12W. */
  onStartNext: (startISO: string, carry: string[], vision: string[]) => Promise<unknown>;
  /** After it started: e.g. open the first week. */
  onStarted?: (firstWeekISO: string) => void;
  /** This cycle's vision boards (an uploaded one shows its picture; others their name). */
  vision?: { id: string; kind: string; url?: string; text: string }[];
  /** Put an unfinished goal in the 12W Bucket. */
  onDump: (goalId: string) => Promise<unknown>;
  /** Remove an unfinished goal (it's no longer offered anywhere). */
  onRemove: (goalId: string) => Promise<unknown>;
}) {
  const offer = unfinishedToOffer(goals);
  const carried = habitsForNext(goals);
  const [choices, setChoices] = useState<ReadonlyMap<string, LeftoverChoice>>(() => new Map());
  const choose = (id: string, c: LeftoverChoice) =>
    setChoices((cur) => {
      const n = new Map(cur);
      if (n.get(id) === c) n.delete(id);
      else n.set(id, c);
      return n;
    });
  const [allMenu, setAllMenu] = useState(false);
  const setAll = (c: LeftoverChoice) => {
    setChoices(new Map(offer.map((g) => [g.id, c])));
    setAllMenu(false);
  };
  // The vision boards stay on by default; tap one to leave it behind.
  const board = vision.filter((v) => (v.kind === "image" ? true : v.text.trim()));
  const [leaveVision, setLeaveVision] = useState<ReadonlySet<string>>(() => new Set());
  const flipVision = (id: string) =>
    setLeaveVision((cur) => {
      const n = new Set(cur);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  // Week 1: this week, or the coming one when starting on a weekend (if that's after this cycle began).
  const [next, setNext] = useState(() => {
    const first = firstWeekStart(new Date());
    return isValidNextStart(quarter.start_date, first) ? first : defaultNextStart(quarter.start_date, new Date());
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [enter] = useState(() => new Animated.Value(0));
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  // Two steps: the unfinished goals, then the vision board (only when there is one).
  const [step, setStep] = useState<"goals" | "vision">("goals");
  const { width } = useWindowDimensions();
  const wide = width >= 900;

  useEffect(() => {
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
    setError("");
    const plan = leftoverPlan(choices);
    try {
      for (const id of plan.bucket) await onDump(id);
      for (const id of plan.remove) await onRemove(id);
      await onStartNext(next, plan.carry, board.filter((v) => !leaveVision.has(v.id)).map((v) => v.id));
      onClose();
      onStarted?.(next);
    } catch {
      setError("Couldn't start the next 12 weeks. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const nextStart = fromISO(next);
  const areas = AREAS.map((a) => ({ area: a, list: offer.filter((g) => g.area === a) })).filter((x) => x.list.length);
  const undecided = offer.filter((g) => !choices.has(g.id)).length;

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.sheet}>
          <ScrollView contentContainerStyle={s.body}>
            <Animated.View style={{ opacity: enter }}>
              <Eyebrow>Your next 12 weeks{board.length ? ` · ${step === "goals" ? 1 : 2} of 2` : ""}</Eyebrow>
              <Display italic style={s.title}>
                {step === "vision" ? "Keep your vision boards?" : offer.length ? "What comes with you?" : "Ready for the next 12 weeks"}
              </Display>
              {step === "goals" && offer.length ? (
                <View style={s.legend}>
                  {CHOICES.map(({ value, label, Icon }) => (
                    <View key={value} style={s.legendItem}>
                      <Icon size={14} color={colors.mutedForeground} strokeWidth={1.8} />
                      <Body muted style={s.legendText}>{label}</Body>
                    </View>
                  ))}
                </View>
              ) : null}
            </Animated.View>

            {step === "goals" && areas.length ? (
              <View style={[s.cols, wide && s.colsWide]}>
                {areas.map(({ area, list }) => {
                  const all = expanded.has(area);
                  const shown = all ? list : list.slice(0, PLAN_VISIBLE);
                  return (
                    <View key={area} style={[s.col, wide && s.colWide]}>
                      <SectionLabel>{AREA_LABELS[area]}</SectionLabel>
                      <View style={{ gap: 10, marginTop: space.sm }}>
                        {shown.map((g) => {
                          const actions = g.is_project ? g.steps.filter((x) => x.text.trim() && !x.done).length : 0;
                          const c = choices.get(g.id);
                          return (
                            <View key={g.id} style={s.item}>
                              <View style={{ flex: 1, minWidth: 0 }}>
                                <Text style={[s.goal, c === "remove" && s.removed]}>
                                  {g.text.trim()}
                                  {actions ? <Text style={s.meta}>  · {actions} open action{actions === 1 ? "" : "s"}</Text> : null}
                                </Text>
                                {c ? <Text style={s.tag}>{CHOICES.find((x) => x.value === c)!.tag}</Text> : null}
                              </View>
                              <View style={s.choices}>
                                {CHOICES.map(({ value, label, Icon }) => {
                                  const on = c === value;
                                  return (
                                    <Pressable
                                      key={value}
                                      hitSlop={4}
                                      onPress={() => choose(g.id, value)}
                                      accessibilityRole="radio"
                                      accessibilityState={{ checked: on }}
                                      accessibilityLabel={`${label}: “${g.text.trim()}”`}
                                      style={({ pressed }) => [s.choice, on && s.choiceOn, pressed && { opacity: 0.6 }]}
                                    >
                                      <Icon size={14} color={on ? colors.paper : colors.mutedForeground} strokeWidth={1.8} />
                                    </Pressable>
                                  );
                                })}
                              </View>
                            </View>
                          );
                        })}
                        {list.length > PLAN_VISIBLE ? (
                          <Pressable
                            onPress={() =>
                              setExpanded((cur) => {
                                const n = new Set(cur);
                                if (n.has(area)) n.delete(area);
                                else n.add(area);
                                return n;
                              })
                            }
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

            {step === "goals" && offer.length ? (
              allMenu ? (
                <View style={s.allMenu}>
                  <Body muted style={{ fontSize: 13 }}>All of them:</Body>
                  <GhostButton onPress={() => setAll("next")}>→ Next 12W</GhostButton>
                  <GhostButton onPress={() => setAll("bucket")}>To 12W Bucket</GhostButton>
                  <GhostButton onPress={() => setAllMenu(false)}>Cancel</GhostButton>
                </View>
              ) : (
                <View style={s.allMenu}>
                  <GhostButton onPress={() => setAllMenu(true)}>Take all…</GhostButton>
                  {choices.size ? <GhostButton onPress={() => setChoices(new Map())}>Clear</GhostButton> : null}
                </View>
              )
            ) : null}

            {step === "vision" ? (
              <View style={{ gap: space.sm }}>
                <Body muted style={s.hint}>
                  Your boards stay on for the next 12 weeks. Tap one to leave it behind. You can make a new board or upload your own on the 12W page any time.
                </Body>
                <View style={s.visionRow}>
                  {board.map((v) => {
                    const left = leaveVision.has(v.id);
                    return (
                      <Pressable
                        key={v.id}
                        onPress={() => flipVision(v.id)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: !left }}
                        accessibilityLabel={v.kind === "image" ? "Picture" : v.text}
                        style={({ pressed }) => [s.visionThumb, left && s.visionLeft, pressed && { opacity: 0.7 }]}
                      >
                        {v.kind === "image" ? (
                          v.url ? <Image source={{ uri: v.url }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null
                        ) : (
                          <Text style={s.visionWords} numberOfLines={3}>{v.text.trim()}</Text>
                        )}
                        {left ? (
                          <View style={s.visionX}>
                            <X size={14} color={colors.ink} strokeWidth={2} />
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            <View style={s.footer}>
              {step === "goals" && board.length ? (
                <View style={{ flexShrink: 1 }}>
                  {undecided && choices.size ? (
                    <Body muted style={s.hint}>The {undecided} you haven&apos;t chosen for will wait under “Unfinished from before”.</Body>
                  ) : null}
                </View>
              ) : (
              <View style={{ gap: 6, flexShrink: 1 }}>
                <Eyebrow>Week 1 starts</Eyebrow>
                <DateNav
                  label={`${format(nextStart, "MMM d")}  →  ${format(addDays(nextStart, CYCLE_DAYS), "MMM d, yyyy")}`}
                  isoValue={next}
                  onPick={pick}
                />
                <Body muted style={s.hint}>
                  Starting Monday to Friday, this week counts as week 1. From Saturday, week 1 is the coming week. The end date is a guide: your 12W runs for 12 completed weeks, so a skipped week just moves it on.
                </Body>
                {carried.length ? (
                  <Body muted style={s.hint}>
                    Coming with you by themselves, because you marked them → on the 12W page: {carried.map((g) => g.text.trim()).join(", ")}.
                  </Body>
                ) : null}
                {undecided && choices.size ? (
                  <Body muted style={s.hint}>The {undecided} you haven&apos;t chosen for will wait under “Unfinished from before”.</Body>
                ) : null}
                {error ? <Text style={s.error}>{error}</Text> : null}
              </View>
              )}
              <View style={s.actions}>
                {step === "vision" ? <GhostButton onPress={() => setStep("goals")}>← Back</GhostButton> : <GhostButton onPress={onClose}>Not yet</GhostButton>}
                {step === "goals" && board.length ? (
                  <GoldButton onPress={() => setStep("vision")} style={{ paddingHorizontal: space.xl }}>
                    Next →
                  </GoldButton>
                ) : (
                  <GoldButton disabled={busy || !!error} onPress={start} style={{ paddingHorizontal: space.xl }}>
                    {busy ? "Starting…" : "Start next 12 weeks"}
                  </GoldButton>
                )}
              </View>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  // Over the new 12 weeks: a light veil (the plan stays readable) and a large dialog.
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.18)", alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: { width: "100%", maxWidth: 1180, maxHeight: "92%", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.rule, borderRadius: 6, overflow: "hidden" },
  body: { padding: space.xl, gap: space.lg },
  title: { fontSize: 34, lineHeight: 38, marginTop: 4 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: space.lg, marginTop: space.sm },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendText: { fontSize: 13 },
  cols: { gap: space.xl },
  colsWide: { flexDirection: "row", alignItems: "flex-start", gap: space.xl },
  col: { minWidth: 0 },
  colWide: { flex: 1, flexBasis: 0 },
  item: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  goal: { fontFamily: fonts.sans, fontSize: 14, color: colors.ink, lineHeight: 20 },
  removed: { textDecorationLine: "line-through", color: colors.mutedForeground },
  meta: { fontSize: 12, color: colors.mutedForeground },
  tag: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 1, textTransform: "uppercase", color: colors.gold, marginTop: 2 },
  choices: { flexDirection: "row", gap: 2 },
  choice: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  choiceOn: { backgroundColor: colors.gold },
  more: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.6, color: colors.gold },
  allMenu: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md },
  footer: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: space.lg, borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: space.lg },
  hint: { fontSize: 13 },
  visionRow: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  visionThumb: { width: 72, height: 72, borderRadius: 4, overflow: "hidden", borderWidth: 1, borderColor: colors.rule, backgroundColor: colors.paper, alignItems: "center", justifyContent: "center", padding: 4 },
  visionLeft: { opacity: 0.35 },
  visionWords: { fontFamily: fonts.displayItalic, fontSize: 12, lineHeight: 14, color: colors.ink, textAlign: "center" },
  visionX: { position: "absolute", top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  error: { fontFamily: fonts.sans, fontSize: 12, color: colors.destructive },
  actions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: space.md },
});
