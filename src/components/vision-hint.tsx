// On the 12W page, for someone who hasn't started a vision board: a small highlighted line saying
// there's one further down (people often miss it). "Show me" scrolls to it; "Got it" or ✕ hides
// it for good (profiles.dismissed_prompts).
import { Sparkles, X } from "lucide-react-native";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { useMyBirthday } from "@/data/my-birthday";
import { useVisionBoards } from "@/data/vision";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";

export const VISION_BOARD_ID = "vision-board";

export function VisionHint({ quarterId }: { quarterId: string }) {
  const boards = useVisionBoards();
  const me = useMyBirthday();
  if (boards.loading || boards.forQuarter(quarterId).length || !me.birthday || me.birthday.dismissed.includes("vision-board")) return null;
  const hide = () => me.dismiss("vision-board");
  return (
    <View style={s.row} accessibilityRole="summary">
      <Sparkles size={14} color={colors.gold} strokeWidth={1.8} />
      <Text style={s.text}>By the way, below your goals you can make a vision board: pictures and words for these 12 weeks.</Text>
      {Platform.OS === "web" ? (
        <Pressable
          onPress={() => {
            document.getElementById(VISION_BOARD_ID)?.scrollIntoView({ behavior: "smooth", block: "start" });
            hide();
          }}
          accessibilityRole="button"
          style={({ pressed }) => [s.add, pressed && { opacity: 0.7 }]}
        >
          <Text style={s.addText}>Show me</Text>
        </Pressable>
      ) : (
        <Pressable onPress={hide} accessibilityRole="button" style={({ pressed }) => [s.add, pressed && { opacity: 0.7 }]}>
          <Text style={s.addText}>Got it</Text>
        </Pressable>
      )}
      <Pressable onPress={hide} accessibilityLabel="Got it" hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <X size={14} color={colors.mutedForeground} strokeWidth={1.8} />
      </Pressable>
    </View>
  );
}

// Same look as the check-in suggestion on the Week page.
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: space.sm,
    marginBottom: space.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: alpha("gold", "80"),
    backgroundColor: alpha("card", "80"),
  },
  text: { flex: 1, fontFamily: fonts.sans, fontSize: 13, lineHeight: 18, color: colors.ink },
  add: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: colors.gold },
  addText: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 1.6, textTransform: "uppercase", color: colors.paper },
});
