// Vision boards around the app. On the 12W page: the boards on that 12W (several are fine, e.g. a
// year board and this quarter's), with "+ Vision board" to make one, upload one, or bring one you
// already have. On the Vision page: the board you chose to open first (say, your year board), and
// all your boards to switch between, each labelled with the 12Ws it's on.
import { format, addDays } from "date-fns";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSettings } from "@/data/profile";
import { useQuarterList } from "@/data/quarter";
import { useVisionBoard, useVisionBoards } from "@/data/vision";
import type { QuarterRow, VisionBoardRow } from "@/lib/database.types";
import { fromISO } from "@/lib/dates";
import { canPickFiles, pickImages } from "@/lib/pick-file";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";
import { GhostButton, OutlineButton } from "./ui";
import { VisionBoard } from "./vision-board";

const range = (q: QuarterRow) => `${format(fromISO(q.start_date), "MMM d")} – ${format(addDays(fromISO(q.start_date), 83), "MMM d, yyyy")}`;

/** "On 12W Nov 2 – Jan 24, 2027 · Jan 25 – Apr 18, 2027" */
function useOnLabel() {
  const quarters = useQuarterList();
  const boards = useVisionBoards();
  return (boardId: string) => {
    const qs = boards
      .quartersOf(boardId)
      .map((id) => quarters.find((q) => q.id === id))
      .filter((q): q is QuarterRow => !!q)
      .sort((a, b) => a.start_date.localeCompare(b.start_date));
    return qs.length ? `On 12W ${qs.map(range).join(" · ")}` : "Not on a 12W";
  };
}

