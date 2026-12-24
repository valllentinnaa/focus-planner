import { addDays, format } from "date-fns";
import { CompleteEarly } from "@/components/complete-early";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, Platform } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useCurrentQuarter, useGoals, useOpenGoals } from "@/data/quarter";
import { fromISO, mondayOf, toISO } from "@/lib/dates";
import { AREAS, AREA_LABELS, isPostponed, type GoalWithSteps } from "@/lib/quarter-goals";
import { useGoalDump } from "@/data/ideas";
import { useIsPhone } from "@/components/app-header";
import { MoveSheet } from "@/components/move-sheet";
import { ClipMedia } from "@/components/clip-media";
import type { GoalDumpRow } from "@/lib/database.types";
import { leftoverGoals, openSteps } from "@/lib/quarter-cycle";
import { completeCycleButton, CYCLE_WEEKS, cycleProgress, START_READY_GOALS } from "@/lib/cycle-weeks";
import { useCompletedWeeks } from "@/data/cycle-weeks";
import { scheduleLabel } from "@/lib/habits";
import { HabitScheduleSheet } from "@/components/habit-schedule";
import { ArrowRight, ChevronRight } from "lucide-react-native";
import { useDisclosure } from "@/components/use-disclosure";
import { QuarterComplete } from "@/components/quarter-complete";
import { useVisionBoards, useVisionImageUrls } from "@/data/vision";
import { GrandFinale } from "@/components/grand-finale";
import { QuarterResults } from "@/components/quarter-results";
import { OysterReveal } from "@/components/oyster-reveal";
import { QuarterBoards } from "@/components/vision-boards";
import { VISION_BOARD_ID, VisionHint } from "@/components/vision-hint";
import { FocusCard, FocusInput } from "@/components/focus-card";
import { colors, fonts, space } from "@/theme/tokens";
import { PageTitle, Screen, useIsWide } from "@/components/screen";
import { DateNav } from "@/components/date-nav";
import { BlankRows, Body, CheckBox, GhostButton, OutlineButton, RuleInput, SectionLabel, SolidButton, RemoveButton } from "@/components/ui";
import { useDocument } from "@/data/document";
import { useCheckinsBetween } from "@/data/checkins";
import { useBodyTotals } from "@/data/body-log";
import { useSettings } from "@/data/profile";
import { bowelLabel, waterLabel } from "@/lib/body-log";
import { monthKey } from "@/lib/checkin";

