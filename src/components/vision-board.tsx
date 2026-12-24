// A vision board. Made in the app: hidden until you add something. Once it has something on it, it sits on
// the page as a board in the app's own style (the highlighted-card look, a bolder gold border):
// pictures in a loose collage, your words straight on the board. Tap a picture to see it large.
// "Edit" opens the grid where you add and remove things and pick the board's background and each
// line's colour (True Summer palette + almost black). The colours only show while editing.
import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { Image, Modal, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react-native";
import { usePastWords, useVisionBoard, useVisionBoards, useVisionImageUrls } from "@/data/vision";
import { canPickFiles, pickImages } from "@/lib/pick-file";
import { isDark, isVisionColor, VISION_COLORS } from "@/lib/vision-colors";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";
import { useIsWide } from "./screen";
import { GhostButton, RuleInput } from "./ui";

/** Picture widths in turn, so the board reads as a collage rather than a grid. */
const SIZES = [1.15, 0.95, 1.05, 0.9, 1.2, 1];
const LIGHT_TEXT = "#F2EFEC";

/** One board: made in the app (collage) or one uploaded image. `actions` sit in its header. `sub`: a line under the title (which 12Ws it's on). */
export function VisionBoard({ boardId, actions, sub }: { boardId: string; actions?: ReactNode; sub?: string }) {
  const wide = useIsWide();
  const boards = useVisionBoards();
  const row = boards.byId(boardId);
  const board = useVisionBoard(boardId);
  const [editing, setEditing] = useState(false);
  const [note, setNote] = useState("");
  const [large, setLarge] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [colorFor, setColorFor] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const pastWords = usePastWords(boardId, board.items.filter((i) => i.kind === "text").map((i) => i.text));
  const urls = useVisionImageUrls([...board.items.map((i) => i.file_path), row?.image_path].filter((p): p is string => !!p));

  const empty = board.items.length === 0 && board.uploading === 0;
  if (board.loading || !row) return null;
  const title = row.title.trim() || "Vision board";
  const titleBlock = (style?: StyleProp<TextStyle>) => (
    <View style={{ flexShrink: 1 }}>
      <Text style={[s.label, style]}>{title}</Text>
      {sub ? <Text style={[s.sub, style]}>{sub}</Text> : null}
    </View>
  );
  const nameInput = (
    <RuleInput value={row.title} maxLength={120} onChangeText={(t) => boards.rename(row.id, t)} placeholder="Name it (e.g. 2027, Spring)" style={s.nameInput} />
  );

  // An uploaded board: the picture itself, large.
  if (row.kind === "image") {
    const url = row.image_path ? urls[row.image_path] : undefined;
    return (
      <View style={s.board}>
        <View style={s.head}>
          {editing ? nameInput : titleBlock()}
          <View style={s.headActions}>
            <GhostButton onPress={() => setEditing(!editing)}>{editing ? "Done" : "Rename"}</GhostButton>
            {actions}
          </View>
        </View>
        <Pressable accessibilityLabel="See larger" onPress={() => url && setLarge(url)} style={[s.uploaded, { height: wide ? 560 : 320 }]}>
          {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="contain" /> : <View style={[StyleSheet.absoluteFill, s.loadingTile]} />}
        </Pressable>
        <Modal visible={!!large} transparent animationType="fade" onRequestClose={() => setLarge(null)}>
          <Pressable style={s.lightbox} onPress={() => setLarge(null)} accessibilityLabel="Close">
            {large ? <Image source={{ uri: large }} style={s.lightboxImg} resizeMode="contain" /> : null}
          </Pressable>
        </Modal>
      </View>
    );
  }

  const bg = isVisionColor(row.bg) ? row.bg : null;
  const dark = !!bg && isDark(bg);
  const wordColor = (c: string | null | undefined) => (isVisionColor(c) ? c : dark ? LIGHT_TEXT : colors.ink);
  const boardStyle = [s.board, bg ? { backgroundColor: bg } : null];
  // Labels and buttons on a chosen colour: light on dark ones, ink on light ones (the default
  // muted grey disappears on mid tones like mauve).
  const onBg = bg ? { color: dark ? LIGHT_TEXT : colors.ink, opacity: 0.8 } : null;

  const addImages = async () => {
    setNote("");
    const picked = await pickImages();
    if (!picked) return;
    const failed = await board.addImages(picked.files);
    const missed = picked.skipped + failed;
    if (missed) setNote(`${missed} image${missed === 1 ? "" : "s"} couldn't be added (images only, up to 10 MB).`);
  };
  // In position order (an optimistic move updates positions before the list re-sorts).
  const items = [...board.items].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  const showable = items.filter((i) => (i.kind === "image" ? !!i.file_path : i.text.trim()));
  const lightbox = (
    <Modal visible={!!large} transparent animationType="fade" onRequestClose={() => setLarge(null)}>
      <Pressable style={s.lightbox} onPress={() => setLarge(null)} accessibilityLabel="Close">
        {large ? <Image source={{ uri: large }} style={s.lightboxImg} resizeMode="contain" /> : null}
      </Pressable>
    </Modal>
  );

  // The board as it lives on the page.
  if (!editing && !empty && showable.length && board.uploading === 0) {
    const base = wide ? 190 : 118;
    return (
      <View style={boardStyle}>
        <View style={s.head}>
          {titleBlock(onBg)}
          <View style={s.headActions}>
            <GhostButton onPress={() => setEditing(true)}>
              <Text style={[s.ghostText, onBg]}>Edit</Text>
            </GhostButton>
            {actions}
          </View>
        </View>
        <View style={s.collage}>
          {showable.map((item, i) => {
            const url = item.file_path ? urls[item.file_path] : undefined;
            return item.kind === "image" ? (
              <Pressable
                key={item.id}
                accessibilityLabel="See larger"
                onPress={() => url && setLarge(url)}
                style={[s.picture, { width: base * SIZES[i % SIZES.length]!, aspectRatio: i % 3 === 1 ? 0.8 : 1 }]}
              >
                {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <View style={[StyleSheet.absoluteFill, s.loadingTile]} />}
              </Pressable>
            ) : (
              <Text key={item.id} style={[s.words, { color: wordColor(item.color), maxWidth: base * 1.6 }]}>
                {item.text.trim()}
              </Text>
            );
          })}
        </View>
        {lightbox}
      </View>
    );
  }

  const tile = wide ? s.tileWide : s.tilePhone;
  return (
    <View style={boardStyle}>
      <View style={s.head}>
        {nameInput}
        <View style={s.headActions}>
          {canPickFiles ? <GhostButton onPress={addImages}><Text style={[s.ghostText, onBg]}>+ Image</Text></GhostButton> : null}
          <GhostButton
            onPress={() => {
              const id = board.addWords();
              if (id) setFocusId(id);
            }}
          >
            <Text style={[s.ghostText, onBg]}>+ Words</Text>
          </GhostButton>
          {empty ? null : (
            <GhostButton
              onPress={() => {
                setEditing(false);
                setColorFor(null);
              }}
            >
              <Text style={[s.ghostText, onBg]}>Done</Text>
            </GhostButton>
          )}
          {actions}
        </View>
      </View>

      {/* Words and quotes from your earlier boards: one tap puts one on this board. */}
      {pastWords.length ? (
        <View style={s.pastRow}>
          <Text style={[s.swatchLabel, onBg]}>From your past boards</Text>
          {pastWords.slice(0, 10).map((t) => (
            <Pressable key={t} onPress={() => { setEditing(true); board.addWords(t); }} accessibilityRole="button" accessibilityLabel={`Add “${t}”`} style={({ pressed }) => [s.pastChip, pressed && { opacity: 0.6 }]}>
              <Text style={[s.pastText, onBg]} numberOfLines={2}>+ {t}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {/* Background: the default (like a highlighted card) or one of the palette colours. */}
      <View style={s.swatchRow}>
        <Text style={[s.swatchLabel, onBg]}>Background</Text>
        <Swatch label="Default" selected={!bg} onPress={() => boards.setBg(row.id, null)} />
        {VISION_COLORS.map((c) => (
          <Swatch key={c.hex} hex={c.hex} label={c.name} selected={bg === c.hex} onPress={() => boards.setBg(row.id, c.hex)} />
        ))}
      </View>

      {empty ? (
        <Text style={s.hint}>Pictures and words that pull you toward these 12 weeks.</Text>
      ) : (
        <View style={s.grid}>
          {items.map((item, idx) => (
            <DragTile key={item.id} id={item.id} over={dragOver === item.id} onOver={setDragOver} onDrop={(from, to) => board.move(from, { before: to })} style={[s.tile, tile]}>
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
                <View style={[s.wordsTile, bg ? { backgroundColor: bg } : null]}>
                  <RuleInput
                    italicGold
                    lines={3}
                    autoFocus={focusId === item.id}
                    value={item.text}
                    maxLength={300}
                    onChangeText={(t) => board.setText(item.id, t)}
                    placeholder="A word, a line…"
                    style={[s.wordsInput, { color: wordColor(item.color) }]}
                  />
                  <Pressable
                    accessibilityLabel="Text colour"
                    onPress={() => setColorFor(colorFor === item.id ? null : item.id)}
                    style={[s.colorDot, { backgroundColor: wordColor(item.color) }]}
                    hitSlop={6}
                  />
                </View>
              )}
              <Pressable accessibilityLabel="Remove" style={s.remove} onPress={() => void board.remove(item)} hitSlop={6}>
                <X size={12} color={colors.ink} strokeWidth={2} />
              </Pressable>
              {/* Order: drag a tile onto another (laptop), or the arrows. */}
              <View style={s.order}>
                <Pressable accessibilityLabel="Move earlier" disabled={idx === 0} onPress={() => board.move(item.id, { step: -1 })} style={[s.orderBtn, idx === 0 && { opacity: 0.35 }]} hitSlop={4}>
                  <ChevronLeft size={14} color={colors.ink} strokeWidth={2} />
                </Pressable>
                <Pressable accessibilityLabel="Move later" disabled={idx === items.length - 1} onPress={() => board.move(item.id, { step: 1 })} style={[s.orderBtn, idx === items.length - 1 && { opacity: 0.35 }]} hitSlop={4}>
                  <ChevronRight size={14} color={colors.ink} strokeWidth={2} />
                </Pressable>
              </View>
            </DragTile>
          ))}
          {Array.from({ length: board.uploading }, (_, i) => (
            <View key={`up-${i}`} style={[s.tile, tile, s.loadingTile, s.center]}>
              <Text style={s.hint}>Adding…</Text>
            </View>
          ))}
        </View>
      )}

      {/* Text colour for the words card picked above (its dot). */}
      {colorFor ? (
        <View style={s.swatchRow}>
          <Text style={[s.swatchLabel, onBg]}>Text colour</Text>
          <Swatch label="Automatic" selected={!isVisionColor(board.items.find((i) => i.id === colorFor)?.color)} onPress={() => board.setColor(colorFor, null)} />
          {VISION_COLORS.map((c) => (
            <Swatch
              key={c.hex}
              hex={c.hex}
              label={c.name}
              selected={board.items.find((i) => i.id === colorFor)?.color === c.hex}
              onPress={() => board.setColor(colorFor, c.hex)}
            />
          ))}
        </View>
      ) : null}
      {note ? <Text style={s.error}>{note}</Text> : null}
      {lightbox}
    </View>
  );
}

/**
 * A tile you can drag onto another to swap order — on the web (laptop), using the browser's own
 * drag and drop on the tile's element. On phones the arrows do it.
 */
function DragTile({ id, over, onOver, onDrop, style, children }: { id: string; over: boolean; onOver: (id: string | null) => void; onDrop: (from: string, to: string) => void; style: StyleProp<ViewStyle>; children: ReactNode }) {
  const ref = useRef<React.ComponentRef<typeof View>>(null);
  const cb = useRef({ onOver, onDrop });
  useEffect(() => {
    cb.current = { onOver, onDrop };
  });
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const el = ref.current as unknown as HTMLElement | null;
    if (!el) return;
    el.draggable = true;
    const start = (e: DragEvent) => {
      e.dataTransfer?.setData("text/x-vision", id);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    };
    const enter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("text/x-vision")) return;
      e.preventDefault();
      cb.current.onOver(id);
    };
    const drop = (e: DragEvent) => {
      const from = e.dataTransfer?.getData("text/x-vision");
      cb.current.onOver(null);
      if (!from) return;
      e.preventDefault();
      if (from !== id) cb.current.onDrop(from, id);
    };
    const end = () => cb.current.onOver(null);
    el.addEventListener("dragstart", start);
    el.addEventListener("dragover", enter);
    el.addEventListener("drop", drop);
    el.addEventListener("dragend", end);
    return () => {
      el.removeEventListener("dragstart", start);
      el.removeEventListener("dragover", enter);
      el.removeEventListener("drop", drop);
      el.removeEventListener("dragend", end);
    };
  }, [id]);
  return (
    <View ref={ref} style={[style, over && { borderColor: colors.gold, borderWidth: 2 }, Platform.OS === "web" ? ({ cursor: "grab" } as object) : null]}>
      {children}
    </View>
  );
}

