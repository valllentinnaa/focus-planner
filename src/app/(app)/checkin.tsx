// Monthly check-in, full screen, three steps: (1) look back at the month — just look, (2) share it
// if you want, with a note (private by default), (3) look ahead. It ends with "I'm ready for
// <next month>", which marks the month as checked in.
import { addMonths, endOfMonth, format, startOfMonth } from "date-fns";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Lock, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Modal, Platform, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Glows } from "@/components/welcome-intro";
import { togetherAvailable, useCheckin, useCheckinsBetween, useDailyInMonth, useMyCheers } from "@/data/checkins";
import { useCalendarEvents } from "@/data/calendar";
import { usePeople } from "@/data/presents";
import { useSettings } from "@/data/profile";
import { useMonthTasks, useTaskOps } from "@/data/tasks";
import { buildReview, isMonthKey, monthKey, reviewIsEmpty, shareText, type CardSnapshot } from "@/lib/checkin";
import { fromISO, mondayOf, monthWeeks, toISO } from "@/lib/dates";
import { AREA_LABELS } from "@/lib/tasks";
import type { TaskArea } from "@/lib/database.types";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";
import { CheckBox, Eyebrow, GhostButton, GoldButton, RuledArea } from "@/components/ui";
import { MonthCard, type MonthCardData } from "@/components/checkin/month-card";
import { STORY_LINK, storyCardPng } from "@/lib/story-card";
import { useCurrentQuarter, useGoals } from "@/data/quarter";
import { twelveWeekProgress } from "@/lib/quarter-cycle";
import { TogetherPanel } from "@/components/checkin/together";
import { Reveal, TwelveWeekCelebration, useReducedMotion } from "@/components/checkin/twelve-week-celebration";

const STEPS = ["Look back", "Share", "Look ahead"] as const;

export default function CheckinScreen() {
  const params = useLocalSearchParams<{ month?: string }>();
  const month = isMonthKey(params.month) ? params.month : monthKey(new Date());
  const router = useRouter();
  const [step, setStep] = useState(0);
  const { doc, patch, flush, saving } = useCheckin(month);
  const name = format(fromISO(month), "MMMM");
  const nextName = format(startOfMonth(addMonths(fromISO(month), 1)), "MMMM");

  const go = (n: number) => {
    flush();
    setStep(Math.max(0, Math.min(STEPS.length - 1, n)));
  };
  const close = () => {
    flush();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };
  const ready = () => {
    // Marks the month as checked in (the nudge goes quiet), then back to the planner.
    if (!doc.doneAt) patch({ doneAt: new Date().toISOString() });
    setTimeout(close, 0);
  };

  return (
    <FullScreen onClose={close}>
      <ScrollView contentContainerStyle={s.page}>
        <View style={s.top}>
          <View>
            <Eyebrow>Monthly check-in · {format(fromISO(month), "yyyy")}</Eyebrow>
            <Text style={s.title}>{name}</Text>
          </View>
          <Pressable onPress={close} accessibilityLabel="Close" hitSlop={10} style={({ pressed }) => [s.close, pressed && { opacity: 0.6 }]}>
            <X size={20} color={colors.mutedForeground} strokeWidth={1.6} />
          </Pressable>
        </View>

        <View style={s.steps} accessibilityRole="tablist">
          {STEPS.map((label, i) => (
            <Pressable key={label} onPress={() => go(i)} accessibilityRole="tab" accessibilityState={{ selected: i === step }} style={s.stepItem}>
              <Text style={[s.stepNo, i === step && s.stepOn, i < step && s.stepPast]}>{i + 1}</Text>
              <Text style={[s.stepLabel, i === step && { color: colors.ink }]}>{label}</Text>
            </Pressable>
          ))}
          {saving ? <Text style={s.saving}>Saving…</Text> : null}
        </View>

        <View style={s.body}>
          {step === 0 ? <LookBack month={month} /> : null}
          {step === 1 ? <ShareStep month={month} doc={doc} patch={patch} /> : null}
          {step === 2 ? <LookAhead month={month} oneThing={doc.answers.try_next} /> : null}
        </View>

        <View style={s.nav}>
          {step > 0 ? <GhostButton onPress={() => go(step - 1)}>‹ Back</GhostButton> : <View />}
          {step < STEPS.length - 1 ? (
            <GoldButton style={s.next} onPress={() => go(step + 1)}>
              Next
            </GoldButton>
          ) : (
            <GoldButton style={s.next} onPress={ready}>
              I’m ready for {nextName}
            </GoldButton>
          )}
        </View>

        {step === 1 ? (
          <View style={s.body}>
            <TogetherPanel month={month} />
          </View>
        ) : null}
      </ScrollView>
    </FullScreen>
  );
}