export default function QuarterScreen() {
  const wide = useIsWide();
  const { quarter: current, next, openNext, opening, saveNext, loading, save, startNext } = useCurrentQuarter();
  // Viewing the next 12W (planned ahead); the current one stays active.
  const [viewNext, setViewNext] = useState(false);
  const router = useRouter();
  const isPhone = useIsPhone();
  const planning = viewNext && !!next;
  const quarter = planning ? next : current;
  const { goals, goalOps, stepOps, loading: goalsLoading } = useGoals(quarter?.id ?? null);
  // Completing a 12W: The Grand Finale → the results (focus, goals, habits) → the page turns to
  // the next 12 weeks with the oyster opening over it → once it's gone, the planning dialog.
  const [completing, setCompleting] = useState<null | "finale" | "results" | "oyster" | "plan">(null);
  const { goals: currentGoals, goalOps: currentGoalOps } = useGoals(current?.id ?? null);
  // The current board, for "take it into the next 12 weeks" when completing.
  const visionBoards = useVisionBoards();
  const currentBoards = completing === "plan" ? visionBoards.forQuarter(current?.id) : [];
  const boardUrls = useVisionImageUrls(currentBoards.map((b) => b.image_path).filter((p): p is string => !!p));
  const currentVision = currentBoards.map((b) =>
    b.kind === "image" && b.image_path
      ? { id: b.id, kind: "image", text: b.title, url: boardUrls[b.image_path] }
      : { id: b.id, kind: "text", text: b.title.trim() || "Vision board" },
  );
  // The finale has been seen this visit: "Start 12W" then goes straight to the planning step.
  const [finaleSeen, setFinaleSeen] = useState(false);
  const endFinale = useCallback(() => {
    setFinaleSeen(true);
    setCompleting("results");
  }, []);
  // A 12W is 12 completed weeks (skipped weeks don't count); the dates are a guide.
  const completedWeeks = useCompletedWeeks(current?.start_date);
  const progress = current ? cycleProgress(current.start_date, completedWeeks.weeks, new Date()) : null;
  const completeButton = completeCycleButton(progress?.done ?? 0);
  const [confirmEarly, setConfirmEarly] = useState(false);
  const nextGoalCount = planning ? goals.filter((g) => g.text.trim()).length : 0;
  const toNextCycle = async () => {
    // The oyster goes up straight away (no glimpse of the plain page while the next 12W opens).
    setCompleting("oyster");
    try {
      if (!next) await openNext();
      setViewNext(true);
    } catch {
      // Couldn't open it ahead: the planning still works from the current page.
    }
  };
  const endOyster = useCallback(() => setCompleting("plan"), []);
  const endCompleting = () => {
    setCompleting(null);
    setViewNext(false);
  };
  const limit = wide ? 15 : 5;
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const [openError, setOpenError] = useState("");
  const { dumpGoal } = useGoalDump();
  const [focusGoal, setFocusGoal] = useState<string | null>(null);

  const addGoal = (area: (typeof AREAS)[number], position: number) => {
    if (quarter) setFocusGoal(goalOps.add({ quarter_id: quarter.id, area, text: "", position }));
  };

  // Arriving from "Start your first 12 weeks": a short welcome and the first goal line ready to type.
  const params = useLocalSearchParams<{ first?: string }>();
  const firstVisit = params.first === "1" && !planning;
  const firstLine = useRef(false);
  useEffect(() => {
    if (!firstVisit || firstLine.current || !quarter || goalsLoading) return;
    firstLine.current = true;
    // One-off on arrival (guarded by firstLine), not a render loop.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!goals.some((g) => g.area !== "habits" && g.text.trim()) && !goals.some((g) => g.area === "personal")) addGoal("personal", 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstVisit, quarter, goalsLoading]);

  if (!loading && !quarter) {
    return (
      <Screen>
        <PageTitle eyebrow="12 Weeks" title="Q Plan" />
        <Body muted>Start a 12-week cycle to plan goals across the four areas of life.</Body>
        <SolidButton style={{ alignSelf: "flex-start" }} onPress={() => save({ start_date: toISO(mondayOf(new Date())) })}>
          Set your goals
        </SolidButton>
      </Screen>
    );
  }

  const start = quarter ? fromISO(quarter.start_date) : new Date();
  const end = addDays(start, 84);

  return (
    <Screen>
      <PageTitle
        eyebrow={planning ? "Next 12 weeks" : "12 Weeks"}
        title="Q Plan"
        right={
          <View style={[s.titleRight, isPhone && s.titleRightPhone]}>
            <View style={isPhone && s.fullRow}>
              <DateNav
                printable
                label={`${format(start, "MMM d")}  →  ${format(end, "MMM d, yyyy")}`}
                isoValue={quarter?.start_date ?? toISO(start)}
                onPick={(iso) => (planning && next ? saveNext(next.id, iso) : save({ start_date: iso }))}
              />
            </View>
            {/* This 12W ⇄ the next one (opened for planning). */}
            {planning ? (
              <OutlineButton onPress={() => setViewNext(false)}>← This 12W</OutlineButton>
            ) : (
              <OutlineButton
                disabled={opening}
                onPress={() => {
                  setOpenError("");
                  if (next) return setViewNext(true);
                  openNext()
                    .then(() => setViewNext(true))
                    .catch(() => setOpenError("Couldn't open the next 12W — please try again."));
                }}
              >
                Next 12W →
              </OutlineButton>
            )}
            {!planning && quarter ? (
              <OutlineButton gold={completeButton === "show"} wine={completeButton === "highlight"} onPress={() => {
                if (completeButton === "early") setConfirmEarly(true);
                else setCompleting("finale");
              }}>Complete 12W</OutlineButton>
            ) : null}
            {/* Start the planned 12W (finishes the current one first). Red once it has 5+ goals. */}
            {planning && current ? (
              <OutlineButton wine={nextGoalCount >= START_READY_GOALS} gold={nextGoalCount < START_READY_GOALS} onPress={() => setCompleting(finaleSeen ? "plan" : "finale")}>
                Start 12W
              </OutlineButton>
            ) : null}
          </View>
        }
      />

      {confirmEarly ? <CompleteEarly done={progress?.done ?? 0} onComplete={() => setCompleting("finale")} onClose={() => setConfirmEarly(false)} /> : null}
      {planning && !completing ? (
        <Text style={s.planningNote}>
          Planning your next 12W. Your current 12W stays active until you complete it. Press Start 12W when you&apos;re ready
          {nextGoalCount < START_READY_GOALS ? ` (it lights up once there are ${START_READY_GOALS} goals)` : ""}.
        </Text>
      ) : null}
      {!planning && current && !completing ? <VisionHint quarterId={current.id} /> : null}
      {!planning && progress && !completing ? (
        <Text style={s.planningNote}>
          {progress.done} of {CYCLE_WEEKS} weeks completed.{" "}
          {progress.lastWeek
            ? `Skipped weeks don't count: your 12W ends after 12 completed weeks, around ${format(addDays(progress.lastWeek, 6), "MMM d")} if you complete one each week.`
            : "That's all 12. Complete your 12W when you're ready."}
        </Text>
      ) : null}
      {openError ? <Text style={s.error}>{openError}</Text> : null}

      {current && completing === "finale" ? <GrandFinale onDone={endFinale} /> : null}
      {current && completing === "results" ? (
        <QuarterResults quarter={current} goals={currentGoals} onThemeDone={(theme_done) => save({ theme_done })} onDone={toNextCycle} onClose={endCompleting} />
      ) : null}
      {current && completing === "oyster" ? <OysterReveal onDone={endOyster} /> : null}
      {current && completing === "plan" ? (
        <QuarterComplete
          visible
          planOnly
          quarter={current}
          goals={currentGoals}
          onClose={endCompleting}
          onStartNext={startNext}
          onStarted={(firstWeek) => router.push({ pathname: "/", params: { started: firstWeek } })}
          vision={currentVision}
          onDump={dumpGoal}
          // Removed: archived, so it's not offered under "Unfinished from before" either.
          onRemove={async (id) => currentGoalOps.update(id, { archived: true })}
        />
      ) : null}

      {firstVisit && quarter ? (
        <Text style={s.firstIntro}>
          Your 12 weeks run {format(start, "MMM d")} → {format(end, "MMM d")}. Write a goal or two in each part of your life: what would make these weeks
          feel well spent? Big goals can be projects with smaller actions (▣). You can add more any time.
        </Text>
      ) : null}

      {quarter ? <QuarterTheme id={quarter.id} /> : null}

      {quarter && !planning ? <Leftovers quarterId={quarter.id} plannedId={next?.id ?? null} /> : null}

      <View style={[s.cols, !wide && { flexDirection: "column" }]}>
        {AREAS.map((area) => {
          const all = goals.filter((g) => g.area === area);
          // In the order you wrote them: ticking one off or adding one never moves the others
          // around. The first 15 (5 on a phone) show, the rest fold away.
          const list = all;
          const more = expanded.has(area);
          // A line you just added (or one still empty) always shows, even past the fold.
          const shown = more ? list : list.filter((g, i) => i < limit || g.id === focusGoal || !g.text.trim());
          const hidden = list.length - shown.length;
          return (
            <View key={area} style={[s.col, wide && s.colWide]}>
              <SectionLabel>{AREA_LABELS[area]}</SectionLabel>
              <View style={{ gap: space.sm, marginTop: space.sm }}>
                {shown.map((g) => (
                  <GoalBlock
                    key={g.id}
                    goal={g}
                    autoFocus={focusGoal === g.id}
                    goalOps={goalOps}
                    stepOps={stepOps}
                  />
                ))}
                <BlankRows count={Math.max(0, Math.min(6, limit) - list.length)} onWrite={(text) => quarter && goalOps.add({ quarter_id: quarter.id, area, text, position: list.length })} />
              </View>
              {/* Right under the lines: add one, and the fold. */}
              <View style={s.listFoot}>
                <GhostButton onPress={() => addGoal(area, list.length)}>+ Add line</GhostButton>
                {hidden || more ? (
                  <Pressable
                    onPress={() =>
                      setExpanded((cur) => {
                        const n = new Set(cur);
                        if (n.has(area)) n.delete(area);
                        else n.add(area);
                        return n;
                      })
                    }
                    accessibilityRole="button"
                    accessibilityState={{ expanded: more }}
                    style={({ pressed }) => [s.moreBtn, pressed && { opacity: 0.6 }]}
                  >
                    <Text style={s.moreText}>{more ? "Show less ↑" : `+${hidden} more →`}</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      {quarter && !planning ? <MonthlyThreads start={start} end={end} /> : null}

      {quarter && !planning ? <BodyTotals start={quarter.start_date} /> : null}

      {quarter ? (
        <View nativeID={VISION_BOARD_ID}>
          <QuarterBoards quarterId={quarter.id} />
        </View>
      ) : null}

      {current ? <GoalDump currentId={current.id} nextId={next?.id ?? null} openNext={openNext} /> : null}
    </Screen>
  );
}

type GoalOps = ReturnType<typeof useGoals>["goalOps"];
type StepOps = ReturnType<typeof useGoals>["stepOps"];

/**
 * One 12W goal. A project's actions are folded away: the "› 2/4" arrow opens them and keeps them
 * open (or closes them); resting on the goal — pointer or cursor — for 2 s opens them too, and they
 * close 5 s after you leave.
 * A project with no actions yet stays open so the first one can be added.
 */
function GoalBlock({ goal: g, autoFocus, goalOps, stepOps }: { goal: GoalWithSteps; autoFocus: boolean; goalOps: GoalOps; stepOps: StepOps }) {
  const { open, pinned, send } = useDisclosure();
  const [scheduling, setScheduling] = useState(false);
  const written = g.steps.filter((st) => st.text.trim());
  const done = written.filter((st) => st.done).length;
  const showSteps = g.is_project && (open || g.steps.length === 0);
  const postponed = isPostponed(g);
  // ▣ → ✕ and "how often" show only while you're on the goal (hover, or typing in it), so long
  // goals get the full width. Hiding waits a moment so a click on a button still lands.
  const [hovered, setHovered] = useState(false);
  const [editing, setEditing] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);
  const active = hovered || editing || scheduling || !g.text.trim();
  // "› 2/4": opens the actions at once and keeps them open; again closes them.
  const toggle =
    g.is_project && g.steps.length ? (
      <GhostButton accessibilityLabel={pinned ? "Hide actions" : open ? "Keep actions open" : "Show actions"} onPress={() => send("toggle")}>
        <View style={s.toggle}>
          <ChevronRight size={14} color={colors.gold} strokeWidth={2} style={{ transform: [{ rotate: open ? "90deg" : "0deg" }] }} />
          <Text style={s.toggleCount}>{done}/{written.length}</Text>
        </View>
      </GhostButton>
    ) : null;
  return (
    <Pressable
      accessible={false}
      focusable={false}
      style={{ gap: space.sm }}
      onHoverIn={() => {
        setHovered(true);
        if (g.is_project) send("enter");
      }}
      onHoverOut={() => {
        setHovered(false);
        if (g.is_project) send("leave");
      }}
    >
      <View style={s.goalRow}>
        <CheckBox size={18} checked={g.done} onChange={(v) => goalOps.update(g.id, { done: v })} />
        <RuleInput
          value={g.text}
          onChangeText={(text) => goalOps.update(g.id, { text })}
          placeholder="Write a goal…"
          autoFocus={autoFocus}
          // Long goals wrap onto more lines; Enter finishes instead of adding a line break.
          autoGrow
          blurOnSubmit
          onSubmitEditing={() => undefined}
          onFocus={() => {
            if (hideTimer.current) clearTimeout(hideTimer.current);
            setEditing(true);
            if (g.is_project) send("focus");
          }}
          onBlur={() => {
            hideTimer.current = setTimeout(() => setEditing(false), 250);
            if (g.is_project) send("blur");
          }}
          style={[s.goalText, g.done && s.done, postponed && s.postponed]}
        />

        {/* Not covered by the hover buttons: they include it themselves while they're up. */}
        {!active ? toggle : null}
        {/* The buttons float over the end of the row (on the page colour) instead of taking room:
            hovering a goal never pushes the rows below it around. */}
        {active ? (
          <View style={s.goalActions}>
          {toggle}
        <GhostButton
            accessibilityLabel={g.is_project ? "Make simple goal" : "Make it a project"}
            onPress={() => goalOps.update(g.id, { is_project: !g.is_project })}
          >
            <Text style={[s.icon, g.is_project && { color: colors.gold, opacity: 1 }]}>▣</Text>
          </GhostButton>
          {g.area === "habits" ? (
            <GhostButton accessibilityLabel={`How often: ${scheduleLabel(g)}. Change`} onPress={() => setScheduling(true)}>
              <Text style={s.schedule}>{scheduleLabel(g)}</Text>
            </GhostButton>
          ) : null}
          {/* → Habits: also take into the next 12W. Other goals: postpone to the next 12W. */}
          {g.area === "habits" || !g.done ? (
            <GhostButton
              accessibilityLabel={
                g.area === "habits"
                  ? g.carry_next ? "Don't take into the next 12W" : "Also take into the next 12W"
                  : g.carry_next ? "Keep in this 12W" : "Postpone to the next 12W"
              }
              onPress={() => goalOps.update(g.id, { carry_next: !g.carry_next })}
            >
              {/* Off: a faint →. On: says what it does, so a click visibly changes something. */}
              {g.carry_next ? (
                <Text style={s.nextTag}>{g.area === "habits" ? "→ Also next 12W" : "→ Next 12W"}</Text>
              ) : (
                <ArrowRight size={14} strokeWidth={1.75} color={colors.mutedForeground} style={{ opacity: 0.5 }} />
              )}
            </GhostButton>
          ) : null}
    <RemoveButton accessibilityLabel="Remove" onPress={() => goalOps.remove(g.id)} />
          </View>
        ) : g.carry_next ? (
          <Text style={s.nextTag}>{g.area === "habits" ? "→ Also next 12W" : "→ Next 12W"}</Text>
        ) : null}
      </View>
      {scheduling ? (
        <HabitScheduleSheet
          name={g.text}
          value={g}
          onSave={(next) => goalOps.update(g.id, next)}
          onClose={() => setScheduling(false)}
        />
      ) : null}
      {showSteps ? (
        <View style={s.steps}>
          {g.steps.map((st) => (
            <View key={st.id} style={s.goalRow}>
              <CheckBox size={14} checked={st.done} onChange={(v) => stepOps.update(st.id, { done: v })} />
              <RuleInput
                value={st.text}
                onChangeText={(text) => stepOps.update(st.id, { text })}
                onFocus={() => send("focus")}
                onBlur={() => send("blur")}
                placeholder="action…"
                autoGrow
                blurOnSubmit
                onSubmitEditing={() => undefined}
                style={[{ flex: 1, fontSize: 13 }, st.done && s.done]}
              />
              <RemoveButton accessibilityLabel="Remove action" onPress={() => stepOps.remove(st.id)} />
            </View>
          ))}
          <GhostButton onPress={() => stepOps.add({ goal_id: g.id, text: "", position: g.steps.length })}>+ action</GhostButton>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Unfinished goals from earlier 12W cycles. Bring one in (it joins this cycle, with its open
 * actions) or let it go (it stays in its old cycle and stops being offered).
 */
function Leftovers({ quarterId, plannedId }: { quarterId: string; plannedId: string | null }) {
  const open = useOpenGoals(true);
  const dump = useGoalDump();
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  // Goals in the planned next 12W aren't leftovers.
  const list = leftoverGoals(open.goals.filter((g) => g.quarter_id !== plannedId), quarterId);
  if (!list.length) return null;

  const run = async (id: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    setError("");
    try {
      await fn();
    } catch {
      setError("Couldn't save that. Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={s.leftovers}>
      <SectionLabel
        right={
          <GhostButton onPress={() => setHidden(!hidden)}>{hidden ? `Show ${list.length}` : "Hide"}</GhostButton>
        }
      >
        Unfinished from before
      </SectionLabel>
      {hidden ? null : (
        <View style={{ gap: space.sm }}>
          <Body muted style={{ fontSize: 13 }}>Still matters? Bring it into these 12 weeks. Not now? Put it in the 12W Bucket. Or let it go.</Body>
          {list.map((g) => {
            const steps = g.is_project ? openSteps(g.steps).length : 0;
            return (
              <View key={g.id} style={[s.leftRow, busy === g.id && { opacity: 0.5 }]}>
                <Text style={s.leftArea}>{AREA_LABELS[g.area]}</Text>
                <Text style={s.leftText} numberOfLines={2}>
                  {g.is_project ? <Text style={{ color: colors.gold }}>▣ </Text> : null}
                  {g.text.trim()}
                  {steps ? <Text style={s.leftMeta}>  · {steps} open action{steps === 1 ? "" : "s"}</Text> : null}
                </Text>
                <View style={s.leftActions}>
                  <OutlineButton
                    gold
                    disabled={!!busy}
                    onPress={() =>
                      run(g.id, () => open.bringIn(g))
                    }
                  >
                    Bring in
                  </OutlineButton>
                  <GhostButton disabled={!!busy} onPress={() => run(g.id, () => dump.dumpGoal(g.id))}>
                    To 12W Bucket
                  </GhostButton>
                  <GhostButton disabled={!!busy} onPress={() => run(g.id, () => open.letGo(g))}>
                    Let go
                  </GhostButton>
                </View>
              </View>
            );
          })}
          {error ? <Text style={s.error}>{error}</Text> : null}
        </View>
      )}
    </View>
  );
}

/**
 * The 12W dump: goals parked without a cycle (leftovers you don't want in the next 12W, ideas
 * moved here). At the bottom of the page, folded to one line (it can get long); any line can come
 * into these 12 weeks.
 */
function GoalDump({ currentId, nextId, openNext }: { currentId: string; nextId: string | null; openNext: () => Promise<{ id: string }> }) {
  const d = useGoalDump();
  const [shown, setShown] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [area, setArea] = useState<(typeof AREAS)[number]>("personal");
  const [moving, setMoving] = useState<GoalDumpRow | null>(null);
  const add = () => {
    const text = draft.trim();
    if (!text) return;
    d.add({ area, text, position: d.dump.length });
    setDraft("");
  };
  // Position at the end of the area's list in that cycle (the goals refetch puts it in order).
  const toCycle = async (row: GoalDumpRow, quarterId: string) => d.bringIn(row, quarterId, 999);
  return (
    <View style={[s.dump, shown && s.dumpOpen]}>
      <Pressable
        onPress={() => setShown(!shown)}
        accessibilityRole="button"
        accessibilityState={{ expanded: shown }}
        style={({ pressed }) => [s.dumpToggle, pressed && { opacity: 0.6 }]}
      >
        <ChevronRight size={14} color={colors.gold} strokeWidth={2} style={{ transform: [{ rotate: shown ? "90deg" : "0deg" }] }} />
        <Text style={s.dumpTitle}>12W Bucket</Text>
        {d.dump.length ? <Text style={s.dumpCount}>{d.dump.length}</Text> : null}
      </Pressable>
      {shown ? (
        <View style={{ gap: space.sm }}>
          <Body muted>Goals for some day. → moves one into this or the next 12W, or this or next week.</Body>
          {d.dump.map((row) => (
            <View key={row.id} style={s.leftRow}>
              <Text style={s.leftArea}>{AREA_LABELS[row.area]}</Text>
              <View style={s.leftBody}>
                <Text style={s.leftTextInner} numberOfLines={2}>{row.text.trim()}</Text>
                {row.clip_item_id ? <ClipMedia clipId={row.clip_item_id} /> : null}
              </View>
              <View style={s.leftActions}>
                <GhostButton accessibilityLabel="Move…" onPress={() => setMoving(row)}>
                  <ArrowRight size={15} color={colors.gold} strokeWidth={1.7} />
                </GhostButton>
                <RemoveButton accessibilityLabel="Delete from the 12W Bucket" onPress={() => d.remove(row.id)} />
              </View>
            </View>
          ))}
          {/* Add straight to the dump: pick the area, write, Enter. */}
          <View style={s.dumpAdd}>
            {AREAS.map((a) => (
              <Pressable key={a} onPress={() => setArea(a)} accessibilityRole="radio" accessibilityState={{ selected: area === a }} style={[s.dumpChip, area === a && s.dumpChipOn]}>
                <Text style={[s.dumpChipText, area === a && s.dumpChipTextOn]}>{AREA_LABELS[a]}</Text>
              </Pressable>
            ))}
          </View>
          <RuleInput value={draft} onChangeText={setDraft} onSubmitEditing={add} placeholder="Add to the 12W Bucket… (Enter)" accessibilityLabel="Add to the 12W Bucket" />
          {moving ? (
            <MoveSheet
              text={moving.text}
              onClose={() => setMoving(null)}
              onError={setError}
              groups={[
                {
                  title: "12 weeks",
                  options: [
                    { label: "This 12W", go: () => toCycle(moving, currentId) },
                    { label: "Next 12W", go: async () => toCycle(moving, nextId ?? (await openNext()).id) },
                  ],
                },
                {
                  title: "Your week",
                  options: [
                    { label: "This week", go: () => d.toWeek(moving, 0) },
                    { label: "Next week", go: () => d.toWeek(moving, 1) },
                  ],
                },
              ]}
            />
          ) : null}
          {error ? <Text style={s.error}>{error}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

/** The quarter's focus theme — one line to keep in view for the whole 12 weeks. */
function QuarterTheme({ id }: { id: string }) {
  const d = useDocument<"quarters", { theme: string; themeDone: boolean }>({
    table: "quarters",
    keyColumn: "id",
    keyValue: id,
    conflictColumns: "id",
    // The cycle row always exists: save with UPDATE. (An upsert has no start date and is refused.)
    updateOnly: true,
    fromRow: (r) => ({ theme: r?.theme ?? "", themeDone: !!r?.theme_done }),
    toRow: (t) => ({ theme: t.theme, theme_done: t.themeDone }),
  });
  return (
    <FocusCard label="Focus this quarter">
      <FocusInput
        value={d.doc.theme}
        onChangeText={(theme) => d.patch({ theme })}
        done={d.doc.themeDone}
        onDone={(themeDone) => d.patch({ themeDone })}
        placeholder="The one thing these 12 weeks are about…"
      />
    </FocusCard>
  );
}

/** The "one thing to try" from each monthly check-in in this cycle, side by side. */
function MonthlyThreads({ start, end }: { start: Date; end: Date }) {
  const { checkins } = useCheckinsBetween(monthKey(start), monthKey(end));
  const things = checkins.filter((c) => c.try_next.trim());
  if (!things.length) return null;
  return (
    <View style={{ maxWidth: 640, marginBottom: space.xl }}>
      <SectionLabel>Your monthly one things</SectionLabel>
      <View style={{ gap: 6 }}>
        {things.map((c) => (
          <Text key={c.month} style={s.thread}>
            <Text style={s.threadMonth}>{format(fromISO(c.month), "MMMM")}  </Text>
            {c.try_next.trim()}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Water and bowel movements so far in these 12 weeks (only what's turned on in Settings). */
function BodyTotals({ start }: { start: string }) {
  const { settings } = useSettings();
  const on = settings.trackWater || settings.trackBowel;
  const t = useBodyTotals(start, on);
  if (!on || !t.ready) return null;
  return (
    <View style={{ maxWidth: 640, marginBottom: space.xl }}>
      <SectionLabel>Your body, these 12 weeks</SectionLabel>
      <View style={{ gap: 6 }}>
        {settings.trackWater ? <Text style={s.thread}>You drank {waterLabel(t.waterMl, settings.waterUnit)} of water.</Text> : null}
        {settings.trackBowel ? <Text style={s.thread}>You had {bowelLabel(t.bowel)}.</Text> : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  firstIntro: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: colors.mutedForeground, marginBottom: space.lg, maxWidth: 720 },
  dumpAdd: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: space.sm },
  dumpChip: { borderWidth: 1, borderColor: colors.rule, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10 },
  dumpChipOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  dumpChipText: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.ink },
  dumpChipTextOn: { color: colors.paper },
  planningNote: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.gold, marginBottom: space.md },
  moreBtn: { marginLeft: "auto", paddingVertical: 4 },
  listFoot: { flexDirection: "row", alignItems: "center", marginTop: space.xs },
  moreText: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.6, color: colors.gold },
  toggle: { flexDirection: "row", alignItems: "center", gap: 2 },
  toggleCount: { fontFamily: fonts.sans, fontSize: 11, color: colors.mutedForeground, fontVariant: ["tabular-nums"] },
  schedule: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 0.6, color: colors.gold },
  titleRight: { flexDirection: "row", alignItems: "center", gap: space.md, flexWrap: "wrap", justifyContent: "flex-end" },
  // Phones: the dates on their own line from the left, the buttons side by side below.
  titleRightPhone: { justifyContent: "flex-start", gap: space.sm },
  fullRow: { width: "100%" },
  // The dump: one line when folded; the dashed box only when open.
  dump: { marginTop: space.xl },
  dumpOpen: { borderWidth: 1, borderStyle: "dashed", borderColor: colors.gold, borderRadius: 4, padding: space.lg, gap: space.sm },
  dumpToggle: { flexDirection: "row", alignItems: "center", gap: 8, alignSelf: "flex-start", paddingVertical: 4 },
  dumpTitle: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2.4, textTransform: "uppercase", color: colors.mutedForeground },
  dumpCount: { fontFamily: fonts.sans, fontSize: 11, color: colors.gold, fontVariant: ["tabular-nums"] },
  leftovers: { borderWidth: 1, borderStyle: "dashed", borderColor: colors.gold, borderRadius: 4, padding: space.lg, marginBottom: space.xl },
  leftRow: { flexDirection: "row", alignItems: "center", gap: space.md, flexWrap: "wrap", paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: colors.rule },
  leftArea: { width: 150, fontFamily: fonts.sans, fontSize: 10, letterSpacing: 1.6, textTransform: "uppercase", color: colors.mutedForeground },
  leftText: { flex: 1, minWidth: 160, fontFamily: fonts.sans, fontSize: 15, color: colors.ink },
  leftBody: { flex: 1, minWidth: 160 },
  leftTextInner: { fontFamily: fonts.sans, fontSize: 15, color: colors.ink },
  leftMeta: { fontSize: 12, color: colors.mutedForeground },
  leftActions: { flexDirection: "row", alignItems: "center", gap: space.sm },
  error: { fontFamily: fonts.sans, fontSize: 12, color: colors.destructive },
  cols: { flexDirection: "row", gap: space.lg },
  // Stacked (phone): room before the next area's title.
  col: { minWidth: 0, marginBottom: space.lg },
  colWide: { flex: 1, flexBasis: 0, minWidth: 0 },
  goalRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  goalText: { flex: 1 },
  goalActions: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 28,
    backgroundColor: colors.paper,
    ...(Platform.OS === "web" ? ({ backgroundColor: "transparent", backgroundImage: `linear-gradient(to right, transparent, ${colors.paper} 24px)` } as object) : null),
  },
  steps: { marginLeft: 26, gap: 6, marginBottom: 4 },
  done: { textDecorationLine: "line-through", color: colors.mutedForeground },
  postponed: { color: colors.mutedForeground },
  nextTag: { fontFamily: fonts.sans, fontSize: 9, letterSpacing: 1.4, textTransform: "uppercase", color: colors.gold, borderWidth: 1, borderColor: colors.gold, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  icon: { fontFamily: fonts.sans, fontSize: 14, color: colors.mutedForeground, opacity: 0.5 },
  thread: { fontFamily: fonts.displayItalic, fontSize: 19, lineHeight: 25, color: colors.ink },
  threadMonth: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  x: { fontFamily: fonts.sans, fontSize: 11, color: colors.mutedForeground },
});
