// First-run setup, "All about you": quick, tappable, one question per screen. The answers decide
// which parts of the planner are on (see lib/onboarding); anything skipped stays off.
import { useRouter } from "expo-router";
import { CakeSlice, CalendarDays, Check, Gift, Leaf, Lightbulb, ListChecks, Plane, ShoppingBasket, Sparkles, Sun, Type, Users, UtensilsCrossed, type LucideIcon } from "lucide-react-native";
import { useEffect, useState, type ReactNode } from "react";
import { Animated, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AreaColorsPicker } from "@/components/area-colors";
import { shareInvite } from "@/components/share-profile";
import { calendarAvailable, useCalendarOps } from "@/data/calendar";
import { circlesAvailable } from "@/data/circles";
import { sharingErrorText, useProfileLink, profileUrl } from "@/data/connections";
import { useFinishOnboarding } from "@/data/profile";
import { BODY_CHOICES, chosenHabits, DAILY_CHOICES, defaultDaily, GENDERS, HABIT_IDEAS, MAX_HABITS, NO_ANSWERS, onboardingSetup, setupPages, stepsFor, themeForGender, type Answers, type Step } from "@/lib/onboarding";
import { detectTextSize, setTextSize, TEXT_SIZES, type TextSize } from "@/lib/text-size";
import { setThemePref } from "@/theme/theme";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { CheckBox, Display, Eyebrow, GhostButton, GoldButton, OutlineButton, RuleInput } from "@/components/ui";