/** Make, upload, or bring an existing board onto this 12W (quarterId null: just make it). */
function AddBoard({ quarterId, onAdded, onClose }: { quarterId: string | null; onAdded: (id: string) => void; onClose?: () => void }) {
  const boards = useVisionBoards();
  const onLabel = useOnLabel();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const others = boards.boards.filter((b) => !quarterId || !boards.quartersOf(b.id).includes(quarterId));
  const upload = async () => {
    setNote("");
    const picked = await pickImages();
    const file = picked?.files[0];
    if (!file) return;
    setBusy(true);
    try {
      const id = await boards.upload(file.body as Blob & { type: string }, quarterId);
      if (id) onAdded(id);
    } catch {
      setNote("That image couldn't be uploaded (images only, up to 10 MB).");
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={s.add}>
      <View style={s.addRow}>
        <OutlineButton
          gold
          disabled={busy}
          onPress={async () => {
            setBusy(true);
            try {
              onAdded(await boards.create(quarterId));
            } catch {
              setNote("Couldn't make the board. Try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          Create a board
        </OutlineButton>
        {canPickFiles ? (
          <OutlineButton gold onPress={upload} disabled={busy}>
            {busy ? "Uploading…" : "Upload your own"}
          </OutlineButton>
        ) : null}
        {onClose ? <GhostButton onPress={onClose}>Cancel</GhostButton> : null}
      </View>
      {note ? <Text style={s.note}>{note}</Text> : null}
      {quarterId && others.length ? (
        <View style={{ gap: space.xs }}>
          <Text style={s.small}>Or show a board you already have:</Text>
          <View style={s.chips}>
            {others.map((b) => (
              <Pressable
                key={b.id}
                accessibilityRole="button"
                onPress={() => {
                  boards.link(b.id, quarterId);
                  onAdded(b.id);
                }}
                style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]}
              >
                <Text style={s.chipTitle}>{b.title.trim() || "Untitled board"}</Text>
                <Text style={s.chipSub}>{onLabel(b.id)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** The ⋯ options of a board: show first on the Vision page, take off this 12W, delete. */
function BoardMenu({ board, quarterId }: { board: VisionBoardRow; quarterId: string | null }) {
  const boards = useVisionBoards();
  const items = useVisionBoard(board.id);
  const { settings, update } = useSettings();
  const [open, setOpen] = useState(false);
  const [sure, setSure] = useState(false);
  const home = settings.visionHome === board.id;
  if (!open) return <GhostButton onPress={() => setOpen(true)}>⋯</GhostButton>;
  return (
    <View style={s.menu}>
      {home ? (
        <Text style={s.small}>Opens first on the Vision page</Text>
      ) : (
        <GhostButton onPress={() => update({ visionHome: board.id })}>Open first on Vision page</GhostButton>
      )}
      {quarterId ? (
        boards.quartersOf(board.id).includes(quarterId) ? (
          <GhostButton onPress={() => boards.unlink(board.id, quarterId)}>Take off this 12W</GhostButton>
        ) : (
          <GhostButton onPress={() => boards.link(board.id, quarterId)}>Show on this 12W</GhostButton>
        )
      ) : null}
      {sure ? (
        <>
          <Text style={s.small}>Delete it everywhere?</Text>
          <GhostButton
            onPress={() => {
              if (home) update({ visionHome: null });
              void boards.remove(board, items.items.map((i) => i.file_path).filter((p): p is string => !!p));
            }}
          >
            Yes, delete
          </GhostButton>
          <GhostButton onPress={() => setSure(false)}>No</GhostButton>
        </>
      ) : (
        <GhostButton onPress={() => setSure(true)}>Delete board</GhostButton>
      )}
      <GhostButton onPress={() => setOpen(false)}>Close</GhostButton>
    </View>
  );
}

/** The boards on a 12W (bottom of the 12W page). */
export function QuarterBoards({ quarterId }: { quarterId: string }) {
  const boards = useVisionBoards();
  const onLabel = useOnLabel();
  const [adding, setAdding] = useState(false);
  if (boards.loading) return null;
  const list = boards.forQuarter(quarterId);
  return (
    <View style={{ gap: space.md }}>
      {list.map((b) => (
        <VisionBoard key={b.id} boardId={b.id} sub={boards.quartersOf(b.id).length > 1 ? onLabel(b.id) : undefined} actions={<BoardMenu board={b} quarterId={quarterId} />} />
      ))}
      {adding ? (
        <AddBoard quarterId={quarterId} onAdded={() => setAdding(false)} onClose={() => setAdding(false)} />
      ) : (
        <OutlineButton gold style={{ alignSelf: "flex-start" }} onPress={() => setAdding(true)}>
          {list.length ? "+ Another vision board" : "+ Vision board"}
        </OutlineButton>
      )}
    </View>
  );
}

/** The Vision page: the board you open first, and all your boards to switch between. */
export function VisionHome({ quarterId }: { quarterId: string | null }) {
  const boards = useVisionBoards();
  const onLabel = useOnLabel();
  const { settings } = useSettings();
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  if (boards.loading) return null;
  const fallback = boards.byId(settings.visionHome) ?? boards.forQuarter(quarterId)[0] ?? boards.boards[boards.boards.length - 1] ?? null;
  const shown = boards.byId(picked) ?? fallback;
  return (
    <View style={{ gap: space.md }}>
      {boards.boards.length > 1 ? (
        <View style={s.chips}>
          {[...boards.boards].reverse().map((b) => {
            const on = shown?.id === b.id;
            return (
              <Pressable
                key={b.id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setPicked(b.id)}
                style={({ pressed }) => [s.chip, on && s.chipOn, pressed && { opacity: 0.7 }]}
              >
                <Text style={s.chipTitle}>
                  {b.title.trim() || "Untitled board"}
                  {settings.visionHome === b.id ? "  ★" : ""}
                </Text>
                <Text style={s.chipSub}>{onLabel(b.id)}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {shown ? <VisionBoard key={shown.id} boardId={shown.id} sub={onLabel(shown.id)} actions={<BoardMenu board={shown} quarterId={quarterId} />} /> : null}
      {adding || !shown ? (
        <AddBoard
          quarterId={null}
          onAdded={(id) => {
            setPicked(id);
            setAdding(false);
          }}
          onClose={shown ? () => setAdding(false) : undefined}
        />
      ) : (
        <OutlineButton gold style={{ alignSelf: "flex-start" }} onPress={() => setAdding(true)}>
          + New vision board
        </OutlineButton>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  add: { gap: space.sm },
  addRow: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, alignItems: "center" },
  note: { fontFamily: fonts.sans, fontSize: 13, color: colors.wineText },
  small: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.md, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: alpha("card", "80"), maxWidth: 320 },
  chipOn: { borderColor: colors.gold, backgroundColor: alpha("gold", "18") },
  chipTitle: { fontFamily: fonts.sansMedium, fontSize: 14, color: colors.ink },
  chipSub: { fontFamily: fonts.sans, fontSize: 11, color: colors.mutedForeground, marginTop: 2 },
  menu: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 4 },
});
