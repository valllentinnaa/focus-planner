// Small "paper & ink" primitives shared by every screen.
import { isOutsideChange, seenEcho, shown, startDraft, typed, type Draft } from "@/lib/draft-input";
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { X } from "lucide-react-native";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";

export function Display({ children, italic, style }: { children: ReactNode; italic?: boolean; style?: StyleProp<TextStyle> }) {
  const { width } = useWindowDimensions();
  // Big serif title scales down on phones so it doesn't dominate the screen.
  const compact = width < 480 ? { fontSize: 34, lineHeight: 37 } : null;
  return <Text style={[s.display, compact, italic && s.displayItalic, style]}>{children}</Text>;
}

export function Eyebrow({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.eyebrow, style]}>{children}</Text>;
}

export function Body({ children, muted, style }: { children: ReactNode; muted?: boolean; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.body, muted && { color: colors.mutedForeground }, style]}>{children}</Text>;
}

/** A section's title. large: a bigger one (Food page). */
export function SectionLabel({ children, right, large }: { children: ReactNode; right?: ReactNode; large?: boolean }) {
  return (
    <View style={[s.sectionLabel, large && s.sectionLabelLarge]}>
      <Text style={[s.sectionLabelText, large && s.sectionLabelTextLarge]}>{children}</Text>
      {right ? <View style={{ marginLeft: "auto" }}>{right}</View> : null}
    </View>
  );
}

/** Height of one ruled line in RuledArea. */
const RULE_ROW = 28;

// react-native-web only: drop the browser focus ring (RuleInput draws its own gold underline).
const WEB_NO_OUTLINE = (Platform.OS === "web" ? { outlineStyle: "none" } : null) as StyleProp<TextStyle>;

/** Dashed-underline input, like writing on a ruled line. */
export function RuleInput({
  style,
  italicGold,
  lines,
  autoGrow,
  ...props
}: TextInputProps & {
  italicGold?: boolean;
  lines?: number;
  /** Start at one line and grow with the text (wraps instead of scrolling sideways). */
  autoGrow?: boolean;
}) {
  const multiline = autoGrow || (lines ?? 1) > 1 || props.multiline;
  const [contentHeight, setContentHeight] = useState<number | null>(null);
  // Web: measure the real text height (on text, width and font changes), so the box fits its
  // text exactly and shrinks back too. Native uses onContentSizeChange.
  const box = useRef<ComponentRef<typeof TextInput>>(null);
  const measure = () => {
    const el = box.current as unknown as HTMLTextAreaElement | null;
    if (!autoGrow || Platform.OS !== "web" || !el || typeof el.scrollHeight !== "number") return;
    // Not laid out yet (or hidden): measuring now would wrap every word and stick far too tall.
    if (el.clientWidth < 8) return;
    const prev = el.style.height;
    el.style.height = "0px";
    const h = el.scrollHeight + (el.offsetHeight - el.clientHeight);
    el.style.height = prev;
    setContentHeight((c) => (c === h ? c : h));
  };
  // Focus shows as a gold underline (instead of the browser's black outline box on web).
  const [focused, setFocused] = useState(false);
  // While typing, the input keeps its own text so a saved value arriving a tick late can't
  // overwrite letters or move the cursor (see lib/draft-input).
  const controlled = props.value !== undefined;
  const incoming = props.value ?? "";
  const [draft, setDraft] = useState<Draft>(null);
  if (controlled && draft) {
    if (isOutsideChange(draft, incoming)) setDraft(startDraft(incoming));
    else if (seenEcho(draft, incoming) !== draft) setDraft(seenEcho(draft, incoming));
  }
  const text = controlled ? shown(draft, incoming) : undefined;
  useEffect(() => {
    if (!autoGrow || Platform.OS !== "web") return;
    const id = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(id);
  });
  // Re-measure whenever the box's width changes (shown after being hidden, window resized…).
  useEffect(() => {
    const el = box.current as unknown as HTMLElement | null;
    if (!autoGrow || Platform.OS !== "web" || !el || typeof ResizeObserver === "undefined") return;
    let lastW = -1;
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== lastW) {
        lastW = el.clientWidth;
        measure();
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoGrow]);
  useEffect(() => {
    if (!autoGrow || Platform.OS !== "web" || typeof document === "undefined" || !document.fonts) return;
    let live = true;
    void document.fonts.ready.then(() => live && measure());
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoGrow]);
  return (
    <TextInput
      ref={box}
      onLayout={(e) => {
        if (autoGrow) requestAnimationFrame(measure);
        props.onLayout?.(e);
      }}
      placeholderTextColor={alpha("mutedForeground", "99")}
      {...props}
      value={text}
      onChangeText={(t) => {
        if (controlled) setDraft(typed(draft, incoming, t));
        props.onChangeText?.(t);
      }}
      onFocus={(e) => {
        setFocused(true);
        // iOS Safari often puts the cursor in front of the text when you tap into a field. If it
        // lands at the very start of something already written, move it to the end so you can
        // keep typing.
        if (Platform.OS === "web") {
          requestAnimationFrame(() => {
            const el = box.current as unknown as HTMLInputElement | null;
            if (!el || typeof el.setSelectionRange !== "function") return;
            const len = el.value.length;
            if (len > 0 && el.selectionStart === 0 && el.selectionEnd === 0) el.setSelectionRange(len, len);
          });
        }
        if (controlled) setDraft(startDraft(incoming));
        props.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        setDraft(null);
        props.onBlur?.(e);
      }}
      onContentSizeChange={(e) => {
        if (autoGrow && Platform.OS !== "web") setContentHeight(e.nativeEvent.contentSize.height);
        props.onContentSizeChange?.(e);
      }}
      multiline={multiline}
      numberOfLines={autoGrow ? 1 : lines} // autoGrow: start at one row (browsers default to two), then grow
      style={[
        s.ruleInput,
        WEB_NO_OUTLINE,
        focused && s.ruleInputFocused,
        multiline && !autoGrow && { minHeight: 28 * (lines ?? 1), textAlignVertical: "top" },
        autoGrow && { textAlignVertical: "top", minHeight: lines ? 28 * lines : undefined },
        italicGold && { fontFamily: fonts.displayItalic, color: colors.gold, fontSize: 17 },
        style,
        autoGrow && contentHeight ? { height: contentHeight } : null,
      ]}
    />
  );
}

