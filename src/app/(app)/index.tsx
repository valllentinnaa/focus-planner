import { addDays, addWeeks, format } from "date-fns";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { type ComponentRef, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSettings } from "@/data/profile";
import { useCurrentQuarter } from "@/data/quarter";
import { useWeek } from "@/data/week";
import { useDaily, useDailyWeek } from "@/data/daily";
import { useWeekTasks, useTaskOps, type TaskOps } from "@/data/tasks";
import { providerOf, useCalendarEvents, useCalendarOps, useCalendarStatus } from "@/data/calendar";
import type { DayEvent } from "@/lib/calendar-events";
import { CalendarEventRow, EventsLoading } from "@/components/calendar-event";
import { ShoppingLine } from "@/components/shopping-line";
import { CheckinDateLine } from "@/components/checkin/checkin-date-line";
import {
  blankRowsFor,
  eventRoomFor,
  foldLabel,
  pickEvents,
  pickTasks,
  taskRoomFor,
} from "@/lib/day-box";
import { asAgendaMeal, dayAgenda, isAgendaMeal } from "@/lib/task-time";
import type { FoodItemRow, TaskRow } from "@/lib/database.types";
import { multiDayState } from "@/lib/multi-day";
import { cycleWeek, cycleWeekLabel } from "@/lib/cycle-weeks";
import { fromISO, mondayOf, toISO, weekKey } from "@/lib/dates";
import { useCompletedWeeks } from "@/data/cycle-weeks";
import { claimLaunchOpening, launchDestination } from "@/lib/planner-opening";
import { AREAS, AREA_LABELS } from "@/lib/tasks";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { PageTitle, Screen, SwipePager, useIsWide, useScreenScroll } from "@/components/screen";
import { DateNav } from "@/components/date-nav";
import { BlankRows, GhostButton, RuleInput, SectionLabel } from "@/components/ui";
import { TaskItem } from "@/components/task-item";
import { MealRow } from "@/components/meal-row";
import { useMeals } from "@/data/food";
import { FocusLink, WeekFocus } from "@/components/week-focus";
import { canChangeFocus, resolveFocus } from "@/lib/week-focus";
import { DropZone, GripSpace } from "@/components/drag";
import { HabitPlanRow } from "@/components/habit-plan";
import { useHabitsToPlace } from "@/data/habits";
import { NewWeekDialog } from "@/components/new-week-dialog";
import { Starting12w } from "@/components/starting-12w";
import { ClipboardNudge } from "@/components/clipboard-nudge";
import { CheckinNudge } from "@/components/checkin/nudge";
import { First12wCard } from "@/components/first-12w";
import { FriendsSharedLine } from "@/components/checkin/friends-shared";
import { WeekReview } from "@/components/week-review";
import {
  canReopenWeek,
  completeWeekButton,
  openOnLastWeek,
  planWeekTarget,
  weekBefore,
  weekSummary,
} from "@/lib/week-review";
import { CompleteLastWeek } from "@/components/complete-last-week";
import { AwayStrip, VacationBadge, VacationSuggest, WelcomeBack } from "@/components/away-panels";
import { useAway } from "@/data/away";

const NO_TASKS: TaskRow[] = [];

/** Rows a life-area list shows before folding the rest into "+N more". */
const AREA_VISIBLE = 5;

