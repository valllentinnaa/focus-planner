import Constants from "expo-constants";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, Platform, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { useAuth } from "@/data/auth";
import { addDays, format } from "date-fns";
import { calendarAvailable, useCalendarAreas, useCalendarEvents, useCalendarOps, useCalendarStatus, type CalendarAccount } from "@/data/calendar";
import { useAway } from "@/data/away";
import type { AwayKind } from "@/lib/away";
import { flagEmoji } from "@/lib/countries";
import { FlagPicker } from "@/components/trip-card";
import { DateRangeButton } from "@/components/date-range-picker";
import { DateNav } from "@/components/date-nav";
import { AREA_NAMES } from "@/components/calendar-event";
import { getTextSize, setTextSize, TEXT_SIZES, type TextSize, textPx, textSizeSupported } from "@/lib/text-size";
import { fromISO, mondayOf, toISO } from "@/lib/dates";
import { useRestartOnboarding, useSettings } from "@/data/profile";
import { env } from "@/lib/env";
import { MENU_PAGES, PAGES, PHONE_MAX_EXTRA, type MenuPage } from "@/lib/menu";
import { clearDemoData } from "@/lib/fake-db";
import { supabase } from "@/lib/supabase";
import { colors, fonts, space } from "@/theme/tokens";
import { colorBlindSupported, getColorBlind, getThemePref, setColorBlind, setThemePref, type ThemePref } from "@/theme/theme";
import { GENDERS } from "@/lib/onboarding";
import { Column, Columns, Hint, PageTitle, Screen } from "@/components/screen";
import { ShareProfileSection } from "@/components/share-profile";
import { FamilyCircleSettings } from "@/components/family-circle";
import { MyBirthdaySection } from "@/components/my-birthday";
import { DeleteAccount } from "@/components/delete-account";
import { Body, GhostButton, OutlineButton, RemoveButton, RuleInput, SectionLabel } from "@/components/ui";
import { shareInUrl, shareKeyAvailable, useShareKey } from "@/data/share-key";
import { SHORTCUT_URL } from "@/lib/share-shortcut";