export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const finish = useFinishOnboarding();
  const calendar = useCalendarOps();
  // Zoomed in, or bigger browser text: setup starts by offering bigger text in the planner.
  const [zoomSize] = useState<TextSize | null>(() => detectTextSize());
  const [size, setSize] = useState<TextSize>(zoomSize ?? "default");
  const [step, setStep] = useState<Step>(zoomSize ? "textSize" : "food");
  const [answers, setAnswers] = useState<Answers>(NO_ANSWERS);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [own, setOwn] = useState<string[]>([""]);
  const [saving, setSaving] = useState(false);
  const [opening, setOpening] = useState<"google" | "microsoft">("google");
  const [error, setError] = useState<string | null>(null);
  const steps = stepsFor(answers, calendarAvailable, !!zoomSize);
  const i = steps.indexOf(step);
  const back = () => setStep(steps[Math.max(0, i - 1)]!);
  const daily = answers.daily ?? defaultDaily(answers.calm);
  const body = answers.body ?? [];
  const answer = (change: Partial<Answers> = {}) => {
    const next = { ...answers, ...change };
    const list = stepsFor(next, calendarAvailable, !!zoomSize);
    setAnswers(next);
    setStep(list[Math.min(list.length - 1, list.indexOf(step) + 1)]!);
  };

  // Each screen fades + slides in.
  const [anim] = useState(() => new Animated.Value(0));
  useEffect(() => {
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 320, useNativeDriver: true }).start();
  }, [step, anim]);

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await finish(answers);
      return true;
    } catch (e) {
      setError((e as { message?: string }).message ?? "Couldn't save. Please try again.");
      setSaving(false);
      return false;
    }
  };
  const start = async () => {
    if (await save()) router.replace("/");
  };
  // Google's sign-in leaves the app on web, so everything is saved first. It comes back to Settings.
  const connectCalendar = async (provider: "google" | "microsoft" = "google") => {
    if (!(await save())) return;
    setOpening(provider);
    try {
      await calendar.connect(provider === "microsoft" ? { provider } : undefined);
      if (Platform.OS !== "web") router.replace("/");
    } catch {
      setSaving(false);
      setError(`Couldn't open ${provider === "microsoft" ? "Microsoft" : "Google"}. You can connect it later in Settings.`);
    }
  };

  // If you open Google and come back without finishing (back button, closed tab, cancelled), the
  // browser can restore this page as it was — stuck on "Opening Google…". Coming back resets it.
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const reset = () => setSaving(false);
    const onShow = (e: PageTransitionEvent) => e.persisted && reset();
    const onVisible = () => document.visibilityState === "visible" && setTimeout(reset, 400);
    window.addEventListener("pageshow", onShow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("pageshow", onShow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const name = answers.name.trim();
  const setup = onboardingSetup(answers);
  const habits = chosenHabits(ticked, own);
  const sharing = answers.shareShopping || answers.shareFamily;

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={[s.page, { paddingTop: insets.top + space.xxl, paddingBottom: insets.bottom + space.xxl }]} keyboardShouldPersistTaps="handled">
        <View style={s.inner}>
          <View style={s.topRow}>
            <View style={s.progress} accessibilityLabel={`Step ${i + 1} of ${steps.length}`}>
              {steps.map((k, j) => (
                <View key={k} style={[s.dot, j <= i && s.dotOn]} />
              ))}
            </View>
            {i > 0 && step !== "done" ? <GhostButton onPress={back}>Back</GhostButton> : null}
          </View>

          <Animated.View style={{ opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }], gap: space.md }}>
            {step === "textSize" ? (
              <>
                <Hero icon={Type} />
                <Eyebrow>Easy reading</Eyebrow>
                <Display italic style={s.title}>Want bigger text?</Display>
                <Text style={s.lead}>Looks like you’ve zoomed in. Pick a size and the planner keeps it, on every page.</Text>
                <View style={s.sizes} accessibilityRole="radiogroup" accessibilityLabel="Text size">
                  {TEXT_SIZES.map((t) => {
                    const on = t.key === size;
                    return (
                      <Pressable
                        key={t.key}
                        onPress={() => {
                          setSize(t.key);
                          setTextSize(t.key); // shows it right away
                        }}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on, checked: on }}
                        accessibilityLabel={`${t.label}, ${t.pct}%`}
                        style={[s.sizeItem, on && s.sizeItemOn]}
                      >
                        <Text style={[s.sizeLabel, on && s.sizeLabelOn]}>{t.label}</Text>
                        <Text style={[s.sizePct, on && s.sizeLabelOn]}>{t.pct}%</Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Gold
                  onPress={() => {
                    setTextSize(size);
                    answer();
                  }}
                >
                  Use this size
                </Gold>
                <GhostButton
                  style={s.skip}
                  onPress={() => {
                    setSize("default");
                    setTextSize("default");
                    answer();
                  }}
                >
                  Keep it as it is
                </GhostButton>
                <Text style={s.note}>
                  Tip: you can set the browser’s zoom back to 100% (Ctrl or ⌘ and 0). Change the size any time in Settings → Accessibility.
                </Text>
              </>
            ) : null}

            {step === "food" ? (
              <Feature
                icon={UtensilsCrossed}
                eyebrow="All about you"
                title="Want help with meals and shopping?"
                points={[
                  [ShoppingBasket, "One shopping list for the whole week"],
                  [UtensilsCrossed, "Know what you’re cooking, every day"],
                  [ListChecks, "Ticks off right inside your Week"],
                ]}
                yes="Yes, please"
                onPick={(food) => answer({ food })}
              />
            ) : null}

            {step === "presents" ? (
              <Feature
                icon={Gift}
                eyebrow="Presents"
                title="Do you like planning gifts and remembering birthdays?"
                badge="Free for the first 100 members"
                points={[
                  [CakeSlice, "Every birthday on your radar"],
                  [Lightbulb, "Save gift ideas the second they strike"],
                  [Gift, "Share your wishlist — no more doubles", "Always free"],
                ]}
                yes="Yes, I do"
                onPick={(presents) => answer({ presents })}
              />
            ) : null}

            {step === "travel" ? (
              <Feature
                icon={Plane}
                eyebrow="Travel"
                title="Do you travel now and then?"
                points={[
                  [ListChecks, "A packing list that remembers your usual things"],
                  [CalendarDays, "Plan each day, and see what to book before you go"],
                  [Sun, "Your week goes simple while you're away"],
                ]}
                yes="Yes, I do"
                onPick={(travel) => answer({ travel })}
              />
            ) : null}

            {step === "name" ? (
              <>
                <Eyebrow>Your name</Eyebrow>
                <Display italic style={s.title}>What should we call you?</Display>
                <RuleInput autoFocus value={answers.name} onChangeText={(v) => setAnswers((a) => ({ ...a, name: v }))} placeholder="Your name" onSubmitEditing={() => answer()} returnKeyType="next" style={{ fontSize: 20 }} />
                {/* Live preview of their planner's name */}
                <View style={s.preview}>
                  <Text style={s.previewName}>{name ? `${name}'s` : "Your"}</Text>
                  <Text style={s.previewSub}> planner</Text>
                </View>
                <Gold onPress={() => answer()}>{name ? "That's me" : "Skip"}</Gold>
              </>
            ) : null}

            {step === "gender" ? (
              <>
                <Eyebrow>About you</Eyebrow>
                <Display italic style={s.title}>Which fits you?</Display>
                <Text style={s.lead}>It sets your planner’s look: light or dark. You can change it any time in Settings.</Text>
                {GENDERS.map((g) => (
                  <Gold
                    key={g.value}
                    onPress={() => {
                      void setThemePref(themeForGender(g.value));
                      answer({ gender: g.value });
                    }}
                  >
                    {g.label}
                  </Gold>
                ))}
              </>
            ) : null}

            {step === "habits" ? (
              <>
                <Eyebrow>Habits</Eyebrow>
                <Display italic style={s.title}>Any habits you want to track?</Display>
                <Text style={s.lead}>Tick a few or write your own. You’ll tick them off each day in Today.</Text>
                <View style={s.list}>
                  {HABIT_IDEAS.map((h) => {
                    const on = ticked.has(h);
                    const flip = () => setTicked((t) => new Set(on ? [...t].filter((x) => x !== h) : [...t, h]));
                    return (
                      <Tick key={h} checked={on} onPress={flip} label={h} />
                    );
                  })}
                  {own.map((t, j) => (
                    <View key={j} style={s.tickRow}>
                      <View style={!t.trim() && { opacity: 0.35 }}>
                        <CheckBox checked={!!t.trim()} />
                      </View>
                      <RuleInput
                        value={t}
                        maxLength={120}
                        placeholder={j === own.length - 1 ? "Write your own…" : undefined}
                        accessibilityLabel="Your own habit"
                        onChangeText={(v) =>
                          setOwn((o) => {
                            const n = o.map((x, k) => (k === j ? v : x));
                            // Always one empty line to write on.
                            return n[n.length - 1]!.trim() && n.length < MAX_HABITS - HABIT_IDEAS.length ? [...n, ""] : n;
                          })
                        }
                        style={{ flex: 1, fontSize: 16 }}
                      />
                    </View>
                  ))}
                </View>
                {habits.length ? <Gold onPress={() => answer({ habits })}>{habits.length === 1 ? "Track 1 habit" : `Track ${habits.length} habits`}</Gold> : null}
                <GhostButton
                  style={s.skip}
                  onPress={() => {
                    setTicked(new Set());
                    setOwn([""]);
                    answer({ habits: [] });
                  }}
                >
                  Not now
                </GhostButton>
              </>
            ) : null}

            {step === "calm" ? (
              <>
                <Hero icon={Leaf} />
                <Eyebrow>Your pace</Eyebrow>
                <Display italic style={s.title}>Does getting organised ever feel like too much?</Display>
                <Text style={s.lead}>We can keep things calm: fewer menus, a shorter Today and soft colours you pick.</Text>
                <Gold onPress={() => answer({ calm: true })}>Yes, keep it calm</Gold>
                <GhostButton style={s.skip} onPress={() => answer({ calm: false })}>No, show me everything</GhostButton>
              </>
            ) : null}

            {step === "colors" ? (
              <>
                <Eyebrow>Your colours</Eyebrow>
                <Display italic style={s.title}>Pick your colours.</Display>
                <Text style={s.lead}>Each part of life gets one, so you can see your day at a glance.</Text>
                <View style={{ marginVertical: space.sm }}>
                  <AreaColorsPicker value={answers.colors} onChange={(c) => setAnswers((a) => ({ ...a, colors: c }))} />
                </View>
                <Gold onPress={() => answer()}>Looks good</Gold>
                <GhostButton style={s.skip} onPress={() => answer({ colors: {} })}>No colours</GhostButton>
              </>
            ) : null}

            {step === "today" ? (
              <>
                <Hero icon={Sun} />
                <Eyebrow>Your Today</Eyebrow>
                <Display italic style={s.title}>What do you want on your Today page?</Display>
                <Text style={s.lead}>Tasks and your calendar are always there. Pick the rest. You can change it any time in Settings.</Text>
                <View style={s.list}>
                  {DAILY_CHOICES.map((c) => {
                    const on = daily.includes(c.key);
                    return (
                      <Tick
                        key={c.key}
                        checked={on}
                        label={c.label}
                        note={c.note}
                        onPress={() => setAnswers((a) => ({ ...a, daily: on ? daily.filter((k) => k !== c.key) : [...daily, c.key] }))}
                      />
                    );
                  })}
                </View>
                <Text style={s.group}>Body</Text>
                <View style={s.list}>
                  {BODY_CHOICES.map((c) => {
                    const on = body.includes(c.key);
                    return (
                      <Tick
                        key={c.key}
                        checked={on}
                        label={c.label}
                        note={c.note}
                        onPress={() => setAnswers((a) => ({ ...a, body: on ? body.filter((k) => k !== c.key) : [...body, c.key] }))}
                      />
                    );
                  })}
                </View>
                <Gold onPress={() => answer({ daily, body })}>Continue</Gold>
                <GhostButton style={s.skip} onPress={() => answer({ daily: [], body: [] })}>Just tasks and calendar</GhostButton>
              </>
            ) : null}

            {step === "shared" ? (
              <>
                <Hero icon={Users} />
                <Eyebrow>Better together</Eyebrow>
                <Display italic style={s.title}>Share the boring stuff?</Display>
                <Text style={s.lead}>Shared lists take the everyday chores off one person’s plate. Pick what you’d share with your partner or family.</Text>
                <View style={s.list}>
                  <Tick checked={answers.shareShopping} onPress={() => setAnswers((a) => ({ ...a, shareShopping: !a.shareShopping }))} label="Shopping list" note="On the Family page with the to-dos. Either of you adds, either of you ticks off" />
                  <Tick checked={answers.shareFamily} onPress={() => setAnswers((a) => ({ ...a, shareFamily: !a.shareFamily }))} label="Family to-dos" note="Give a task to someone and it lands in their week" />
                </View>
                {sharing && circlesAvailable ? <Invite name={name} /> : null}
                {sharing ? <Gold onPress={() => answer()}>Continue</Gold> : null}
                <GhostButton style={s.skip} onPress={() => answer({ shareShopping: false, shareFamily: false })}>Just me for now</GhostButton>
              </>
            ) : null}

            {step === "calendar" ? (
              <>
                <Hero icon={CalendarDays} />
                <Eyebrow>Calendar</Eyebrow>
                <Display italic style={s.title}>Do you use Google or Outlook calendar?</Display>
                <Text style={s.lead}>Your events show up in your planner by themselves. We only read them, unless you allow more in Settings.</Text>
                {error ? <Text style={s.error}>{error}</Text> : null}
                <Gold disabled={saving} onPress={() => void connectCalendar("google")}>{saving && opening === "google" ? "Opening Google…" : "Connect Google"}</Gold>
                <Gold disabled={saving} onPress={() => void connectCalendar("microsoft")}>{saving && opening === "microsoft" ? "Opening Microsoft…" : "Connect Outlook / Teams"}</Gold>
                {/* Always works, even while Google is opening (or if that never finished). */}
                <GhostButton
                  style={s.skip}
                  onPress={() => {
                    setError(null);
                    setSaving(false);
                    answer();
                  }}
                >
                  Not now
                </GhostButton>
              </>
            ) : null}

            {step === "done" ? (
              <>
                <Hero icon={Sparkles} />
                <Display italic style={s.title}>{name ? `You’re all set, ${name}.` : "You’re all set."}</Display>
                <Text style={s.lead}>Here’s your planner:</Text>
                <View style={s.tags}>
                  {setupPages(setup).map((t) => (
                    <View key={t} style={s.tag}>
                      <Check size={12} color={colors.gold} strokeWidth={2.2} />
                      <Text style={s.tagText}>{t}</Text>
                    </View>
                  ))}
                </View>
                {setup.calm ? <Text style={s.small}>Kept calm: Week and Today up front, the rest under More.</Text> : null}
                <Text style={s.small}>Change anything later in Settings.</Text>
                {error ? <Text style={s.error}>{error}</Text> : null}
                <Gold disabled={saving} onPress={start}>{saving ? "Setting up…" : "Start planning"}</Gold>
                <GhostButton style={s.skip} onPress={back}>Back</GhostButton>
              </>
            ) : null}
          </Animated.View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** A feature pitch: big icon, catchy title, three one-liners, then Add / Not now. */
function Feature({ icon: Icon, eyebrow, title, badge, points, yes, onPick }: {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  /** Small pill next to the section label, e.g. "Free for early members". */
  badge?: string;
  /** Icon, line, and an optional tag shown after the line (e.g. "Always free"). */
  points: [LucideIcon, string, string?][];
  yes: string;
  onPick: (v: boolean) => void;
}) {
  return (
    <>
      <Hero icon={Icon} />
      <View style={s.eyebrowRow}>
        <Eyebrow>{eyebrow}</Eyebrow>
        {badge ? (
          <View style={s.badge}>
            <Sparkles size={12} color={colors.gold} strokeWidth={2} />
            <Text style={s.badgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <Display italic style={s.title}>{title}</Display>
      <View style={s.points}>
        {points.map(([P, text, tag]) => (
          <View key={text} style={s.point}>
            <View style={s.pointIcon}>
              <P size={16} color={colors.gold} strokeWidth={1.7} />
            </View>
            <Text style={s.pointText}>
              {text}
              {tag ? <Text style={s.pointTag}>{"  "}{tag}</Text> : null}
            </Text>
          </View>
        ))}
      </View>
      <Gold onPress={() => onPick(true)}>{yes}</Gold>
      <GhostButton style={s.skip} onPress={() => onPick(false)}>Not now</GhostButton>
    </>
  );
}

function Gold({ children, onPress, disabled }: { children: ReactNode; onPress: () => void; disabled?: boolean }) {
  return (
    <GoldButton onPress={onPress} disabled={disabled} style={{ marginTop: space.md }}>
      {children}
    </GoldButton>
  );
}

function Hero({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <View style={s.hero}>
      <Icon size={28} color={colors.gold} strokeWidth={1.5} />
    </View>
  );
}

/** A row to tick: the whole line is tappable. */
function Tick({ checked, onPress, label, note }: { checked: boolean; onPress: () => void; label: string; note?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked }} style={s.tickRow}>
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
        <CheckBox checked={checked} />
      </View>
      <View style={s.tickText}>
        <Text style={s.tickLabel}>{label}</Text>
        {note ? <Text style={s.small}>{note}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Make the invite link, then send it. Two taps: browsers only open the share sheet straight from a tap. */
function Invite({ name }: { name: string }) {
  const link = useProfileLink();
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = link.token ? profileUrl(link.token) : null;
    if (!url) return link.create();
    try {
      if ((await shareInvite(url, name, "share our shopping list and to-dos")) === "copied") setCopied(true);
    } catch {
      /* closed the share sheet */
    }
  };
  return (
    <View style={{ gap: space.xs, alignItems: "flex-start" }}>
      <OutlineButton gold disabled={link.busy || link.loading} onPress={share}>
        {copied ? "Link copied" : link.token ? "Send the invite link" : "Invite someone"}
      </OutlineButton>
      {link.error ? <Text style={s.error}>{sharingErrorText(link.error)}</Text> : <Text style={s.small}>Once they join, pick them in the list you share.</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  page: { flexGrow: 1, paddingHorizontal: space.lg },
  inner: { width: "100%", maxWidth: 480, alignSelf: "center", gap: space.md },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 32, marginBottom: space.lg },
  progress: { flexDirection: "row", gap: 6 },
  dot: { width: 22, height: 3, borderRadius: 2, backgroundColor: colors.rule },
  dotOn: { backgroundColor: colors.gold },
  title: { fontSize: 44, lineHeight: 48 },
  lead: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 23, color: colors.mutedForeground },
  small: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
  preview: { flexDirection: "row", alignItems: "baseline", alignSelf: "flex-start", borderWidth: 1, borderColor: colors.rule, borderRadius: 6, paddingVertical: 8, paddingHorizontal: 16, backgroundColor: alpha("card", "80") },
  previewName: { fontFamily: fonts.display, fontSize: 20, color: colors.ink },
  previewSub: { fontFamily: fonts.displayItalic, fontSize: 18, color: colors.gold },
  hero: { width: 60, height: 60, borderRadius: 30, alignItems: "center", justifyContent: "center", backgroundColor: alpha("gold", "22"), marginBottom: space.xs },
  points: { gap: space.md, marginVertical: space.sm },
  point: { flexDirection: "row", alignItems: "center", gap: space.md },
  pointIcon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.rule },
  pointText: { flex: 1, fontFamily: fonts.sansMedium, fontSize: 16, color: colors.ink },
  pointTag: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 1.5, textTransform: "uppercase", color: colors.gold },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" },
  // A label, not a button: no fill or border, just a sparkle and gold italic text.
  badge: { flexDirection: "row", alignItems: "center", gap: 4 },
  badgeText: { fontFamily: fonts.displayItalic, fontSize: 17, color: colors.gold },
  list: { marginVertical: space.xs },
  group: { fontFamily: fonts.sans, fontSize: 11, letterSpacing: 2.2, textTransform: "uppercase", color: colors.mutedForeground, marginTop: space.md },
  tickRow: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 44 },
  tickText: { flex: 1, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.rule, borderStyle: "dashed" },
  tickLabel: { fontFamily: fonts.sans, fontSize: 16, color: colors.ink },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  tag: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.gold, borderRadius: 6, paddingVertical: 6, paddingHorizontal: 12 },
  tagText: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 1.5, textTransform: "uppercase", color: colors.ink },
  skip: { alignSelf: "center" },
  sizes: { gap: space.sm, marginVertical: space.sm },
  sizeItem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderWidth: 1, borderColor: colors.rule, borderRadius: 6, paddingVertical: 12, paddingHorizontal: space.md, backgroundColor: colors.card },
  sizeItemOn: { borderColor: colors.gold, backgroundColor: alpha("gold", "22") },
  sizeLabel: { fontFamily: fonts.sans, fontSize: 16, color: colors.ink },
  sizeLabelOn: { fontWeight: "600" },
  sizePct: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
  note: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 19, color: colors.mutedForeground, textAlign: "center" },
  error: { fontFamily: fonts.sans, fontSize: 13, color: colors.destructive },
});
