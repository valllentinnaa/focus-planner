// The images and voice notes of a line filed from the Clipboard (Ideas, Food dump, 12W dump):
// small thumbnails (tap for the full picture) and play buttons, under the line's text.
import { useState } from "react";
import { Image, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useClipboardImageUrls, useClipboardVoiceUrls, useClipMedia } from "@/data/clipboard";
import { formatSeconds } from "@/lib/voice";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { VoicePlayer } from "./checkin/voice-note";

export function ClipMedia({ clipId }: { clipId: string | null | undefined }) {
  const { mediaOf } = useClipMedia();
  const { images, voices } = mediaOf(clipId);
  const imageUrls = useClipboardImageUrls(images);
  const voiceUrls = useClipboardVoiceUrls(voices.map((v) => v.path));
  const [viewing, setViewing] = useState<string | null>(null);
  if (!images.length && !voices.length) return null;
  return (
    <View style={s.row}>
      {images.map((p) => (
        <Pressable key={p} onPress={() => imageUrls[p] && setViewing(imageUrls[p]!)} accessibilityRole="imagebutton" accessibilityLabel="Open image" hitSlop={4}>
          {imageUrls[p] ? <Image source={{ uri: imageUrls[p] }} style={s.thumb} /> : <View style={s.thumb} />}
        </Pressable>
      ))}
      {voices.map((v) => (
        <View key={v.path} style={s.voice}>
          <VoicePlayer iconOnly url={voiceUrls[v.path]} label="Voice note" />
          <Text style={s.secs}>{formatSeconds(v.seconds)}</Text>
        </View>
      ))}
      {viewing ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setViewing(null)}>
          <Pressable style={s.backdrop} onPress={() => setViewing(null)} accessibilityLabel="Close image">
            <Image source={{ uri: viewing }} style={s.big} resizeMode="contain" />
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, paddingTop: 4, paddingBottom: 6 },
  thumb: { width: 56, height: 56, borderRadius: 6, backgroundColor: colors.muted },
  voice: { flexDirection: "row", alignItems: "center", gap: 4 },
  secs: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground, fontVariant: ["tabular-nums"] },
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.lg },
  big: { width: "100%", height: "85%", maxWidth: 900 },
});
