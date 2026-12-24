// Clipboard (quick dump). Giving a line a date moves it into the planner as a task on that day.
// A line can also be a voice note or an image (private buckets, owner-only). Images arrive by
// sharing from another app (Android share menu / iPhone Shortcut).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { splitLink } from "@/lib/birthday-input";
import { sharedLine, taskFromClipboard } from "@/lib/clipboard";
import type { ClipboardAttachmentRow, ClipboardItemRow, GoalDumpRow, IdeaArea, TaskArea } from "@/lib/database.types";
import { env } from "@/lib/env";
import { rawDb, supabase } from "@/lib/supabase";
import { shrinkImage } from "@/lib/resize-image";
import { readSharedInbox } from "@/lib/share-inbox";
import type { Recording } from "@/lib/voice";
import { useUserId } from "./auth";
import { newId, useItems } from "./items";

const BUCKET = "clipboard-voice";
const IMG_BUCKET = "clipboard-images";
const IMG_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/heic": "heic", "image/heif": "heif" };
/** Same numbers as public.voice_note_limit() in the database (which is what actually enforces it). */
export const VOICE_LIMIT = { free: 10, pro: 1000 } as const;
export type Plan = keyof typeof VOICE_LIMIT;

/** The user's plan. Only the server can change it; no row means free. */
export function usePlan(): Plan {
  const userId = useUserId();
  const q = useQuery({
    queryKey: ["entitlements", userId],
    enabled: !env.demo && !!userId,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("entitlements").select("plan").maybeSingle();
      if (error) throw error;
      return (data?.plan as Plan | undefined) ?? "free";
    },
  });
  return q.data ?? "free";
}

/** The database refuses the upload or the line once you're at your limit. */
export const isVoiceLimitError = (e: unknown) =>
  /voice_note_limit|row-level security/i.test(String((e as { message?: string })?.message ?? e));
/** Demo mode has no storage: recordings are kept inline. */
const DEMO_PREFIX = "demo:";

const toDataUrl = (b: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });

/** Lines being moved right now (shared by every screen using the Clipboard). */
const moving = new Set<string>();