export default function SettingsScreen() {
  const { settings, update, saveError } = useSettings();
  const { session } = useAuth();
  const name = settings.ownerName.trim();

  return (
    <Screen>
      <PageTitle eyebrow="Your planner" title="Settings" />
      {saveError ? (
        <Text style={[s.error, { marginBottom: space.lg }]}>{`Couldn't save your settings: ${(saveError as { message?: string }).message ?? "unknown error"}`}</Text>
      ) : null}
      {/* Two columns on a wide screen (you · the app); one on phones. */}
      <Columns gap={space.xxl}>
      <Column>
      <View style={s.col}>
        <View>
          <SectionLabel large>Your name</SectionLabel>
          <RuleInput value={settings.ownerName} onChangeText={(ownerName) => update({ ownerName })} placeholder="e.g. Val" />
          <Hint>{`Shown as "${name || "Focus"}${name ? "'s" : ""} planner".`}</Hint>
        </View>

        <View>
          <SectionLabel large>Gender</SectionLabel>
          <View style={s.chips}>
            {GENDERS.map((g) => {
              const on = settings.gender === g.value;
              return (
                <Pressable key={g.value} onPress={() => update({ gender: on ? null : g.value })} accessibilityRole="radio" accessibilityState={{ selected: on }} style={[s.chip, on && s.chipOn]}>
                  <Text style={[s.segText, on && s.segTextActive]}>{g.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <Hint>Optional. Only you can see it.</Hint>
        </View>

        <MyBirthdaySection />

        <ShareProfileSection name={name} />

        <View>
          <SectionLabel large>Account</SectionLabel>
          <Body muted>{env.demo ? "Demo mode — data stays in this browser" : session?.user.email}</Body>
          {env.demo ? (
            <GhostButton onPress={() => clearDemoData().then(() => window.location.reload())} style={{ marginTop: space.sm }}>
              Reset demo data
            </GhostButton>
          ) : (
            <>
              <GhostButton onPress={() => supabase.auth.signOut()} style={{ marginTop: space.sm }}>
                Sign out
              </GhostButton>
              <DeleteAccount />
            </>
          )}
          <View style={{ flexDirection: "row", gap: space.md, marginTop: space.sm }}>
            <Link href="/privacy" asChild>
              <GhostButton>Privacy</GhostButton>
            </Link>
            <Link href="/terms" asChild>
              <GhostButton>Terms</GhostButton>
            </Link>
          </View>
        </View>

        <RunSetupAgain />
      </View>
      </Column>
      <Column>
      <View style={s.col}>
        <AppearanceSection />

        <View>
          <SectionLabel large>Week</SectionLabel>
          <Toggle label="Add “Weekly planning” every Sunday" value={settings.weeklyPlanning} onChange={(on) => update({ weeklyPlanning: on })} />
          <Toggle label="Habits go into every week automatically" value={settings.habitsAuto} onChange={(on) => update({ habitsAuto: on })} />
        </View>

        <PagesSection />
        <ModesSection />
        {settings.showFamily ? <FamilyCircleSettings ownerName={name} /> : null}
        <Link href="/daily-settings" asChild>
          <Pressable style={s.navRow} accessibilityRole="link">
            <View style={{ flex: 1 }}>
              <SectionLabel large>Daily journal</SectionLabel>
              <Text style={s.navHint}>Choose the sections, colours and your own fields</Text>
            </View>
            <Text style={s.navArrow}>›</Text>
          </Pressable>
        </Link>
        {settings.showFood ? (
                <Link href="/food-settings" asChild>
          <Pressable style={s.navRow} accessibilityRole="link">
            <View style={{ flex: 1 }}>
              <SectionLabel large>Food page</SectionLabel>
              <Text style={s.navHint}>Shopping list, cooking list and cooking schedule</Text>
            </View>
            <Text style={s.navArrow}>›</Text>
          </Pressable>
        </Link>
        ) : null}

        <GoogleCalendarSection />

        <ShareToClipboardSection />

        <AccessibilitySection />

        <Hint>
          Focus Planner {Constants.expoConfig?.version} · internal build
        </Hint>
      </View>
      </Column>
      </Columns>
    </Screen>
  );
}

/**
 * Share from other apps straight into the Clipboard. Android: the installed app is in the Share
 * menu. iPhone: a Shortcut, which needs a personal share key (shown once, can be turned off).
 */
function ShareToClipboardSection() {
  const { status, create, revoke } = useShareKey();
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      setCopied(what);
    } catch {
      setCopied(null);
    }
  };
  const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return (
    <View>
      <SectionLabel large>Share to Clipboard</SectionLabel>
      <Body muted>
        Send a photo, link or text from any app to your Clipboard. On Android, add Focus Planner to your home screen, then tap Share → Focus Planner.
      </Body>
      {shareKeyAvailable ? (
        <View style={{ marginTop: space.md, gap: space.sm }}>
          <Text style={s.shareHead}>iPhone</Text>
          {fresh ? (
            <>
              <Body>Your share key — copy it now, it won’t be shown again:</Body>
              <Text selectable style={s.key}>{fresh}</Text>
              <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
                <OutlineButton gold onPress={() => copy("key", fresh)}>{copied === "key" ? "Copied" : "Copy key"}</OutlineButton>
                {SHORTCUT_URL ? <OutlineButton onPress={() => Linking.openURL(SHORTCUT_URL)}>Get the Shortcut</OutlineButton> : null}
              </View>
              <Hint>
                {SHORTCUT_URL
                  ? "Open the Shortcut link on your iPhone, tap Add Shortcut and paste the key when asked. Then in any app: Share → Add to Focus Planner."
                  : "Paste this key into the “Add to Focus Planner” Shortcut on your iPhone. Then in any app: Share → Add to Focus Planner."}
              </Hint>
            </>
          ) : status ? (
            <Body muted>{`Share key made ${when(status.created_at)}${status.last_used_at ? ` · last used ${when(status.last_used_at)}` : " · not used yet"}`}</Body>
          ) : (
            <Body muted>Make a share key to use the iPhone Shortcut.</Body>
          )}
          <View style={{ flexDirection: "row", gap: space.md, flexWrap: "wrap" }}>
            <GhostButton
              disabled={create.isPending}
              onPress={() =>
                create.mutate(undefined, {
                  onSuccess: (k) => {
                    setCopied(null);
                    setFresh(k);
                  },
                })
              }
            >
              {status || fresh ? "Make a new key (turns off the old one)" : "Make a share key"}
            </GhostButton>
            {status || fresh ? (
              <GhostButton disabled={revoke.isPending} onPress={() => revoke.mutate(undefined, { onSuccess: () => setFresh(null) })}>
                Turn off
              </GhostButton>
            ) : null}
          </View>
          {create.isError || revoke.isError ? <Text style={s.error}>Couldn’t do that — please try again.</Text> : null}
          <GhostButton style={{ alignSelf: "flex-start" }} onPress={() => copy("url", shareInUrl)}>
            {copied === "url" ? "Address copied" : "Copy the Shortcut’s web address"}
          </GhostButton>
        </View>
      ) : null}
    </View>
  );
}

/** Re-run the first-run setup (it pre-fills nothing; answers replace the current choices). */
function RunSetupAgain() {
  const restart = useRestartOnboarding();
  const router = useRouter();
  return (
    <GhostButton style={{ alignSelf: "flex-start" }} onPress={() => restart().then(() => router.replace("/welcome")).catch(() => undefined)}>
      Run setup again
    </GhostButton>
  );
}

/** Light / Dark / Auto (follows the device). Saved on this device. */
function AppearanceSection() {
  const [theme, setTheme] = useState<ThemePref>(getThemePref());
  return (
    <View>
      <SectionLabel large>Appearance</SectionLabel>
      <View style={s.pageRow}>
        <Text style={s.toggleLabel}>Theme</Text>
        <Segmented
          options={[["light", "Light"], ["dark", "Dark"], ["system", "Auto"]]}
          value={theme}
          onChange={(v) => {
            setTheme(v as ThemePref);
            void setThemePref(v as ThemePref);
          }}
        />
      </View>
      <Hint>Auto follows your device’s light / dark setting.{Platform.OS === "web" ? "" : " The app restarts once to apply it."}</Hint>
    </View>
  );
}

/** Text size for the whole app (web). Saved on this device. */
function AccessibilitySection() {
  const [size, setSize] = useState<TextSize>(getTextSize());
  const pick = (v: TextSize) => {
    setSize(v);
    setTextSize(v);
  };
  if (!textSizeSupported) {
    return (
      <View>
        <SectionLabel large>Accessibility</SectionLabel>
        <Hint>Text follows your phone’s text size (Settings → Display / Accessibility on your phone).</Hint>
      </View>
    );
  }
  return (
    <View>
      <SectionLabel large>Accessibility</SectionLabel>
      <Text style={s.toggleLabel} nativeID="text-size-label">Text size</Text>
      <View style={s.sizes} accessibilityRole="radiogroup" aria-labelledby="text-size-label">
        {TEXT_SIZES.map((t) => {
          const active = t.key === size;
          return (
            <Pressable
              key={t.key}
              onPress={() => pick(t.key)}
              accessibilityRole="radio"
              accessibilityState={{ selected: active, checked: active }}
              accessibilityLabel={`${t.label}, ${t.pct}%`}
              style={[s.sizeItem, active && s.segItemActive]}
            >
              <Text style={[s.segText, active && s.segTextActive]}>{t.label}</Text>
              <Text style={[s.fixed, active && s.segTextActive]}>{t.pct}%</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={s.preview} accessibilityLabel="Preview">
        <Text style={s.previewTitle}>Plan the week ahead</Text>
        <Text style={s.previewBody}>This is how text looks across the planner: tasks, buttons and dialogs.</Text>
      </View>
      {size !== "default" ? <GhostButton onPress={() => pick("default")} style={{ alignSelf: "flex-start" }}>Reset to default</GhostButton> : null}
      <Hint>Saved on this device. Pinch-zoom works too, and your browser’s own text size is respected.</Hint>
      <ColorBlindToggle />
    </View>
  );
}

function ColorBlindToggle() {
  const [on, setOn] = useState(getColorBlind());
  if (!colorBlindSupported) return null;
  return (
    <View style={{ marginTop: space.md }}>
      <Toggle
        label="Colour-blind friendly colours"
        value={on}
        onChange={(v) => {
          setOn(v);
          setColorBlind(v);
        }}
      />
      <Hint>Swaps reds and greens for colours that stay easy to tell apart. Saved on this device.</Hint>
    </View>
  );
}

/** Modes: vacation and travelling. A switch turns one on from today; dates are optional. */
const MODES: { kind: AwayKind; label: string; hint: string }[] = [
  { kind: "vacation", label: "Vacation", hint: "One list, no focus, no planning reminders, and the weeks don\u2019t count against your 12." },
  { kind: "travel", label: "Travelling", hint: "The same simple week while you\u2019re on the road." },
];

function ModesSection() {
  const away = useAway();
  const [flagsFor, setFlagsFor] = useState<string | null>(null);
  const today = toISO(new Date());
  return (
    <View>
      <SectionLabel large>Modes</SectionLabel>
      <Hint>Switch one on and it stays on until you switch it off, or add an end date. Vacation also offers itself when your Google Calendar shows time off.</Hint>
      <View style={{ marginTop: space.sm, gap: space.md }}>
        {MODES.map((m) => {
          const cur = away.active(m.kind);
          const ahead = away.periods.filter((p) => p.kind === m.kind && p.start_date > today);
          return (
            <View key={m.kind} style={{ gap: space.xs }}>
              <Toggle label={m.label} value={!!cur} onChange={(v) => away.toggle(m.kind, v)} />
              <Hint>{m.hint}</Hint>
              {cur ? (
                <View style={s.modeRow}>
                  <Text style={s.fixed}>Until</Text>
                  <DateNav
                    label={cur.end_date ? format(fromISO(cur.end_date), "MMM d, yyyy") : "No end date"}
                    isoValue={cur.end_date ?? today}
                    onPick={(iso) => away.update(cur.id, { end_date: iso < today ? today : iso })}
                  />
                  {cur.end_date ? (
                    <GhostButton onPress={() => away.update(cur.id, { end_date: null })}>No end date</GhostButton>
                  ) : null}
                </View>
              ) : null}
              {/* Travelling: where (flags show next to "Travelling mode"). A trip's own flags come from the trip. */}
              {cur && m.kind === "travel" ? (
                cur.source_key?.startsWith("trip:") ? (
                  <Text style={s.fixed}>From your trip{cur.title ? ` to ${cur.title}` : ""}: change it on the Travel page.</Text>
                ) : flagsFor === cur.id ? (
                  <FlagPicker value={cur.countries ?? []} onChange={(countries) => away.update(cur.id, { countries })} onClose={() => setFlagsFor(null)} />
                ) : (
                  <View style={s.modeRow}>
                    <Text style={s.fixed}>Where</Text>
                    <Text style={{ fontSize: 20 }}>{(cur.countries ?? []).map(flagEmoji).join(" ") || "—"}</Text>
                    <GhostButton onPress={() => setFlagsFor(cur.id)}>{cur.countries?.length ? "Change" : "+ Flags"}</GhostButton>
                  </View>
                )
              ) : null}
              {ahead.map((p) => (
                <View key={p.id} style={s.modeRow}>
                  <Text style={s.fixed}>{p.title.trim() || "Planned"}</Text>
                  <DateRangeButton start={p.start_date} end={p.end_date ?? p.start_date} onChange={(start_date, end_date) => away.update(p.id, { start_date, end_date })} />
                  <RemoveButton accessibilityLabel="Remove these dates" onPress={() => away.remove(p.id)} />
                </View>
              ))}
              <GhostButton
                style={{ alignSelf: "flex-start" }}
                onPress={() =>
                  away.add({ kind: m.kind, start_date: toISO(addDays(new Date(), 7)), end_date: toISO(addDays(new Date(), 13)) })
                }
              >
                + Plan dates ahead
              </GhostButton>
            </View>
          );
        })}
      </View>
    </View>
  );
}

type Place = "menu" | "more" | "off";

/**
 * One list for every page: where it lives. Menu = always visible, More = under "More",
 * Off = hidden. Week is fixed; Today is the gold button (on/off).
 */
function PagesSection() {
  const { settings, update } = useSettings();
  const inMenu = new Set(settings.menuPages);
  const place = (key: MenuPage): Place => {
    if ((key === "food" && !settings.showFood) || (key === "presents" && !settings.showPresents) || (key === "family" && !settings.showFamily) || (key === "clipboard" && !settings.showClipboard) || (key === "travel" && !settings.showTravel) || (key === "ideas" && !settings.showIdeas)) return "off";
    return inMenu.has(key) ? "menu" : "more";
  };
  const setPlace = (key: MenuPage, next: Place) => {
    const menuPages = MENU_PAGES.filter((k) => (k === key ? next === "menu" : inMenu.has(k)));
    update({
      menuPages,
      ...(key === "food" ? { showFood: next !== "off" } : {}),
      ...(key === "presents" ? { showPresents: next !== "off" } : {}),
      ...(key === "family" ? { showFamily: next !== "off" } : {}),
      ...(key === "clipboard" ? { showClipboard: next !== "off" } : {}),
      ...(key === "travel" ? { showTravel: next !== "off" } : {}),
      ...(key === "ideas" ? { showIdeas: next !== "off" } : {}),
    });
  };
  const rows = PAGES.filter((p): p is (typeof PAGES)[number] & { key: MenuPage } => (MENU_PAGES as string[]).includes(p.key));
  const menuCount = rows.filter((p) => p.key !== "clipboard" && place(p.key) === "menu").length;

  return (
    <View>
      <SectionLabel large>Pages</SectionLabel>
      <Hint>Menu: always visible · More: under “⋯ More” · Off: hidden</Hint>
      <View style={{ marginTop: space.sm }}>
        <View style={s.pageRow}>
          <Text style={s.toggleLabel}>Week</Text>
          <Text style={s.fixed}>Always in menu</Text>
        </View>
        <View style={s.pageRow}>
          <Text style={s.toggleLabel}>Today</Text>
          <Segmented
            options={[["on", "Button"], ["off", "Off"]]}
            value={settings.showDaily ? "on" : "off"}
            onChange={(v) => update({ showDaily: v === "on" })}
          />
        </View>
        {rows.map((p) => {
          const canHide = p.key === "food" || p.key === "presents" || p.key === "family" || p.key === "clipboard" || p.key === "travel" || p.key === "ideas";
          // Clipboard "in the menu" is a + button in the header, not a tab.
          const menuLabel = "Menu";
          return (
            <View key={p.key} style={s.pageRow}>
              <Text style={s.toggleLabel}>{p.label}</Text>
              <Segmented
                options={canHide ? [["menu", menuLabel], ["more", "More"], ["off", "Off"]] : [["menu", menuLabel], ["more", "More"]]}
                value={place(p.key)}
                onChange={(v) => setPlace(p.key, v as Place)}
              />
            </View>
          );
        })}
      </View>
      <Toggle label="Keep it calm" value={settings.calm} onChange={(calm) => update({ calm })} />
      <Hint>New features stay out of your way until you switch them on.</Hint>
      {menuCount > PHONE_MAX_EXTRA ? <Hint>{`Phones show Week + ${PHONE_MAX_EXTRA} at the bottom; the rest go under More.`}</Hint> : null}
    </View>
  );
}

function Segmented({ options, value, onChange }: { options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <View style={s.seg} accessibilityRole="radiogroup">
      {options.map(([v, label]) => {
        const active = v === value;
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            style={[s.segItem, active && s.segItemActive]}
          >
            <Text style={[s.segText, active && s.segTextActive]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const CONNECT_RESULT: Record<string, string> = {
  connected: "Calendar connected.",
  cancelled: "Connecting was cancelled.",
  error: "Couldn't connect the calendar. Please try again.",
};

function GoogleCalendarSection() {
  const router = useRouter();
  const { calendar: result } = useLocalSearchParams<{ calendar?: string }>();
  const { accounts, loading } = useCalendarStatus();
  const ops = useCalendarOps();
  const calAreas = useCalendarAreas();
  // Which accounts Google stopped accepting (they need signing in again), from this week's events.
  const monday = mondayOf(new Date());
  const { errors } = useCalendarEvents(toISO(monday), toISO(addDays(monday, 6)));
  const needsReconnect = new Set(errors.filter((e) => e.error === "reconnect").map((e) => e.account));
  const reconnect = (a: CalendarAccount) => ops.connect({ email: a.email, provider: a.provider }).catch(() => setMessage(CONNECT_RESULT.error!));
  // Back from Google (web redirect lands here fresh): show the outcome once.
  const [message, setMessage] = useState<string | null>(() => (result ? (CONNECT_RESULT[result] ?? null) : null));
  const { refreshAll } = ops;

  useEffect(() => {
    if (!result) return;
    refreshAll();
    router.setParams({ calendar: undefined });
  }, [result, refreshAll, router]);

  if (!calendarAvailable) {
    return (
      <View>
        <SectionLabel large>Calendars</SectionLabel>
        <Body muted>Not available in demo mode.</Body>
      </View>
    );
  }

  return (
    <View>
      <SectionLabel large>Calendars</SectionLabel>
      <Hint>Google and Outlook / Teams. Events show in your Day, Week and Month. ✕ on an event asks first: delete it in the calendar (once you allow edits for that account) or only hide it in the planner.</Hint>

      {accounts.map((a) => (
        <View key={a.id} style={s.account}>
          <View style={s.accountHead}>
            <Text style={s.accountEmail}>
              {a.email || "Account"} <Text style={s.accountKind}>· {a.provider === "microsoft" ? "Outlook" : "Google"}</Text>
            </Text>
            {needsReconnect.has(a.email) ? (
              <OutlineButton gold onPress={() => reconnect(a)}>Reconnect</OutlineButton>
            ) : null}
            <GhostButton disabled={ops.busy} onPress={() => ops.disconnect(a.id)}>Disconnect</GhostButton>
          </View>
          {needsReconnect.has(a.email) ? (
            <Text style={s.reconnectNote}>{a.provider === "microsoft" ? "Microsoft" : "Google"} stopped letting the planner read this calendar. Reconnect and sign in with {a.email || "this account"} again — your settings stay.</Text>
          ) : null}
          {a.canWrite ? (
            <Text style={s.reconnectNote}>Can add and delete events.</Text>
          ) : (
            <GhostButton onPress={() => ops.connect({ write: true, email: a.email, provider: a.provider }).catch(() => setMessage(CONNECT_RESULT.error!))} style={{ alignSelf: "flex-start" }}>
              Allow adding & deleting events →
            </GhostButton>
          )}
          {a.calendars.map((c) => (
            <View key={c.id}>
              <Toggle label={c.summary || c.calendar_id} color={c.color} value={c.enabled} onChange={(v) => ops.setEnabled(c.id, v)} />
              {c.enabled ? <CalendarAreaPicker sourceId={c.id} calendarId={c.calendar_id} areas={calAreas} /> : null}
            </View>
          ))}
        </View>
      ))}

      {message ? <Body muted style={{ marginTop: space.sm }}>{message}</Body> : null}

      <View style={s.calActions}>
        <OutlineButton
          gold
          disabled={loading}
          onPress={() => ops.connect().catch(() => setMessage(CONNECT_RESULT.error!))}
        >
          {accounts.some((a) => a.provider !== "microsoft") ? "+ Google account" : "Connect Google Calendar"}
        </OutlineButton>
        <OutlineButton
          gold
          disabled={loading}
          onPress={() => ops.connect({ provider: "microsoft" }).catch(() => setMessage(CONNECT_RESULT.error!))}
        >
          {accounts.some((a) => a.provider === "microsoft") ? "+ Outlook account" : "Connect Outlook / Teams"}
        </OutlineButton>
        {accounts.length ? (
          <>
            <GhostButton
              disabled={ops.busy}
              onPress={() => {
                setMessage("Refreshing…");
                ops.resync((ok) => setMessage(ok ? "Calendars refreshed." : "Couldn't refresh right now. Try again in a moment."));
              }}
            >
              {ops.busy ? "Refreshing…" : "Refresh calendars"}
            </GhostButton>
            <GhostButton onPress={ops.restoreHidden}>Restore removed events</GhostButton>
          </>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Which life area a calendar's events count as (for the area colours in Today). Not set: a guess
 * from the account — gmail.com reads as personal life, a company address as work life.
 */
function CalendarAreaPicker({ sourceId, calendarId, areas }: { sourceId: string; calendarId: string; areas: ReturnType<typeof useCalendarAreas> }) {
  const { set, guess } = areas.calendarArea(calendarId);
  const shown = set ?? guess;
  return (
    <View style={s.calArea}>
      <Text style={s.calAreaLabel}>Counts as{set ? "" : " (guessed)"}</Text>
      {(["personal", "work", "development"] as const).map((a) => (
        <Pressable
          key={a}
          onPress={() => areas.setCalendarArea(sourceId, set === a ? null : a)}
          accessibilityRole="radio"
          accessibilityState={{ selected: shown === a }}
          style={[s.calAreaChip, shown === a && s.calAreaChipOn]}
        >
          <Text style={[s.calAreaText, shown === a && s.calAreaTextOn]}>{AREA_NAMES[a]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Toggle({ label, value, onChange, color }: { label: string; value: boolean; onChange: (v: boolean) => void; color?: string }) {
  return (
    <Pressable onPress={() => onChange(!value)} style={s.toggle}>
      <View style={s.toggleLeft}>
        {color ? <View style={[s.dot, { backgroundColor: color }]} /> : null}
        <Text style={s.toggleLabel} numberOfLines={1}>{label}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.gold, false: colors.ruleStrong }} thumbColor={colors.paper} {...({ activeThumbColor: colors.paper } as object)} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  modeRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  reconnectNote: { fontFamily: fonts.sans, fontSize: 12, color: colors.destructive, marginBottom: space.sm },
  col: { gap: space.xl, maxWidth: 560 },
  navRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  shareHead: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.ink },
  key: { fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Menlo, monospace" }), fontSize: 12, color: colors.ink, backgroundColor: colors.muted, padding: space.sm, borderRadius: 4 },
  navHint: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground, marginTop: -2 },
  navArrow: { fontFamily: fonts.sans, fontSize: 22, color: colors.gold },
  toggle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 6 },
  calArea: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, paddingLeft: 18, paddingBottom: 8 },
  calAreaLabel: { fontFamily: fonts.sans, fontSize: 11, color: colors.mutedForeground, marginRight: 2 },
  calAreaChip: { borderWidth: 1, borderColor: colors.rule, borderRadius: 6, paddingVertical: 3, paddingHorizontal: 8 },
  calAreaChipOn: { borderColor: colors.gold, backgroundColor: colors.muted },
  calAreaText: { fontFamily: fonts.sans, fontSize: 11, color: colors.mutedForeground },
  calAreaTextOn: { color: colors.ink },
  error: { fontFamily: fonts.sans, fontSize: 13, color: colors.destructive },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: space.sm },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: 6, paddingVertical: 6, paddingHorizontal: 12 },
  chipOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  pageRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", paddingVertical: 7, gap: space.md },
  fixed: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground },
  sizes: { flexDirection: "row", flexWrap: "wrap", gap: space.xs, marginTop: space.sm },
  sizeItem: { paddingVertical: 6, paddingHorizontal: space.sm, minWidth: textPx(64), alignItems: "center", borderRadius: 4, borderWidth: 1, borderColor: colors.rule },
  preview: { marginTop: space.md, padding: space.md, borderWidth: 1, borderColor: colors.rule, borderRadius: 6, gap: 4 },
  previewTitle: { fontFamily: fonts.displayItalic, fontSize: 22, color: colors.ink },
  previewBody: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: colors.ink },
  seg: { flexDirection: "row", borderWidth: 1, borderColor: colors.rule, borderRadius: 6, padding: 2 },
  segItem: { paddingVertical: 5, minWidth: textPx(64), alignItems: "center", borderRadius: 4 },
  segItemActive: { backgroundColor: colors.gold },
  segText: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 1.5, textTransform: "uppercase", color: colors.mutedForeground },
  segTextActive: { color: colors.paper },
  toggleLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1, marginRight: space.md },
  toggleLabel: { fontFamily: fonts.sans, fontSize: 14, color: colors.ink, flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  account: { marginTop: space.md, borderLeftWidth: 2, borderLeftColor: colors.rule, paddingLeft: space.md },
  accountHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  accountEmail: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.ink },
  accountKind: { fontFamily: fonts.sans, color: colors.mutedForeground },
  calActions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.md, marginTop: space.md },
});
