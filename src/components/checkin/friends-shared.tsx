// Friends' shared month cards. On the Week page: a small line when a friend has shared their month
// ("Ana shared her November ✨ · See it"); it opens her card, where you can cheer it. Each share
// shows once: opening it or ✕ puts it away (remembered on this device).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { addMonths, format } from "date-fns";
import { Sparkles, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { togetherAvailable, useMatesCheckins, type MateCheckin } from "@/data/checkins";
import { monthKey, parseCard } from "@/lib/checkin";
import { fromISO } from "@/lib/dates";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";
import { MonthCard } from "./month-card";

const SEEN = "fp.sharedSeen.";

/** A friend's shared month as the same card you make, with a cheer. Null if they shared no card. */
export function FriendMonthCard({ c, month, onCheer }: { c: MateCheckin; month: string; onCheer: () => void }) {
  const card = parseCard(c.card);
  if (!card) return null;
  return (
    <View style={{ gap: space.sm }}>
      <MonthCard data={{ month, name: c.name, note: c.note ?? "", ...card }} />
      <Pressable
        onPress={onCheer}
        accessibilityRole="button"
        accessibilityState={{ selected: c.cheered }}
        style={({ pressed }) => [s.cheer, c.cheered && s.cheerOn, pressed && { opacity: 0.7 }]}
      >
        <Text style={[s.cheerText, c.cheered && { color: colors.paper }]}>🥂 {c.cheered ? "Cheered" : "Cheer"}{c.cheers ? ` · ${c.cheers}` : ""}</Text>
      </Pressable>
    </View>
  );
}

/** The Week page line. Looks at this month and last month (check-ins happen around month end). */
export function FriendsSharedLine() {
  const now = new Date();
  const thisMonth = monthKey(now);
  const lastMonth = monthKey(addMonths(now, -1));
  const a = useMatesCheckins(thisMonth);
  const b = useMatesCheckins(lastMonth);
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const [open, setOpen] = useState<{ c: MateCheckin; month: string } | null>(null);
  useEffect(() => {
    AsyncStorage.getAllKeys()
      .then((keys) => setSeen(new Set(keys.filter((k) => k.startsWith(SEEN)).map((k) => k.slice(SEEN.length)))))
      .catch(() => setSeen(new Set()));
  }, []);
  if (!togetherAvailable || !seen) return null;

  const shared = [
    ...a.checkins.map((c) => ({ c, month: thisMonth, cheer: a.cheer })),
    ...b.checkins.map((c) => ({ c, month: lastMonth, cheer: b.cheer })),
  ].filter((x) => parseCard(x.c.card) && !seen.has(x.c.id));
  const live = open ? [...a.checkins, ...b.checkins].find((c) => c.id === open.c.id) ?? open.c : null;
  const first = shared[0];
  const markSeen = (id: string) => {
    setSeen((cur) => new Set([...(cur ?? []), id]));
    AsyncStorage.setItem(SEEN + id, "1").catch(() => undefined);
  };

  return (
    <>
      {first ? (
        <View style={s.line}>
          <Sparkles size={14} color={colors.gold} strokeWidth={1.8} />
          <Text style={s.text}>
            {first.c.name} shared {format(fromISO(first.month), "MMMM")}
            {shared.length > 1 ? `, and ${shared.length - 1} more` : ""}
          </Text>
          <Pressable
            onPress={() => {
              setOpen({ c: first.c, month: first.month });
              markSeen(first.c.id);
            }}
            accessibilityRole="button"
            style={({ pressed }) => [s.see, pressed && { opacity: 0.7 }]}
          >
            <Text style={s.seeText}>See it</Text>
          </Pressable>
          <Pressable onPress={() => markSeen(first.c.id)} accessibilityLabel="Not now" hitSlop={8}>
            <X size={14} color={colors.mutedForeground} strokeWidth={1.8} />
          </Pressable>
        </View>
      ) : null}
      <Modal visible={!!open} transparent animationType="fade" onRequestClose={() => setOpen(null)}>
        <Pressable style={s.backdrop} onPress={() => setOpen(null)} accessibilityLabel="Close">
          <ScrollView contentContainerStyle={s.sheet}>
            <Pressable onPress={() => undefined} style={{ width: "100%", maxWidth: 400 }}>
              {open && live ? (
                <FriendMonthCard c={live} month={open.month} onCheer={() => (open.month === thisMonth ? a.cheer : b.cheer)(live.id)} />
              ) : null}
            </Pressable>
          </ScrollView>
        </Pressable>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  line: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: alpha("gold", "80"),
    backgroundColor: alpha("card", "80"),
    marginBottom: space.md,
  },
  text: { flex: 1, fontFamily: fonts.sans, fontSize: 13, color: colors.ink },
  see: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: colors.gold },
  seeText: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 1.6, textTransform: "uppercase", color: colors.paper },
  backdrop: { flex: 1, backgroundColor: alpha("ink", "66") },
  sheet: { flexGrow: 1, alignItems: "center", justifyContent: "center", padding: space.lg },
  cheer: { alignSelf: "center", borderWidth: 1, borderColor: colors.gold, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 16, backgroundColor: colors.card },
  cheerOn: { backgroundColor: colors.gold },
  cheerText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 1.2, textTransform: "uppercase", color: colors.gold },
});