const DAY_LABELS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function WeekScreen() {
  const router = useRouter();
  const wide = useIsWide();
  const { settings, loading: settingsLoading } = useSettings();
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  // Life areas whose done items are unfolded ("✓ N done ▸").
  const [showDone, setShowDone] = useState<Set<string>>(() => new Set());
  // "+ From my 12W": the new-week picker, any time.
  const [pickFrom12w, setPickFrom12w] = useState(false);
  const setWeekStartState = (d: Date) => setWeekStart(mondayOf(d));
  const key = weekKey(weekStart);
  // Vacation mode: away for most of this week → the simple week (one list, no focus or areas).
  const away = useAway();
  // In the current week, a vacation that has already ended no longer makes it simple (you're back;
  // "Welcome back" offers planning instead). Past weeks keep it, future weeks show it ahead.
  const nowISO = toISO(new Date());
  const thisMonday = weekKey(new Date());
  const ended = (p: { end_date: string | null }) => key === thisMonday && !!p.end_date && p.end_date < nowISO;
  const rawAwayWeek = away.week(key);
  const awayWeekPeriod = rawAwayWeek && !ended(rawAwayWeek) ? rawAwayWeek : null;
  const awayStripPeriod = away.periods.find((p) => p.start_date <= toISO(addDays(fromISO(key), 6)) && (p.end_date ?? "9999-12-31") >= key && !ended(p)) ?? null;
  const awayNow = !!away.now;

  const { doc, patch, loading: weekLoading } = useWeek(key);
  const { tasks: weekTasks, loading: tasksLoading } = useWeekTasks(key);
  // While the new-week prompt is up, the page behind it is the new week as a blank page.
  const [freshWeek, setFreshWeek] = useState(false);
  const tasks = freshWeek ? NO_TASKS : weekTasks;
  // Times-based habits from the 12W plan, to place on days (Personal Development).
  const habitsToPlace = useHabitsToPlace(key);
  const ops = useTaskOps();
  const { quarter } = useCurrentQuarter();
  const todayISO = toISO(new Date());

  // Opening the app: last week first if it was planned but never completed (once a day, with the
  // "Complete week" button highlighted); otherwise on a phone, Today first when it's enabled; on a
  // computer, the Week (only on launch — tapping Week stays here, and a reload keeps you where you were).
  const [lastKey] = useState(() => weekBefore(weekKey(new Date())));
  const lastWeek = useWeek(lastKey);
  const lastTasks = useWeekTasks(lastKey);
  const resolved = useRef(false);
  useEffect(() => {
    if (resolved.current || settingsLoading || lastWeek.loading || lastTasks.pending) return;
    const today = toISO(new Date());
    const goBack = openOnLastWeek(
      lastWeek.doc.reviewSeen,
      lastTasks.tasks.some((t) => t.text.trim()),
      readShownOn(),
      today,
    );
    // Going back needs the server's answer: the copy saved on this device can be from before the
    // week was completed somewhere else (e.g. on the phone).
    if (goBack && !lastWeek.fresh) return;
    resolved.current = true;
    if (!claimLaunchOpening()) return;
    if (goBack) {
      writeShownOn(today);
      // A one-time launch decision that waits for last week's data, so it can't be set up front.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWeekStart(fromISO(lastKey));
      return;
    }
    if (launchDestination(settings.showDaily, wide) === "today") router.replace("/today");
  }, [
    settingsLoading,
    settings.showDaily,
    wide,
    router,
    lastWeek.loading,
    lastWeek.fresh,
    lastWeek.doc.reviewSeen,
    lastTasks.pending,
    lastTasks.tasks,
    lastKey,
  ]);

  // Otherwise: today's box is in view straight away, without scrolling for it.
  const todayBox = useRef<ComponentRef<typeof View>>(null);
  const showToday = !settingsLoading && !tasksLoading && key === weekKey(new Date());

  // Week N of 12 counts completed weeks (a skipped week doesn't count).
  const completedWeeks = useCompletedWeeks(quarter?.start_date);
  const cw = quarter
    ? cycleWeek(key, quarter.start_date, completedWeeks.weeks, weekKey(new Date()))
    : null;
  const qWeek = cw?.kind === "week" ? cw.n : null;
  const weekLabel = cw ? cycleWeekLabel(cw) : null;

  // "Complete week": the week's celebration, then on to planning the next week.
  // (?review=1 opens the celebration any time, just to look again.)
  const params = useLocalSearchParams<{ review?: string; started?: string }>();
  // Just started a 12W (?started=<first Monday>): a short message, then the first week. The 12W
  // picker opens only when week 1 is still ahead (started on a weekend) or it's its Monday: started
  // mid-week, you're already in week 1, so nothing asks you to start or plan it again.
  const [starting, setStarting] = useState(false);
  useEffect(() => {
    if (!params.started) return;
    resolved.current = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a one-off jump, driven by the link
    setWeekStart(mondayOf(fromISO(params.started)));
    setStarting(true);
    const plan = params.started > toISO(mondayOf(new Date())) || new Date().getDay() === 1;
    const t = setTimeout(() => {
      setStarting(false);
      if (plan) setPickFrom12w(true);
      router.setParams({ started: undefined });
    }, 1800);
    return () => clearTimeout(t);
  }, [params.started, router]);
  const nextKey = weekKey(addWeeks(weekStart, 1));
  const nextWeek = useWeekTasks(nextKey);
  // "Start planning" (Sat–Mon): the 12W picker opens only when you ask for it.
  const planTarget = planWeekTarget(new Date());
  const planWeek = useWeek(planTarget ?? key);
  const showPlan =
    !!planTarget &&
    !!quarter &&
    !planWeek.loading &&
    !planWeek.doc.promptDismissed &&
    !away.week(planTarget);
  const [planFor, setPlanFor] = useState<string | null>(null);
  const planWeekFor = (target: string) => {
    setWeekStart(fromISO(target));
    setPlanFor(target);
  };
  const startPlanning = () => {
    if (planTarget) planWeekFor(planTarget);
  };
  const thisWeekKey = weekKey(new Date());
  const [completing, setCompleting] = useState(false);
  const [replayClosed, setReplayClosed] = useState(false);
  const replay = params.review === "1" && !replayClosed;
  const reviewOpen = !tasksLoading && (completing || replay);
  const completeButtonRaw = completeWeekButton(
    new Date(),
    key,
    weekKey(new Date()),
    doc.reviewSeen,
  );
  // Away: no red "Complete week" nudge (you can still complete it).
  const completeButton =
    completeButtonRaw === "highlight" && away.week(key) ? "show" : completeButtonRaw;
  const closeReview = () => {
    setReplayClosed(true);
    if (!completing) return;
    setCompleting(false);
    if (!doc.reviewSeen) {
      patch({ reviewSeen: true });
      completedWeeks.mark(key, true);
    }
    setWeekStartState(addWeeks(weekStart, 1));
    // On to planning the next week: its 12W picker.
    setPlanFor(weekKey(addWeeks(weekStart, 1)));
  };
  const weekEnd = useMemo(() => addDays(weekStart, 6), [weekStart]);
  const calendar = useCalendarEvents(key, toISO(weekEnd));
  const calendarOps = useCalendarOps();
  const calendarStatus = useCalendarStatus();
  // One request for the week's journal entries instead of one per day box.
  const dailyWeek = useDailyWeek(key);
  const meals = useMeals(key, settings.showFood);

  const byArea = useMemo(() => {
    const m: Record<string, TaskRow[]> = { personal: [], work: [], development: [] };
    // Also when scheduled to a day. A habit put on a day isn't listed here: its "dance ×2" row is.
    for (const t of tasks) if (t.area && !t.habit_id) m[t.area]!.push(t);
    return m;
  }, [tasks]);
  const loose = useMemo(() => tasks.filter((t) => !t.area && !t.task_date), [tasks]);
  // Days of multi-day list items ("limfni ×3"), by list item.
  const kidsOf = useMemo(() => {
    const m = new Map<string, TaskRow[]>();
    for (const t of tasks) if (t.parent_id) m.set(t.parent_id, [...(m.get(t.parent_id) ?? []), t]);
    return m;
  }, [tasks]);
  const byDay = useMemo(() => {
    const m: Record<string, TaskRow[]> = {};
    for (const t of tasks) if (t.task_date) (m[t.task_date] ??= []).push(t);
    return m;
  }, [tasks]);

  const weekFocus = resolveFocus(
    { focus: doc.focus, focusTaskId: doc.focusTaskId, focusDone: doc.focusDone },
    tasks,
  );
  const focusLink = {
    focusTaskId: weekFocus.task?.id ?? null,
    canChange: canChangeFocus(weekFocus),
    makeFocus: (t: TaskRow) => patch({ focusTaskId: t.id, focus: t.text, focusDone: false }),
  };

  return (
    // Task rows read this to show ★ and offer "Make this the week's focus".
    <FocusLink.Provider value={focusLink}>
      <Screen>
        {reviewOpen ? (
          <WeekReview
            weekNo={qWeek}
            summary={weekSummary(tasks, key)}
            nextWeekEmpty={!nextWeek.loading && !nextWeek.tasks.some((t) => t.text.trim())}
            onPlanNext={() => {
              if (!completing) setWeekStartState(addWeeks(weekStart, 1));
              closeReview();
            }}
            onClose={closeReview}
          />
        ) : null}
        {starting ? (
          <Starting12w
            ahead={key > thisWeekKey}
            weekLabel={`Week 1 · ${format(weekStart, "MMM d")} – ${format(addDays(weekStart, 6), "MMM d")}`}
          />
        ) : null}
        {/* The 12W picker for a new week: from "Plan next week" or after completing a week (not on its
          own, so planning a day ahead isn't interrupted). "+ From my 12W" opens it any time. */}
        <NewWeekDialog
          key={key}
          weekStart={weekStart}
          // Not before this week's own row has loaded: until then it reads as "not dismissed".
          enabled={planFor === key && !weekLoading && !doc.promptDismissed}
          manual={pickFrom12w}
          onCloseManual={() => setPickFrom12w(false)}
          onDismiss={() => {
            patch({ promptDismissed: true });
            setPlanFor(null);
          }}
          onOpenChange={setFreshWeek}
          onApply={(lines) => {
            if (!pickFrom12w) {
              patch({ promptDismissed: true });
              setPlanFor(null);
            }
            (Object.keys(lines) as (keyof typeof lines)[]).forEach((area) => {
              lines[area].forEach((text, i) =>
                ops.add({ kind: "area", area }, key, text, byArea[area]!.length + i, {
                  focus: false,
                }),
              );
            });
          }}
        />

        <PageTitle
          eyebrow={weekLabel ?? "Week"}
          badge={awayWeekPeriod ? <VacationBadge kind={awayWeekPeriod.kind} countries={awayWeekPeriod.countries ?? []} /> : undefined}
          title="Focus Plan"
          right={
            <View style={s.titleRight}>
              <DateNav
                printable
                label={`${format(weekStart, "MMM d")}  →  ${format(weekEnd, "MMM d, yyyy")}`}
                isoValue={key}
                onPrev={() => setWeekStartState(addWeeks(weekStart, -1))}
                onNext={() => setWeekStartState(addWeeks(weekStart, 1))}
                onPick={(iso) => setWeekStartState(mondayOf(fromISO(iso)))}
              />
              <View style={s.weekButtons}>
              {/* This week ⇄ next week, like This 12W ⇄ Next 12W. */}
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setWeekStart(
                    key === thisWeekKey ? addWeeks(fromISO(thisWeekKey), 1) : fromISO(thisWeekKey),
                  )
                }
                style={({ pressed }) => [s.complete, pressed && { opacity: 0.6 }]}
              >
                <Text style={s.completeText}>
                  {key === thisWeekKey ? "Next week →" : "← This week"}
                </Text>
              </Pressable>
              {showPlan ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={startPlanning}
                  style={({ pressed }) => [s.complete, s.planOn, pressed && { opacity: 0.6 }]}
                >
                  <Text style={[s.completeText, s.planTextOn]}>Start planning</Text>
                </Pressable>
              ) : null}
              {completeButton !== "hidden" ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setCompleting(true)}
                  style={({ pressed }) => [
                    s.complete,
                    completeButton === "highlight" && s.completeOn,
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <Text
                    style={[s.completeText, completeButton === "highlight" && s.completeTextOn]}
                  >
                    Complete week
                  </Text>
                </Pressable>
              ) : null}
              {canReopenWeek(key, weekKey(new Date()), doc.reviewSeen) ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Reopen this week"
                  onPress={() => {
                    patch({ reviewSeen: false });
                    completedWeeks.mark(key, false);
                  }}
                  hitSlop={8}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    s.reopen,
                    (pressed || hovered) && { opacity: 1 },
                  ]}
                >
                  <Text style={s.reopenText}>Reopen week</Text>
                </Pressable>
              ) : null}
              </View>
            </View>
          }
        />

        <RevealOnce target={todayBox} when={showToday} />
        {awayStripPeriod ? <AwayStrip period={awayStripPeriod} /> : null}
        {key === thisWeekKey && !awayNow ? <VacationSuggest /> : null}
        {key === thisWeekKey ? <WelcomeBack onPlan={() => planWeekFor(thisWeekKey)} /> : null}
        {awayNow ? null : <First12wCard />}
        {key === thisWeekKey && !awayNow && !away.week(lastKey) ? (
          <CompleteLastWeek
            weekKey={lastKey}
            open={
              !lastWeek.loading &&
              !lastWeek.doc.reviewSeen &&
              lastTasks.tasks.some((t) => t.text.trim())
            }
            onComplete={() => {
              setWeekStart(fromISO(lastKey));
              setCompleting(true);
            }}
          />
        ) : null}
        {awayNow ? null : <CheckinNudge />}
        <FriendsSharedLine />
        <ClipboardNudge />

        {quarter?.theme?.trim() && !awayWeekPeriod ? (
          <Link href="/quarter" asChild>
            <Pressable style={s.themeReminder}>
              <Text style={s.themeReminderLabel}>Focus this quarter</Text>
              <Text style={s.themeReminderText}>{quarter.theme.trim()}</Text>
            </Pressable>
          </Link>
        ) : null}

        {/* Google stopped accepting the sign-in: one tap goes straight to Google to sign in again. */}
        {calendar.errors.some((e) => e.error === "reconnect") ? (
          <Pressable
            onPress={() => {
              // Back to the service that stopped (Google or Microsoft), on that account.
              const email = calendar.errors.find((e) => e.error === "reconnect")?.account;
              void calendarOps.connect({ email, provider: providerOf(calendarStatus.accounts, email) }).catch(() => undefined);
            }}
            accessibilityRole="button"
          >
            <Text style={s.calendarWarning}>
              Your calendar stopped syncing — tap to reconnect ↗
            </Text>
          </Pressable>
        ) : calendar.errors.length ? (
          <Text style={s.calendarWarning}>{calendarProblem(calendar.errors)}</Text>
        ) : null}

        <SwipePager
          labels={["Week list", "The week"]}
          initialPage={1}
          ratios={[35, 65]}
          // Phone: Week list ← the week ← Today, one strip — swiping on past the week opens Today.
          onPastEnd={settings.showDaily ? () => router.push("/today") : undefined}
        >
          <View style={{ gap: space.xl }}>
            {awayWeekPeriod ? (
              // Vacation: one list for the week (items keep their area, the list just isn't split).
              <View>
                <SectionLabel>Your list</SectionLabel>
                <View style={{ gap: 4 }}>
                  {[...AREAS.flatMap((a) => byArea[a]!), ...loose].map((t) => (
                    <TaskItem
                      key={t.id}
                      task={t}
                      ops={ops}
                      draggable
                      showDay
                      kids={kidsOf.get(t.id)}
                    />
                  ))}
                  <BlankRows
                    count={3}
                    startOnType
                    lead={<GripSpace />}
                    onWrite={(text, focus) =>
                      ops.add({ kind: "loose" }, key, text, loose.length, { focus })
                    }
                  />
                </View>
              </View>
            ) : null}
            {awayWeekPeriod ? null : (
              <>
                {/* Focus of the week sits at the top of the left side; the right side is all day boxes. */}
                <WeekFocus
                  doc={freshWeek ? { ...doc, focus: "", focusTaskId: null, focusDone: false } : doc}
                  patch={patch}
                  tasks={tasks}
                  ops={ops}
                />
                <GhostButton
                  onPress={() => setPickFrom12w(true)}
                  style={{ alignSelf: "flex-start", marginBottom: -space.md }}
                >
                  + From my 12W
                </GhostButton>
                {AREAS.map((area) => (
                  <DropZone
                    key={area}
                    id={`area-${area}`}
                    onDrop={(t) => ops.move(t, { kind: "area", area })}
                    style={s.zone}
                    highlightStyle={s.zoneActive}
                  >
                    <SectionLabel>{AREA_LABELS[area]}</SectionLabel>
                    <View style={{ gap: 4 }}>
                      {area === "personal" && settings.showFood ? (
                        <ShoppingLine weekStart={key} />
                      ) : null}
                      {area === "personal" && !freshWeek ? (
                        <CheckinDateLine
                          weekStart={key}
                          onAdd={(text) =>
                            ops.add({ kind: "area", area: "personal" }, key, text, 0)
                          }
                        />
                      ) : null}
                      {(() => {
                        // Open first, then done; the first 5 show and the rest fold into "+N more".
                        // A new item pushes the last shown one into the fold.
                        const habitRow = ({
                          habit,
                          left,
                          target,
                          done,
                          period,
                        }: (typeof habitsToPlace)[number]) => (
                          <HabitPlanRow
                            key={habit.id}
                            habit={habit}
                            left={left}
                            target={target}
                            done={done}
                            period={period}
                            weekStart={key}
                            ops={ops}
                          />
                        );
                        const taskRow = (t: TaskRow) => (
                          <TaskItem
                            key={t.id}
                            task={t}
                            ops={ops}
                            draggable
                            showDay
                            kids={kidsOf.get(t.id)}
                          />
                        );
                        const habits = area === "development" && !freshWeek ? habitsToPlace : [];
                        const list = byArea[area]!;
                        // A multi-day item with nothing left (days ticked or passed) counts as done.
                        const isDone = (t: TaskRow) => {
                          const k = kidsOf.get(t.id);
                          return k?.length ? multiDayState(t, k, todayISO).done : t.done;
                        };
                        const rows = [
                          ...habits.filter((h) => !h.done).map(habitRow),
                          ...list.filter((t) => !isDone(t)).map(taskRow),
                          ...habits.filter((h) => h.done).map(habitRow),
                          ...list.filter(isDone).map(taskRow),
                        ];
                        const open = showDone.has(area);
                        const hidden = rows.filter(
                          (r, i) => i >= AREA_VISIBLE && !ops.recent.has(String(r.key)),
                        ).length;
                        return (
                          <>
                            {/* Lines written just now always show (even past the fold), so typing never jumps out of sight. */}
                            {open
                              ? rows
                              : rows.filter(
                                  (r, i) => i < AREA_VISIBLE || ops.recent.has(String(r.key)),
                                )}
                            <BlankRows
                              count={Math.max(1, AREA_VISIBLE - rows.length)}
                              startOnType
                              lead={<GripSpace />}
                              onWrite={(text, focus) =>
                                ops.add({ kind: "area", area }, key, text, list.length, { focus })
                              }
                            />
                            {hidden ? (
                              <Pressable
                                onPress={() =>
                                  setShowDone((cur) => {
                                    const next = new Set(cur);
                                    if (open) next.delete(area);
                                    else next.add(area);
                                    return next;
                                  })
                                }
                                accessibilityRole="button"
                                accessibilityState={{ expanded: open }}
                                style={({ pressed }) => [s.doneToggle, pressed && { opacity: 0.6 }]}
                              >
                                <Text style={s.moreText}>
                                  {open ? "Show less ↑" : `+${hidden} more →`}
                                </Text>
                              </Pressable>
                            ) : null}
                          </>
                        );
                      })()}
                    </View>
                  </DropZone>
                ))}
                {loose.length ? (
                  <View>
                    <SectionLabel>This week · unscheduled</SectionLabel>
                    <View style={{ gap: 4 }}>
                      {loose.map((t) => (
                        <TaskItem key={t.id} task={t} ops={ops} />
                      ))}
                    </View>
                  </View>
                ) : null}
              </>
            )}
          </View>

          <View>
            <View style={s.grid}>
              {DAY_LABELS.map((label, i) => {
                const date = addDays(weekStart, i);
                const iso = toISO(date);
                return (
                  <DayBox
                    away={!!awayWeekPeriod}
                    key={label}
                    label={label}
                    iso={iso}
                    isToday={iso === todayISO}
                    markRef={iso === todayISO ? todayBox : undefined}
                    tasks={byDay[iso] ?? []}
                    events={freshWeek ? [] : (calendar.byDay[iso] ?? [])}
                    eventsLoading={calendar.loading}
                    onRemoveEvent={calendarOps.hide}
                    meals={settings.showFood && !freshWeek ? (meals.byDay[iso] ?? []) : []}
                    onMealDone={meals.setDone}
                    onMealTime={meals.setTime}
                    onMealText={meals.setText}
                    onMealOff={meals.unplan}
                    onMealMove={meals.moveTo}
                    journalReady={dailyWeek.loaded}
                    ops={ops}
                    weekStart={key}
                    wide={wide}
                    onOpen={() => router.push({ pathname: "/today", params: { date: iso } })}
                  />
                );
              })}
            </View>
          </View>
        </SwipePager>
      </Screen>
    </FocusLink.Provider>
  );
}

