import { AwayStrip, VacationBadge } from "@/components/away-panels";
import { useVacationBackdrop } from "@/lib/vacation-backdrop";
import { useAway } from "@/data/away";
import { First12wCard } from "@/components/first-12w";
import { addDays, format, startOfMonth } from "date-fns";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useDaily, type DailyDoc } from "@/data/daily";
import { useSettings } from "@/data/profile";
import { useMeals } from "@/data/food";
import { asAgendaMeal, dayAgenda, isAgendaMeal, foldDay } from "@/lib/task-time";
import { MealRow } from "@/components/meal-row";
import { BUILTIN_FIELDS, isShown, pairRows, type BuiltinKey, type CustomField } from "@/lib/daily-layout";
import { useDayTasks, useTaskOps, useWeekTasks } from "@/data/tasks";
import { fromISO, isISODate, mondayOf, toISO } from "@/lib/dates";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { Columns, Column, PageTitle, Screen, useIsWide, useSideSwipe } from "@/components/screen";
import { useIsPhone } from "@/components/app-header";
import { DayFocus, DayFocusLink, dayFocusActions } from "@/components/day-focus";
import type { TaskRow } from "@/lib/database.types";
import { FromMyWeek } from "@/components/from-my-week";
import { CalendarReturn } from "@/components/calendar-write";
import { DateNav } from "@/components/date-nav";
import { BlankRows, RuledArea, SectionLabel } from "@/components/ui";
import { TaskItem } from "@/components/task-item";
import { CalendarEventRow, EventAreaSheet, EventsLoading } from "@/components/calendar-event";
import { useCalendarAreas, useCalendarEvents, useCalendarOps } from "@/data/calendar";
import { useHabitChecks, useHabits } from "@/data/habits";
import { useRoutineChecks, useRoutines } from "@/data/routines";
import { HabitScheduleSheet } from "@/components/habit-schedule";
import { AreaColorsSheet, areaTint } from "@/components/area-colors";
import { hasAreaColors } from "@/lib/area-colors";
import { Palette, Settings2 } from "lucide-react-native";
import { dueOn, scheduleLabel, vitaminDue, vitaminPeriod } from "@/lib/habits";
import { ChecklistField, draggedLine, withLine, withoutLine, type HabitLine } from "@/components/checklist-field";
import { BowelTracker, WaterTracker } from "@/components/body-trackers";
import { useBodyLog } from "@/data/body-log";
import { waterLabel } from "@/lib/body-log";
import { DropZone, GripSpace } from "@/components/drag";

type TextKey = Exclude<keyof DailyDoc, "custom" | "focusDone" | "focusTaskId">;

/** Rows "Your day" shows before folding the rest into "+N more". */
const DAY_VISIBLE = 15;

// The first time Today renders after the page loads (fresh open or reload).
let opened = false;
function firstOpen() {
  if (opened) return false;
  opened = true;
  return true;
}

