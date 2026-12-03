// "Focus of the week": one of the week's tasks. Tick it here or in the list and both are done;
// then it asks what else is a must this week and lets you pick the next focus (a short dropdown list).
// Compact: it sits at the top of the life-areas column, so the day boxes get the full right side.
import { createContext, useContext, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { format } from "date-fns";
import type { TaskRow } from "@/lib/database.types";
import { fromISO } from "@/lib/dates";
import { AREA_LABELS } from "@/lib/tasks";
import { canChangeFocus, focusCandidates, resolveFocus } from "@/lib/week-focus";
import type { TaskOps } from "@/data/tasks";
import type { WeekDoc } from "@/data/week";
import { colors, fonts, space } from "@/theme/tokens";
import { FocusCard, FocusInput } from "./focus-card";
import { GhostButton } from "./ui";

/** Lets task rows on the Week screen show ★ and offer "Make this the week's focus". */
export const FocusLink = createContext<{ focusTaskId: string | null; canChange: boolean; makeFocus: (t: TaskRow) => void } | null>(null);
export const useFocusLink = () => useContext(FocusLink);

const where = (t: TaskRow) =>
  t.area ? AREA_LABELS[t.area as keyof typeof AREA_LABELS] : t.task_date ? format(fromISO(t.task_date), "EEEE") : "This week";

export function WeekFocus({
  doc,
  patch,
  tasks,
  ops,
}: {
  doc: WeekDoc;
  patch: (change: Partial<WeekDoc>) => void;
  tasks: TaskRow[];
  ops: TaskOps;
}) {
  const focus = resolveFocus({ focus: doc.focus, focusTaskId: doc.focusTaskId, focusDone: doc.focusDone }, tasks);
  const [asking, setAsking] = useState(false);
  const [picking, setPicking] = useState(false);
  const [writeNew, setWriteNew] = useState(false);
  // Ask "what else?" the moment the focus gets ticked — here or in the list below.
  const [prevDone, setPrevDone] = useState(focus.done);
  if (focus.done !== prevDone) {
    setPrevDone(focus.done);
    setAsking(focus.done);
  }

  const candidates = focusCandidates(tasks, focus.task?.id ?? null);
  const link = (t: TaskRow) => {
    patch({ focusTaskId: t.id, focus: t.text, focusDone: false });
    setAsking(false);
    setPicking(false);
  };
  const setText = (text: string) => {
    if (focus.task) {
      ops.setText(focus.task.id, text);
      patch({ focus: text, focusTaskId: focus.task.id });
    } else patch({ focus: text });
  };
  const tick = (done: boolean) => {
    if (!focus.task) return patch({ focusDone: done });
    if (!doc.focusTaskId) patch({ focusTaskId: focus.task.id });
    ops.setDone(focus.task.id, done);
  };

  return (
    <FocusCard compact label="Focus of the week" right={focus.task ? where(focus.task) : undefined}>
      <FocusInput
          style={s.focusText}
          done={focus.done}
          onDone={tick}
          autoFocus={writeNew}
          value={focus.task ? focus.task.text : doc.focus}
          onChangeText={setText}
          onBlur={() => setWriteNew(false)}
          placeholder="What matters most this week…"
        />

      {asking ? (
        <View style={s.ask}>
          <Text style={s.askTitle}>Done. Anything else that’s a must?</Text>
          {picking ? <Choices tasks={candidates} onPick={link} /> : null}
          <View style={s.askActions}>
            {candidates.length ? (
              <GhostButton onPress={() => setPicking(!picking)}>{picking ? "Close ▴" : "Pick next ▾"}</GhostButton>
            ) : null}
            <GhostButton
              onPress={() => {
                patch({ focusTaskId: null, focus: "", focusDone: false });
                setAsking(false);
                setPicking(false);
                setWriteNew(true);
              }}
            >
              + Write new
            </GhostButton>
            <GhostButton
              onPress={() => {
                setAsking(false);
                setPicking(false);
              }}
            >
              That’s it
            </GhostButton>
          </View>
        </View>
      ) : canChangeFocus(focus) && candidates.length ? (
        <View style={s.ask}>
          {picking ? <Choices tasks={candidates} onPick={link} /> : null}
          <GhostButton style={{ alignSelf: "flex-start" }} onPress={() => setPicking(!picking)}>
            {picking ? "Close ▴" : focus.done ? "Pick the next focus ▾" : "Pick from your list ▾"}
          </GhostButton>
        </View>
      ) : null}
    </FocusCard>
  );
}

/** A simple dropdown-style list: one line per task, its area/day on the right. Scrolls when long. */
function Choices({ tasks, onPick }: { tasks: TaskRow[]; onPick: (t: TaskRow) => void }) {
  if (!tasks.length) return <Text style={s.empty}>Nothing open left on your list. Enjoy it.</Text>;
  return (
    <ScrollView style={s.choices} nestedScrollEnabled>
      {tasks.map((t) => (
        <Pressable key={t.id} style={({ pressed }) => [s.choice, pressed && { backgroundColor: colors.muted }]} onPress={() => onPick(t)}>
          <Text style={s.choiceText} numberOfLines={1}>{t.text.trim()}</Text>
          <Text style={s.choiceWhere} numberOfLines={1}>{where(t)}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  focusText: { fontSize: 20, lineHeight: 26 },
  ask: { marginTop: space.sm, gap: 6 },
  askTitle: { fontFamily: fonts.displayItalic, fontSize: 16, color: colors.gold },
  askActions: { flexDirection: "row", flexWrap: "wrap", gap: space.md, alignItems: "center" },
  choices: { maxHeight: 180, borderWidth: 1, borderColor: colors.rule, borderRadius: 6, backgroundColor: colors.paper },
  choice: { flexDirection: "row", alignItems: "baseline", gap: space.md, paddingVertical: 6, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: colors.rule },
  choiceWhere: { flexShrink: 0, fontFamily: fonts.sans, fontSize: 9, letterSpacing: 1.4, textTransform: "uppercase", color: colors.mutedForeground },
  choiceText: { flex: 1, fontFamily: fonts.sans, fontSize: 13, color: colors.ink },
  empty: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
});