/** The check-in takes the whole screen (over the app's header and tabs), on the soft glowing
 *  background of the welcome screen, edge to edge. */
function FullScreen({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const reduce = useReducedMotion();
  const wide = useWindowDimensions().width >= 720;
  const body = (
    <>
      <View style={[StyleSheet.absoluteFill, s.tint]} pointerEvents="none" />
      {reduce ? null : <Glows big={wide} />}
      {children}
    </>
  );
  if (Platform.OS === "web") return <View style={s.layer}>{body}</View>;
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <View style={[s.layer, { position: "relative" }]}>{body}</View>
    </Modal>
  );
}

type Doc = ReturnType<typeof useCheckin>["doc"];
type Patch = ReturnType<typeof useCheckin>["patch"];

// ---------- 1. sit with the month ----------
/** The month in the planner: done, open, per area, journal… (Look back and the share card). */
function useMonthReview(month: string) {
  const { settings } = useSettings();
  const weeks = useMemo(() => monthWeeks(fromISO(month)), [month]);
  const first = toISO(mondayOf(weeks[0]!.start));
  const last = toISO(mondayOf(weeks[weeks.length - 1]!.start));
  const { tasks, loading } = useMonthTasks(first, last);
  const daily = useDailyInMonth(month);
  const people = usePeople();
  const lastDay = toISO(endOfMonth(fromISO(month)));
  const calendar = useCalendarEvents(month, lastDay);
  const eventCount = useMemo(() => {
    const keys = new Set<string>();
    for (const list of Object.values(calendar.byDay)) for (const e of list) if (!e.key.startsWith("birthday|")) keys.add(e.key);
    return keys.size;
  }, [calendar.byDay]);
  const review = buildReview(month, {
    tasks,
    daily: settings.showDaily ? daily : [],
    birthdays: settings.showPresents ? people.items.map((p) => ({ name: p.name, month: p.birth_month })) : [],
    eventCount,
  });
  return { review, loading };
}

function LookBack({ month }: { month: string }) {
  const { settings } = useSettings();
  const { review, loading } = useMonthReview(month);

  return (
    <View style={{ gap: space.lg }}>
      <TwelveWeekCelebration />
      <Text style={s.calm}>Take a minute. No rush. Just look — there’s nothing to fill in yet.</Text>
      {loading ? null : (
        <MonthReveal>
      {reviewIsEmpty(review) ? (
        <Text style={s.quiet}>A quiet month in the planner. That’s fine too — what do you remember from it?</Text>
      ) : (
        <>
          <View style={s.stats}>
            <Stat n={review.doneCount} label="done" />
            <Stat n={review.openCount} label="still open" />
            {review.events ? <Stat n={review.events} label="events" /> : null}
            {settings.showDaily && review.journalDays ? <Stat n={review.journalDays} label="days you wrote" /> : null}
          </View>
          {review.done.length ? (
            <Block title="You got these done">
              {review.done.map((t, i) => (
                <Text key={i} style={s.win}>✓  {t}</Text>
              ))}
              {review.doneCount > review.done.length ? <Text style={s.meta}>…and {review.doneCount - review.done.length} more</Text> : null}
            </Block>
          ) : null}
          {review.byArea.length ? (
            <Block title="Across your life">
              {review.byArea.map((a) => (
                <View key={a.area} style={s.areaRow}>
                  <Text style={s.areaName}>{AREA_LABELS[a.area as TaskArea] ?? a.area}</Text>
                  <View style={s.bar}><View style={[s.barFill, { width: `${Math.round((a.done / a.total) * 100)}%` }]} /></View>
                  <Text style={s.meta}>{a.done}/{a.total}</Text>
                </View>
              ))}
            </Block>
          ) : null}
          {review.busiestWeek ? (
            <Block title="Your fullest week">
              <Text style={s.text}>
                The week of {format(fromISO(review.busiestWeek.start), "MMM d")} — {review.busiestWeek.count} things on your plate.
              </Text>
            </Block>
          ) : null}
          {review.gratitude.length ? (
            <Block title="You were grateful for">
              {review.gratitude.map((g, i) => (
                <Text key={i} style={s.gratitude}>“{g}”</Text>
              ))}
            </Block>
          ) : null}
          {review.birthdays.length ? (
            <Block title="Birthdays this month">
              <Text style={s.text}>🎂 {review.birthdays.join(", ")}</Text>
            </Block>
          ) : null}
        </>
      )}
        </MonthReveal>
      )}
    </View>
  );
}

