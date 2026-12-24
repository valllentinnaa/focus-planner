// Mirrors supabase/migrations. Regenerate once a project exists:
//   npx supabase gen types typescript --project-id <ref> --schema public > src/lib/database.types.ts
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Timestamps = { created_at: string; updated_at: string };

type Table<Row extends object, Required extends keyof Row, Omitted extends keyof Row = never> = {
  Row: Row;
  Insert: Omit<Partial<Row>, Omitted> & Pick<Row, Required>;
  Update: Omit<Partial<Row>, Omitted>;
  Relationships: [];
};

export type ProfileRow = {
  id: string;
  display_name: string;
  show_daily: boolean;
  show_food: boolean;
  show_presents: boolean;
  /** Family page (off by default). */
  show_family?: boolean;
  /** Prefers a calmer planner: new features should start hidden or under "More". Not health data. */
  calm_mode?: boolean;
  menu_pages: string[];
  gender: string | null;
  onboarded_at: string | null;
  show_clipboard: boolean;
  daily_layout?: unknown;
  food_layout?: unknown;
  birth_month?: number | null;
  birth_day?: number | null;
  birth_year?: number | null;
  share_birth_year?: boolean;
  dismissed_prompts?: string[];
  /** The board the Vision page opens on. */
  vision_home_board?: string | null;
  show_travel?: boolean;
  show_ideas?: boolean;
  /** { work: "sky", … } — swatch names; see lib/area-colors. */
  area_colors?: unknown;
  show_area_colors?: boolean;
  /** Add "Weekly planning" to every Sunday. */
  weekly_planning?: boolean;
  weekly_planning_through?: string | null;
  /** Habits show in every week by themselves (off: picked per week). */
  habits_auto?: boolean;
  /** Last answer to "book a time to go through your Clipboard?" (yyyy-mm-dd). */
  clipboard_review_asked?: string | null;
  /** Water and bowel movements on Today (off by default), and the size of a glass. */
  track_water?: boolean;
  track_bowel?: boolean;
  glass_ml?: number;
  water_unit?: string;
} & Timestamps;

export type WeekRow = {
  id: string;
  user_id: string;
  week_start: string;
  focus: string;
  notes: string;
  prompt_dismissed: boolean;
  /** The Sunday week review was shown. */
  review_seen?: boolean;
  focus_task_id?: string | null;
  focus_done?: boolean;
  /** Habits picked for this week (when profiles.habits_auto is off). */
  habits_picked?: string[];
} & Timestamps;

export type DailyEntryRow = {
  id: string;
  user_id: string;
  entry_date: string;
  gratitude: string;
  focus: string;
  notes: string;
  day_start: string;
  sleep: string;
  practices: string;
  vitamins: string;
  screen_time: string;
  steps: string;
  /** The day's focus when it is one of the day's tasks (linked, not moved). */
  focus_task_id?: string | null;
  focus_done?: boolean;
  /** Answers to your own Daily journal fields: { [fieldId]: text }. */
  custom?: unknown;
} & Timestamps;

/** Water and bowel movements for a day. glass_ml: the glass size that day was logged with. */
export type BodyLogRow = {
  user_id: string;
  day: string;
  water_glasses: number;
  glass_ml: number;
  bowel_movements: number;
} & Timestamps;

export type TaskArea = "personal" | "work" | "development";

export type TaskRow = {
  id: string;
  user_id: string;
  text: string;
  /** The Google Calendar event made from this task ("calendarId|eventId"), if any. */
  gcal_key?: string | null;
  /** A longer note behind the line ("" when none). */
  body?: string;
  done: boolean;
  week_start: string;
  area: TaskArea | null;
  task_date: string | null;
  /** "HH:MM[:SS]" — only on a task that's on a day. */
  task_time?: string | null;
  /** A "times a week" habit placed on this day from the Week page; ticking it counts for the habit. */
  habit_id?: string | null;
  /** One day of a multi-day task ("limfni ×3"): the list item it belongs to. */
  parent_id?: string | null;
  /** Was the day's focus, finished; shown crossed out in the focus box. */
  was_focus?: boolean;
  /** The copy of a family to-do in its assignee's week (kept in sync by the database). */
  family_task_id?: string | null;
  /** A dated trip to-do or plan item (kept in sync by the database). */
  trip_item_id?: string | null;
  position: number;
} & Timestamps;

