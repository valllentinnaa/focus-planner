// The 12W vision board: hidden until you add something. Once it has pictures it sits on the page as
// a framed collage (pinned prints, slightly tilted, words on little cards) — tap a picture to see it
// large. "Edit" turns it into the grid where you add and remove things.
import { useState } from "react";
import { Image, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { X } from "lucide-react-native";
import { useVisionBoard, useVisionImageUrls } from "@/data/vision";
import { canPickFiles, pickImages } from "@/lib/pick-file";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { useIsWide } from "./screen";
import { GhostButton, OutlineButton, RuleInput } from "./ui";

export function VisionBoard({ quarterId }: { quarterId: string }) {
  const wide = useIsWide();
  const board = useVisionBoard(quarterId);
  const [opened, setOpened] = useState(false);
  const [note, setNote] = useState("");
  const [large, setLarge] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const urls = useVisionImageUrls(board.items.map((i) => i.file_path).filter((p): p is string => !!p));

  const empty = board.items.length === 0 && board.uploading === 0;
  if (board.loading) return null;
  if (empty && !opened) {
    return (
      <OutlineButton gold style={s.reveal} onPress={() => setOpened(true)}>
        + Vision board
      </OutlineButton>
    );
  }

  const addImages = async () => {
    setNote("");
    const picked = await pickImages();
    if (!picked) return;
    const failed = await board.addImages(picked.files);
    const missed = picked.skipped + failed;
    if (missed) setNote(`${missed} image${missed === 1 ? "" : "s"} couldn't be added (images only, up to 10 MB).`);
  };
  const tile = wide ? s.tileWide : s.tilePhone;
  const showable = board.items.filter((i) => (i.kind === "image" ? !!i.file_path : i.text.trim()));

  if (!editing && !empty && showable.length && board.uploading === 0) {
    const base = wide ? 190 : 118;
    return (
      <View style={s.frame}>
        <View style={s.frameInner}>
          <View style={s.head}>
            <Text style={s.label}>Vision board</Text>
            <GhostButton onPress={() => setEditing(true)}>Edit</GhostButton>
          </View>
          <View style={s.collage}>
            {showable.map((item, i) => {
              const tilt = tiltFor(item.id);
              const size = base * SIZES[i % SIZES.length]!;
              const url = item.file_path ? urls[item.file_path] : undefined;
              return item.kind === "image" ? (
                <Pressable
                  key={item.id}
                  accessibilityLabel="See larger"
                  onPress={() => url && setLarge(url)}
                  style={[s.print, { width: size, transform: [{ rotate: `${tilt}deg` }] }]}
                >
                  <View style={{ width: "100%", aspectRatio: i % 3 === 1 ? 0.8 : 1 }}>
                    {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <View style={[StyleSheet.absoluteFill, s.loadingTile]} />}
                  </View>
                  <View style={s.pin} />
                </Pressable>
              ) : (
                <View key={item.id} style={[s.card, { maxWidth: base * 1.4, transform: [{ rotate: `${-tilt}deg` }] }]}>
                  <Text style={s.cardText}>{item.text.trim()}</Text>
                </View>
              );
            })}
          </View>
        </View>
        <Modal visible={!!large} transparent animationType="fade" onRequestClose={() => setLarge(null)}>
          <Pressable style={s.lightbox} onPress={() => setLarge(null)} accessibilityLabel="Close">
            {large ? <Image source={{ uri: large }} style={s.lightboxImg} resizeMode="contain" /> : null}
          </Pressable>
        </Modal>
      </View>
    );
  }

  return (
    <View style={s.box}>
      <View style={s.head}>
        <Text style={s.label}>Vision board</Text>
        <View style={s.headActions}>
          {canPickFiles ? <GhostButton onPress={addImages}>+ Image</GhostButton> : null}
          <GhostButton
            onPress={() => {
              const id = board.addWords();
              if (id) setFocusId(id);
            }}
          >
            + Words
          </GhostButton>
          {empty ? <GhostButton onPress={() => setOpened(false)}>Close</GhostButton> : <GhostButton onPress={() => setEditing(false)}>Done</GhostButton>}
        </View>
      </View>

      {empty ? (
        <Text style={s.hint}>Pictures and words that pull you toward these 12 weeks.</Text>
      ) : (
        <View style={s.grid}>
          {board.items.map((item) => (
            <View key={item.id} style={[s.tile, tile]}>
              {item.kind === "image" ? (
                <Pressable
                  style={StyleSheet.absoluteFill}
                  accessibilityLabel="See larger"
                  onPress={() => item.file_path && urls[item.file_path] && setLarge(urls[item.file_path]!)}
                >
                  {item.file_path && urls[item.file_path] ? (
                    <Image source={{ uri: urls[item.file_path] }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  ) : (
                    <View style={s.loadingTile} />
                  )}
                </Pressable>
              ) : (
                <View style={s.words}>
                  <RuleInput
                    italicGold
                    lines={3}
                    autoFocus={focusId === item.id}
                    value={item.text}
                    maxLength={300}
                    onChangeText={(t) => board.setText(item.id, t)}
                    placeholder="A word, a line…"
                    style={s.wordsInput}
                  />
                </View>
              )}
              <Pressable accessibilityLabel="Remove" style={s.remove} onPress={() => void board.remove(item)} hitSlop={6}>
                <X size={12} color={colors.ink} strokeWidth={2} />
              </Pressable>
            </View>
          ))}
          {Array.from({ length: board.uploading }, (_, i) => (
            <View key={`up-${i}`} style={[s.tile, tile, s.loadingTile, s.center]}>
              <Text style={s.hint}>Adding…</Text>
            </View>
          ))}
        </View>
      )}
      {note ? <Text style={s.error}>{note}</Text> : null}

      <Modal visible={!!large} transparent animationType="fade" onRequestClose={() => setLarge(null)}>
        <Pressable style={s.lightbox} onPress={() => setLarge(null)} accessibilityLabel="Close">
          {large ? <Image source={{ uri: large }} style={s.lightboxImg} resizeMode="contain" /> : null}
        </Pressable>
      </Modal>
    </View>
  );
}

/** A slight, steady tilt per item (from its id), like prints pinned by hand. */
function tiltFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return ((Math.abs(h) % 9) - 4) * 0.6;
}
/** Print sizes in turn, so the collage isn't a plain grid. */
const SIZES = [1.15, 0.95, 1.05, 0.9, 1.2, 1];

const s = StyleSheet.create({
  // The framed board: a warm wooden frame with a thin gold line inside, on linen.
  frame: {
    borderWidth: 10,
    borderColor: "#a89272",
    borderRadius: 3,
    marginBottom: space.xl,
    backgroundColor: "#efe8da",
    ...(Platform.OS === "web" ? ({ boxShadow: "0 8px 24px rgba(60,45,30,0.18), inset 0 0 0 1px rgba(255,255,255,0.25)" } as object) : null),
  },
  frameInner: { margin: 6, borderWidth: 1, borderColor: alpha("gold", "80"), padding: space.lg, gap: space.md },
  collage: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: space.lg, paddingVertical: space.md },
  print: {
    backgroundColor: "#fdfbf6",
    padding: 8,
    paddingBottom: 18,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 3px 10px rgba(40,30,20,0.22)" } as object) : { elevation: 3 }),
  },
  pin: { position: "absolute", top: -5, left: "50%", marginLeft: -5, width: 10, height: 10, borderRadius: 5, backgroundColor: "#b5715f", borderWidth: 1, borderColor: "#8e5242" },
  card: {
    backgroundColor: "#fdfbf6",
    paddingVertical: 14,
    paddingHorizontal: 18,
    ...(Platform.OS === "web" ? ({ boxShadow: "0 2px 8px rgba(40,30,20,0.18)" } as object) : { elevation: 2 }),
  },
  cardText: { fontFamily: fonts.displayItalic, fontSize: 22, lineHeight: 26, color: colors.ink, textAlign: "center" },
  reveal: { alignSelf: "flex-start", marginBottom: space.lg },
  box: {
    borderWidth: 1,
    borderColor: colors.gold,
    borderRadius: 4,
    backgroundColor: alpha("card", "66"),
    padding: space.lg,
    marginBottom: space.xl,
    gap: space.md,
  },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: space.sm },
  headActions: { flexDirection: "row", alignItems: "center", gap: space.sm },
  label: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  hint: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
  error: { fontFamily: fonts.sans, fontSize: 12, color: colors.destructive },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  tile: { aspectRatio: 1, borderRadius: 4, overflow: "hidden", borderWidth: 1, borderColor: colors.rule },
  tileWide: { width: 172 },
  tilePhone: { width: "47%" },
  loadingTile: { backgroundColor: alpha("gold", "18") },
  center: { alignItems: "center", justifyContent: "center" },
  words: { flex: 1, backgroundColor: colors.paper, padding: space.md, justifyContent: "center" },
  wordsInput: { textAlign: "center", borderBottomWidth: 0, fontSize: 18, lineHeight: 24 },
  remove: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: alpha("card", "B3"),
  },
  lightbox: { flex: 1, backgroundColor: alpha("ink", "B3"), alignItems: "center", justifyContent: "center", padding: space.xl },
  lightboxImg: { width: "100%", height: "100%", maxWidth: 1200 },
});
