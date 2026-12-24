// The 12W vision board: images (private bucket, owner-only) and short words, per cycle.
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { env } from "@/lib/env";
import type { PickedFile } from "@/lib/pick-file";
import { shrinkImage } from "@/lib/resize-image";
import { rawDb, supabase } from "@/lib/supabase";
import { reorder } from "@/lib/reorder";
import type { VisionItemRow } from "@/lib/database.types";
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

export function useVisionBoard(quarterId: string | null) {
  const userId = useUserId();
  const list = useItems({
    table: "vision_items",
    filters: { quarter_id: quarterId ?? "" },
    orderBy: ["position", "created_at"],
    enabled: !!quarterId,
  });
  const [uploading, setUploading] = useState(0);

  /** Upload first, then save the row; if saving fails, the file is removed again (no orphans). */
  const addImages = async (files: PickedFile[]) => {
    if (!quarterId || !userId) return 0;
    let failed = 0;
    setUploading((n) => n + files.length);
    let position = list.items.length;
    for (const f of files) {
      try {
        const small = await shrinkImage(f.body as Blob & { type: string });
        let path: string;
        if (env.demo) {
          path = DEMO_PREFIX + (await toDataUrl(small.body));
        } else {
          path = `${userId}/${newId()}.${EXT[small.type] ?? "jpg"}`;
          const up = await supabase.storage.from(BUCKET).upload(path, small.body, { contentType: small.type, upsert: false });
          if (up.error) throw up.error;
        }
        list.add({ quarter_id: quarterId, kind: "image", file_path: path, text: "", position: position++ });
      } catch {
        failed++;
      } finally {
        setUploading((n) => n - 1);
      }
    }
    return failed;
  };

  const addWords = (text = "") =>
    quarterId ? list.add({ quarter_id: quarterId, kind: "text", text, position: list.items.length }) : null;

  /** The file goes only once no board uses it any more (a board taken into the next 12W shares its images). */
  const remove = async (item: VisionItemRow) => {
    list.remove(item.id);
    if (item.file_path && !item.file_path.startsWith(DEMO_PREFIX)) {
      const used = await rawDb.rpc("vision_file_in_use", { p_path: item.file_path, p_except: item.id });
      if (!used.error && used.data === false) await supabase.storage.from(BUCKET).remove([item.file_path]);
    }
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
export function usePastWords(quarterId: string | null, onBoard: string[]) {
  const userId = useUserId();
  const q = useQuery({
    queryKey: ["vision_items", userId, "past-words"],
    enabled: !!userId && !!quarterId,
    queryFn: async () => {
      const { data, error } = await rawDb
        .from("vision_items")
        .select("text, quarter_id, created_at")
        .eq("kind", "text")
        .order("created_at", { ascending: false })
        .limit(300);
      if (error) throw error;
      return (data ?? []) as { text: string; quarter_id: string }[];
    },
  });
  const have = new Set(onBoard.map((t) => t.trim().toLowerCase()));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of q.data ?? []) {
    const t = r.text.trim();
    const k = t.toLowerCase();
    if (!t || r.quarter_id === quarterId || have.has(k) || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}