/**
 * A block of ruled lines (multi-line writing area): one dashed line per row, like a notebook page,
 * and it grows with the text instead of scrolling.
 */
export function RuledArea({ lines = 3, ...props }: TextInputProps & { lines?: number }) {
  const [height, setHeight] = useState(0);
  const rows = Math.max(lines, Math.round(height / RULE_ROW));
  return (
    <View style={s.ruledWrap} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} pointerEvents="none" style={[s.ruledLine, { top: (i + 1) * RULE_ROW - 1 }]} />
      ))}
      <RuleInput autoGrow lines={lines} {...props} style={[s.ruled, props.style]} />
    </View>
  );
}

export function CheckBox({ checked, onChange, size = 18, faint }: { checked: boolean; onChange?: (v: boolean) => void; size?: number; faint?: boolean }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange?.(!checked)}
      disabled={!onChange}
      hitSlop={8}
      style={[s.check, { width: size, height: size }, faint && { opacity: 0.3 }]}
    >
      {checked ? <Text style={[s.checkMark, { fontSize: size * 0.7 }]}>✓</Text> : null}
    </Pressable>
  );
}

export function GhostButton({ children, style, ...props }: PressableProps & { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" {...props} hitSlop={6} style={({ pressed }) => [s.ghost, pressed && { opacity: 0.6 }, style]}>
      {typeof children === "string" ? <Text style={s.ghostText}>{children}</Text> : children}
    </Pressable>
  );
}

/** Phones/tablets: fingers need a bigger target than a mouse. */
const coarsePointer = Platform.OS !== "web" || (typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches);

/** The ✕ for removing a line — small on desktop, a comfortable 40px tap target on touch screens. */
export function RemoveButton({ style, ...props }: PressableProps & { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" hitSlop={coarsePointer ? 4 : 6} {...props} style={({ pressed }) => [coarsePointer ? s.removeTouch : s.remove, pressed && { opacity: 0.5 }, style]}>
      <X size={coarsePointer ? 17 : 13} color={colors.mutedForeground} strokeWidth={coarsePointer ? 1.8 : 1.6} />
    </Pressable>
  );
}

/** `wine`: filled red, like "Complete week" when it's time — something to do now. */
export function OutlineButton({ children, gold, wine, style, ...props }: PressableProps & { children: ReactNode; gold?: boolean; wine?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable {...props} style={({ pressed }) => [s.outline, gold && { borderColor: colors.gold }, wine && { backgroundColor: colors.wineFill, borderColor: colors.wineLine }, pressed && { opacity: 0.6 }, style]}>
      <Text style={[s.outlineText, gold && { color: colors.gold }, wine && { color: colors.onWine }]}>{children}</Text>
    </Pressable>
  );
}

export function SolidButton({ children, style, disabled, ...props }: PressableProps & { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable {...props} disabled={disabled} style={({ pressed }) => [s.solid, (pressed || disabled) && { opacity: 0.5 }, style]}>
      <Text style={s.solidText}>{children}</Text>
    </Pressable>
  );
}