/** The current time, refreshed every minute (only while it matters, e.g. for today's box). */
function useMinuteClock(active: boolean) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

/** A day box: its focus line (shared with the Daily journal) and its scheduled tasks. */
/** Scrolls the page to `target` once, the first time `when` is true (once per visit). */
function RevealOnce({
  target,
  when,
}: {
  target: React.RefObject<ComponentRef<typeof View> | null>;
  when: boolean;
}) {
  const { reveal } = useScreenScroll();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !when) return;
    done.current = true;
    const t = setTimeout(() => reveal(target.current), 120); // let the boxes lay out first
    return () => clearTimeout(t);
  }, [when, reveal, target]);
  return null;
}

function DayBox({
  away,
  label,
  iso,
  isToday,
  markRef,
  tasks,
  events,
  eventsLoading,
  onRemoveEvent,
  meals,
  onMealDone,
  onMealTime,
  onMealText,
  onMealOff,
  onMealMove,
  journalReady,
  ops,
  weekStart,
  wide,
  onOpen,
}: {
  away?: boolean;
  label: string;
  iso: string;
  isToday: boolean;
  /** Marks this box so the page can scroll to it (today). */
  markRef?: React.RefObject<ComponentRef<typeof View> | null>;
  tasks: TaskRow[];
  events: DayEvent[];
  eventsLoading: boolean;
  onRemoveEvent: (key: string) => void;
  /** Cooking-list items planned for this day (Food). */
  meals: FoodItemRow[];
  onMealDone: (id: string, done: boolean) => void;
  onMealTime: (id: string, time: string | null) => void;
  onMealText: (id: string, text: string) => void;
  /** Take a meal off this day (it stays on the cooking list). */
  onMealOff: (id: string) => void;
  onMealMove: (id: string, date: string) => void;
  /** The week's journal entries are in the cache (useDailyWeek). */
  journalReady: boolean;
  ops: TaskOps;
  weekStart: string;
  wide: boolean;
  onOpen: () => void;
}) {
  const day = useDaily(iso, journalReady);
  const now = useMinuteClock(isToday);
  // Events (3, or more if there's room — see pickEvents) and tasks, in time order ("14:00 …"), then planned meals —
  // 6 lines in all, so a busy past day doesn't make its row of boxes tall. Finished things fold first.
  const ev = pickEvents(events, isToday, now, eventRoomFor(tasks.length + meals.length));
  const room = taskRoomFor(ev.shown.length);
  const tk = pickTasks(tasks, room, (t) => ops.recent.has(t.id));
  const shownMeals = meals.slice(0, Math.max(0, room - tk.shown.length));
  const hiddenMeals = meals.length - shownMeals.length;
  const hidden = ev.hidden + tk.hidden + hiddenMeals;
  const hiddenOpen =
    ev.hidden + tk.hiddenOpen + meals.slice(shownMeals.length).filter((m) => !m.done).length;
  const fit = {
    shown: dayAgenda(ev.shown, [...tk.shown, ...shownMeals.map(asAgendaMeal)]),
    hidden,
  };
  return (
    <DropZone
      id={`day-${iso}`}
      onDrop={(t) => ops.move(t, { kind: "day", date: iso })}
      style={[s.dayBox, s.dayBoxCol, !wide && s.dayBoxColNarrow, isToday && s.dayBoxToday, away && s.dayBoxAway]}
      highlightStyle={s.dayBoxDrop}
    >
      {markRef ? <View ref={markRef} /> : null}
      {/* Only the day's name and date open the day; the rest of the box is for writing. */}
      <Pressable
        style={s.dayHead}
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`Open ${label}`}
        hitSlop={6}
      >
        <Text style={s.dayName}>
          {label}
          {isToday ? <Text style={{ color: colors.gold }}> ↗</Text> : null}
        </Text>
        <Text style={s.dayDate}>{format(fromISO(iso), "MMM d").toUpperCase()}</Text>
      </Pressable>
      {away ? null : (
        <RuleInput
          italicGold
          value={day.doc.focus}
          onChangeText={(v) => day.patch({ focus: v })}
          placeholder="focus…"
          style={{ fontSize: 14, marginBottom: 6 }}
        />
      )}
      {eventsLoading ? <EventsLoading /> : null}
      <View style={{ gap: 2 }}>
        {fit.shown.map((item) =>
          item.kind === "event" ? (
            <CalendarEventRow
              key={item.event.key}
              event={item.event}
              day={iso}
              onRemove={onRemoveEvent}
              hideTime={!wide}
            />
          ) : isAgendaMeal(item.task) ? (
            <MealRow
              key={item.task.id}
              meal={item.task}
              compact
              onDone={(done) => onMealDone(item.task.id, done)}
              onTime={(t) => onMealTime(item.task.id, t)}
              onText={(t) => onMealText(item.task.id, t)}
              onRemove={() => onMealOff(item.task.id)}
              onMove={(d) => onMealMove(item.task.id, d)}
              hideTime={!wide}
              lead={<GripSpace />}
            />
          ) : (
            <TaskItem
              key={item.task.id}
              task={item.task}
              ops={ops}
              compact
              draggable
              inDay
              hideTime={!wide}
            />
          ),
        )}
        {/* Always room to write a new task. */}
        <BlankRows
          count={blankRowsFor(ev.shown.length + tk.shown.length + shownMeals.length)}
          size={16}
          startOnType
          lead={<GripSpace />}
          onWrite={(text, focus) =>
            ops.add({ kind: "day", date: iso }, weekStart, text, tasks.length, { focus })
          }
        />
      </View>
      {/* Footer: add on the left; what's folded away (opens the day) on the right. */}
      <View style={s.foot}>
        <View />
        {fit.hidden ? (
          <Pressable
            onPress={onOpen}
            hitSlop={6}
            style={s.more}
            accessibilityRole="button"
            accessibilityLabel={`${foldLabel(fit.hidden, hiddenOpen)} on ${label}. Open the day`}
          >
            <Text style={s.moreText}>{foldLabel(fit.hidden, hiddenOpen)} →</Text>
          </Pressable>
        ) : null}
      </View>
    </DropZone>
  );
}

