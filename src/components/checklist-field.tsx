// A tick-off list on the daily page (Practices, Vitamins): ruled lines you type into, each with a
// box to tick. Stored as plain text (see lib/checklist-text). Practices also lists the 12W habits
// due that day at the top — ticking one records it for the habit's progress.
import { useEffect, useRef, useState } from "react";
import { Repeat } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { TaskRow } from "@/lib/database.types";
import { DragHandle } from "./drag";
import { parseChecklist, serializeChecklist, type CheckLine } from "@/lib/checklist-text";
import { colors, fonts } from "@/theme/tokens";
import { CheckBox, RemoveButton, RuleInput, SectionLabel } from "./ui";

/** A written line being dragged (to "Your day" or the other list): a stand-in task. */
const LINE_PREFIX = "line:";
export const lineDrag = (field: string, text: string) => ({ id: `${LINE_PREFIX}${field}:${text}`, text }) as unknown as TaskRow;
/** The list and text of a dragged line, or null for a real task. */
export function draggedLine(t: TaskRow): { field: string; text: string } | null {
  if (!t.id.startsWith(LINE_PREFIX)) return null;
  const rest = t.id.slice(LINE_PREFIX.length);
  const i = rest.indexOf(":");
  return { field: rest.slice(0, i), text: rest.slice(i + 1) };
}
/** The list's text without the first line that reads `text`. */
export function withoutLine(value: string, text: string) {
  const lines = parseChecklist(value);
  const i = lines.findIndex((l) => l.text.trim() === text.trim());
  return i < 0 ? value : serializeChecklist(lines.filter((_, j) => j !== i));
}
/** The list's text with `text` added at the end. */
export const withLine = (value: string, text: string) => serializeChecklist([...parseChecklist(value), { text: text.trim(), done: false }]);

export type HabitLine = {
  id: string;
  text: string;
  done: boolean;
  meta?: string;
  schedule?: string;
  onConfigure?: () => void;
  /** Rename it (a 12W habit or a repeating vitamin) — saved when you leave the line. */
  onRename?: (text: string) => void;
  /** ✕ on the row (e.g. stop a repeating vitamin). */
  onRemove?: () => void;
};

/** A repeating line's name, editable in place; saved on Enter or when you leave it. */
function RenameText({ value, done, onRename }: { value: string; done: boolean; onRename: (text: string) => void }) {
  const [draft, setDraft] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    setDraft(value);
  }
  const save = () => {
    const t = draft.trim();
    if (t && t !== value.trim()) onRename(t);
    else setDraft(value);
  };
  return <RuleInput value={draft} onChangeText={setDraft} onBlur={save} onSubmitEditing={save} style={[s.input, done && s.done]} />;
}

/** How many lines show before "+N more". */
const VISIBLE = 6;