export type FoodWeekRow = {
  id: string;
  user_id: string;
  week_start: string;
  notes: string;
  schedule: Json;
} & Timestamps;

export type FoodItemRow = {
  id: string;
  user_id: string;
  week_start: string;
  list: "shopping" | "cooking";
  text: string;
  done: boolean;
  position: number;
  /** Cooking list only: the day of the week it's planned for. */
  cook_date?: string | null;
  /** Cooking list only: the time on that day ("19:00:00"). */
  cook_time?: string | null;
} & Timestamps;

export type PersonRow = {
  id: string;
  user_id: string;
  name: string;
  birth_month: number | null;
  birth_day: number | null;
  birth_year: number | null;
  notes: string;
  source: "manual" | "google" | "device" | "file";
  external_id: string | null;
  linked_user_id: string | null;
} & Timestamps;

export type GiftIdeaRow = {
  id: string;
  user_id: string;
  person_id: string;
  text: string;
  link: string | null;
  status: "idea" | "bought" | "given";
  given_year: number | null;
  file_path: string | null;
  file_name: string | null;
  file_type: string | null;
  position: number;
} & Timestamps;

export type WishlistItemRow = {
  id: string;
  user_id: string;
  text: string;
  link: string | null;
  note: string;
  position: number;
} & Timestamps;

/** iPhone share key: users see only when it was made / last used, never the hash. */
export type ShareTokenRow = { user_id: string; created_at: string; last_used_at: string | null };

export type EntitlementRow = { user_id: string; plan: "free" | "pro"; comped: boolean; updated_at: string };

/** An idea in the Ideas bucket, filed under a life area — or "food" / "presents" (the Food and Presents dumps). */
export type IdeaArea = "personal" | "work" | "development" | "food" | "presents" | "family";
export type IdeaRow = {
  id: string;
  user_id: string;
  area: IdeaArea;
  text: string;
  /** A longer note behind the line ("" when none). */
  body?: string;
  position: number;
  /** Filed from a Clipboard line with images / voice notes: that line (its media show here). */
  clip_item_id?: string | null;
} & Timestamps;

/** A goal parked in the 12W dump (no cycle). */
export type GoalDumpRow = {
  id: string;
  user_id: string;
  area: "personal" | "work" | "development" | "habits";
  text: string;
  position: number;
  /** Filed from a Clipboard line with images / voice notes: that line (its media show here). */
  clip_item_id?: string | null;
} & Timestamps;

/** A voice note or image on a Clipboard line (a line can hold several). */
export type ClipboardAttachmentRow = {
  id: string;
  user_id: string;
  item_id: string;
  kind: "voice" | "image";
  /** "<user id>/<uuid>.<ext>" in clipboard-voice / clipboard-images. */
  path: string;
  seconds?: number | null;
  position: number;
} & Timestamps;

/** Dates you're away (vacation mode; traveling later). */
export type AwayPeriodRow = {
  id: string;
  user_id: string;
  kind: "vacation" | "travel";
  start_date: string;
  /** null: on until switched off. */
  end_date: string | null;
  /** Travelling: flags to show (country codes or continents). */
  countries?: string[];
  title: string;
  source_key: string | null;
  created_at: string;
  updated_at: string;
};

export type ClipboardItemRow = {
  /** A longer note behind the line ("" when none). */
  body?: string;
  /** Moved into Ideas / a dump with its images or voice notes: off the Clipboard, media kept. */
  filed_at?: string | null;
  id: string;
  user_id: string;
  text: string;
  attention: boolean;
  position: number;
  /** Voice note in the private clipboard-voice bucket: "<user id>/<uuid>.<ext>". */
  audio_path?: string | null;
  audio_seconds?: number | null;
  /** Image in the private clipboard-images bucket: "<user id>/<uuid>.<ext>". */
  image_path?: string | null;
  /** Ticked off (null = still open). */
  done_at?: string | null;
} & Timestamps;

