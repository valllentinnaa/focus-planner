import { Link, usePathname, useRouter } from "expo-router";
import { CalendarDays, CalendarRange, ClipboardList, Gift, House, Images, Lightbulb, MoreHorizontal, Plane, Plus, Settings as SettingsIcon, Target, UtensilsCrossed, type LucideIcon } from "lucide-react-native";
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSettings } from "@/data/profile";
import { splitMenu, type PageKey } from "@/lib/menu";
import { alpha, colors, fonts, gutterFor, layout, space } from "@/theme/tokens";

const ICONS: Record<PageKey, LucideIcon> = {
  week: CalendarDays,
  month: CalendarRange,
  quarter: Target,
  vision: Images,
  travel: Plane,
  food: UtensilsCrossed,
  presents: Gift,
  family: House,
  clipboard: ClipboardList,
  ideas: Lightbulb,
};

export const PHONE_MAX = 600;
export const useIsPhone = () => useWindowDimensions().width < PHONE_MAX;

/** Main-menu pages and the ones under "More", from the user's Settings. */
function useMenu(phone: boolean) {
  const { settings } = useSettings();
  return splitMenu(settings, phone);
}

export function AppHeader() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { settings } = useSettings();
  const isPhone = useIsPhone();
  const name = settings.ownerName.trim();
  const ownerLabel = name ? `${name}'s` : "Focus";
  const iconSize = 38;
  const pathname = usePathname();
  const onToday = pathname === "/today";
  const onClipboard = pathname === "/clipboard";
  const { plusButton } = useMenu(isPhone);
  const gutter = gutterFor(useWindowDimensions().width);

  return (
    <View style={[s.bar, { paddingTop: insets.top + space.sm }]} nativeID="fp-header">
      <View style={[s.inner, { paddingHorizontal: gutter }]}>
        <Link href="/" asChild>
          <Pressable style={s.brand}>
            <Text style={[s.brandName, isPhone && { fontSize: 20 }]}>{ownerLabel}</Text>
            <Text style={[s.brandSub, isPhone && { fontSize: 17 }]}> planner</Text>
          </Pressable>
        </Link>

        <View style={s.nav}>
          {settings.showDaily ? (
            // Phone: one shortcut that flips — "Week" while you're on Today, "Today" everywhere else.
            // Laptop: always "Today"; filled as a shortcut, outlined while you're on Today.
            <Pressable
              accessibilityLabel={isPhone && onToday ? "Week" : "Today"}
              accessibilityState={isPhone ? undefined : { selected: onToday }}
              onPress={() => router.push(isPhone && onToday ? "/" : "/today")}
              style={({ pressed }) => [s.todayBtn, { height: iconSize }, !isPhone && onToday && s.todayBtnActive, pressed && { opacity: 0.8 }]}
            >
              <Text style={[s.todayText, !isPhone && onToday && s.todayTextActive]}>{isPhone && onToday ? "Week" : "Today"}</Text>
            </Pressable>
          ) : null}
          {isPhone ? null : <DesktopTabs />}

          {plusButton ? (
            <Pressable
              accessibilityLabel="Clipboard — quick dump"
              onPress={() => router.push("/clipboard")}
              accessibilityState={{ selected: onClipboard }}
              // Like Today: filled gold as a shortcut, plain outline while you're on the Clipboard.
              style={({ pressed }) => [s.iconBtn, s.iconBtnOutline, !onClipboard && s.iconBtnOn, pressed && { opacity: 0.8 }]}
            >
              <View style={s.iconCenter} pointerEvents="none">
                <Plus size={19} color={onClipboard ? colors.gold : colors.paper} strokeWidth={1.8} />
              </View>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityLabel="Settings"
            onPress={() => router.push("/settings")}
            style={[s.iconBtn, s.iconBtnOutline]}
          >
            {/* Absolutely centred so the SVG can't sit off-centre on any platform. */}
            <View style={s.iconCenter} pointerEvents="none">
              <SettingsIcon size={19} color={colors.gold} strokeWidth={1.8} />
            </View>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function Icon({ k, size, color }: { k: PageKey; size: number; color: string }) {
  const C = ICONS[k];
  return <C size={size} color={color} strokeWidth={1.6} />;
}

/** Desktop: Week · 12W stay visible; the other pages sit in a "⋯" dropdown. */
function DesktopTabs() {
  const pathname = usePathname();
  const router = useRouter();
  const { primary, more } = useMenu(false);
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [menu, setMenu] = useState<{ top: number; right: number } | null>(null);
  const { width } = useWindowDimensions();
  const moreActive = more.some((t) => t.href === pathname);

  const open = () =>
    anchor.current?.measureInWindow((x, y, w, h) => setMenu({ top: y + h + 4, right: Math.max(8, width - (x + w)) }));

  return (
    <>
      {primary.map((t) => {
        const active = pathname === t.href;
        return (
          <Link key={t.href} href={t.href} asChild>
            <Pressable hitSlop={4} style={s.tab}>
              <Text style={[s.tabText, active && s.tabTextActive]}>{t.label}</Text>
              <View style={[s.underline, active && s.underlineActive]} />
            </Pressable>
          </Link>
        );
      })}
      {more.length ? (
        <View ref={anchor} collapsable={false}>
          <Pressable hitSlop={4} style={s.tab} onPress={open} accessibilityLabel="More pages" accessibilityState={{ expanded: !!menu }}>
            <MoreHorizontal size={16} color={moreActive || menu ? colors.ink : colors.mutedForeground} strokeWidth={1.75} />
            <View style={[s.underline, moreActive && s.underlineActive]} />
          </Pressable>
        </View>
      ) : null}

      <Modal visible={!!menu} transparent animationType="fade" onRequestClose={() => setMenu(null)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setMenu(null)} accessibilityLabel="Close menu" />
        {menu ? (
          <View style={[s.dropdown, { top: menu.top, right: menu.right }]}>
            {more.map((t) => {
              const active = pathname === t.href;
              return (
                <Pressable
                  key={t.href}
                  style={(state) => [s.dropItem, ((state as { hovered?: boolean }).hovered || state.pressed) && { backgroundColor: colors.muted }]}
                  onPress={() => {
                    setMenu(null);
                    router.navigate(t.href);
                  }}
                >
                  <Icon k={t.key} size={16} color={active ? colors.gold : colors.ink} />
                  <Text style={[s.dropText, active && { color: colors.gold }]}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
      </Modal>
    </>
  );
}

/** Phone-only bottom bar: Week · 12W · More (a sheet with the other pages). */
export function BottomNav() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const pathname = usePathname();
  const router = useRouter();
  const isPhone = useIsPhone();
  const { primary, more } = useMenu(true);
  const [moreOpen, setMoreOpen] = useState(false);
  if (!isPhone) return null;

  const moreActive = more.some((t) => t.href === pathname);
  const item = (label: string, active: boolean, Glyph: LucideIcon, onPress: () => void) => {
    const color = active ? colors.ink : colors.mutedForeground;
    return (
      <Pressable key={label} onPress={onPress} style={s.bottomItem} accessibilityRole="tab" accessibilityState={{ selected: active }}>
        <Glyph size={18} color={color} strokeWidth={1.75} />
        <Text style={[s.bottomLabel, { color }]}>{label}</Text>
      </Pressable>
    );
  };

  return (
    <>
      <View style={[s.bottomBar, { paddingBottom: insets.bottom }]} nativeID="fp-bottom-nav" accessibilityRole="tablist">
        {primary.map((t) => item(t.label, pathname === t.href, ICONS[t.key], () => router.navigate(t.href)))}
        {more.length ? item("More", moreActive || moreOpen, MoreHorizontal, () => setMoreOpen(true)) : null}
      </View>

      <BottomSheet open={moreOpen} onClose={() => setMoreOpen(false)}>
        {/* Scrolls when it's taller than the screen (large text sizes). */}
        <Pressable style={[s.sheet, { paddingBottom: insets.bottom + space.xl, maxHeight: height * 0.9 }]}>
          <ScrollView bounces={false} contentContainerStyle={{ flexGrow: 0 }}>
          <View style={s.grabber} />
          <Text style={s.sheetLabel}>More</Text>
          {more.map((t) => {
            const active = pathname === t.href;
            return (
              <Pressable
                key={t.href}
                style={s.sheetRow}
                onPress={() => {
                  setMoreOpen(false);
                  router.navigate(t.href);
                }}
              >
                <Icon k={t.key} size={20} color={active ? colors.gold : colors.ink} />
                <Text style={[s.sheetItem, active && s.sheetItemActive]}>{t.label}</Text>
              </Pressable>
            );
          })}
          </ScrollView>
        </Pressable>
      </BottomSheet>
    </>
  );
}

/**
 * The dim fades in place while only the sheet slides up (a "slide" Modal moved the dim with
 * it, so it crept up the page and lingered over the bottom bar when closing).
 */
function BottomSheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  const [shown, setShown] = useState(open);
  // Mount as soon as it opens; unmount only after the closing slide.
  if (open && !shown) setShown(true);
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: open ? 1 : 0, duration: open ? 260 : 200, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== "web" }).start(({ finished }) => {
      if (finished && !open) setShown(false);
    });
  }, [open, t]);
  const slide = t.interpolate({ inputRange: [0, 1], outputRange: [480, 0] });
  return (
    <Modal visible={shown} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, s.sheetDim, { opacity: t }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      </Animated.View>
      <Animated.View pointerEvents="box-none" style={[s.sheetWrap, { transform: [{ translateY: slide }] }]}>
        {children}
      </Animated.View>
    </Modal>
  );
}

export const BOTTOM_NAV_HEIGHT = 58;

const s = StyleSheet.create({
  bar: { borderBottomWidth: 1, borderBottomColor: colors.rule, backgroundColor: colors.paper },
  inner: {
    width: "100%",
    maxWidth: layout.maxWidth,
    alignSelf: "center",
    paddingHorizontal: layout.gutter,
    paddingBottom: space.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: space.sm,
  },
  brand: { flexDirection: "row", alignItems: "baseline" },
  brandName: { fontFamily: fonts.display, fontSize: 22, color: colors.ink },
  brandSub: { fontFamily: fonts.displayItalic, fontSize: 19, color: colors.gold },
  nav: { flexDirection: "row", alignItems: "center", flexShrink: 1, flexWrap: "wrap", gap: 6 },
  tabWrap: { flexDirection: "row", alignItems: "center" },
  divider: { width: 1, height: 12, backgroundColor: colors.rule, marginHorizontal: 6 },
  // Same height as the Today / Settings buttons with the label centred on the same line;
  // the underline sits just below the label without pushing it up.
  tab: { height: 38, paddingHorizontal: 10, alignItems: "center", justifyContent: "center" },
  tabText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2.5, textTransform: "uppercase", color: colors.mutedForeground },
  tabTextActive: { color: colors.ink },
  underline: { position: "absolute", left: 10, right: 10, bottom: 5, height: 1.5, borderRadius: 1, backgroundColor: "transparent" },
  underlineActive: { backgroundColor: colors.ink },
  // Settings button: 38px circle, gold border, gear centred. Same size on phones and desktop.
  iconBtn: { width: 38, height: 38, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  iconBtnOn: { backgroundColor: colors.gold },
  iconCenter: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, alignItems: "center", justifyContent: "center" },
  // marginLeft + the nav's 6px gap = the original 8px (space.sm) spacing.
  iconBtnOutline: { borderWidth: 1, borderColor: colors.gold, marginLeft: space.sm - 6 },
  todayBtn: { borderRadius: 6, borderWidth: 1, borderColor: colors.gold, backgroundColor: colors.gold, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", marginLeft: space.xs },
  // Laptop, on the Today page: inverted (outline + gold text) to show where you are.
  todayBtnActive: { backgroundColor: "transparent" },
  todayTextActive: { color: colors.gold },
  todayText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: colors.paper },
  dropdown: {
    position: "absolute",
    minWidth: 180,
    paddingVertical: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: 8,
    shadowColor: colors.ink,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  dropItem: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 10, paddingHorizontal: space.lg },
  dropText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: colors.ink },
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: colors.rule,
    // Lighter "card" tone (like the Focus box) so the bar stands out from the page.
    backgroundColor: colors.card,
  },
  bottomItem: { flex: 1, alignItems: "center", gap: 4, paddingVertical: 10 },
  bottomLabel: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 1.8, textTransform: "uppercase" },
  sheetDim: { backgroundColor: alpha("ink", "4d") },
  sheetWrap: { position: "absolute", left: 0, right: 0, bottom: 0 },
  sheet: { backgroundColor: colors.paper, borderTopWidth: 1, borderColor: colors.rule, borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: space.xl, paddingTop: space.lg },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.rule, marginBottom: space.lg },
  sheetLabel: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground, marginBottom: space.md },
  sheetRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 14, borderBottomWidth: 1, borderStyle: "dashed", borderBottomColor: colors.rule },
  sheetItem: { fontFamily: fonts.display, fontSize: 24, color: colors.ink },
  sheetItemActive: { fontFamily: fonts.displayItalic, color: colors.gold },
});
