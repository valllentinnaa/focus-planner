// A cooking-list item planned for a day, shown in day boxes and the Daily journal. It looks and
// works like a task row (same column, editable text with the dashed line, area colour, × at the
// end); a meal always counts as personal life. Ticking it here ticks it in the Food lists too
// (same row). × takes it off the day (it stays on the cooking list). The clock sets a time.
import { type ReactNode, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Clock, CookingPot } from "lucide-react-native";
import type { FoodItemRow } from "@/lib/database.types";
import { shortTime } from "@/lib/task-time";
import { colors, fonts } from "@/theme/tokens";
import { CheckBox, RemoveButton, RuleInput } from "./ui";
import { TimeSheet } from "./task-item";

export function MealRow({
  meal,
  onDone,
  onTime,
  compact,
  hideTime,
  lead,
  tint,
  onText,
  onRemove,
}: {
  /** The personal-life colour, when area colours are on. */
  tint?: string | null;
  onText?: (text: string) => void;
  /** Take it off this day. */
  onRemove?: () => void;
  /** Drawn before the checkbox (a grip-sized space, so it lines up with draggable tasks). */
  lead?: ReactNode;
  /** Phone Week boxes: order by time, but don't print it. */
  hideTime?: boolean;
  meal: FoodItemRow;
  onDone: (done: boolean) => void;
  onTime?: (time: string | null) => void;
  compact?: boolean;
}) {
  const [picking, setPicking] = useState(false);
  const time = shortTime(meal.cook_time);
  return (
    <View style={s.row}>
      {lead}
      <CheckBox size={compact ? 16 : 18} checked={meal.done} onChange={onDone} />
      {time && !hideTime ? (
        <Pressable onPress={() => onTime && setPicking(true)} hitSlop={6} accessibilityLabel={`At ${time}. Change time`}>
          <Text style={[s.time, meal.done && s.done]}>{time}</Text>
        </Pressable>
      ) : null}
      <CookingPot size={compact ? 12 : 14} color={colors.gold} strokeWidth={1.75} accessibilityLabel="Cooking" />
      {onText ? (
        <RuleInput
          value={meal.text}
          onChangeText={onText}
          autoGrow
          blurOnSubmit
          // Needed on the web for Enter to finish (not start a new line).
          onSubmitEditing={() => undefined}
          accessibilityLabel="Edit meal"
          style={[{ flex: 1, fontSize: compact ? 13 : 14 }, meal.done && s.done, tint ? { color: tint } : null, tint && meal.done ? { opacity: 0.65 } : null]}
        />
      ) : (
        <Text style={[s.text, compact && { fontSize: 13 }, meal.done && s.done, tint ? { color: tint } : null]} numberOfLines={2}>
          {meal.text}
        </Text>
      )}
      {onTime && !time && !hideTime ? (
        <Pressable onPress={() => setPicking(true)} hitSlop={8} accessibilityLabel="Add a time" style={({ pressed }) => [s.clock, pressed && { opacity: 0.5 }]}>
          <Clock size={compact ? 12 : 14} color={colors.mutedForeground} strokeWidth={1.75} />
        </Pressable>
      ) : null}
      {onRemove ? <RemoveButton accessibilityLabel={`Take “${meal.text}” off this day`} onPress={onRemove} /> : null}
      {picking && onTime ? (
        <TimeSheet
          initial={time}
          title={meal.text}
          onClose={() => setPicking(false)}
          onSave={(t) => {
            onTime(t);
            setPicking(false);
          }}
        />
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  text: { flex: 1, fontFamily: fonts.sans, fontSize: 14, color: colors.ink },
  time: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.5, color: colors.gold, fontVariant: ["tabular-nums"] },
  clock: { paddingHorizontal: 4, opacity: 0.7 },
  done: { textDecorationLine: "line-through", color: colors.mutedForeground },
});