export type TripRow = {
  id: string;
  user_id: string;
  destination: string;
  /** Flags: ISO country codes ("PT") and/or continents ("europe"). */
  countries: string[];
  /** Optional: the day-by-day plan and travelling mode come once both are set. */
  start_date: string | null;
  end_date: string | null;
  /** People along who aren't listed by name. */
  others: number;
  notes: string;
} & Timestamps;

export type TripItemRow = {
  id: string;
  user_id: string;
  trip_id: string;
  /** pack: packing list; todo: before you go; plan: day by day. */
  kind: "pack" | "todo" | "plan";
  text: string;
  done: boolean;
  item_date: string | null;
  /** "HH:MM[:SS]" */
  item_time: string | null;
  /** Packing: also on your usual list for next trips. */
  keep: boolean;
  position: number;
} & Timestamps;

/** Someone on a trip: an app friend, an email, or just a name. */
export type TripPersonRow = { id: string; user_id: string; trip_id: string; friend_id: string | null; email: string | null; name: string } & Timestamps;

export type PackingDefaultRow = { id: string; user_id: string; text: string; position: number } & Timestamps;

export type VisionBoardRow = {
  id: string;
  user_id: string;
  title: string;
  /** collage: pictures + words made in the app; image: one uploaded board. */
  kind: "collage" | "image";
  image_path: string | null;
  bg: string | null;
} & Timestamps;

/** A board shown on a 12W (one board can be on several). */
export type VisionBoardLinkRow = { id: string; user_id: string; board_id: string; quarter_id: string; position: number } & Timestamps;

export type VisionItemRow = {
  id: string;
  user_id: string;
  /** Older rows only; items belong to a board now. */
  quarter_id: string | null;
  board_id: string | null;
  kind: "image" | "text";
  /** Image in the private vision-board bucket: "<user id>/<uuid>.<ext>". */
  file_path: string | null;
  text: string;
  /** Words: the text colour (#RRGGBB from the vision palette); null = automatic. */
  color?: string | null;
  position: number;
} & Timestamps;

export type WishlistShareRow = { user_id: string; token: string; created_at: string };

export type QuarterRow = {
  id: string;
  user_id: string;
  start_date: string;
  theme: string;
  /** The 12W focus ticked off. */
  theme_done?: boolean;
  notes: string;
  /** Opened ahead to plan the next 12W; not active until the current cycle is completed. */
  planned?: boolean;
  /** The vision board's background (#RRGGBB from the vision palette); null = the default. */
  vision_bg?: string | null;
} & Timestamps;

export type GoalRow = {
  id: string;
  user_id: string;
  quarter_id: string;
  area: "personal" | "work" | "development" | "habits";
  text: string;
  done: boolean;
  is_project: boolean;
  position: number;
  /** Unfinished goal that was brought into a later cycle or let go — no longer offered. */
  archived?: boolean;
  /** Copy into the next 12W cycle when it starts (used for habits). */
  carry_next?: boolean;
  /** The earlier goal this one was copied from (brought in, or a habit carried forward). */
  carried_from?: string | null;
  /** Habits: chosen weekdays as a bitmask (Mon = 1 … Sun = 64); null = not "chosen days". */
  habit_days?: number | null;
  /** Habits: N times (1–7) per habit_period, any days. Both null = every day. */
  habit_per_week?: number | null;
  /** Habits: what N counts over — "week" (default), "month" or "cycle" (the 12 weeks). */
  habit_period?: "week" | "month" | "cycle" | null;
  /** Habits: "No reminders" — not on Today or the Week; picked from the weekly 12W prompt. */
  habit_quiet?: boolean;
  /** Habits: the life area it's filed under (null = default). */
  habit_area?: "personal" | "work" | "development" | null;
} & Timestamps;