/** The Today-button style, full width: gold pill with a light uppercase label. */
export function GoldButton({ children, style, disabled, ...props }: PressableProps & { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" {...props} disabled={disabled} style={({ pressed }) => [s.gold, (pressed || disabled) && { opacity: 0.6 }, style]}>
      <Text style={s.goldText}>{children}</Text>
    </Pressable>
  );
}

export function Card({ children, highlighted, style }: { children: ReactNode; highlighted?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, highlighted && s.cardHighlighted, style]}>{children}</View>;
}

export function Rule({ dashed }: { dashed?: boolean }) {
  return <View style={[s.rule, dashed && { borderStyle: "dashed" }]} />;
}

/**
 * Empty ruled rows, like the paper planner. With onWrite, each row is a real place to type: the
 * phone puts the cursor right in it (no blank item made first and focused later, which iPhones
 * don't allow), and a task is only made once something is written (Enter or tapping away).
 * With onAdd (older use), tapping a row calls it.
 */
export function BlankRows({
  count,
  size = 18,
  onAdd,
  onWrite,
  startOnType,
  withOptions,
  lead,
  placeholder,
  ruleless,
}: {
  /** No dashed line under the empty lines (where rows are already ruled). */
  ruleless?: boolean;
  /** Shown in the first empty line. */
  placeholder?: string;
  /** Drawn before each line's checkbox (a grip-sized space, so boxes line up with draggable tasks). */
  lead?: ReactNode;
  count: number;
  size?: number;
  onAdd?: () => void;
  /** `focus`: move the cursor into the new item (only when it was made from the first letter). */
  /** `"menu"`: written with the line's ⋯ — open the new item's options (days, time…). */
  onWrite?: (text: string, focus: boolean | "menu") => void;
  /** Show a ⋯ on the line you're writing in (task lists): saves it and opens its options. */
  withOptions?: boolean;
  /** The first letter typed makes the item (so its options show while you write); onWrite then gets that letter. */
  startOnType?: boolean;
}) {
  // While you're writing in one, the empty lines don't shrink (the new item takes one above), so
  // the line you're on — and the phone keyboard — stays put after Enter.
  const [hold, setHold] = useState(0);
  const n = Math.max(count, hold);
  // On touch screens the cursor can't be moved into the new item by the app (the phone keeps the
  // keyboard on the line you tapped), so there the line saves on Enter instead.
  const live = startOnType && !TOUCH;
  if (n <= 0) return null;
  return (
    <>
      {Array.from({ length: n }).map((_, i) =>
        onWrite ? (
          <DraftRow
            key={`blank-${i}`}
            size={size}
            onWrite={onWrite}
            startOnType={live}
            withOptions={withOptions ?? startOnType}
            lead={lead}
            placeholder={i === 0 ? placeholder : undefined}
            ruleless={ruleless}
            onFocus={() => setHold(n)}
            onBlur={() => setHold(0)}
          />
        ) : (
          <Pressable
            key={`blank-${i}`}
            onPress={onAdd}
            disabled={!onAdd}
            accessibilityRole={onAdd ? "button" : undefined}
            accessibilityLabel={onAdd ? "Add a line" : undefined}
            style={[s.blankRow, lead ? s.blankRowLead : null]}
          >
            {lead}
            <CheckBox size={size} checked={false} faint />
            <View style={{ flex: 1 }}>
              <Rule dashed />
            </View>
          </Pressable>
        ),
      )}
    </>
  );
}

const TOUCH = Platform.OS !== "web" || (typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches);