/** This month's own summary comes in after the 12-week celebration. */
function MonthReveal({ children }: { children: React.ReactNode }) {
  return (
    <Reveal delay={Platform.OS === "web" ? 3000 : 400} style={{ gap: space.lg }}>
      {children}
    </Reveal>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statN}>{n}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={s.block}>
      <Text style={s.blockTitle}>{title}</Text>
      <View style={{ gap: 4 }}>{children}</View>
    </View>
  );
}

// ---------- 2. share (private unless you choose) ----------
function ShareStep({ month, doc, patch }: { month: string; doc: Doc; patch: Patch }) {
  const { settings } = useSettings();
  const note = doc.answers.note;
  // Shown to friends: the card (its numbers) and the note, if there is one.
  const shown = doc.shareCard;
  const cheeredBy = useMyCheers(month, shown);
  const [msg, setMsg] = useState<string | null>(null);
  const { review } = useMonthReview(month);
  const { quarter } = useCurrentQuarter();
  const { goals } = useGoals(quarter?.id ?? null);
  const progress = useMemo(() => twelveWeekProgress(goals), [goals]);

  const card: MonthCardData = {
    month,
    name: settings.ownerName.trim(),
    twelveWeeks: progress.total ? { percent: progress.percent, done: progress.doneCount, total: progress.total } : null,
    doneCount: review.doneCount,
    areas: review.byArea.map((a) => ({ label: AREA_LABELS[a.area as TaskArea] ?? a.area, done: a.done, total: a.total })),
    note,
  };

  // The card as a 1080×1920 picture: on a phone it goes to the share sheet (pick Instagram → Story);
  // elsewhere it downloads. The link is copied too, for Instagram's link sticker.
  const story = async () => {
    setMsg(null);
    const png = await storyCardPng(card);
    if (!png) return setMsg("Couldn't make the picture. Try a screenshot instead.");
    const file = new File([png], `focus-planner-${month.slice(0, 7)}.png`, { type: "image/png" });
    await navigator.clipboard?.writeText(STORY_LINK).catch(() => undefined);
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        setMsg("Link copied — in Instagram, add it with the link sticker.");
      } catch {
        /* closed the share sheet */
      }
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setMsg("Saved the picture. Post it as a story from your phone — the link is copied for the link sticker.");
  };

  const send = async () => {
    const text = shareText(month, settings.ownerName.trim(), note.trim() ? ["note"] : [], doc.answers);
    if (Platform.OS === "web" && typeof navigator !== "undefined") {
      if (typeof navigator.share === "function") {
        try {
          return void (await navigator.share({ text }));
        } catch {
          /* fall back to copy */
        }
      }
      await navigator.clipboard?.writeText(text);
      setMsg("Copied — paste it to a friend.");
    } else await Share.share({ message: text });
  };
  const snapshotKey = JSON.stringify({ twelveWeeks: card.twelveWeeks, doneCount: card.doneCount, areas: card.areas });
  const snapshot = useMemo(() => JSON.parse(snapshotKey) as CardSnapshot, [snapshotKey]);
  const showToPeople = (on: boolean) =>
    patch((cur) => ({ ...cur, shareCard: on, card: on ? snapshot : null, share: on && cur.answers.note.trim() ? ["note"] : [] }));
  // While shared, friends see what you see: keep the saved card and the note's sharing up to date.
  useEffect(() => {
    if (!doc.shareCard) return;
    const wantShare = note.trim() ? ["note"] : [];
    if (JSON.stringify(doc.card) !== JSON.stringify(snapshot) || doc.share.join() !== wantShare.join()) {
      patch((cur) => ({ ...cur, card: snapshot, share: cur.answers.note.trim() ? ["note"] : [] }));
    }
  }, [doc.shareCard, doc.card, doc.share, note, snapshot, patch]);

  return (
    <View style={{ gap: space.lg }}>
      <Text style={s.calm}>Your month, as a card. Add a note if you like, then send it or screenshot it.</Text>
      <RuledArea
        lines={3}
        value={note}
        onChangeText={(v) => patch((cur) => ({ ...cur, answers: { ...cur.answers, note: v } }))}
        placeholder="A line about your month…"
        maxLength={1000}
      />
      {togetherAvailable ? (
        <Pressable
          onPress={() => showToPeople(!shown)}
          style={s.shareRow}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: shown }}
        >
          <CheckBox checked={shown} onChange={showToPeople} />
          <Text style={s.text}>Show my card to my people (circles and connections)</Text>
        </Pressable>
      ) : null}
      <MonthCard data={card} />
      {shown && cheeredBy.length ? <Text style={s.meta}>🥂 {cheeredBy.join(", ")}</Text> : null}
      <View style={s.rowWrap}>
        {Platform.OS === "web" ? <GoldButton style={{ paddingHorizontal: space.xl }} onPress={story}>Share as a story</GoldButton> : null}
        <GhostButton onPress={send}>Send as a message</GhostButton>
      </View>
      {msg ? <Text style={s.meta}>{msg}</Text> : null}
      {!shown ? (
        <View style={s.private}>
          <Lock size={13} color={colors.mutedForeground} strokeWidth={1.6} />
          <Text style={s.meta}>Private. Only you can see this check-in.</Text>
        </View>
      ) : null}
    </View>
  );
}