/** A repeating daily item that isn't a 12W goal (Vitamins). habit_days null = every day. */
export type RoutineRow = {
  id: string;
  user_id: string;
  kind: "vitamin";
  text: string;
  habit_days?: number | null;
  /** "A number of times": how many, and over a week (null) or a month. */
  habit_per_week?: number | null;
  habit_period?: "week" | "month" | null;
  position: number;
  archived_at?: string | null;
} & Timestamps;
export type RoutineCheckRow = { id: string; user_id: string; routine_id: string; day: string; created_at: string; updated_at: string };

/** A habit ticked off on a day (one per habit per day). */
export type HabitCheckRow = { id: string; user_id: string; goal_id: string; day: string; created_at: string; updated_at: string };

export type GoalStepRow = {
  id: string;
  user_id: string;
  goal_id: string;
  text: string;
  done: boolean;
  position: number;
} & Timestamps;

export type MonthCheckinRow = {
  id: string;
  user_id: string;
  /** First day of the month (yyyy-MM-01). */
  month: string;
  went_well: string;
  felt_heavy: string;
  try_next: string;
  went_well_audio: string | null;
  felt_heavy_audio: string | null;
  try_next_audio: string | null;
  /** The note added when sharing the month (v1.1). */
  note?: string;
  /** The month card's numbers, saved when shared with friends (see CardSnapshot). */
  card?: unknown;
  /** Which answers friends may see. Empty = private (the default). */
  share_fields: string[];
  done_at: string | null;
} & Timestamps;

export type FamilyTaskRow = {
  id: string;
  family_id: string;
  text: string;
  done: boolean;
  assignee_id: string | null;
  due_date: string | null;
  /** Monday of the assignee's week it sits in — set by the database sync, never by the app. */
  week_start: string | null;
  position: number;
  created_by: string | null;
} & Timestamps;

export type Database = {
  public: {
    Tables: {
      profiles: Table<ProfileRow, "id">;
      weeks: Table<WeekRow, "week_start">;
      daily_entries: Table<DailyEntryRow, "entry_date">;
      body_logs: Table<BodyLogRow, "day">;
      tasks: Table<TaskRow, "week_start">;
      food_weeks: Table<FoodWeekRow, "week_start">;
      food_items: Table<FoodItemRow, "week_start" | "list" | "text">;
      quarters: Table<QuarterRow, "start_date">;
      goals: Table<GoalRow, "quarter_id" | "area">;
      goal_steps: Table<GoalStepRow, "goal_id">;
      habit_checks: Table<HabitCheckRow, "goal_id" | "day">;
      routines: Table<RoutineRow, "kind" | "text">;
      routine_checks: Table<RoutineCheckRow, "routine_id" | "day">;
      people: Table<PersonRow, "name">;
      gift_ideas: Table<GiftIdeaRow, "person_id" | "text">;
      wishlist_items: Table<WishlistItemRow, "text">;
      clipboard_items: Table<ClipboardItemRow, never>;
      away_periods: Table<AwayPeriodRow, "start_date">;
      clipboard_attachments: Table<ClipboardAttachmentRow, "item_id" | "kind" | "path">;
      ideas: Table<IdeaRow, "area">;
      goal_dump: Table<GoalDumpRow, "area">;
      /** Read-only for users; written by the server. */
      share_tokens: Table<ShareTokenRow, "user_id">;
      entitlements: Table<EntitlementRow, "user_id" | "plan", "updated_at" | "comped">;
      vision_items: Table<VisionItemRow, "kind">;
      vision_boards: Table<VisionBoardRow, never>;
      trips: Table<TripRow, never>;
      trip_people: Table<TripPersonRow, "trip_id">;
      trip_items: Table<TripItemRow, "trip_id" | "kind">;
      packing_defaults: Table<PackingDefaultRow, "text">;
      vision_board_links: Table<VisionBoardLinkRow, "board_id" | "quarter_id">;
      month_checkins: Table<MonthCheckinRow, "month">;
      family_tasks: Table<FamilyTaskRow, "family_id" | "text", "week_start" | "created_by" | "created_at" | "updated_at">;
    };
    Views: Record<string, never>;
    Functions: {
      create_share_token: { Args: Record<string, never>; Returns: string };
      revoke_share_token: { Args: Record<string, never>; Returns: undefined };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
