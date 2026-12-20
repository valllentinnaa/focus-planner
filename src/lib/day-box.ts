/** Calendar events a day box shows before folding the rest into "+N more". */
export const DAY_BOX_MAX_EVENTS = 3;
/** Tasks (and planned meals) a day box shows before folding the rest. */
export const DAY_BOX_MAX_TASKS = 5;

/** Lines a day box shows in total (events + tasks + meals), so the boxes in a row stay even. */
export const DAY_BOX_MAX_LINES = 6;

type Ev = { allDay: boolean; start: string; end: string };

/**
 * Which calendar events a day box shows: up to `max` (3 by default; more when the day has few
 * tasks, so the box doesn't fold events away while it still has empty lines). With too many, the
 * ones with a time come first and all-day ones fill what's left — and on today, past ones fold
 * away, so the list moves on as the day goes.
 */
export function pickEvents<E extends Ev>(events: E[], isToday: boolean, now: Date, max = DAY_BOX_MAX_EVENTS): { shown: E[]; hidden: number } {
  if (events.length <= max) return { shown: events, hidden: 0 };
  const live = isToday ? events.filter((e) => e.allDay || new Date(e.end || e.start).getTime() > now.getTime()) : events;
  const pick = new Set([...live.filter((e) => !e.allDay), ...live.filter((e) => e.allDay)].slice(0, max));
  const shown = events.filter((e) => pick.has(e));
  return { shown, hidden: events.length - shown.length };
}

/** Events a day box can show: 3, or more when tasks and meals leave lines free (6 lines in all). */
export const eventRoomFor = (tasksAndMeals: number) => Math.max(DAY_BOX_MAX_EVENTS, DAY_BOX_MAX_LINES - tasksAndMeals);

/**
 * Tasks shown in a day box. Unfinished ones always come first; finished ones fill what's left and
 * are the first to fold away. Keeps the given order among those shown. A blank (just-added) task
 * is always shown on top of that — otherwise clicking the empty row on a full day would add a
 * line you can't see to write in.
 */
export function pickTasks<T extends { done: boolean; text?: string }>(items: T[], max = DAY_BOX_MAX_TASKS, pinned: (t: T) => boolean = () => false) {
  if (items.length <= max) return { shown: items, hidden: 0, hiddenOpen: 0 };
  // Blank ones, and ones you just wrote (pinned), always show — never folded out of sight.
  const blank = (t: T) => (t.text !== undefined && !t.text.trim()) || pinned(t);
  const open = items.filter((t) => !t.done && !blank(t));
  const keep = new Set<T>([...open.slice(0, max), ...items.filter(blank)]);
  for (const t of items) if (keep.size < max && t.done) keep.add(t);
  const shown = items.filter((t) => keep.has(t));
  return { shown, hidden: items.length - shown.length, hiddenOpen: open.length - Math.min(open.length, max) };
}

/** The fold's label: "+2 done" when only finished things are hidden, otherwise "+2 more". */
export const foldLabel = (hidden: number, hiddenOpen: number) => `+${hidden} ${hiddenOpen > 0 ? "more" : "done"}`;

/** How many tasks fit after the events: what's left of the 6 lines, never fewer than 2. */
export const taskRoomFor = (shownEvents: number) => Math.max(2, Math.min(DAY_BOX_MAX_TASKS, DAY_BOX_MAX_LINES - shownEvents));

/** Empty rows to write in: 3 when the day is light, 2 when it's filling up, 1 once it's full. */
export const blankRowsFor = (shownLines: number) => (shownLines >= DAY_BOX_MAX_LINES ? 1 : shownLines >= 3 ? 2 : 3);

