// Shown once per week, on the Week page only, the first time you open that week — the current week,
// or next week when you plan ahead (e.g. on Sunday) — if the 12W has open goals.
// Pick goals (or a project's next actions) to copy into the week's life areas.
// Also opens any time from the Week's "+ From my 12W" button (manual).
import { useEffect, useState } from "react";
import { useIsFocused } from "expo-router";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useCurrentQuarter, useGoals } from "@/data/quarter";
import { quarterWeekNumber } from "@/lib/dates";
import { AREAS, AREA_LABELS, linesFromPicks, newWeekPromptOpen, type WeekArea } from "@/lib/quarter-goals";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { Body, CheckBox, Display, Eyebrow, GhostButton, RuleInput, SectionLabel, SolidButton } from "./ui";

export function NewWeekDialog({
  enabled,
  onDismiss,
  onApply,
  manual = false,
  onCloseManual,
  weekStart,
  onOpenChange,
}: {
  /** The week being planned (its number in the 12 weeks is shown). */
  weekStart?: Date;
  /** Opened by the "+ From my 12W" button (shows even if the week's prompt was answered). */
  manual?: boolean;
  onCloseManual?: () => void;
  enabled: boolean;
  onDismiss: () => void;
  onApply: (lines: Record<WeekArea, string[]>) => void;
  /** The new-week prompt (not the manual "From my 12W") opened or closed. */
  onOpenChange?: (open: boolean) => void;
}) {
  const { quarter } = useCurrentQuarter();
  // Only load the 12W goals when the prompt can actually show (not once it's been answered).
  const { goals, loading, stepOps } = useGoals(enabled || manual ? (quarter?.id ?? null) : null);
  const [dismissed, setDismissed] = useState(false);
  const [goalPicks, setGoalPicks] = useState<Set<string>>(new Set());
  const [stepPicks, setStepPicks] = useState<Set<string>>(new Set());
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const focused = useIsFocused();
  const open = manual ? focused && !loading && !!quarter : newWeekPromptOpen({ enabled, focused, loading, hasQuarter: !!quarter, goals, dismissed });
  const promptOpen = open && !manual && !!quarter;
  useEffect(() => onOpenChange?.(promptOpen), [promptOpen, onOpenChange]);

  if (!quarter) return null;
  const weekNo = quarterWeekNumber(quarter.start_date, weekStart ?? new Date());
  const toggle = (set: Set<string>, setter: (s: Set<string>) => void, id: string) => {
    const n = new Set(set);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setter(n);
  };
  const reset = () => {
    setGoalPicks(new Set());
    setStepPicks(new Set());
  };
  const close = () => {
    reset();
    if (manual) return onCloseManual?.();
    setDismissed(true);
    onDismiss();
  };

  return (
    <Modal visible={open} animationType="fade" transparent onRequestClose={close}>
      <View style={s.backdrop}>
        <View style={s.sheet}>
          <ScrollView contentContainerStyle={{ padding: space.xl, gap: space.lg }}>
            <View>
              <Eyebrow>{manual ? "From my 12W" : "New week"}{weekNo ? ` · ${weekNo} of 12` : ""}</Eyebrow>
              <Display italic style={{ fontSize: 34, lineHeight: 38, marginTop: 4 }}>Grab something from your 12W plan</Display>
              <Body muted style={{ marginTop: 6 }}>For projects, choose this week&apos;s next actions.</Body>
            </View>
            {AREAS.map((area) => {
              const list = goals.filter((g) => g.area === area && g.text.trim() && !g.done);
              return (
                <View key={area}>
                  <SectionLabel>{AREA_LABELS[area]}</SectionLabel>
                  {list.length === 0 ? <Body muted style={{ fontStyle: "italic" }}>—</Body> : null}
                  {list.map((g) =>
                    g.is_project ? (
                      <View key={g.id} style={{ marginBottom: space.sm }}>
                        <Body><Text style={{ color: colors.gold }}>▣ </Text>{g.text}</Body>
                        <View style={{ marginLeft: space.lg, gap: 6, marginTop: 4 }}>
                          {g.steps.filter((st) => st.text.trim() && !st.done).map((st) => (
                            <Pressable key={st.id} style={s.row} onPress={() => toggle(stepPicks, setStepPicks, st.id)}>
                              <CheckBox size={16} checked={stepPicks.has(st.id)} onChange={() => toggle(stepPicks, setStepPicks, st.id)} />
                              <Body>{st.text}</Body>
                            </Pressable>
                          ))}
                          <View style={s.row}>
                            <Text style={s.plus}>+</Text>
                            <RuleInput
                              value={drafts[g.id] ?? ""}
                              onChangeText={(v) => setDrafts({ ...drafts, [g.id]: v })}
                              placeholder="add action…"
                              style={{ flex: 1, fontSize: 13 }}
                              onSubmitEditing={() => {
                                const text = (drafts[g.id] ?? "").trim();
                                if (!text) return;
                                stepOps.add({ goal_id: g.id, text, position: g.steps.length });
                                setDrafts({ ...drafts, [g.id]: "" });
                              }}
                            />
                          </View>
                        </View>
                      </View>
                    ) : (
                      <Pressable key={g.id} style={[s.row, { marginBottom: 6 }]} onPress={() => toggle(goalPicks, setGoalPicks, g.id)}>
                        <CheckBox size={16} checked={goalPicks.has(g.id)} onChange={() => toggle(goalPicks, setGoalPicks, g.id)} />
                        <Body>{g.text}</Body>
                      </Pressable>
                    ),
                  )}
                </View>
              );
            })}
            <View style={s.actions}>
              <GhostButton onPress={close}>{manual ? "Cancel" : "Skip"}</GhostButton>
              <SolidButton
                disabled={!goalPicks.size && !stepPicks.size}
                onPress={() => {
                  onApply(linesFromPicks(goals, goalPicks, stepPicks));
                  reset();
                  if (manual) onCloseManual?.();
                  else setDismissed(true);
                }}
              >
                Add to week
              </SolidButton>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: alpha("ink", "66"), alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: { width: "100%", maxWidth: 720, maxHeight: "85%", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.rule, borderRadius: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  plus: { fontFamily: fonts.sans, color: colors.mutedForeground, fontSize: 14 },
  actions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: space.md, marginTop: space.sm },
});