/** One line saying which calendar had trouble (by name), instead of a vague warning. */
function calendarProblem(errors: { error: string; calendar?: string; account: string }[]) {
  const names = (kind: string) => [
    ...new Set(
      errors
        .filter((e) => e.error === kind)
        .map((e) => (e.calendar ? `“${e.calendar}”` : e.account)),
    ),
  ];
  const gone = names("gone");
  const failed = names("failed");
  if (gone.length)
    return `${gone.join(", ")} ${gone.length > 1 ? "aren't" : "isn't"} in your calendar anymore, so ${gone.length > 1 ? "they've" : "it's"} been switched off here.`;
  return `${failed.join(", ")} couldn't load right now — it'll try again.`;
}

// Which day the app last opened on an unfinished last week (so it does that once a day).
const SHOWN_KEY = "fp.lastWeekShown";
function readShownOn(): string | null {
  try {
    return globalThis.localStorage?.getItem(SHOWN_KEY) ?? null;
  } catch {
    return null;
  }
}
function writeShownOn(iso: string) {
  try {
    globalThis.localStorage?.setItem(SHOWN_KEY, iso);
  } catch {
    // Storage unavailable: it may show again today, nothing worse.
  }
}

const s = StyleSheet.create({
  doneToggle: { alignSelf: "flex-end", paddingVertical: 4 },
  titleRight: { gap: space.sm, alignItems: "flex-start" },
  // Next week, Start planning, Complete week: side by side.
  weekButtons: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  // "Complete week": burgundy outline; filled burgundy when it's time (Sunday, or last week left open).
  // "Reopen week": quiet text in the Complete week spot, for a week completed too early.
  reopen: { alignSelf: "flex-end", paddingVertical: 6, paddingHorizontal: 2, opacity: 0.7 },
  reopenText: {
    fontFamily: fonts.sansMedium,
    fontSize: 10,
    letterSpacing: 2,
    textTransform: "uppercase",
    color: colors.mutedForeground,
  },
  // Right edge lined up with the day boxes below.
  // Neutral like the other buttons; burgundy and filled only when it's time (Sunday, or last week left open).
  complete: {
    alignSelf: "flex-end",
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 14,
  },
  completeOn: { backgroundColor: colors.wineFill, borderColor: colors.wineLine },
  // Filled gold, like the Today button.
  planOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  planTextOn: { color: colors.paper },
  completeText: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 2,
    textTransform: "uppercase",
    color: colors.ink,
  },
  completeTextOn: { color: colors.onWine },
  themeReminder: {
    borderLeftWidth: 2,
    borderLeftColor: colors.gold,
    paddingLeft: space.md,
    paddingVertical: 2,
    gap: 2,
  },
  themeReminderLabel: {
    fontFamily: fonts.sans,
    fontSize: 9,
    letterSpacing: 2,
    textTransform: "uppercase",
    color: colors.mutedForeground,
  },
  themeReminderText: { fontFamily: fonts.displayItalic, fontSize: 18, color: colors.gold },
  calendarWarning: { fontFamily: fonts.sans, fontSize: 12, color: colors.destructive },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  dayBox: {
    borderWidth: 1,
    borderColor: colors.ruleStrong,
    borderRadius: 4,
    padding: space.md,
    minHeight: 120,
    gap: 4,
  },
  dayBoxCol: { flexBasis: "48%", flexGrow: 1 },
  dayBoxColNarrow: { minHeight: 96, padding: space.sm },
  dayBoxToday: { borderColor: colors.gold, backgroundColor: alpha("card", "80") },
  // Vacation: warm ivory cards over the sunlit background.
  dayBoxAway: { backgroundColor: alpha("card", "B3") },
  dayBoxDrop: { borderColor: colors.gold, backgroundColor: alpha("gold", "22") },
  zone: { borderRadius: 4 },
  zoneActive: { backgroundColor: alpha("gold", "18") },
  foot: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
  },
  more: { paddingVertical: 4 },
  moreText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 1, color: colors.gold },
  dayHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 2,
  },
  dayName: { fontFamily: fonts.display, fontSize: 18, color: colors.ink },
  dayDate: { fontFamily: fonts.sans, fontSize: 9, letterSpacing: 2, color: colors.mutedForeground },
});
