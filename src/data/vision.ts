// Vision boards: made in the app (images in a private, owner-only bucket + short words) or one
// uploaded image. A board can be on several 12Ws, and a 12W can show several boards.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { env } from "@/lib/env";
import type { PickedFile } from "@/lib/pick-file";
import { shrinkImage } from "@/lib/resize-image";
import { rawDb, supabase } from "@/lib/supabase";
import { reorder } from "@/lib/reorder";
import type { VisionBoardRow, VisionItemRow } from "@/lib/database.types";
import { useUserId } from "./auth";
import { newId, useItems } from "./items";

const BUCKET = "vision-board";
/** Demo mode has no storage: images are kept inline (they're shrunk first, so they stay small). */
const DEMO_PREFIX = "demo:";
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic" };

const toDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });

/** Shrink and store one image (or keep it inline in demo mode); returns its path. */
async function storeImage(userId: string, file: Blob & { type: string }, max?: number) {
  const small = await shrinkImage(file, max);
  if (env.demo) return DEMO_PREFIX + (await toDataUrl(small.body));
  const path = `${userId}/${newId()}.${EXT[small.type] ?? "jpg"}`;
  const up = await supabase.storage.from(BUCKET).upload(path, small.body, { contentType: small.type, upsert: false });
  if (up.error) throw up.error;
  return path;
}

/** Delete a stored image once nothing else uses it. */
async function freeImage(path: string | null | undefined, except: string) {
  if (!path || path.startsWith(DEMO_PREFIX)) return;
  const used = await rawDb.rpc("vision_file_in_use", { p_path: path, p_except: except });
  if (!used.error && used.data === false) await supabase.storage.from(BUCKET).remove([path]);
}

/** All your boards and which 12Ws they're on. */
export function useVisionBoards() {
  const userId = useUserId();
  const boards = useItems({ table: "vision_boards", filters: {}, orderBy: ["created_at"] });
  const links = useItems({ table: "vision_board_links", filters: {}, orderBy: ["position", "created_at"] });
  const byId = (id: string | null | undefined) => boards.items.find((b) => b.id === id) ?? null;
  const forQuarter = (quarterId: string | null | undefined): VisionBoardRow[] =>
    quarterId
      ? links.items
          .filter((l) => l.quarter_id === quarterId)
          .map((l) => byId(l.board_id))
          .filter((b): b is VisionBoardRow => !!b)
      : [];
  const link = (boardId: string, quarterId: string) => {
    if (links.items.some((l) => l.board_id === boardId && l.quarter_id === quarterId)) return;
    links.add({ board_id: boardId, quarter_id: quarterId, position: links.items.filter((l) => l.quarter_id === quarterId).length });
  };
  return {
    boards: boards.items,
    loading: boards.loading || links.loading,
    byId,
    forQuarter,
    /** The 12Ws a board is on. */
    quartersOf: (boardId: string) => links.items.filter((l) => l.board_id === boardId).map((l) => l.quarter_id),
    link,
    unlink: (boardId: string, quarterId: string) => {
      const l = links.items.find((x) => x.board_id === boardId && x.quarter_id === quarterId);
      if (l) links.remove(l.id);
    },
    /** A new board made in the app, on this 12W if given. */
    create: async (quarterId: string | null, title = "") => {
      // Saved first: the link needs the board to exist.
      const id = await boards.addAsync({ kind: "collage", title, image_path: null, bg: null });
      if (quarterId) link(id, quarterId);
      return id;
    },
    /** A board that's one uploaded image (kept large: up to 2400 px). */
    upload: async (file: Blob & { type: string }, quarterId: string | null, title = "") => {
      if (!userId) return null;
      const path = await storeImage(userId, file, 2400);
      const id = await boards.addAsync({ kind: "image", title, image_path: path, bg: null });
      if (quarterId) link(id, quarterId);
      return id;
    },
    rename: (id: string, title: string) => boards.update(id, { title }),
    setBg: (id: string, bg: string | null) => boards.update(id, { bg }),
    /** Delete a board everywhere (its pictures go too, unless something else still uses them). */
    remove: async (board: VisionBoardRow, itemPaths: string[] = []) => {
      boards.remove(board.id);
      await freeImage(board.image_path, board.id);
      for (const p of itemPaths) await freeImage(p, board.id);
    },
  };
}