/** One colour to pick; without `hex` it's the "default / automatic" choice. */
function Swatch({ hex, label, selected, onPress }: { hex?: string; label: string; selected: boolean; onPress: () => void }) {
  const tick = hex && isDark(hex) ? LIGHT_TEXT : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      hitSlop={4}
      style={[s.swatch, hex ? { backgroundColor: hex } : s.swatchDefault, selected && s.swatchOn]}
    >
      {selected ? <Check size={12} color={tick} strokeWidth={2.4} /> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  sub: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground, marginTop: 2 },
  nameInput: { flex: 1, minWidth: 160, fontSize: 15 },
  uploaded: { width: "100%", borderRadius: radius.md, overflow: "hidden" },
  pastRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xs, marginBottom: space.sm },
  pastChip: { borderWidth: 1, borderColor: alpha("gold", "80"), borderRadius: 14, paddingVertical: 4, paddingHorizontal: 10, maxWidth: 320 },
  pastText: { fontFamily: fonts.sans, fontSize: 12, color: colors.ink },
  reveal: { alignSelf: "flex-start", marginBottom: space.lg },
  // Like a highlighted card (the week's focus), with a bolder gold border.
  board: {
    borderWidth: 2,
    borderColor: colors.gold,
    borderRadius: radius.md,
    backgroundColor: alpha("card", "80"),
    padding: space.lg,
    marginBottom: space.xl,
    gap: space.md,
  },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: space.sm },
  headActions: { flexDirection: "row", alignItems: "center", gap: space.sm },
  ghostText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  label: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  hint: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
  error: { fontFamily: fonts.sans, fontSize: 12, color: colors.destructive },
  collage: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", gap: space.lg, paddingVertical: space.sm },
  picture: { borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: colors.rule },
  words: { fontFamily: fonts.displayItalic, fontSize: 30, lineHeight: 34, textAlign: "center", paddingHorizontal: space.md },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  tile: { aspectRatio: 1, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: colors.rule },
  tileWide: { width: 172 },
  tilePhone: { width: "47%" },
  loadingTile: { backgroundColor: alpha("gold", "18") },
  center: { alignItems: "center", justifyContent: "center" },
  wordsTile: { flex: 1, backgroundColor: colors.paper, padding: space.md, justifyContent: "center" },
  wordsInput: { textAlign: "center", borderBottomWidth: 0, fontSize: 18, lineHeight: 24 },
  colorDot: { position: "absolute", bottom: 8, left: 8, width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.card },
  order: { position: "absolute", bottom: 6, right: 6, flexDirection: "row", gap: 4 },
  orderBtn: { width: 22, height: 22, borderRadius: 6, alignItems: "center", justifyContent: "center", backgroundColor: alpha("card", "B3") },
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
  swatchRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  swatchLabel: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 1.6, textTransform: "uppercase", color: colors.mutedForeground, marginRight: 6 },
  swatch: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: alpha("ink", "22") },
  swatchDefault: { backgroundColor: alpha("card", "80"), borderColor: colors.gold },
  swatchOn: { borderWidth: 2, borderColor: colors.gold },
  lightbox: { flex: 1, backgroundColor: alpha("ink", "B3"), alignItems: "center", justifyContent: "center", padding: space.xl },
  lightboxImg: { width: "100%", height: "100%", maxWidth: 1200 },
});
