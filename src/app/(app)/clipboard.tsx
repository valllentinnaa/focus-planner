// Clipboard — a quick dump. Type a line and hit Enter, or record a voice note. Flag it burgundy if
// it needs attention. Give it a date and it moves into your planner as a task on that day.
import { addDays, format } from "date-fns";
import { CalendarPlus, ChevronDown, Flag, ImagePlus, Lightbulb, NotebookPen, NotebookText } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Image, Modal, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { importSharedInbox, isVoiceLimitError, useClipboard, useClipboardImageUrls, useClipboardVoiceUrls, usePlan, VOICE_LIMIT } from "@/data/clipboard";
import { VoicePlayer, VoiceRecorder } from "@/components/checkin/voice-note";
import { useSettings } from "@/data/profile";
import type { ClipboardItemRow, GoalDumpRow, IdeaArea, TaskArea } from "@/lib/database.types";
import { AREAS, AREA_LABELS } from "@/lib/tasks";
import { formatSeconds, type Recording } from "@/lib/voice";
import { dateChoices } from "@/lib/clipboard";
import { canPickFiles, MAX_FILE_BYTES, pickImages } from "@/lib/pick-file";
import { fromISO, mondayOf, toISO } from "@/lib/dates";
import { CustomDate } from "@/components/custom-date";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { Hint, PageTitle, Screen } from "@/components/screen";
import { CheckBox, Display, GhostButton, RemoveButton, RuleInput } from "@/components/ui";
import { NoteDialog } from "@/components/note-dialog";

const DUMP_AREAS: [GoalDumpRow["area"], string][] = [
  ["personal", "Personal life"],
  ["work", "Work life"],
  ["development", "Personal development"],
  ["habits", "Habits"],
];

const IDEA_BUCKETS: [IdeaArea, string][] = [
  ["personal", "Personal life"],
  ["work", "Work life"],
  ["development", "Personal development"],
  ["food", "Food"],
];
/** Not Ideas-page buckets: each has its own place in the Move sheet. */
const DUMPS: IdeaArea[] = ["food", "presents", "family"];