export function useClipboard() {
  const userId = useUserId();
  const list = useItems({
    table: "clipboard_items",
    filters: {},
    orderBy: ["position", "created_at"],
  });
  const atts = useItems({ table: "clipboard_attachments", filters: {}, orderBy: ["position", "created_at"] });
  const qc = useQueryClient();
  const [saving, setSaving] = useState(0);
  const attachmentsOf = (itemId: string) => atts.items.filter((a) => a.item_id === itemId);
  /** Has a recording or image: moving it elsewhere keeps the line here, so nothing is lost. */
  const hasMedia = (item: ClipboardItemRow) => !!item.audio_path || !!item.image_path || attachmentsOf(item.id).length > 0;

  /**
   * Create the task first; only once it's saved, take the line off the clipboard. A voice note
   * stays on the clipboard (tasks can't hold a recording), so the recording is never lost.
   */
  const moveToDay = async (item: ClipboardItemRow, iso: string, wholeWeek = false, area: TaskArea | null = null) => {
    const text = item.text.trim() || (item.audio_path ? "Voice note" : item.image_path ? "Image" : "");
    const { error } = await rawDb
      .from("tasks")
      .insert({ id: newId(), ...taskFromClipboard(text, iso, wholeWeek, area), body: item.body ?? "" });
    if (error) throw error;
    if (!hasMedia(item)) list.remove(item.id);
    await qc.invalidateQueries({ queryKey: ["tasks"] });
  };

  /**
   * Off the Clipboard once filed. A line with images / voice notes is only marked filed: the line
   * it went into shows them (it comes back here if that line goes away).
   */
  const leave = (item: ClipboardItemRow) => (hasMedia(item) ? list.update(item.id, { filed_at: new Date().toISOString() }) : list.remove(item.id));
  // A second tap (or a phone's repeated tap) while a line is already being moved does nothing,
  // so it can't be filed twice.
  const startMove = (id: string) => {
    if (moving.has(id)) return false;
    moving.add(id);
    return true;
  };

  /** File the line in Ideas (a life area, or food); it leaves the Clipboard. */
  const moveToIdeas = async (item: ClipboardItemRow, area: IdeaArea) => {
    const text = item.text.trim() || (item.audio_path ? "Voice note" : item.image_path ? "Image" : "");
    // Images / voice notes stay on this line; the idea links to it so they show there too.
    if (!startMove(item.id)) return;
    try {
      const { error } = await rawDb.from("ideas").insert({ id: newId(), area, text: text.slice(0, 500), body: item.body ?? "", position: 999, clip_item_id: hasMedia(item) ? item.id : null });
      if (error) throw error;
      leave(item);
    } finally {
      moving.delete(item.id);
    }
    await qc.invalidateQueries({ queryKey: ["ideas"] });
  };

  /**
   * To My wishlist (a link in the line becomes its link). A wishlist is shared with friends and
   * can't show your images / voice notes, so a line with those stays here too. Returns whether it stayed.
   */
  const moveToWishlist = async (item: ClipboardItemRow) => {
    const { text, link } = splitLink(item.text.trim());
    if (!startMove(item.id)) return false;
    // A wishlist line can't hold the note either: the line stays here with it.
    const keep = hasMedia(item) || !!item.body?.trim();
    try {
      const { error } = await rawDb.from("wishlist_items").insert({ id: newId(), text: (text || (item.image_path ? "Image" : "Gift")).slice(0, 500), link, position: 999 });
      if (error) throw error;
      if (!keep) list.remove(item.id);
    } finally {
      moving.delete(item.id);
    }
    await qc.invalidateQueries({ queryKey: ["wishlist_items"] });
    return keep;
  };

  /** Park the line in the 12W dump (an area, or habits). Media lines stay here too. */
  const moveToDump = async (item: ClipboardItemRow, area: GoalDumpRow["area"]) => {
    const text = item.text.trim() || (item.audio_path ? "Voice note" : item.image_path ? "Image" : "");
    if (!startMove(item.id)) return;
    try {
      const { error } = await rawDb.from("goal_dump").insert({ id: newId(), area, text: text.slice(0, 500), position: 999, clip_item_id: hasMedia(item) ? item.id : null });
      if (error) throw error;
      // The bucket can't hold a note: a line with one stays here, so the note isn't lost.
      if (!item.body?.trim()) leave(item);
    } finally {
      moving.delete(item.id);
    }
    await qc.invalidateQueries({ queryKey: ["goal_dump"] });
  };

  /** Upload first, then save the line; if saving fails, the upload is removed (no orphans). */
  const addVoice = async (rec: Recording, text = "") => {
    if (!userId) return;
    setSaving((n) => n + 1);
    let path: string | null = null;
    try {
      if (env.demo) {
        path = DEMO_PREFIX + (await toDataUrl(rec.blob));
      } else {
        path = `${userId}/${newId()}.${rec.ext}`;
        const up = await supabase.storage
          .from(BUCKET)
          .upload(path, rec.blob, { contentType: rec.type, upsert: false });
        if (up.error) throw up.error;
      }
      const { error } = await rawDb.from("clipboard_items").insert({
        id: newId(),
        text: text.trim().slice(0, 500),
        attention: false,
        position: list.items.length,
        audio_path: path,
        audio_seconds: Math.min(600, Math.max(0, rec.seconds)),
      });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["clipboard_items"] });
    } catch (e) {
      if (path && !path.startsWith(DEMO_PREFIX)) await supabase.storage.from(BUCKET).remove([path]);
      throw e;
    } finally {
      setSaving((n) => n - 1);
    }
  };

  /** Upload a file into the user's folder (demo: kept inline). Returns its path. */
  const upload = async (bucket: string, blob: Blob, ext: string, type: string) => {
    if (env.demo) return DEMO_PREFIX + (await toDataUrl(blob));
    const path = `${userId}/${newId()}.${ext}`;
    const up = await supabase.storage.from(bucket).upload(path, blob, { contentType: type, upsert: false });
    if (up.error) throw up.error;
    return path;
  };

  /** Add a voice note to an existing line. Upload first; if saving the row fails, the file goes. */
  const attachVoice = async (item: ClipboardItemRow, rec: Recording) => {
    setSaving((n) => n + 1);
    let path: string | null = null;
    try {
      path = await upload(BUCKET, rec.blob, rec.ext, rec.type);
      const { error } = await rawDb.from("clipboard_attachments").insert({
        id: newId(),
        item_id: item.id,
        kind: "voice",
        path,
        seconds: Math.min(600, Math.max(0, rec.seconds)),
        position: attachmentsOf(item.id).length,
      });
      if (error) throw error;
      await qc.invalidateQueries({ queryKey: ["clipboard_attachments"] });
    } catch (e) {
      if (path && !path.startsWith(DEMO_PREFIX)) await supabase.storage.from(BUCKET).remove([path]);
      throw e;
    } finally {
      setSaving((n) => n - 1);
    }
  };

  /** Add images to an existing line (each shrunk, uploaded, then saved). */
  const attachImages = async (item: ClipboardItemRow, blobs: Blob[]) => {
    let position = attachmentsOf(item.id).length;
    for (const blob of blobs.filter((b) => b.type in IMG_EXT)) {
      let path: string | null = null;
      try {
        const small = await shrinkImage(blob);
        path = await upload(IMG_BUCKET, small.body, IMG_EXT[small.type] ?? "jpg", small.type);
        const { error } = await rawDb.from("clipboard_attachments").insert({ id: newId(), item_id: item.id, kind: "image", path, position: position++ });
        if (error) throw error;
      } catch (e) {
        if (path && !path.startsWith(DEMO_PREFIX)) await supabase.storage.from(IMG_BUCKET).remove([path]);
        throw e;
      }
    }
    await qc.invalidateQueries({ queryKey: ["clipboard_attachments"] });
  };

  /** Remove one voice note / image from a line (row first, then its file). */
  const removeAttachment = async (att: ClipboardAttachmentRow) => {
    atts.remove(att.id);
    if (!att.path.startsWith(DEMO_PREFIX)) await supabase.storage.from(att.kind === "voice" ? BUCKET : IMG_BUCKET).remove([att.path]);
  };

  /** Delete the line; its recordings / images go with it. */
  const removeItem = async (item: ClipboardItemRow) => {
    const mine = attachmentsOf(item.id);
    list.remove(item.id);
    const voice = mine.filter((a) => a.kind === "voice" && !a.path.startsWith(DEMO_PREFIX)).map((a) => a.path);
    const images = mine.filter((a) => a.kind === "image" && !a.path.startsWith(DEMO_PREFIX)).map((a) => a.path);
    if (voice.length) await supabase.storage.from(BUCKET).remove(voice);
    if (images.length) await supabase.storage.from(IMG_BUCKET).remove(images);
    if (item.audio_path && !item.audio_path.startsWith(DEMO_PREFIX)) {
      await supabase.storage.from(BUCKET).remove([item.audio_path]);
    }
    if (item.image_path && !item.image_path.startsWith(DEMO_PREFIX)) {
      await supabase.storage.from(IMG_BUCKET).remove([item.image_path]);
    }
  };

  /** One shared thing → one line (plus one line per extra image). Image uploaded first; no orphans. */
  const addShared = async (shared: { title?: string; text?: string; url?: string; images?: Blob[] }) => {
    if (!userId) return 0;
    const line = sharedLine(shared);
    const images = (shared.images ?? []).filter((b) => b.type in IMG_EXT);
    const rows: { text: string; image: Blob | null }[] = images.length
      ? images.map((image, i) => ({ text: i === 0 ? line : "", image }))
      : line
        ? [{ text: line, image: null }]
        : [];
    let position = list.items.length;
    for (const row of rows) {
      let path: string | null = null;
      try {
        if (row.image) {
          const small = await shrinkImage(row.image);
          if (env.demo) path = DEMO_PREFIX + (await toDataUrl(small.body));
          else {
            path = `${userId}/${newId()}.${IMG_EXT[small.type] ?? "jpg"}`;
            const up = await supabase.storage.from(IMG_BUCKET).upload(path, small.body, { contentType: small.type, upsert: false });
            if (up.error) throw up.error;
          }
        }
        const { error } = await rawDb
          .from("clipboard_items")
          .insert({ id: newId(), text: row.text, attention: false, position: position++, image_path: path });
        if (error) throw error;
      } catch (e) {
        if (path && !path.startsWith(DEMO_PREFIX)) await supabase.storage.from(IMG_BUCKET).remove([path]);
        throw e;
      }
    }
    await qc.invalidateQueries({ queryKey: ["clipboard_items"] });
    return rows.length;
  };

  return { ...list, items: list.items.filter((i) => !i.filed_at), attachments: atts.items, attachmentsOf, moveToDay, moveToIdeas, moveToDump, moveToWishlist, addVoice, addShared, attachVoice, attachImages, removeAttachment, removeItem, savingVoice: saving > 0 };
}

