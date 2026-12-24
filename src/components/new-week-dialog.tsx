// Shown once per week, on the Week page only, the first time you open that week — the current week,
// or next week when you plan ahead (e.g. on Sunday) — if the 12W has open goals.
// Pick goals (or a project's next actions) to copy into the week's life areas.
// Also opens any time from the Week's "+ From my 12W" button (manual).
import { useEffect, useState } from "react";
import { useIsFocused } from "expo-router";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useCurrentQuarter, useGoals } from "@/data/quarter";
import { weekKey } from "@/lib/dates";
import { useCycleWeek } from "@/data/cycle-weeks";
import { useSettings } from "@/data/profile";
import { useWeek } from "@/data/week";
import { AREAS, AREA_LABELS, linesFromPicks, newWeekPromptOpen, pickableGoals, type WeekArea } from "@/lib/quarter-goals";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { ArrowRight, Check } from "lucide-react-native";
import { Body, CheckBox, Display, Eyebrow, GhostButton, RemoveButton, RuleInput, SectionLabel, SolidButton } from "./ui";

/** Goals shown per area before "+N more". */
const VISIBLE = 5;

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
  const { goals, loading, goalOps, stepOps } = useGoals(enabled || manual ? (quarter?.id ?? null) : null);
  const [dismissed, setDismissed] = useState(false);
  const [goalPicks, setGoalPicks] = useState<Set<string>>(new Set());
  const [stepPicks, setStepPicks] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const { settings } = useSettings();
  const week = useWeek(weekKey(weekStart ?? new Date()));
  // Habits picked for this week (when habits aren't automatic), starting from what's saved.
  const [habitEdits, setHabitPicks] = useState<Set<string> | null>(null);
  const habitPicks = habitEdits ?? new Set(week.doc.habitsPicked);
  const habitsChanged = !settings.habitsAuto && [...habitPicks].sort().join(",") !== [...week.doc.habitsPicked].sort().join(",");

  const cw = useCycleWeek(weekKey(weekStart ?? new Date()));
  const focused = useIsFocused();
  const open = manual ? focused && !loading && !!quarter : newWeekPromptOpen({ enabled, focused, loading, hasQuarter: !!quarter, goals, dismissed, habitsAuto: settings.habitsAuto });
  const promptOpen = open && !manual && !!quarter;
  useEffect(() => onOpenChange?.(promptOpen), [promptOpen, onOpenChange]);
  // Taps are ignored for a moment after it opens: on a phone the tap that opened it (e.g. the
  // week celebration's arrow) can land again on it, right where Skip / Add to week are.
  const [armedFor, setArmedFor] = useState<boolean | null>(null);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => setArmedFor(true), 600);
    return () => {
      clearTimeout(t);
      setArmedFor(null);
    };
  }, [open]);
  const armed = open && armedFor === true;

  if (!quarter) return null;
  const weekNo = cw?.kind === "week" ? cw.n : null;
  const toggle = (set: Set<string>, setter: (s: Set<string>) => void, id: string) => {
    const n = new Set(set);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    setter(n);
  };
  const reset = () => {
    setHabitPicks(null);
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
      <View style={s.backdrop} pointerEvents={armed ? "auto" : "none"}>
        <View style={s.sheet}>
          <ScrollView contentContainerStyle={{ padding: space.xl, gap: space.lg }}>
            <View>
              <Eyebrow>{manual ? "From my 12W" : "Plan your week"}{weekNo ? ` · ${weekNo} of 12` : ""}</Eyebrow>
              <Display italic style={{ fontSize: 34, lineHeight: 38, marginTop: 4 }}>Grab something from your 12W plan</Display>
              <Body muted style={{ marginTop: 6 }}>For projects, choose this week&apos;s next actions.</Body>
            </View>
            {AREAS.map((area) => {
              if (area === "habits") {
                const habits = goals.filter((g) => g.area === "habits" && g.text.trim());
                const timed = habits.filter((g) => !!g.habit_per_week && !g.habit_quiet);
                // "No reminders" habits: always offered here, whether habits are automatic or not.
                const quiet = habits.filter((g) => g.habit_quiet && !g.done);
                const quietRows = quiet.map((g) => (
                  <Pressable key={g.id} style={s.row} onPress={() => toggle(goalPicks, setGoalPicks, g.id)} accessibilityRole="checkbox" accessibilityState={{ checked: goalPicks.has(g.id) }}>
                    <CheckBox size={16} checked={goalPicks.has(g.id)} onChange={() => toggle(goalPicks, setGoalPicks, g.id)} />
                    <Body style={{ flex: 1 }}>{g.text}</Body>
                  </Pressable>
                ));
                if (!habits.length) return null;
                const more = expanded.has("habits");
                return (
                  <View key={area} style={{ gap: 6 }}>
                    <SectionLabel
                      right={
                        settings.habitsAuto ? (
                          <Pressable onPress={() => toggle(expanded, setExpanded, "habits")} accessibilityRole="button" accessibilityState={{ expanded: more }}>
                            <Text style={s.more}>{more ? "Hide ▴" : "Show ▾"}</Text>
                          </Pressable>
                        ) : undefined
                      }
                    >
                      {AREA_LABELS.habits}
                    </SectionLabel>
                    {settings.habitsAuto ? (
                      <>
                        <Body muted>Habits are automatically in your week.</Body>
                        {more ? habits.filter((g) => !g.habit_quiet).map((g) => <Body key={g.id} muted style={{ fontSize: 13 }}>· {g.text}</Body>) : null}
                        {quietRows}
                      </>
                    ) : (
                      <>
                        <Body muted>Pick this week&apos;s habits.</Body>
                        {timed.map((g) => (
                          <Pressable key={g.id} style={s.row} onPress={() => toggle(habitPicks, setHabitPicks, g.id)} accessibilityRole="checkbox" accessibilityState={{ checked: habitPicks.has(g.id) }}>
                            <CheckBox size={16} checked={habitPicks.has(g.id)} onChange={() => toggle(habitPicks, setHabitPicks, g.id)} />
                            <Body style={{ flex: 1 }}>{g.text}</Body>
                          </Pressable>
                        ))}
                        {quietRows}
                      </>
                    )}
                  </View>
                );
              }
              const list = pickableGoals(goals).filter((g) => g.area === area);
              const more = expanded.has(area);
              const shown = more ? list : list.slice(0, VISIBLE);
              return (
                <View key={area} style={{ gap: 6 }}>
                  <SectionLabel>{AREA_LABELS[area]}</SectionLabel>
                  {shown.map((g) => {
                    const open = g.steps.filter((st) => st.text.trim() && !st.done);
                    // A project's box picks all its open actions (or the project itself when it has none).
                    const picked = g.is_project && open.length ? open.every((st) => stepPicks.has(st.id)) : goalPicks.has(g.id);
                    const pickGoal = () => {
                      if (!g.is_project || !open.length) return toggle(goalPicks, setGoalPicks, g.id);
                      const n = new Set(stepPicks);
                      open.forEach((st) => (picked ? n.delete(st.id) : n.add(st.id)));
                      setStepPicks(n);
                    };
                    return (
                      <View key={g.id} style={{ gap: 6 }}>
                        <ItemRow
                          text={g.text}
                          picked={picked}
                          onPick={pickGoal}
                          onDone={() => goalOps.update(g.id, { done: true })}
                          onPostpone={() => goalOps.update(g.id, { carry_next: true })}
                          onRemove={() => goalOps.remove(g.id)}
                        />
                        {g.is_project ? (
                          <View style={{ marginLeft: space.lg, gap: 6 }}>
                            {open.map((st) => (
                              <ItemRow
                                key={st.id}
                                small
                                text={st.text}
                                picked={stepPicks.has(st.id)}
                                onPick={() => toggle(stepPicks, setStepPicks, st.id)}
                                onDone={() => stepOps.update(st.id, { done: true })}
                                onRemove={() => stepOps.remove(st.id)}
                              />
                            ))}
                            <AddLine
                              placeholder="add action…"
                              small
                              onAdd={(text) => stepOps.add({ goal_id: g.id, text, position: g.steps.length })}
                            />
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                  {list.length > VISIBLE ? (
                    <Pressable
                      onPress={() => toggle(expanded, setExpanded, area)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: more }}
                      style={({ pressed }) => [{ alignSelf: "flex-end" }, pressed && { opacity: 0.6 }]}
                    >
                      <Text style={s.more}>{more ? "Show less ↑" : `+${list.length - VISIBLE} more →`}</Text>
                    </Pressable>
                  ) : null}
                  {quarter ? (
                    <AddLine
                      placeholder="add goal…"
                      onAdd={(text) => goalOps.add({ quarter_id: quarter.id, area, text, position: goals.filter((x) => x.area === area).length })}
                    />
                  ) : null}
                </View>
              );
            })}
            <View style={s.actions}>
              <GhostButton onPress={close}>{manual ? "Cancel" : "Skip"}</GhostButton>
              <SolidButton
                disabled={!goalPicks.size && !stepPicks.size && !habitsChanged}
                onPress={() => {
                  if (habitsChanged) week.patch({ habitsPicked: [...habitPicks] });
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

/** One goal or action: box to add it to the week, then ✓ done, → next 12W (goals), ✕ delete. */
function ItemRow({ text, picked, onPick, onDone, onPostpone, onRemove, small }: {
  text: string;
  picked: boolean;
  onPick: () => void;
  onDone: () => void;
  onPostpone?: () => void;
  onRemove: () => void;
  small?: boolean;
}) {
  return (
    <View style={s.row}>
      <Pressable style={[s.row, { flex: 1 }]} onPress={onPick} accessibilityRole="checkbox" accessibilityState={{ checked: picked }}>
        <CheckBox size={small ? 14 : 16} checked={picked} onChange={onPick} />
        <Body style={[{ flex: 1 }, small && { fontSize: 13 }]}>{text}</Body>
      </Pressable>
      <Pressable hitSlop={6} onPress={onDone} accessibilityRole="button" accessibilityLabel={`Mark “${text}” done`} style={({ pressed }) => [s.icon, pressed && { opacity: 0.5 }]}>
        <Check size={14} color={colors.mutedForeground} strokeWidth={1.8} />
      </Pressable>
      {onPostpone ? (
        <Pressable hitSlop={6} onPress={onPostpone} accessibilityRole="button" accessibilityLabel={`Postpone “${text}” to the next 12W`} style={({ pressed }) => [s.icon, pressed && { opacity: 0.5 }]}>
          <ArrowRight size={14} color={colors.mutedForeground} strokeWidth={1.8} />
        </Pressable>
      ) : null}
      <RemoveButton accessibilityLabel={`Delete “${text}”`} onPress={onRemove} />
    </View>
  );
}

/** "+ add goal…" / "+ add action…": Enter saves the line. */
function AddLine({ placeholder, onAdd, small }: { placeholder: string; onAdd: (text: string) => void; small?: boolean }) {
  const [draft, setDraft] = useState("");
  return (
    <View style={s.row}>
      <Text style={s.plus}>+</Text>
      <RuleInput
        value={draft}
        onChangeText={setDraft}
        placeholder={placeholder}
        style={{ flex: 1, fontSize: small ? 13 : 14 }}
        onSubmitEditing={() => {
          const text = draft.trim();
          if (!text) return;
          onAdd(text);
          setDraft("");
        }}
      />
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: alpha("ink", "66"), alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: { width: "100%", maxWidth: 720, maxHeight: "85%", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.rule, borderRadius: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  plus: { fontFamily: fonts.sans, color: colors.mutedForeground, fontSize: 14 },
  icon: { padding: 4 },
  more: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.6, color: colors.gold },
  actions: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: space.md, marginTop: space.sm },
});
