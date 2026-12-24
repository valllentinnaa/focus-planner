// Deleting a task that was added to Google Calendar: say so before the event goes too.
import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { writeError } from "@/data/calendar";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { GhostButton } from "./ui";

export function DeleteLinkedEvent({
  title,
  onBoth,
  onTaskOnly,
  onClose,
}: {
  title: string;
  onBoth: () => Promise<unknown>;
  onTaskOnly: () => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose} accessibilityLabel="Close">
        <Pressable style={s.card}>
          <Text style={s.title}>Delete from Google Calendar too?</Text>
          <Text style={s.body}>
            “{title.trim() || "This task"}” is also in your Google Calendar. Deleting it there removes it from your calendar, and anyone invited is told it&apos;s cancelled.
          </Text>
          {error ? <Text style={s.error}>{error}</Text> : null}
          <Pressable
            disabled={busy}
            accessibilityRole="button"
            onPress={async () => {
              setBusy(true);
              setError(null);
              try {
                await onBoth();
                onClose();
              } catch (e) {
                setError(await writeError(e));
                setBusy(false);
              }
            }}
            style={({ pressed }) => [s.danger, (pressed || busy) && { opacity: 0.6 }]}
          >
            <Text style={s.dangerText}>{busy ? "Deleting…" : "Delete in both"}</Text>
          </Pressable>
          <View style={s.row}>
            <GhostButton
              onPress={() => {
                onTaskOnly();
                onClose();
              }}
            >
              Only the task
            </GhostButton>
            <GhostButton onPress={onClose}>Keep it</GhostButton>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.lg },
  card: { backgroundColor: colors.paper, borderRadius: 10, padding: space.xl, gap: space.md, maxWidth: 440, width: "100%" },
  title: { fontFamily: fonts.displayItalic, fontSize: 26, color: colors.ink },
  body: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: colors.mutedForeground },
  error: { fontFamily: fonts.sans, fontSize: 13, color: colors.wineText },
  danger: { backgroundColor: colors.wineFill, borderRadius: 6, paddingVertical: 12, alignItems: "center" },
  dangerText: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 1.6, textTransform: "uppercase", color: colors.onWine },
  row: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap" },
});