let importing: Promise<number> | null = null;

/**
 * File whatever was shared to the app (Android share menu) into the Clipboard. Each item is
 * removed from the inbox only after it's saved, so nothing is lost if the network drops.
 */
export function importSharedInbox(addShared: (s: { title: string; text: string; url: string; images: Blob[] }) => Promise<number>) {
  importing ??= (async () => {
    let n = 0;
    try {
      for (const item of await readSharedInbox()) {
        n += await addShared(item);
        await item.clear();
      }
    } finally {
      importing = null;
    }
    return n;
  })();
  return importing;
}

/**
 * The images and voice notes of Clipboard lines, for lines filed elsewhere (Ideas, Food dump, 12W
 * dump) that link back to them. Shares the Clipboard's cache.
 */
export function useClipMedia() {
  const list = useItems({ table: "clipboard_items", filters: {}, orderBy: ["position", "created_at"] });
  const atts = useItems({ table: "clipboard_attachments", filters: {}, orderBy: ["position", "created_at"] });
  const mediaOf = (clipId: string | null | undefined) => {
    const item = clipId ? list.items.find((i) => i.id === clipId) : undefined;
    if (!item) return { images: [] as string[], voices: [] as { path: string; seconds: number }[] };
    const mine = atts.items.filter((a) => a.item_id === item.id);
    return {
      images: [...(item.image_path ? [item.image_path] : []), ...mine.filter((a) => a.kind === "image").map((a) => a.path)],
      voices: [
        ...(item.audio_path ? [{ path: item.audio_path, seconds: item.audio_seconds ?? 0 }] : []),
        ...mine.filter((a) => a.kind === "voice").map((a) => ({ path: a.path, seconds: a.seconds ?? 0 })),
      ],
    };
  };
  return { mediaOf };
}

