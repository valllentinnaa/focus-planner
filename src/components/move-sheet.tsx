// One "Move" button per parked line (Ideas, Food dump, 12W dump) opens this sheet with every place
// the line can go — so the line itself stays short on a phone.
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { Display, GhostButton } from "./ui";

export type MoveOption = { label: string; go: () => Promise<unknown> | void };
export type MoveGroup = { title: string; options: MoveOption[] };

export function MoveSheet({ text, groups, onClose, onError }: { text: string; groups: MoveGroup[]; onClose: () => void; onError?: (msg: string) => void }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={s.sheet}>
          <Display italic style={{ fontSize: 26, lineHeight: 30 }}>Move to…</Display>
          <Text style={s.what} numberOfLines={2}>{text}</Text>
          {groups.map((g) => (
            <View key={g.title} style={{ gap: 6 }}>
              <Text style={s.group}>{g.title}</Text>
              <View style={s.chips}>
                {g.options.map((o) => (
                  <Pressable
                    key={o.label}
                    style={({ pressed }) => [s.chip, pressed && { opacity: 0.6 }]}
                    onPress={() => {
                      onClose();
                      Promise.resolve(o.go()).catch(() => onError?.("Couldn't move it — please try again."));
                    }}
                  >
                    <Text style={s.chipText}>{o.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
          <View style={{ alignItems: "flex-end" }}>
            <GhostButton onPress={onClose}>Cancel</GhostButton>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: { width: "100%", maxWidth: 420, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.rule, borderRadius: 8, padding: space.xl, gap: space.md },
  what: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
  group: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12 },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.ink },
});