// ---------- 3. look ahead ----------
function LookAhead({ month, oneThing }: { month: string; oneThing: string }) {
  const router = useRouter();
  const next = startOfMonth(addMonths(fromISO(month), 1));
  const nextKey = toISO(next);
  const weeks = useMemo(() => monthWeeks(next), [nextKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const calendar = useCalendarEvents(nextKey, toISO(endOfMonth(next)));
  const ops = useTaskOps();
  const [added, setAdded] = useState(false);
  // The quarter's earlier "one things" — the thread across months.
  const { checkins } = useCheckinsBetween(toISO(addMonths(fromISO(month), -2)), month);
  const thread = checkins.filter((c) => c.month !== month && c.try_next.trim());
  const busy = weeks.map((w) => {
    let n = 0;
    for (let d = new Date(w.start); d <= w.end; d = new Date(d.getTime() + 86400000)) n += calendar.byDay[toISO(d)]?.length ?? 0;
    return n;
  });

  return (
    <View style={{ gap: space.lg }}>
      <Text style={s.calm}>{format(next, "MMMM")} is next.</Text>
      {oneThing.trim() ? (
        <View style={s.oneThing}>
          <Text style={s.blockTitle}>Your one thing</Text>
          <Text style={s.oneThingText}>{oneThing.trim()}</Text>
          <Text style={s.meta}>It’ll sit at the top of {format(next, "MMMM")} in your Month view.</Text>
          {added ? (
            <Text style={s.meta}>Added to week 1 ✓</Text>
          ) : (
            <GhostButton
              onPress={() => {
                ops.add({ kind: "loose" }, toISO(mondayOf(weeks[0]!.start)), oneThing.trim());
                setAdded(true);
              }}
            >
              + Add it as a to-do in week 1
            </GhostButton>
          )}
        </View>
      ) : null}
      {thread.length ? (
        <Block title="Earlier one things">
          {thread.map((c) => (
            <Text key={c.month} style={s.text}>
              <Text style={s.meta}>{format(fromISO(c.month), "MMMM")} · </Text>
              {c.try_next.trim()}
            </Text>
          ))}
        </Block>
      ) : null}
      {calendar.connected ? (
        <Block title="Already on the calendar">
          {weeks.map((w, i) => (
            <Text key={i} style={s.text}>
              Week {i + 1} <Text style={s.meta}>({format(w.start, "MMM d")})</Text> — {busy[i] ? `${busy[i]} event${busy[i] === 1 ? "" : "s"}` : "open"}
            </Text>
          ))}
        </Block>
      ) : null}
      <GhostButton style={{ alignSelf: "flex-start" }} onPress={() => router.push({ pathname: "/month", params: { month: nextKey } })}>
        Open {format(next, "MMMM")} →
      </GhostButton>
    </View>
  );
}

const s = StyleSheet.create({
  layer: {
    position: (Platform.OS === "web" ? "fixed" : "absolute") as "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 50,
    backgroundColor: colors.paper,
  },
  tint: { backgroundColor: alpha("card", "66") },
  page: { paddingHorizontal: space.xl, paddingTop: space.xl, paddingBottom: space.xxl, width: "100%", maxWidth: 760, alignSelf: "center" },
  top: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: space.md },
  title: { fontFamily: fonts.displayItalic, fontSize: 54, lineHeight: 58, color: colors.gold, marginTop: 4 },
  close: { padding: 6, marginTop: -2 },
  steps: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.lg, marginTop: space.lg, marginBottom: space.xl },
  stepItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  stepNo: {
    width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: colors.rule, textAlign: "center", lineHeight: 20,
    fontFamily: fonts.sansMedium, fontSize: 11, color: colors.mutedForeground, overflow: "hidden",
  },
  stepOn: { backgroundColor: colors.gold, borderColor: colors.gold, color: colors.paper },
  stepPast: { borderColor: colors.gold, color: colors.gold },
  stepLabel: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  saving: { fontFamily: fonts.sans, fontSize: 11, color: colors.mutedForeground, marginLeft: "auto" },
  body: { maxWidth: 640 },
  nav: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", maxWidth: 640, marginTop: space.xl },
  next: { alignSelf: "auto", paddingHorizontal: space.xl },
  calm: { fontFamily: fonts.displayItalic, fontSize: 22, lineHeight: 28, color: colors.ink },
  quiet: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 22, color: colors.mutedForeground },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  stat: { minWidth: 110, borderWidth: 1, borderColor: colors.rule, borderRadius: 12, paddingVertical: space.md, paddingHorizontal: space.lg, backgroundColor: alpha("card", "B3") },
  statN: { fontFamily: fonts.display, fontSize: 36, lineHeight: 38, color: colors.gold },
  statLabel: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  block: { borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: space.md },
  blockTitle: { fontFamily: fonts.sansSemiBold, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground, marginBottom: space.sm },
  win: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: colors.ink },
  text: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: colors.ink, flexShrink: 1 },
  gratitude: { fontFamily: fonts.displayItalic, fontSize: 18, lineHeight: 24, color: colors.ink },
  meta: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground },
  error: { fontFamily: fonts.sans, fontSize: 13, color: colors.destructive },
  areaRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  areaName: { fontFamily: fonts.sans, fontSize: 13, color: colors.ink, width: 160 },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: colors.muted, overflow: "hidden" },
  barFill: { height: 6, borderRadius: 3, backgroundColor: colors.gold },
  private: { flexDirection: "row", alignItems: "center", gap: 6 },
  prompt: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.ink },
  shareRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 4 },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  oneThing: { borderWidth: 1, borderColor: colors.gold, borderRadius: radius.md * 3, padding: space.lg, backgroundColor: alpha("gold", "18"), gap: 4 },
  oneThingText: { fontFamily: fonts.displayItalic, fontSize: 26, lineHeight: 30, color: colors.gold },
});