/** Short-lived links to show the images (the bucket is private). */
export const useClipboardImageUrls = (paths: (string | null | undefined)[]) => useSignedUrls(IMG_BUCKET, paths);

/** Short-lived links to play the recordings (the bucket is private). */
export const useClipboardVoiceUrls = (paths: (string | null | undefined)[]) => useSignedUrls(BUCKET, paths);

function useSignedUrls(bucket: string, paths: (string | null | undefined)[]) {
  const all = [...new Set(paths.filter((p): p is string => !!p))];
  const stored = all.filter((p) => !p.startsWith(DEMO_PREFIX)).sort();
  const q = useQuery({
    queryKey: ["signed-urls", bucket, stored.join("|")],
    enabled: !env.demo && stored.length > 0,
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(bucket).createSignedUrls(stored, 3600);
      if (error) throw error;
      return Object.fromEntries(
        (data ?? [])
          .filter((d) => d.signedUrl && d.path)
          .map((d) => [d.path!, d.signedUrl as string]),
      ) as Record<string, string>;
    },
  });
  const urls: Record<string, string> = { ...(q.data ?? {}) };
  for (const p of all) if (p.startsWith(DEMO_PREFIX)) urls[p] = p.slice(DEMO_PREFIX.length);
  return urls;
}

/**
 * Delete a filed Clipboard line for good, with its recordings and images (when the Ideas / dump
 * line showing them is deleted): the row goes, then its files.
 */
export async function purgeClipItem(id: string) {
  const { data: item } = await rawDb.from("clipboard_items").select("id, audio_path, image_path").eq("id", id).maybeSingle();
  if (!item) return;
  const { data: atts } = await rawDb.from("clipboard_attachments").select("kind, path").eq("item_id", id);
  const { error } = await rawDb.from("clipboard_items").delete().eq("id", id);
  if (error) throw error;
  const real = (p: string | null | undefined): p is string => !!p && !p.startsWith(DEMO_PREFIX);
  const rows = (atts ?? []) as { kind: string; path: string }[];
  const row = item as { audio_path?: string | null; image_path?: string | null };
  const voice = [...rows.filter((a) => a.kind === "voice").map((a) => a.path), row.audio_path].filter(real);
  const images = [...rows.filter((a) => a.kind === "image").map((a) => a.path), row.image_path].filter(real);
  if (voice.length) await supabase.storage.from(BUCKET).remove(voice);
  if (images.length) await supabase.storage.from(IMG_BUCKET).remove(images);
}