export function ChecklistField({
  label,
  value,
  onChange,
  rows = 6,
  habits = [],
  onToggleHabit,
  onRepeat,
  repeatLabel = "Repeat this",
  dragKey,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  /** Lines shown in total (habits included), so the list keeps its ruled look. */
  rows?: number;
  habits?: HabitLine[];
  onToggleHabit?: (id: string) => void;
  /** ↻ on a written line: make it repeating (it leaves today's list and comes back on its days). */
  onRepeat?: (text: string) => void;
  /** Lets written lines be dragged to "Your day" or the other list (its key, e.g. "practices"). */
  dragKey?: string;
  repeatLabel?: string;
}) {
  // Local lines keep empty ones while you type (so focus doesn't jump); saved without them.
  const [lines, setLines] = useState<CheckLine[]>(() => parseChecklist(value));
  const lastSent = useRef(value);
  useEffect(() => {
    if (value !== lastSent.current) {
      lastSent.current = value;
      setLines(parseChecklist(value));
    }
  }, [value]);

  const commit = (next: CheckLine[]) => {
    setLines(next);
    const text = serializeChecklist(next);
    lastSent.current = text;
    onChange(text);
  };
  const setAt = (i: number, change: Partial<CheckLine>) => {
    const next = [...lines];
    while (next.length <= i) next.push({ text: "", done: false });
    next[i] = { ...next[i]!, ...change };
    commit(next);
  };

  // Long lists fold: the first few show (repeating ones first), the rest behind "+N more".
  const [expanded, setExpanded] = useState(false);
  const filledCount = lines.filter((l) => l.text.trim()).length;
  const hidden = expanded ? 0 : Math.max(0, habits.length + filledCount - VISIBLE);
  const habitsShown = expanded ? habits : habits.slice(0, VISIBLE);
  const lineRoom = expanded ? lines.length : Math.max(0, VISIBLE - habitsShown.length);
  // Written lines shown (by index), then always one empty line to add to.
  const lineIdx = lines.map((_, i) => i).filter((i) => i < lineRoom || !lines[i]!.text.trim());
  const blanks = Math.max(1, expanded || !hidden ? rows - habits.length - lines.length : 1);
  const rowsToShow = [...lineIdx, ...Array.from({ length: blanks }, (_, k) => lines.length + k)];
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <SectionLabel>{label}</SectionLabel>
      <View style={{ gap: 2 }}>
        {habitsShown.map((h) => (
          <View key={h.id} style={s.row}>
            {dragKey ? <View style={s.gripSpace} /> : null}
            <CheckBox checked={h.done} onChange={() => onToggleHabit?.(h.id)} />
            {h.onRename ? (
              <RenameText value={h.text} done={h.done} onRename={h.onRename} />
            ) : (
              <Text style={[s.habit, h.done && s.done]} numberOfLines={2}>
                {h.text}
              </Text>
            )}
            {h.meta ? <Text style={s.meta}>{h.meta}</Text> : null}
            {h.onConfigure ? (
              <Pressable onPress={h.onConfigure} hitSlop={6} accessibilityLabel={`How often: ${h.schedule ?? ""}. Change`} style={({ pressed }) => pressed && { opacity: 0.6 }}>
                <Text style={s.schedule}>{h.schedule}</Text>
              </Pressable>
            ) : null}
            {h.onRemove ? <RemoveButton accessibilityLabel={`Remove ${h.text}`} onPress={h.onRemove} /> : null}
          </View>
        ))}
        {rowsToShow.map((i) => {
          const line = lines[i];
          const filled = !!line?.text.trim();
          return (
            <View key={i} style={s.row}>
              {dragKey ? (
                filled ? <DragHandle task={lineDrag(dragKey, line!.text.trim())} label={line!.text.trim()} /> : <View style={s.gripSpace} />
              ) : null}
              <View style={!filled && s.faint}>
                <CheckBox checked={!!line?.done} onChange={filled ? (done) => setAt(i, { done }) : undefined} />
              </View>
              <RuleInput
                value={line?.text ?? ""}
                onChangeText={(text) => setAt(i, { text })}
                style={[s.input, line?.done && s.done]}
              />
              {onRepeat && filled ? (
                <Pressable
                  hitSlop={6}
                  accessibilityLabel={`${repeatLabel}: ${line!.text.trim()}`}
                  style={({ pressed }) => [s.repeat, pressed && { opacity: 0.5 }]}
                  onPress={() => {
                    onRepeat(line!.text.trim());
                    commit(lines.filter((_, j) => j !== i));
                  }}
                >
                  <Repeat size={13} color={colors.gold} strokeWidth={1.75} />
                </Pressable>
              ) : null}
              {filled ? <RemoveButton accessibilityLabel={`Delete ${line!.text.trim()}`} onPress={() => commit(lines.filter((_, j) => j !== i))} /> : null}
            </View>
          );
        })}
        {hidden || expanded ? (
          habits.length + filledCount > VISIBLE ? (
            <Pressable onPress={() => setExpanded((v) => !v)} hitSlop={6} style={({ pressed }) => [s.moreBtn, pressed && { opacity: 0.6 }]}>
              <Text style={s.moreText}>{expanded ? "Show less ↑" : `+${hidden} more →`}</Text>
            </Pressable>
          ) : null
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  moreBtn: { alignSelf: "flex-end", paddingVertical: 4 },
  moreText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase", color: colors.mutedForeground },
  gripSpace: { width: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36 },
  faint: { opacity: 0.35 },
  input: { flex: 1, fontSize: 15 },
  habit: {
    flex: 1, fontFamily: fonts.sans, fontSize: 15, color: colors.ink, paddingVertical: 7,
    borderBottomWidth: 1, borderBottomColor: colors.rule, borderStyle: "dashed",
  },
  done: { color: colors.mutedForeground, textDecorationLine: "line-through" },
  schedule: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 0.5, color: colors.gold },
  repeat: { paddingHorizontal: 4, opacity: 0.75 },
  meta: { fontFamily: fonts.sans, fontSize: 11, color: colors.gold, fontVariant: ["tabular-nums"] },
});
