// "Focus of the day". Tick it and it asks what else is a must today: pick one of today's open
// tasks (it becomes the focus), write a new one, or stop there. A picked task is linked, not
// moved: it stays in "Your day" at its time with a ★, and ticking or renaming either updates
// both. A finished focus stays on the day and shows crossed out above the new focus.
import { createContext, useContext, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { TaskRow } from "@/lib/database.types";
import type { DailyDoc } from "@/data/daily";
import type { TaskOps } from "@/data/tasks";
import { colors, fonts, space } from "@/theme/tokens";
import { FocusCard, FocusInput } from "./focus-card";
import { CheckBox, GhostButton } from "./ui";

/** Lets a task's Move menu on Today offer "Make this today's focus". */
export const DayFocusLink = createContext<{ makeFocus: (t: TaskRow) => void; focusTaskId: string | null } | null>(null);
export const useDayFocusLink = () => useContext(DayFocusLink);

type FocusArgs = { doc: DailyDoc; patch: (change: Partial<DailyDoc>) => void; tasks: TaskRow[]; ops: TaskOps; iso: string; weekStart: string };

/** The day focus's state and actions — shared by the focus box and a task's Move menu. */
export function dayFocusActions({ doc, patch, tasks, ops, iso, weekStart }: FocusArgs) {
  const linked = doc.focusTaskId ? (tasks.find((t) => t.id === doc.focusTaskId) ?? null) : null;
  const text = linked ? linked.text : doc.focus;
  const done = linked ? linked.done : doc.focusDone;
  /** The current focus, when finished, stays on the day (crossed out in the box too). */
  const keepFinished = () => {
    if (linked) {
      if (linked.done) ops.markWasFocus(linked.id);
    } else if (doc.focus.trim()) {
      // A written focus: kept on the day as a task — done (shown as a finished focus) or still open.
      ops.add({ kind: "day", date: iso }, weekStart, doc.focus.trim(), tasks.length, doc.focusDone ? { done: true, wasFocus: true } : { focus: false });
    }
  };
  return {
    linked,
    text,
    done,
    setDone: (d: boolean) => {
      if (linked) ops.setDone(linked.id, d);
      patch({ focusDone: d });
    },
    setText: (v: string) => {
      if (linked) return ops.setText(linked.id, v);
      patch(v.trim() ? { focus: v } : { focus: v, focusDone: false });
    },
    /** Make a task the focus (linked — it stays where it is in the day). */
    pick: (t: TaskRow) => {
      keepFinished();
      patch({ focus: t.text.trim(), focusDone: t.done, focusTaskId: t.id });
    },
    startNew: () => {
      keepFinished();
      patch({ focus: "", focusDone: false, focusTaskId: null });
    },
  };
}

export function DayFocus({
  doc,
  patch,
  tasks,
  ops,
  iso,
  weekStart,
  dateLabel,
}: {
  doc: DailyDoc;
  patch: (change: Partial<DailyDoc>) => void;
  tasks: TaskRow[];
  ops: TaskOps;
  iso: string;
  weekStart: string;
  dateLabel: string;
}) {
  const f = dayFocusActions({ doc, patch, tasks, ops, iso, weekStart });
  const [asking, setAsking] = useState(false);
  const [writeNew, setWriteNew] = useState(false);
  // Ask "what else?" the moment the focus gets ticked (here or on its task in the list).
  const [prevDone, setPrevDone] = useState(f.done);
  if (f.done !== prevDone) {
    setPrevDone(f.done);
    setAsking(f.done && !!f.text.trim());
  }

  const candidates = tasks.filter((t) => !t.done && !t.was_focus && t.id !== doc.focusTaskId && t.text.trim()).slice(0, 6);
  const earlier = tasks.filter((t) => t.was_focus && t.id !== doc.focusTaskId);
  const pick = (t: TaskRow) => {
    f.pick(t);
    setAsking(false);
  };
  const startNew = () => {
    f.startNew();
    setAsking(false);
    setWriteNew(true);
  };

  return (
    <FocusCard label="Focus of the day" right={dateLabel}>
      {earlier.map((t) => (
        <View key={t.id} style={s.earlier}>
          <CheckBox size={16} checked={t.done} onChange={(done) => ops.setDone(t.id, done)} />
          <Text style={[s.earlierText, t.done && s.struck]} numberOfLines={2}>
            {t.text.trim()}
          </Text>
        </View>
      ))}
      <FocusInput
        value={f.text}
        done={f.done}
        onDone={f.setDone}
        onNew={asking ? undefined : startNew}
        autoFocus={writeNew}
        onBlur={() => setWriteNew(false)}
        onChangeText={f.setText}
        placeholder="The one thing for today…"
      />
      {asking ? (
        <View style={s.ask}>
          <Text style={s.askTitle}>Done. Anything else that’s a must today?</Text>
          {candidates.length ? (
            <View style={s.choices}>
              {candidates.map((t) => (
                <Pressable key={t.id} style={({ pressed }) => [s.choice, pressed && { opacity: 0.7 }]} onPress={() => pick(t)}>
                  <Text style={s.choiceText} numberOfLines={2}>
                    {t.text.trim()}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={s.empty}>Nothing open left today. Enjoy it.</Text>
          )}
          <View style={s.askActions}>
            <GhostButton onPress={startNew}>+ Write a new one</GhostButton>
            <GhostButton onPress={() => setAsking(false)}>That’s it</GhostButton>
          </View>
        </View>
      ) : null}
    </FocusCard>
  );
}

const s = StyleSheet.create({
  earlier: { flexDirection: "row", alignItems: "center", gap: space.md, paddingLeft: 2 },
  earlierText: { flexShrink: 1, fontFamily: fonts.displayItalic, fontSize: 18, lineHeight: 24, color: colors.ink },
  struck: { textDecorationLine: "line-through", color: colors.mutedForeground },
  ask: { marginTop: space.md, gap: space.sm, borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: space.md },
  askTitle: { fontFamily: fonts.displayItalic, fontSize: 19, color: colors.gold },
  askActions: { flexDirection: "row", flexWrap: "wrap", gap: space.md, alignItems: "center" },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  choice: { borderWidth: 1, borderColor: colors.rule, borderRadius: 6, paddingVertical: 8, paddingHorizontal: 12, maxWidth: 280, backgroundColor: colors.paper },
  choiceText: { fontFamily: fonts.sans, fontSize: 14, color: colors.ink },
  empty: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
});