function DraftRow({
  size,
  onWrite,
  startOnType,
  withOptions,
  onFocus,
  onBlur,
  lead,
  placeholder,
  ruleless,
}: {
  ruleless?: boolean;
  placeholder?: string;
  lead?: ReactNode;
  size: number;
  onWrite: (text: string, focus: boolean | "menu") => void;
  startOnType?: boolean;
  withOptions?: boolean;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  const [text, setText] = useState("");
  // Live line: the first letter hands over to the new item (which takes the cursor). The line then
  // starts fresh (new key), so it can't hand over twice or keep stray letters.
  const [round, setRound] = useState(0);
  // Tapping ⋯ blurs the line first; saving waits a moment so ⋯ can take it instead.
  const blurTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (blurTimer.current) clearTimeout(blurTimer.current);
  }, []);
  if (startOnType)
    return (
      <View style={[s.blankRow, lead ? s.blankRowLead : null]}>
        {lead}
        <CheckBox size={size} checked={false} faint />
        <RuleInput
          key={round}
          value=""
          onChangeText={(t) => {
            if (!t.trim()) return;
            onWrite(t, true);
            setRound((r) => r + 1);
          }}
          accessibilityLabel="Add a line"
          placeholder={placeholder}
          style={[{ flex: 1, fontSize: size <= 16 ? 13 : 14 }, ruleless && { borderBottomWidth: 0 }]}
        />
      </View>
    );
  const commit = () => {
    const t = text.trim();
    // Saved from this line: the cursor stays here for the next one.
    if (t) onWrite(t, false);
    setText("");
  };
  return (
    <View style={[s.blankRow, lead ? s.blankRowLead : null]}>
      {lead}
      <CheckBox size={size} checked={false} faint />
      <RuleInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={commit}
        onFocus={onFocus}
        onBlur={() => {
          if (withOptions) blurTimer.current = setTimeout(commit, 220);
          else commit();
          onBlur?.();
        }}
        submitBehavior="submit"
        blurOnSubmit={false}
        accessibilityLabel="Add a line"
        placeholder={placeholder}
        style={[{ flex: 1, fontSize: size <= 16 ? 13 : 14 }, ruleless && { borderBottomWidth: 0 }]}
      />
      {/* While you write (phones save the line on Enter): ⋯ saves it and opens its options —
          day, time, area — right away. */}
      {withOptions && text.trim() ? (
        <GhostButton
          accessibilityLabel="Save and set day, time…"
          onPress={() => {
            if (blurTimer.current) clearTimeout(blurTimer.current);
            const t = text.trim();
            setText("");
            if (t) onWrite(t, "menu");
          }}
        >
          <Text style={s.draftMore}>⋯</Text>
        </GhostButton>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  draftMore: { fontFamily: fonts.sans, fontSize: 18, color: colors.gold, paddingHorizontal: 4 },
  display: { fontFamily: fonts.display, fontSize: 44, lineHeight: 46, color: colors.ink, letterSpacing: -0.5 },
  displayItalic: { fontFamily: fonts.displayItalic, color: colors.gold },
  eyebrow: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 4, textTransform: "uppercase", color: colors.mutedForeground },
  body: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: colors.ink },
  sectionLabel: {
    flexDirection: "row",
    alignItems: "center",
    // No line under titles, anywhere in the app.
    marginBottom: 10,
  },
  sectionLabelLarge: { marginBottom: 12 },
  sectionLabelTextLarge: { fontSize: 16, letterSpacing: 2.6 },
  // Titles stand out from the rows: bigger caps (same colour as before).
  sectionLabelText: { fontFamily: fonts.sansSemiBold, fontSize: 13, letterSpacing: 2.2, textTransform: "uppercase", color: colors.mutedForeground },
  ruleInputFocused: { borderBottomColor: colors.gold, borderStyle: "solid" },
  ruleInput: {
    fontFamily: fonts.sans,
    fontSize: 14,
    lineHeight: 20,
    color: colors.ink,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
    borderStyle: "dashed",
    paddingVertical: 4,
    paddingHorizontal: 2,
    width: "100%",
  },
  ruled: { lineHeight: RULE_ROW, paddingVertical: 0, paddingTop: 2, borderBottomWidth: 0 },
  ruledWrap: { position: "relative" },
  ruledLine: { position: "absolute", left: 0, right: 0, height: 0, borderBottomWidth: 1, borderBottomColor: colors.rule, borderStyle: "dashed" },
  check: { borderWidth: 1, borderColor: colors.gold, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: "transparent" },
  checkMark: { color: colors.ink, fontFamily: fonts.sansSemiBold, lineHeight: undefined },
  remove: { padding: space.xs, alignItems: "center", justifyContent: "center" },
  removeTouch: { width: 40, height: 36, alignItems: "center", justifyContent: "center" },
  ghost: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: space.xs, paddingHorizontal: space.xs },
  ghostText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
  outline: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 14, alignSelf: "flex-start" },
  outlineText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: colors.ink },
  solid: { backgroundColor: colors.ink, borderRadius: radius.pill, paddingVertical: 10, paddingHorizontal: 18, alignItems: "center" },
  solidText: { fontFamily: fonts.sansMedium, fontSize: 13, letterSpacing: 1, textTransform: "uppercase", color: colors.paper },
  card: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.md, padding: space.md, backgroundColor: "transparent" },
  cardHighlighted: { borderColor: colors.gold, backgroundColor: alpha("card", "80") },
  rule: { borderBottomWidth: 1, borderBottomColor: colors.rule, height: 28 },
  blankRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  // Beside draggable tasks: the same spacing as a task row.
  blankRowLead: { gap: 6 },
  gold: { alignSelf: "stretch", alignItems: "center", justifyContent: "center", height: 50, borderRadius: 6, backgroundColor: colors.gold },
  goldText: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 2.5, textTransform: "uppercase", color: colors.paper },
});
