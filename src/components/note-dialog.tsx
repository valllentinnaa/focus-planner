// A note: a title (the line) and long text. A large dialog that doesn't close on a click outside.
// It saves on its own a moment after you stop typing (not on every key), and on "Save".
// "Discard" takes back what you changed since opening (a brand-new note is removed). A note left
// empty is removed on Save.
import { X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";
import { GhostButton, GoldButton } from "./ui";

export const NOTE_MAX = 20000;
const SAVE_AFTER_MS = 1200;

export type NoteValue = { title: string; body: string };

export function NoteDialog({
  initial,
  isNew = false,
  titlePlaceholder = "Title",
  onSave,
  onDiscard,
  onEmpty,
  onClose,
}: {
  initial: NoteValue;
  /** A note that didn't exist before opening: Discard (or leaving it empty) removes it. */
  isNew?: boolean;
  titlePlaceholder?: string;
  /** Write the note (called a moment after typing stops, and on Save). */
  onSave: (v: NoteValue) => Promise<unknown> | void;
  /** Discard on a new note: remove whatever was saved. Defaults to saving `initial` back. */
  onDiscard?: () => Promise<unknown> | void;
  /** Saved with no title and no text. */
  onEmpty?: () => Promise<unknown> | void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(initial);
  const saved = useRef<NoteValue>(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const { height, width } = useWindowDimensions();

  const same = (a: NoteValue, b: NoteValue) => a.title === b.title && a.body === b.body;
  const write = async (v: NoteValue) => {
    if (same(v, saved.current)) return;
    setStatus("saving");
    try {
      await onSave(v);
      saved.current = v;
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  };
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => () => flush(), []);

  const change = (v: NoteValue) => {
    setValue(v);
    flush();
    timer.current = setTimeout(() => void write(v), SAVE_AFTER_MS);
  };
  const empty = !value.title.trim() && !value.body.trim();
  const save = async () => {
    flush();
    if (empty && onEmpty) await onEmpty();
    else await write(value);
    onClose();
  };
  const discard = async () => {
    flush();
    if (isNew && onDiscard) await onDiscard();
    else if (!same(initial, saved.current)) await onSave(initial);
    onClose();
  };

  return (
    // Back button / Escape: keep what's written (the safe choice).
    <Modal visible transparent animationType="fade" onRequestClose={() => void save()}>
      <View style={s.backdrop}>
        <View style={[s.card, { maxHeight: height * 0.9, width: Math.min(width - space.lg * 2, 760) }]} accessibilityViewIsModal>
          <View style={s.head}>
            <TextInput
              value={value.title}
              onChangeText={(title) => change({ ...value, title: title.slice(0, 500) })}
              placeholder={titlePlaceholder}
              placeholderTextColor={colors.mutedForeground}
              style={s.title}
              accessibilityLabel="Title"
            />
            <Pressable onPress={() => void discard()} accessibilityLabel="Discard changes and close" hitSlop={10} style={({ pressed }) => pressed && { opacity: 0.6 }}>
              <X size={20} color={colors.mutedForeground} strokeWidth={1.75} />
            </Pressable>
          </View>
          <TextInput
            value={value.body}
            onChangeText={(body) => change({ ...value, body: body.slice(0, NOTE_MAX) })}
            placeholder="Write it all down…"
            placeholderTextColor={colors.mutedForeground}
            multiline
            autoFocus={!initial.body}
            textAlignVertical="top"
            style={[s.body, { minHeight: Math.min(360, height * 0.45) }]}
            accessibilityLabel="Note"
          />
          <View style={s.foot}>
            <Text style={[s.status, status === "error" && { color: colors.burgundy }]}>
              {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : status === "error" ? "Couldn't save. Try Save again." : ""}
            </Text>
            <View style={s.actions}>
              <GhostButton onPress={() => void discard()}>Discard</GhostButton>
              <GoldButton onPress={() => void save()} style={{ paddingHorizontal: space.xl }}>Save</GoldButton>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.lg },
  card: { backgroundColor: colors.paper, borderRadius: 10, padding: space.xl, gap: space.md },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  title: { flex: 1, fontFamily: fonts.displayItalic, fontSize: 28, color: colors.ink, paddingVertical: 4, outlineStyle: "none" } as object,
  body: {
    flexGrow: 1,
    fontFamily: fonts.sans,
    fontSize: 15,
    lineHeight: 23,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: radius.md,
    padding: space.md,
    backgroundColor: alpha("card", "80"),
  },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: space.md },
  status: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground },
  actions: { flexDirection: "row", alignItems: "center", gap: space.md },
});
