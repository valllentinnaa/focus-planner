// On the Week, when the Clipboard is long: "Book a time to go through it?" Yes → pick this week or
// next week, and "Go through my Clipboard" lands in that week's Personal life. Twice a month at most.
import { addDays } from "date-fns";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useClipboard } from "@/data/clipboard";
import { newId } from "@/data/items";
import { useSettings } from "@/data/profile";
import { useQueryClient } from "@tanstack/react-query";
import { clipboardReviewDue } from "@/lib/clipboard-review";
import { mondayOf, toISO } from "@/lib/dates";
import { rawDb } from "@/lib/supabase";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";

export function ClipboardNudge() {
  const { settings, update, loading } = useSettings();
  const { items } = useClipboard();
  const qc = useQueryClient();
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState("");
  const open = items.filter((i) => !i.done_at).length;
  if (loading || !settings.showClipboard || !clipboardReviewDue(open, settings.clipboardReviewAsked, new Date())) return null;

  const answered = () => update({ clipboardReviewAsked: toISO(new Date()) });
  const book = async (monday: Date) => {
    setError("");
    const { error: e } = await rawDb.from("tasks").insert({
      id: newId(),
      text: "Go through my Clipboard",
      done: false,
      position: 999,
      area: "personal",
      task_date: null,
      week_start: toISO(monday),
    });
    if (e) return setError("Couldn't add it — please try again.");
    await qc.invalidateQueries({ queryKey: ["tasks"] });
    answered();
  };
  const thisMonday = mondayOf(new Date());

  return (
    <View style={s.box} accessibilityRole="summary">
      <View style={{ flex: 1, minWidth: 180 }}>
        <Text style={s.title}>{choosing ? "Which week?" : "Book a time for your Clipboard?"}</Text>
        <Text style={s.body}>{error || `${open} lines are waiting there. It goes into Personal life.`}</Text>
      </View>
      <View style={s.actions}>
        {choosing ? (
          <>
            <Pressable onPress={() => void book(thisMonday)} style={({ pressed }) => [s.go, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Text style={s.goText}>This week</Text>
            </Pressable>
            <Pressable onPress={() => void book(addDays(thisMonday, 7))} style={({ pressed }) => [s.go, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Text style={s.goText}>Next week</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Pressable onPress={answered} hitSlop={6} accessibilityRole="button">
              <Text style={s.later}>Not now</Text>
            </Pressable>
            <Pressable onPress={() => setChoosing(true)} style={({ pressed }) => [s.go, pressed && { opacity: 0.8 }]} accessibilityRole="button">
              <Text style={s.goText}>Yes</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: space.md,
    borderWidth: 1,
    borderColor: alpha("gold", "66"),
    backgroundColor: alpha("gold", "18"),
    borderRadius: 12,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    marginBottom: space.lg,
  },
  title: { fontFamily: fonts.displayItalic, fontSize: 22, lineHeight: 26, color: colors.ink },
  body: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground, marginTop: 2 },
  actions: { flexDirection: "row", alignItems: "center", gap: space.lg },
  later: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  go: { backgroundColor: colors.gold, borderRadius: radius.pill, paddingVertical: 9, paddingHorizontal: 18 },
  goText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2.5, textTransform: "uppercase", color: colors.paper },
});
