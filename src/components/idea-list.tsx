// One Ideas bucket (a life area, or food): the first few lines, "+N more" for the rest, a line to
// write a new one. Life-area ideas can go to this week or to the 12W dump.
import { CalendarPlus, Archive } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { IdeaArea, IdeaRow } from "@/lib/database.types";
import { colors, fonts, space } from "@/theme/tokens";
import { GhostButton, RemoveButton, RuleInput } from "./ui";

const VISIBLE = 6;

export function IdeaList({
  area,
  ideas,
  onAdd,
  onEdit,
  onRemove,
  onToWeek,
  onToDump,
}: {
  area: IdeaArea;
  ideas: IdeaRow[];
  onAdd: (text: string) => void;
  onEdit: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  onToWeek?: (idea: IdeaRow) => void;
  onToDump?: (idea: IdeaRow) => void;
}) {
  const [all, setAll] = useState(false);
  const [draft, setDraft] = useState("");
  const mine = ideas.filter((i) => i.area === area);
  const shown = all ? mine : mine.slice(0, VISIBLE);
  const commit = () => {
    const t = draft.trim();
    if (t) onAdd(t);
    setDraft("");
  };
  return (
    <View style={{ gap: 2 }}>
      {shown.map((idea) => (
        <View key={idea.id} style={s.row}>
          <Text style={s.dot}>·</Text>
          <RuleInput value={idea.text} onChangeText={(text) => onEdit(idea.id, text)} style={{ flex: 1 }} />
          {onToWeek ? (
            <GhostButton accessibilityLabel="Add to this week" onPress={() => onToWeek(idea)}>
              <CalendarPlus size={15} color={colors.gold} strokeWidth={1.7} />
            </GhostButton>
          ) : null}
          {onToDump ? (
            <GhostButton accessibilityLabel="Move to the 12W dump" onPress={() => onToDump(idea)}>
              <Archive size={15} color={colors.mutedForeground} strokeWidth={1.7} />
            </GhostButton>
          ) : null}
          <RemoveButton accessibilityLabel="Delete idea" onPress={() => onRemove(idea.id)} />
        </View>
      ))}
      {mine.length > VISIBLE ? (
        <Pressable onPress={() => setAll(!all)} accessibilityRole="button" accessibilityState={{ expanded: all }} style={({ pressed }) => [s.more, pressed && { opacity: 0.6 }]}>
          <Text style={s.moreText}>{all ? "Show less ↑" : `+${mine.length - VISIBLE} more →`}</Text>
        </Pressable>
      ) : null}
      <View style={s.row}>
        <Text style={s.dot}>+</Text>
        <RuleInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={commit}
          onBlur={commit}
          submitBehavior="submit"
          placeholder="new idea…"
          accessibilityLabel="Add an idea"
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 14, textAlign: "center", fontFamily: fonts.sans, fontSize: 15, color: colors.mutedForeground },
  more: { alignSelf: "flex-end", paddingVertical: space.xs },
  moreText: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.6, color: colors.gold },
});