export default function ClipboardScreen() {
  const { settings } = useSettings();
  const { items, attachments, attachmentsOf, attachVoice, attachImages, removeAttachment, add, update, remove, removeItem, moveToDay, moveToIdeas, moveToDump, moveToWishlist, addVoice, addShared, savingVoice, saveError } = useClipboard();
  const voiceUrls = useClipboardVoiceUrls([...items.map((i) => i.audio_path), ...attachments.filter((a) => a.kind === "voice").map((a) => a.path)]);
  const imageUrls = useClipboardImageUrls([...items.map((i) => i.image_path), ...attachments.filter((a) => a.kind === "image").map((a) => a.path)]);
  // Lines opened to show their full text, voice notes and images.
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const toggleOpen = (id: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const [viewing, setViewing] = useState<string | null>(null);
  const plan = usePlan();
  const voiceCount = items.filter((i) => i.audio_path).length + attachments.filter((a) => a.kind === "voice").length;
  const voiceLimit = VOICE_LIMIT[plan];
  const [showLimit, setShowLimit] = useState(false);
  const [draft, setDraft] = useState("");
  const [dating, setDating] = useState<ClipboardItemRow | null>(null);
  const [filing, setFiling] = useState<ClipboardItemRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Anything shared to the app from another app (Android share menu) lands here.
  useEffect(() => {
    let live = true;
    importSharedInbox(addShared)
      .then((n) => live && n > 0 && setNotice(n === 1 ? "Added from your share." : `Added ${n} things from your share.`))
      .catch(() => live && setNotice("Couldn't add what you shared — it's kept, and will retry next time you open the Clipboard."));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit
  }, []);

  // A voice note takes whatever's typed in the box as its title.
  const saveVoice = (rec: Recording) => {
    setNotice(null);
    const title = draft;
    setDraft("");
    addVoice(rec, title).catch((e) => {
      setDraft(title);
      if (isVoiceLimitError(e)) setShowLimit(true);
      else setNotice("Couldn't save the voice note — please try again.");
    });
  };

  // A note open in the dialog: an existing line, or "new" (the line is made on the first save).
  const [noteFor, setNoteFor] = useState<ClipboardItemRow | "new" | null>(null);
  const newNoteId = useRef<string | null>(null);
  const openNote = (it: ClipboardItemRow | "new") => {
    newNoteId.current = null;
    setNoteFor(it);
  };
  const removeNew = () => {
    if (newNoteId.current) remove(newNoteId.current);
    newNoteId.current = null;
  };

  const addLine = () => {
    const text = draft.trim();
    if (!text) return;
    add({ text, attention: false, position: items.length });
    setDraft("");
  };

  // Done lines stay out of the way until asked for.
  const [showDone, setShowDone] = useState(false);
  const doneCount = items.filter((i) => i.done_at).length;
  const newestFirst = [...items].sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));

  // Paste an image (⌘V / long-press → Paste) anywhere on the page: it lands as a new line.
  const addImages = (images: Blob[]) => {
    if (!images.length) return;
    setNotice("Saving image…");
    void addShared({ images })
      .then((n) => setNotice(n ? null : "Couldn't save that image."))
      .catch(() => setNotice("Couldn't save that image."));
  };
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.items ?? [])
        .filter((i) => i.kind === "file" && i.type.startsWith("image/"))
        .map((i) => i.getAsFile())
        .filter((f): f is File => !!f && f.size <= MAX_FILE_BYTES);
      if (!files.length) return;
      e.preventDefault();
      addImages(files);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addShared]);

  return (
    <Screen>
      {noteFor ? (
        <NoteDialog
          initial={noteFor === "new" ? { title: "", body: "" } : { title: noteFor.text, body: noteFor.body ?? "" }}
          isNew={noteFor === "new"}
          titlePlaceholder="Note title"
          onSave={(v) => {
            if (noteFor !== "new") return update(noteFor.id, { text: v.title, body: v.body });
            if (newNoteId.current) return update(newNoteId.current, { text: v.title, body: v.body });
            newNoteId.current = add({ text: v.title, body: v.body, attention: false, position: items.length });
          }}
          onDiscard={removeNew}
          onEmpty={noteFor === "new" ? removeNew : undefined}
          onClose={() => setNoteFor(null)}
        />
      ) : null}
      <PageTitle eyebrow="Quick dump" title="Clipboard" />
      <View style={{ width: "100%" }}>
        <View style={s.row}>
          <RuleInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Dump a thought… (Enter to add)"
            onSubmitEditing={addLine}
            returnKeyType="done"
            blurOnSubmit={false}
            style={{ flex: 1, fontSize: 16 }}
          />
          <GhostButton accessibilityLabel="New note" onPress={() => openNote("new")}>
            <NotebookPen size={17} color={colors.mutedForeground} strokeWidth={1.6} />
          </GhostButton>
          {canPickFiles ? (
            <GhostButton
              accessibilityLabel="Add an image"
              onPress={() => void pickImages().then((r) => r && addImages(r.files.map((f) => f.body)))}
            >
              <ImagePlus size={17} color={colors.mutedForeground} strokeWidth={1.6} />
            </GhostButton>
          ) : null}
          <VoiceRecorder
            compact
            label="Record a voice note"
            onDone={saveVoice}
            disabled={savingVoice}
            onNote={setNotice}
            canStart={() => {
              const ok = voiceCount < voiceLimit;
              setShowLimit(!ok);
              return ok;
            }}
          />
        </View>
        {savingVoice ? <Text style={s.saving}>Saving voice note…</Text> : null}
        {showLimit ? (
          <View style={s.limit}>
            <Text style={s.limitText}>
              {plan === "pro"
                ? `You have ${voiceLimit} voice notes saved — the most you can keep. Delete one to record another.`
                : `You've used all ${voiceLimit} free voice notes. Delete one to record another, or go Pro for up to ${VOICE_LIMIT.pro}.`}
            </Text>
            {plan === "free" ? <Text style={s.pro}>Pro — coming soon</Text> : null}
          </View>
        ) : null}
        <Hint>Flag a line if it needs attention. Give it a date and it moves to that day in your planner.</Hint>
        {notice ? <Text style={s.notice}>{notice}</Text> : null}

        <View style={s.list}>
          {items.length === 0 ? <Text style={s.empty}>Nothing here — lovely and clear.</Text> : null}
          {saveError ? (
            <Text style={s.saveError}>{`Couldn't save that change: ${saveError.message ?? "unknown error"}`}</Text>
          ) : null}
          {/* Open lines; ticked ones are hidden until "Show done" (then below, crossed out). */}
          {/* Newest first. */}
          {[...newestFirst.filter((i) => !i.done_at), ...(showDone ? newestFirst.filter((i) => i.done_at) : [])].map((it) => (
            <View key={it.id}>
              <View style={s.row}>
                <CheckBox
                  size={18}
                  checked={!!it.done_at}
                  onChange={(done) => update(it.id, { done_at: done ? new Date().toISOString() : null })}
                />
                {it.image_path ? (
                  <Pressable
                    onPress={() => imageUrls[it.image_path!] && setViewing(imageUrls[it.image_path!]!)}
                    accessibilityRole="imagebutton"
                    accessibilityLabel="Open image"
                    hitSlop={6}
                  >
                    {imageUrls[it.image_path] ? <Image source={{ uri: imageUrls[it.image_path] }} style={s.thumb} /> : <View style={s.thumb} />}
                  </Pressable>
                ) : null}
                {it.audio_path ? <VoicePlayer iconOnly url={voiceUrls[it.audio_path]} label={it.text || "Voice note"} /> : null}
                <RuleInput
                  value={it.text}
                  onChangeText={(text) => update(it.id, { text })}
                  placeholder={it.audio_path ? "Voice note" : it.image_path ? "Image" : attachmentsOf(it.id).length ? "Notes" : undefined}
                  placeholderTextColor={it.attention ? colors.burgundy : colors.ink}
                  // Opened: the whole text, on as many lines as it needs.
                  autoGrow={open.has(it.id)}
                  style={[s.text, it.attention && s.attention, !!it.done_at && s.done]}
                />
                {(() => {
                  const extra = attachmentsOf(it.id);
                  const v = extra.filter((x) => x.kind === "voice").length;
                  const im = extra.filter((x) => x.kind === "image").length;
                  return v || im ? (
                    <Text style={s.secs}>
                      {v ? `▶ ${v}` : ""}
                      {v && im ? "  " : ""}
                      {im ? `▣ ${im}` : ""}
                    </Text>
                  ) : null;
                })()}
                {it.audio_path && it.audio_seconds != null ? <Text style={s.secs}>{formatSeconds(it.audio_seconds)}</Text> : null}
                {it.done_at ? null : <>
                <GhostButton accessibilityLabel={it.attention ? "Remove flag" : "Flag as needing attention"} onPress={() => update(it.id, { attention: !it.attention })}>
                  <Flag size={15} color={it.attention ? colors.burgundy : colors.mutedForeground} fill={it.attention ? colors.burgundy : "none"} strokeWidth={1.7} />
                </GhostButton>
                <GhostButton accessibilityLabel={it.body?.trim() ? "Open note" : "Add a note"} onPress={() => openNote(it)}>
                  <NotebookText size={15} color={it.body?.trim() ? colors.gold : colors.mutedForeground} strokeWidth={1.7} />
                </GhostButton>
                <GhostButton accessibilityLabel="Give it a date" onPress={() => setDating(it)}>
                  <CalendarPlus size={15} color={colors.gold} strokeWidth={1.7} />
                </GhostButton>
                <GhostButton accessibilityLabel="Move to Ideas, the 12W Bucket or My wishlist" onPress={() => setFiling(it)}>
                  <Lightbulb size={15} color={colors.gold} strokeWidth={1.7} />
                </GhostButton>
                </>}
                <GhostButton accessibilityLabel={open.has(it.id) ? "Close" : "Open — full text, voice notes and images"} onPress={() => toggleOpen(it.id)}>
                  <ChevronDown size={15} color={colors.mutedForeground} strokeWidth={1.7} style={{ transform: [{ rotate: open.has(it.id) ? "180deg" : "0deg" }] }} />
                </GhostButton>
                <RemoveButton
                  accessibilityLabel="Delete"
                  onPress={() => {
                    setShowLimit(false);
                    void removeItem(it);
                  }} />
              </View>
              {it.body?.trim() ? (
                <Pressable onPress={() => openNote(it)} accessibilityRole="button" accessibilityLabel="Open note" style={s.notePreview}>
                  <Text style={s.notePreviewText} numberOfLines={2}>{it.body.trim()}</Text>
                </Pressable>
              ) : null}
              {open.has(it.id) ? (
                <View style={s.media}>
                  {attachmentsOf(it.id).map((att) =>
                    att.kind === "image" ? (
                      <View key={att.id} style={s.mediaItem}>
                        <Pressable onPress={() => imageUrls[att.path] && setViewing(imageUrls[att.path]!)} accessibilityRole="imagebutton" accessibilityLabel="Open image">
                          {imageUrls[att.path] ? <Image source={{ uri: imageUrls[att.path] }} style={s.bigThumb} /> : <View style={s.bigThumb} />}
                        </Pressable>
                        <RemoveButton accessibilityLabel="Remove image" onPress={() => void removeAttachment(att)} />
                      </View>
                    ) : (
                      <View key={att.id} style={s.mediaItem}>
                        <VoicePlayer iconOnly url={voiceUrls[att.path]} label="Voice note" />
                        <Text style={s.secs}>{formatSeconds(att.seconds ?? 0)}</Text>
                        <RemoveButton accessibilityLabel="Remove voice note" onPress={() => void removeAttachment(att)} />
                      </View>
                    ),
                  )}
                  <View style={s.mediaItem}>
                    {canPickFiles ? (
                      <GhostButton
                        accessibilityLabel="Add images to this line"
                        onPress={() =>
                          void pickImages().then(
                            (r) => r && attachImages(it, r.files.map((f) => f.body)).catch(() => setNotice("Couldn't save that image.")),
                          )
                        }
                      >
                        <ImagePlus size={16} color={colors.mutedForeground} strokeWidth={1.6} />
                      </GhostButton>
                    ) : null}
                    <VoiceRecorder
                      compact
                      label="Add a voice note to this line"
                      disabled={savingVoice}
                      onNote={setNotice}
                      canStart={() => {
                        const ok = voiceCount < voiceLimit;
                        setShowLimit(!ok);
                        return ok;
                      }}
                      onDone={(rec) =>
                        void attachVoice(it, rec).catch((e) => {
                          if (isVoiceLimitError(e)) setShowLimit(true);
                          else setNotice("Couldn't save the voice note — please try again.");
                        })
                      }
                    />
                  </View>
                </View>
              ) : null}
            </View>
          ))}
          {doneCount ? (
            <Pressable onPress={() => setShowDone((v) => !v)} accessibilityRole="button" style={({ pressed }) => [s.showDone, pressed && { opacity: 0.6 }]}>
              <Text style={s.showDoneText}>{showDone ? "Hide done ↑" : `Show done (${doneCount}) →`}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {viewing ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setViewing(null)}>
          <Pressable style={s.backdrop} onPress={() => setViewing(null)} accessibilityLabel="Close image">
            <Image source={{ uri: viewing }} style={s.big} resizeMode="contain" />
          </Pressable>
        </Modal>
      ) : null}

      {filing ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setFiling(null)}>
          <Pressable style={s.backdrop} onPress={() => setFiling(null)}>
            <Pressable style={s.sheet}>
              <Display italic style={{ fontSize: 28, lineHeight: 32 }}>Move to…</Display>
              {(
                [
                  ["Ideas", IDEA_BUCKETS.filter(([a]) => !DUMPS.includes(a)).map(([a, label]) => ({ key: `idea-${a}`, label, go: () => moveToIdeas(filing, a), done: `${label} ideas` }))],
                  ["Food", [{ key: "food", label: "Food ideas", go: () => moveToIdeas(filing, "food"), done: "Food ideas" }]],
                  ["Presents", [
                    { key: "wishlist", label: "My wishlist", go: () => moveToWishlist(filing), done: "My wishlist" },
                    { key: "presents", label: "Presents ideas", go: () => moveToIdeas(filing, "presents"), done: "Presents ideas" },
                  ]],
                  ...(settings.showFamily ? [["Family", [{ key: "family", label: "Family ideas", go: () => moveToIdeas(filing, "family"), done: "Family ideas" }]] as const] : []),
                  ["12W Bucket", DUMP_AREAS.map(([a, label]) => ({ key: `dump-${a}`, label, go: () => moveToDump(filing, a), done: `the 12W Bucket (${label})` }))],
                ] as const
              ).map(([title, options]) => (
                <View key={title} style={{ gap: 6 }}>
                  <Text style={s.sheetHint}>{title}</Text>
                  <View style={s.chips}>
                    {options.map((o) => (
                      <Pressable
                        key={o.key}
                        style={s.chip}
                        onPress={() => {
                          setFiling(null);
                          o.go()
                            // true: added, but the line stays here (it has images / voice notes).
                            .then((kept) => setNotice(kept === true ? `Added to ${o.done} — the line stays here for its images and voice notes.` : `Moved to ${o.done}.`))
                            .catch(() => setNotice("Couldn't move it — please try again."));
                        }}
                      >
                        <Text style={s.chipText}>{o.label}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ))}
              <View style={s.actions}>
                <GhostButton onPress={() => setFiling(null)}>Cancel</GhostButton>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}

      {dating ? (
        <DatePicker
          onClose={() => setDating(null)}
          onPick={(iso, wholeWeek, area) => {
            const item = dating;
            setDating(null);
            const where = wholeWeek ? `the week of ${format(fromISO(iso), "d MMM")}` : format(fromISO(iso), "EEEE d MMM");
            moveToDay(item, iso, wholeWeek, area)
              .then(() =>
                setNotice(
                  item.audio_path
                    ? `Added to ${where}. The recording stays here on your Clipboard.`
                    : `Moved to ${where}.`,
                ),
              )
              .catch(() => setNotice("Couldn't move it — please try again."));
          }}
        />
      ) : null}
    </Screen>
  );
}

function DatePicker({ onPick, onClose }: { onPick: (iso: string, wholeWeek: boolean, area: TaskArea | null) => void; onClose: () => void }) {
  const thisMonday = mondayOf(new Date());
  // Step 2: after the day or week, which life area it goes under.
  const [when, setWhen] = useState<{ iso: string; wholeWeek: boolean } | null>(null);
  const pick = (iso: string, wholeWeek = false) => setWhen({ iso, wholeWeek });
  if (when)
    return (
      <Modal visible transparent animationType="fade" onRequestClose={onClose}>
        <Pressable style={s.backdrop} onPress={onClose}>
          <Pressable style={s.sheet}>
            <Display italic style={{ fontSize: 28, lineHeight: 32 }}>Which area?</Display>
            <Text style={s.sheetHint}>
              {when.wholeWeek ? `The week of ${format(fromISO(when.iso), "d MMM")}` : format(fromISO(when.iso), "EEEE d MMM")} — file it under:
            </Text>
            <View style={s.chips}>
              {AREAS.map((a) => (
                <Pressable key={a} style={s.chip} onPress={() => onPick(when.iso, when.wholeWeek, a)}>
                  <Text style={s.chipText}>{AREA_LABELS[a]}</Text>
                </Pressable>
              ))}
              <Pressable style={s.chip} onPress={() => onPick(when.iso, when.wholeWeek, null)}>
                <Text style={s.chipText}>No area</Text>
              </Pressable>
            </View>
            <View style={s.actions}>
              <GhostButton onPress={() => setWhen(null)}>Back</GhostButton>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    );
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={s.sheet}>
          <Display italic style={{ fontSize: 28, lineHeight: 32 }}>When?</Display>
          <Text style={s.sheetHint}>It moves to that week, or that day, in your planner.</Text>
          {/* Just the week: it lands in the Week's list, no day yet. */}
          <View style={[s.chips, { marginBottom: space.md }]}>
            <Pressable style={s.chip} onPress={() => pick(toISO(thisMonday), true)}>
              <Text style={s.chipText}>This week</Text>
            </Pressable>
            <Pressable style={s.chip} onPress={() => pick(toISO(addDays(thisMonday, 7)), true)}>
              <Text style={s.chipText}>Next week</Text>
            </Pressable>
          </View>
          <View style={s.chips}>
            {dateChoices(new Date()).map((c) => (
              <Pressable key={c.iso} style={s.chip} onPress={() => pick(c.iso)}>
                <Text style={s.chipText}>{c.label}</Text>
              </Pressable>
            ))}
            <CustomDate style={s.chip} onPick={(iso) => pick(iso)}>
              <Text style={s.chipText}>Custom</Text>
            </CustomDate>
          </View>
          <View style={s.actions}>
            <GhostButton onPress={onClose}>Cancel</GhostButton>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  showDone: { alignSelf: "flex-end", paddingVertical: space.sm },
  showDoneText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase", color: colors.mutedForeground },
  saveError: { fontFamily: fonts.sans, fontSize: 12, color: colors.destructive, marginBottom: space.sm },
  list: { marginTop: space.lg, gap: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  notePreview: { paddingLeft: 26, paddingBottom: space.xs },
  notePreviewText: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: colors.mutedForeground },
  thumb: { width: 26, height: 26, borderRadius: 4, backgroundColor: colors.muted, marginRight: 2 },
  media: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md, paddingLeft: 26, paddingTop: space.xs, paddingBottom: space.sm },
  mediaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  bigThumb: { width: 72, height: 72, borderRadius: 6, backgroundColor: colors.muted },
  big: { width: "100%", height: "85%", maxWidth: 900 },
  secs: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground, fontVariant: ["tabular-nums"], marginRight: 4 },
  limit: { marginTop: space.sm, gap: 4 },
  limitText: { fontFamily: fonts.sans, fontSize: 13, color: colors.ink, lineHeight: 19 },
  pro: { fontFamily: fonts.sans, fontSize: 12, color: colors.gold, letterSpacing: 0.4 },
  saving: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground, marginTop: space.sm },
  text: { flex: 1, fontSize: 15 },
  attention: { color: colors.burgundy, fontFamily: fonts.sansMedium },
  done: { textDecorationLine: "line-through", color: colors.mutedForeground, fontFamily: fonts.sans },
  x: { fontFamily: fonts.sans, fontSize: 11, color: colors.mutedForeground },
  empty: { fontFamily: fonts.displayItalic, fontSize: 17, color: colors.mutedForeground, marginTop: space.md },
  notice: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.gold, marginTop: space.sm },
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: { width: "100%", maxWidth: 440, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.rule, borderRadius: 8, padding: space.xl },
  sheetHint: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground, marginTop: 4, marginBottom: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: 6, paddingVertical: 7, paddingHorizontal: 11 },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.ink },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: space.md, marginTop: space.lg },
});