export function useVisionBoard(boardId: string | null) {
  const userId = useUserId();
  const list = useItems({
    table: "vision_items",
    filters: { board_id: boardId ?? "" },
    orderBy: ["position", "created_at"],
    enabled: !!boardId,
  });
  const [uploading, setUploading] = useState(0);

  /** Upload first, then save the row; if saving fails, the file is removed again (no orphans). */
  const addImages = async (files: PickedFile[]) => {
    if (!boardId || !userId) return 0;
    let failed = 0;
    setUploading((n) => n + files.length);
    let position = list.items.length;
    for (const f of files) {
      try {
        const path = await storeImage(userId, f.body as Blob & { type: string });
        list.add({ board_id: boardId, kind: "image", file_path: path, text: "", position: position++ });
      } catch {
        failed++;
      } finally {
        setUploading((n) => n - 1);
      }
    }
    return failed;
  };

  const addWords = (text = "") =>
    boardId ? list.add({ board_id: boardId, kind: "text", text, position: list.items.length }) : null;

  /** The file goes only once no board uses it any more (a board taken into the next 12W shares its images). */
  const remove = async (item: VisionItemRow) => {
    list.remove(item.id);
    await freeImage(item.file_path, item.id);
  };

  return {
    items: list.items,
    loading: list.loading,
    uploading,
    addImages,
    addWords,
    setText: (id: string, text: string) => list.update(id, { text }),
    /**
     * Put item `id` where `targetId` is (drag and drop), or one step earlier/later (the arrows).
     * Positions are renumbered 0..n-1 so the order is stable; only changed rows are saved.
     */
    move: (id: string, to: { before: string } | { step: -1 | 1 }) => {
      const sorted = [...list.items].sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
      reorder(sorted.map((x) => x.id), id, to).forEach((itemId, i) => {
        const it = sorted.find((x) => x.id === itemId);
        if (it && it.position !== i) list.update(itemId, { position: i });
      });
    },
    /** A words card's text colour (#RRGGBB from the vision palette, or null for automatic). */
    setColor: (id: string, color: string | null) => list.update(id, { color }),
    remove,
  };
}

/** Short-lived links for the board's images (the bucket is private). */
export function useVisionImageUrls(paths: string[]) {
  const stored = paths.filter((p) => !p.startsWith(DEMO_PREFIX));
  const key = [...stored].sort().join("|");
  const q = useQuery({
    queryKey: ["vision-urls", key],
    enabled: !env.demo && stored.length > 0,
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(stored, 3600);
      if (error) throw error;
      return Object.fromEntries(
        (data ?? []).filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl as string]),
      ) as Record<string, string>;
    },
  });
  const urls: Record<string, string> = { ...(q.data ?? {}) };
  for (const p of paths) if (p.startsWith(DEMO_PREFIX)) urls[p] = p.slice(DEMO_PREFIX.length);
  return urls;
}


/**
 * Words and quotes from your earlier boards (newest first, each once), to offer on a board you're
 * building, without the ones already on it.
 */
export function usePastWords(boardId: string | null, onBoard: string[]) {
  const userId = useUserId();
  const q = useQuery({
    queryKey: ["vision_items", userId, "past-words"],
    enabled: !!userId && !!boardId,
    queryFn: async () => {
      const { data, error } = await rawDb
        .from("vision_items")
        .select("text, board_id, created_at")
        .eq("kind", "text")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return (data ?? []) as { text: string; board_id: string | null }[];
    },
  });
  const have = new Set(onBoard.map((t) => t.trim().toLowerCase()));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of q.data ?? []) {
    const t = r.text.trim();
    const k = t.toLowerCase();
    if (!t || r.board_id === boardId || have.has(k) || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}