export default function TodayScreen() {
  const router = useRouter();
  const isPhone = useIsPhone();
  const swipeToWeek = useSideSwipe({ onRight: () => router.push("/") });
  const wide = useIsWide();
  const { date: param } = useLocalSearchParams<{ date?: string }>();
  const todayISO = toISO(new Date());
  // Opening or reloading the page on an old day (the address still says yesterday) shows today.
  // A day you browse to inside the app stays.
  // Only that first, stale address is ignored: once it's cleared, browsing back to earlier days works.
  const [stale, setStale] = useState(() => (firstOpen() && isISODate(param) && param < todayISO ? param : null));
  useEffect(() => {
    if (!stale) return;
    if (param === stale) router.setParams({ date: undefined });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- cleared once the address no longer says it
    else setStale(null);
  }, [stale, param, router]);
  const iso = isISODate(param) && param !== stale ? param : todayISO;
  const goTo = (next: string) => router.setParams({ date: next });

  const date = fromISO(iso);
  const monday = mondayOf(date);
  const { doc, patch } = useDaily(iso);
  const { tasks } = useDayTasks(iso);
  const calendar = useCalendarEvents(iso, iso);
  const calendarOps = useCalendarOps();
  // Calendar events in their life area's colour; any one can be filed under another area.
  const calAreas = useCalendarAreas();
  const [areaFor, setAreaFor] = useState<{ key: string; title: string } | null>(null);
  const dayEvents = calendar.byDay[iso] ?? [];
  const ops = useTaskOps();

  const { settings, update } = useSettings();
  // Colours by life area: one tap on/off; the first time (none picked yet) it asks for colours.
  const [coloursOpen, setColoursOpen] = useState(false);
  const [showAllDay, setShowAllDay] = useState(false);
  const coloursOn = settings.showAreaColors && hasAreaColors(settings.areaColors);
  const toggleColours = () => {
    if (!hasAreaColors(settings.areaColors)) setColoursOpen(true);
    else update({ showAreaColors: !settings.showAreaColors });
  };
  // 12W habits due this day, at the top of Practices; ticking one counts toward its progress.
  // Tap a habit's schedule to change how often (it updates on 12W too); ↻ on a line makes it a habit.
  const { quarter, habits, goalOps } = useHabits();
  const habitChecks = useHabitChecks(toISO(monday), toISO(addDays(monday, 6)), habits.length > 0);
  const [configuring, setConfiguring] = useState<{ kind: "habit"; id: string } | { kind: "vitamin"; id: string } | null>(null);
  const habitLines: HabitLine[] = habits.flatMap((h) => {
    const days = habitChecks.byGoal.get(h.id) ?? new Set<string>();
    if (!dueOn(h, iso)) return [];
    return [
      {
        id: h.id,
        text: h.text.trim(),
        done: days.has(iso),
        schedule: scheduleLabel(h),
        onConfigure: () => setConfiguring({ kind: "habit", id: h.id }),
        // Renaming here renames the 12W habit too.
        onRename: (text: string) => goalOps.update(h.id, { text }),
      },
    ];
  });
  // Vitamins: repeating ones due today (set up and changed right here), then today's own lines.
  const vitamins = useRoutines("vitamin");
  // Ticks from the start of this day's month (or week, if earlier) — for "a number of times".
  const monthStart = toISO(startOfMonth(fromISO(iso)));
  const vitFrom = monthStart < toISO(monday) ? monthStart : toISO(monday);
  const vitaminChecks = useRoutineChecks(vitFrom, iso, vitamins.routines.length > 0);
  const vitaminLines: HabitLine[] = vitamins.routines
    .filter((r) => {
      const { from, to } = vitaminPeriod(r, iso);
      return vitaminDue(r, iso, vitaminChecks.countBetween(r.id, from, to), vitaminChecks.isDone(r.id, iso));
    })
    .map((r) => ({
      id: r.id,
      text: r.text.trim(),
      done: vitaminChecks.isDone(r.id, iso),
      schedule: scheduleLabel(r),
      onConfigure: () => setConfiguring({ kind: "vitamin", id: r.id }),
      onRename: (text: string) => vitamins.rename(r.id, text),
      // ✕ on a repeating vitamin: stop repeating it (its past ticks are kept).
      onRemove: () => vitamins.stop(r.id),
    }));
  const configHabit = configuring?.kind === "habit" ? habits.find((h) => h.id === configuring.id) : undefined;
  const configVitamin = configuring?.kind === "vitamin" ? vitamins.routines.find((r) => r.id === configuring.id) : undefined;
  // Water and bowel movements (off until turned on in Settings → Daily journal).
  const body = useBodyLog(iso, settings.glassMl, settings.trackWater || settings.trackBowel);
  const meals = useMeals(toISO(monday), settings.showFood);
  // A day's copy of an item planned on several days keeps no area of its own (so the Week's lists
  // don't show it twice): it takes its weekly item's, for the colour.
  const weekTasks = useWeekTasks(toISO(monday)).tasks;
  const areaOf = (t: TaskRow) => t.area ?? (t.parent_id ? (weekTasks.find((w) => w.id === t.parent_id)?.area ?? null) : null);
  const layout = settings.dailyLayout;
  // Vacation: just the day's list and calendar (the journal waits until you're back).
  const away = useAway();
  const awayToday = away.on(iso);
  // Vacation and travelling share the backgrounds; travelling shows its flags in the title.
  useVacationBackdrop(!!awayToday);
  const show = (key: BuiltinKey) => (awayToday ? key === "tasks" || key === "calendar" : isShown(layout, key));
  const field = (key: TextKey, label: string, lines = 1) => (
    <View key={key} style={{ flex: 1, minWidth: 0 }}>
      <SectionLabel>{label}</SectionLabel>
      <RuledArea lines={lines} value={doc[key]} onChangeText={(v) => patch({ [key]: v } as Partial<DailyDoc>)} />
    </View>
  );
  const customField = (f: CustomField) => (
    <View key={f.id} style={{ flex: 1, minWidth: 0 }}>
      <SectionLabel>{f.label}</SectionLabel>
      <RuledArea
        lines={f.size === "long" ? 4 : 1}
        value={doc.custom[f.id] ?? ""}
        onChangeText={(v) => patch({ custom: { ...doc.custom, [f.id]: v } })}
      />
    </View>
  );
  // Right column: the small built-in fields that are on, then your own fields; two per row.
  const sideFields = [
    ...(["start", "sleep", "practices", "vitamins", "screenTime", "steps"] as const)
      .filter(show)
      .map((k) => {
        const label = BUILTIN_FIELDS.find((b) => b.key === k)!.label;
        // Practices and Vitamins are tick-off lists; the rest are plain lines.
        const node =
          k === "practices" || k === "vitamins" ? (
            <DropZone key={k} id={`field-${k}`} onDrop={(t) => dropOnList(k, t)} style={{ flex: 1, minWidth: 0 }} highlightStyle={s.dropOn}>
            <ChecklistField
              label={label}
              dragKey={k}
              value={doc[k]}
              onChange={(v) => patch({ [k]: v } as Partial<DailyDoc>)}
              habits={k === "practices" ? habitLines : vitaminLines}
              onToggleHabit={(id) => (k === "practices" ? habitChecks.toggle(id, iso) : vitaminChecks.toggle(id, iso))}
              repeatLabel={k === "practices" ? "Make it a 12W habit" : "Repeat this vitamin"}
              onRepeat={
                k === "vitamins"
                  ? (text) => vitamins.add(text)
                  : quarter
                    ? (text) => goalOps.add({ quarter_id: quarter.id, area: "habits", text, position: habits.length })
                    : undefined
              }
            />
            </DropZone>
          ) : (
            field(k, label)
          );
        return { key: k, long: false, node };
      }),
    ...(settings.trackWater
      ? [{ key: "water", long: false, node: <WaterTracker key="water" glasses={body.glasses} amount={waterLabel(body.waterMl, settings.waterUnit)} onChange={body.setGlasses} /> }]
      : []),
    ...(settings.trackBowel ? [{ key: "bowel", long: false, node: <BowelTracker key="bowel" count={body.bowel} onChange={body.setBowel} /> }] : []),
    ...(awayToday ? [] : layout.custom).map((f) => ({ key: f.id, long: f.size === "long", node: customField(f) })),
  ];

  // Drag between "Your day" and Practices / Vitamins (to fix something put in the wrong place).
  const dropOnDay = (t: TaskRow) => {
    const line = draggedLine(t);
    if (!line) return; // already a task of the day
    ops.add({ kind: "day", date: iso }, toISO(monday), line.text, tasks.length, { focus: false });
    patch({ [line.field]: withoutLine(doc[line.field as "practices" | "vitamins"], line.text) } as Partial<DailyDoc>);
  };
  const dropOnList = (k: "practices" | "vitamins", t: TaskRow) => {
    const line = draggedLine(t);
    if (line) {
      if (line.field === k) return;
      const from = line.field as "practices" | "vitamins";
      return patch({ [from]: withoutLine(doc[from], line.text), [k]: withLine(doc[k], line.text) } as Partial<DailyDoc>);
    }
    if (t.habit_id || !t.text.trim()) return; // a placed 12W habit stays a task
    patch({ [k]: withLine(doc[k], t.text) } as Partial<DailyDoc>);
    ops.remove(t.id);
  };

  // "Make this today's focus" from a task's Move menu: linked, so it stays in the list with a ★.
  const dayFocusLink = {
    makeFocus: (t: TaskRow) => dayFocusActions({ doc, patch, tasks, ops, iso, weekStart: toISO(monday) }).pick(t),
    focusTaskId: doc.focusTaskId,
  };

  return (
    <DayFocusLink.Provider value={dayFocusLink}>
    {/* Phone: swipe right to the week (Today sits after the week, like one strip). */}
    <Screen touch={isPhone ? swipeToWeek : undefined}>
      {/* Phones open on Today, so new people see the first-12W invite here too. */}
      {awayToday ? null : <First12wCard />}
      <PageTitle
        eyebrow={iso === todayISO ? "Today" : format(date, "EEEE")}
        badge={awayToday ? <VacationBadge kind={awayToday.kind} countries={awayToday.countries ?? []} /> : undefined}
        title="Daily Journal"
        right={
          <View style={{ gap: space.sm, alignItems: wide ? "flex-end" : "flex-start" }}>
            <View style={[s.tools, wide && { alignSelf: "flex-end" }]}>
              <Pressable
                onPress={toggleColours}
                onLongPress={() => setColoursOpen(true)}
                accessibilityRole="switch"
                accessibilityLabel="Colours by life area"
                accessibilityState={{ checked: coloursOn }}
                hitSlop={8}
                style={({ pressed }) => [s.tool, coloursOn && s.toolOn, pressed && { opacity: 0.6 }]}
              >
                <Palette size={15} color={coloursOn ? colors.ink : colors.mutedForeground} strokeWidth={1.75} />
              </Pressable>
              <Link href="/daily-settings?from=today" asChild>
                <Pressable accessibilityRole="link" accessibilityLabel="Today settings" hitSlop={8} style={({ pressed }) => [s.tool, pressed && { opacity: 0.6 }]}>
                  <Settings2 size={15} color={colors.mutedForeground} strokeWidth={1.75} />
                </Pressable>
              </Link>
            </View>
            <DateNav
              printable
              label={format(date, "MMM d, yyyy")}
              isoValue={iso}
              onPrev={() => goTo(toISO(addDays(date, -1)))}
              onNext={() => goTo(toISO(addDays(date, 1)))}
              onPick={goTo}
            />
            <View style={s.dots}>
              {Array.from({ length: 7 }, (_, i) => {
                const d = addDays(monday, i);
                const selected = toISO(d) === iso;
                return (
                  <Pressable key={i} onPress={() => goTo(toISO(d))} accessibilityLabel={format(d, "EEEE, MMMM d")} style={s.dot}>
                    <View style={[s.dotCircle, selected && s.dotSelected]} />
                    <Text style={[s.dotLabel, selected && { color: colors.ink }]}>{format(d, "EEEEE")}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        }
      />

      {awayToday ? (
        <AwayStrip period={awayToday} />
      ) : (
        <DayFocus doc={doc} patch={patch} tasks={tasks} ops={ops} iso={iso} weekStart={toISO(monday)} dateLabel={format(date, "MMM d")} />
      )}

      <Columns>
        <Column>
          <View style={{ gap: space.xl }}>
            {show("tasks") || show("calendar") ? (
            <DropZone id="today-day" onDrop={dropOnDay} highlightStyle={s.dropOn}>
              {/* One list for the day: calendar events and tasks together, in time order. */}
              <SectionLabel>{show("tasks") ? "Your day" : "Calendar"}</SectionLabel>
              <View style={{ gap: 2 }}>
                {show("calendar") && calendar.loading ? <EventsLoading /> : null}
                {(() => {
                  const agenda = dayAgenda(show("calendar") ? dayEvents : [], [
                    ...(show("tasks") ? tasks : []), // finished focuses stay in the list too (and show in the focus box)
                    ...(show("tasks") && settings.showFood ? (meals.byDay[iso] ?? []).map(asAgendaMeal) : []),
                  ]);
                  // Ticked items stay where they are (time order). Over 15 lines, the rest fold into
                  // "+N more" — ticked ones fold away first, then the latest open ones.
                  type It = (typeof agenda)[number];
                  const isDone = (it: It) => it.kind !== "event" && !!it.task.done;
                  const keepShown = (it: It) => it.kind !== "event" && ops.recent.has(it.task.id);
                  const folded = foldDay(agenda, DAY_VISIBLE, isDone, keepShown);
                  const hidden = folded.size;
                  return (
                    <>
                      {(showAllDay ? agenda : agenda.filter((it) => !folded.has(it))).map((it) =>
                        it.kind === "event" ? (
                          <CalendarEventRow
                            key={it.event.key}
                            event={it.event}
                            day={iso}
                            onRemove={calendarOps.hide}
                            inList
                            tint={coloursOn ? areaTint(settings.areaColors, calAreas.areaOf(it.event.key)) : undefined}
                            onArea={coloursOn && calAreas.calendarDefault(it.event.key) ? () => setAreaFor(it.event) : undefined}
                          />
                        ) : isAgendaMeal(it.task) ? (
                          <MealRow
                            key={it.task.id}
                            meal={it.task}
                            onDone={(done) => meals.setDone(it.task.id, done)}
                            onTime={(t) => meals.setTime(it.task.id, t)}
                            onText={(t) => meals.setText(it.task.id, t)}
                            onRemove={() => meals.unplan(it.task.id)}
                            onMove={(d) => meals.moveTo(it.task.id, d)}
                            lead={<GripSpace />}
                            tint={coloursOn ? areaTint(settings.areaColors, "personal") : undefined}
                          />
                        ) : (
                          <TaskItem key={it.task.id} task={it.task} ops={ops} draggable tint={coloursOn ? areaTint(settings.areaColors, areaOf(it.task)) : undefined} />
                        ),
                      )}
                      {hidden ? (
                        <Pressable
                          onPress={() => setShowAllDay(!showAllDay)}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: showAllDay }}
                          style={({ pressed }) => [s.dayMore, pressed && { opacity: 0.6 }]}
                        >
                          <Text style={s.dayMoreText}>{showAllDay ? "Show less ↑" : `+${hidden} more →`}</Text>
                        </Pressable>
                      ) : null}
                    </>
                  );
                })()}
              </View>
              {show("tasks") ? (
                <>
                  {/* Write straight into the empty line (an empty item is never made). */}
                  <BlankRows count={1} startOnType lead={<GripSpace />} onWrite={(text, focus) => ops.add({ kind: "day", date: iso }, toISO(monday), text, tasks.length, { focus })} />
                  <View style={s.addRow}>
                    <FromMyWeek iso={iso} weekStart={toISO(monday)} ops={ops} />
                    <CalendarReturn date={iso} />
                  </View>
                </>
              ) : null}
            </DropZone>
            ) : null}
          </View>
        </Column>
        <Column>
          <View style={{ gap: space.xl }}>
            {show("gratitude") ? field("gratitude", "Today I'm grateful for", 4) : null}
            {pairRows(sideFields).map((row) => (
              <View key={row.map((f) => f.key).join("+")} style={[s.pair, !wide && { flexDirection: "column" }]}>
                {row.map((f) => f.node)}
                {/* keep a lone short field half-width, like its neighbours */}
                {wide && row.length === 1 && !row[0]!.long ? <View style={{ flex: 1 }} /> : null}
              </View>
            ))}
          </View>
        </Column>
      </Columns>

      {show("notes") ? field("notes", "Diary", 6) : null}
      {coloursOpen ? (
        <AreaColorsSheet
          value={settings.areaColors}
          onSave={(areaColors) => update({ areaColors, showAreaColors: true })}
          onClose={() => setColoursOpen(false)}
        />
      ) : null}
      {configHabit ? (
        <HabitScheduleSheet
          name={configHabit.text}
          value={configHabit}
          onSave={(next) => goalOps.update(configHabit.id, next)}
          onClose={() => setConfiguring(null)}
        />
      ) : null}
      {areaFor ? (
        <EventAreaSheet
          title={areaFor.title}
          current={calAreas.areaOf(areaFor.key)}
          calendarDefault={calAreas.calendarDefault(areaFor.key)}
          own={calAreas.hasOwnArea(areaFor.key)}
          onPick={(area) => {
            calAreas.setEventArea(areaFor.key, area);
            setAreaFor(null);
          }}
          onClose={() => setAreaFor(null)}
        />
      ) : null}
      {configVitamin ? (
        <HabitScheduleSheet
          name={configVitamin.text}
          value={configVitamin}
          vitamin
          onSave={(next) =>
            vitamins.setSchedule(configVitamin.id, {
              habit_days: next.habit_days,
              habit_per_week: next.habit_per_week,
              habit_period: next.habit_period === "month" ? "month" : null,
            })
          }
          onStop={() => vitamins.stop(configVitamin.id)}
          onClose={() => setConfiguring(null)}
        />
      ) : null}
    </Screen>
    </DayFocusLink.Provider>
  );
}

const s = StyleSheet.create({
  dayMore: { alignSelf: "flex-end", paddingVertical: 6 },
  dayMoreText: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.6, color: colors.gold },
  dropOn: { backgroundColor: alpha("gold", "18"), borderRadius: 6 },
  addRow: { flexDirection: "row", flexWrap: "wrap", gap: space.lg, marginTop: 6 },
  tools: { flexDirection: "row", alignItems: "center", gap: space.md },
  tool: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  toolOn: { backgroundColor: colors.muted },
  dots: { flexDirection: "row", gap: 6, marginTop: 4 },
  dot: { alignItems: "center", width: 30, gap: 4, paddingVertical: 4 },
  dotCircle: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.rule },
  dotSelected: { backgroundColor: colors.gold, borderWidth: 2, borderColor: colors.paper, outlineWidth: 1, outlineColor: colors.gold },
  dotLabel: { fontFamily: fonts.sans, fontSize: 10, color: colors.mutedForeground },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  done: { textDecorationLine: "line-through", color: colors.mutedForeground },
  x: { fontFamily: fonts.sans, fontSize: 11, color: colors.mutedForeground },
  pair: { flexDirection: "row", gap: space.lg },
});
