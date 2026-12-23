import { addDays, addWeeks, format } from "date-fns";
import { textPx } from "@/lib/text-size";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Archive, CalendarDays, Settings2, Share2, X } from "lucide-react-native";
import { Link } from "expo-router";
import { useSettings } from "@/data/profile";
import { foodShown } from "@/lib/food-layout";
import { MealRow } from "@/components/meal-row";
import { CustomDate } from "@/components/custom-date";
import { useFoodItems, useFoodWeek } from "@/data/food";
import { shoppingSharingAvailable, useFriendShopping, useShoppingShares } from "@/data/shopping-share";
import { ShoppingShareSheet } from "@/components/shopping-share";
import { fromISO, mondayOf, toISO, weekKey, dayChipLabel } from "@/lib/dates";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { Columns, Column, PageTitle, Screen, useIsWide } from "@/components/screen";
import { mealMove, orderFoodList } from "@/lib/food";
import { IdeaList } from "@/components/idea-list";
import { useIdeas } from "@/data/ideas";
import { DateNav } from "@/components/date-nav";
import { BlankRows, Body, CheckBox, GhostButton, RemoveButton, RuleInput, SectionLabel } from "@/components/ui";

const LISTS = [
  { key: "shopping", label: "Shopping list" },
  { key: "cooking", label: "Cooking list" },
] as const;
/** Items shown per list before "+N more" (computer / phone). */
const FOOD_VISIBLE_WIDE = 8;
const FOOD_VISIBLE_PHONE = 5;
const DAYS = ["M", "T", "W", "TH", "F", "SA", "SU"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/**
 * Food ideas (bottom of the Food page): food ideas and things not bought/cooked this week, parked
 * instead of being moved on. Folded; opens to the list (first few, then "+N more"). → sends a line
 * to this or next week's Shopping or Cooking list.
 */
function FoodDump() {
  const ideas = useIdeas();
  const [open, setOpen] = useState(false);
  const n = ideas.ideas.filter((i) => i.area === "food").length;
  return (
    <View style={{ marginTop: space.xl, maxWidth: 760 }}>
      <SectionLabel large right={open ? <GhostButton onPress={() => setOpen(false)}>Hide</GhostButton> : undefined}>Food ideas</SectionLabel>
      {!open ? (
        // Folded: say what's in here, with the way in right under the title.
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={{ marginTop: space.xs }}>
          <Text style={s.ideasHint}>
            {n ? `${n} saved ${n === 1 ? "idea" : "ideas"} to shop or cook another week. ` : "Park meals and ingredients here for another week. "}
            <Text style={s.ideasOpen}>{n ? "Show ↓" : "Add one ↓"}</Text>
          </Text>
        </Pressable>
      ) : null}
      {open ? (
        <View style={{ marginTop: space.sm }}>
          <IdeaList
            area="food"
            ideas={ideas.ideas}
            placeholder="a food idea…"
            onAdd={(text) => ideas.add({ area: "food", text, position: n })}
            onEdit={(id, text) => ideas.update(id, { text })}
            onRemove={(id) => ideas.remove(id)}
            moveTo={(idea) => [
              { title: "This week", options: [
                { label: "Shopping", go: () => ideas.toFood(idea, "shopping", 0) },
                { label: "Cooking", go: () => ideas.toFood(idea, "cooking", 0) },
              ] },
              { title: "Next week", options: [
                { label: "Shopping", go: () => ideas.toFood(idea, "shopping", 1) },
                { label: "Cooking", go: () => ideas.toFood(idea, "cooking", 1) },
              ] },
            ]}
          />
        </View>
      ) : null}
    </View>
  );
}

export default function FoodScreen() {
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const key = weekKey(weekStart);
  const { doc, patch, loading: docLoading } = useFoodWeek(key);
  const shares = useShoppingShares();
  const [sharing, setSharing] = useState(false);
  // Sections you turned off in Food settings (Food ideas always show).
  const { settings } = useSettings();
  const showSection = (k: "shopping" | "cooking" | "schedule") => foodShown(settings.foodLayout, k);
  const lists = LISTS.filter((l) => showSection(l.key));
  const { items, add, update, remove, loading: itemsLoading } = useFoodItems(key, shares.sharingWith.size > 0);
  const wide = useIsWide();
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const ideas = useIdeas();

  const addText = (list: "shopping" | "cooking", raw: string) => {
    const text = raw.trim().slice(0, 300);
    if (!text) return;
    add({ week_start: key, list, text, position: items.filter((i) => i.list === list).length });
  };
  // Cooking item whose day is being chosen.
  const [picking, setPicking] = useState<string | null>(null);
  const pickingItem = items.find((i) => i.id === picking) ?? null;
  const mealsByDay = (iso: string) => items.filter((i) => i.list === "cooking" && i.cook_date === iso);
  // Written straight into the schedule: a cooking item for that day (with its checkbox, and on
  // the cooking list with the day's tag), like one planned from the list.
  const addMeal = (dayIndex: number, raw: string) => {
    const text = raw.trim().slice(0, 300);
    if (!text) return;
    add({ week_start: key, list: "cooking", text, cook_date: toISO(addDays(weekStart, dayIndex)), position: items.filter((i) => i.list === "cooking").length });
  };
  // Older weeks kept the schedule as free text per day: turn each into an item, once.
  const converted = useRef(new Set<string>());
  useEffect(() => {
    if (docLoading || itemsLoading || converted.current.has(key)) return;
    converted.current.add(key);
    const notes = doc.schedule.map((t) => (t ?? "").trim());
    if (!notes.some(Boolean)) return;
    notes.forEach((t, i) => {
      if (t) addMeal(i, t);
    });
    patch((cur) => ({ ...cur, schedule: cur.schedule.map(() => "") }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docLoading, itemsLoading, key]);

  return (
    <Screen>
      <PageTitle
        eyebrow="Weekly"
        title="Food"
        right={
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <DateNav
            label={`${format(weekStart, "MMM d")}  →  ${format(addDays(weekStart, 6), "MMM d, yyyy")}`}
            isoValue={key}
            onPrev={() => setWeekStart(addWeeks(weekStart, -1))}
            onNext={() => setWeekStart(addWeeks(weekStart, 1))}
            onPick={(iso) => setWeekStart(mondayOf(fromISO(iso)))}
          />
          <Link href="/food-settings?from=food" asChild>
            <Pressable accessibilityRole="link" accessibilityLabel="Food settings" hitSlop={8} style={({ pressed }) => [s.tool, pressed && { opacity: 0.6 }]}>
              <Settings2 size={15} color={colors.mutedForeground} strokeWidth={1.75} />
            </Pressable>
          </Link>
          </View>
        }
      />

      {lists.length ? (
      <Columns>
        {lists.map((list) => {
          const rows = orderFoodList(items.filter((i) => i.list === list.key));
          const done = rows.filter((i) => i.done).length;
          // The first few show (undated first on the cooking list), the rest fold under "+N more".
          const limit = wide ? FOOD_VISIBLE_WIDE : FOOD_VISIBLE_PHONE;
          const more = expanded.has(list.key);
          const hidden = Math.max(0, rows.length - limit);
          return (
            <Column key={list.key}>
              <SectionLabel large
                right={
                  <View style={s.labelRight}>
                    <Text style={s.count}>{done}/{rows.length} done</Text>
                    {list.key === "shopping" && shoppingSharingAvailable ? (
                      <Pressable
                        onPress={() => setSharing(true)}
                        accessibilityLabel="Share your shopping list"
                        hitSlop={8}
                        style={({ pressed }) => [s.shareBtn, pressed && { opacity: 0.6 }]}
                      >
                        <Share2 size={13} color={colors.gold} strokeWidth={1.75} />
                        <Text style={s.shareText}>{shares.sharingWith.size ? `Shared · ${shares.sharingWith.size}` : "Share"}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                }
              >
                {list.label}
              </SectionLabel>
              {(more ? rows : rows.slice(0, limit)).map((it) => (
                <View key={it.id} style={s.row}>
                  <CheckBox size={18} checked={it.done} onChange={(done) => update(it.id, { done })} />
                  {/* Editable in place (the row's dashed line is the rule, so the input draws none). */}
                  <RuleInput
                    value={it.text}
                    onChangeText={(text) => update(it.id, { text })}
                    autoGrow
                    blurOnSubmit
                    onSubmitEditing={() => undefined}
                    accessibilityLabel="Edit item"
                    style={[s.itemInput, it.done && s.done]}
                  />
                  {list.key === "cooking" ? (
                    <Pressable
                      accessibilityLabel={it.cook_date ? `Cooking on ${format(fromISO(it.cook_date), "EEEE")}. Change day` : "Choose a day"}
                      onPress={() => setPicking(it.id)}
                      hitSlop={6}
                      style={({ pressed }) => [it.cook_date ? s.dayTag : s.dayBtn, pressed && { opacity: 0.6 }]}
                    >
                      {it.cook_date ? (
                        <Text style={s.dayTagText}>{format(fromISO(it.cook_date), "EEE")}</Text>
                      ) : (
                        <CalendarDays size={15} color={colors.gold} strokeWidth={1.75} />
                      )}
                    </Pressable>
                  ) : null}
                  {!it.done ? (
                    <>
                      {/* Not this week: to next week's list, or into Food ideas. */}
                      <GhostButton accessibilityLabel="Move to next week" onPress={() => update(it.id, { week_start: toISO(addWeeks(weekStart, 1)), cook_date: null })}>
                        <Text style={s.moveIcon}>↪</Text>
                      </GhostButton>
                      <GhostButton
                        accessibilityLabel="Put in Food ideas"
                        onPress={() => {
                          ideas.add({ area: "food", text: it.text, position: 999 });
                          remove(it.id);
                        }}
                      >
                        <Archive size={14} color={colors.mutedForeground} strokeWidth={1.7} />
                      </GhostButton>
                    </>
                  ) : null}
                  <RemoveButton accessibilityLabel="Remove" onPress={() => remove(it.id)} />
                </View>
              ))}
              {hidden ? (
                <Pressable
                  onPress={() =>
                    setExpanded((cur) => {
                      const n = new Set(cur);
                      if (n.has(list.key)) n.delete(list.key);
                      else n.add(list.key);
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
              {/* One empty line to write in: type and press Enter (or click away) to add. */}
              <BlankItem onAdd={(text) => addText(list.key, text)} placeholder="Add an item…" />
              {/* Friends' shopping lists shared with you: same week, you can add, tick, delete. */}
              {list.key === "shopping"
                ? shares.sharedWithMe.map((f) => (
                    <FriendList key={f.user_id} ownerId={f.user_id} name={f.name} weekStart={key} onLeave={() => shares.leave(f.user_id)} />
                  ))
                : null}
            </Column>
          );
        })}
      </Columns>
      ) : null}


      {showSection("schedule") ? (
      <View>
        <SectionLabel large>Cooking schedule</SectionLabel>
        {DAYS.map((d, i) => {
          const meals = mealsByDay(toISO(addDays(weekStart, i)));
          return (
            <View key={d} style={s.schedRow}>
              <Text style={s.dayShort}>{d}</Text>
              <Text style={s.dayLong}>{DAY_NAMES[i]}</Text>
              <View style={{ flex: 1 }}>
                {meals.map((m) => (
                  <MealRow
                    key={m.id}
                    meal={m}
                    onDone={(done) => update(m.id, { done })}
                    onText={(text) => update(m.id, { text })}
                    onTime={(cook_time) => update(m.id, { cook_time })}
                    onRemove={() => update(m.id, { cook_date: null, cook_time: null })}
                    onMove={(d) => update(m.id, mealMove(d))}
                  />
                ))}
                <BlankRows count={1} ruleless onWrite={(text) => addMeal(i, text)} placeholder={meals.length ? "Anything else…" : "What's cooking…"} />
              </View>
            </View>
          );
        })}

      <Modal visible={!!pickingItem} transparent animationType="fade" onRequestClose={() => setPicking(null)}>
        <Pressable style={s.backdrop} onPress={() => setPicking(null)}>
          <Pressable style={s.sheet}>
            <View style={s.sheetHead}>
              <Text style={s.sheetTitle} numberOfLines={1}>{pickingItem ? `Cook “${pickingItem.text}”` : ""}</Text>
              <Pressable accessibilityLabel="Close" hitSlop={10} onPress={() => setPicking(null)}>
                <X size={18} color={colors.mutedForeground} strokeWidth={1.75} />
              </Pressable>
            </View>
            <Text style={s.sheetHint}>It stays on your cooking list and also shows on that day.</Text>
            <View style={s.dayGrid}>
              {DAY_NAMES.map((name, i) => {
                const iso = toISO(addDays(weekStart, i));
                const on = pickingItem?.cook_date === iso;
                return (
                  <Pressable
                    key={iso}
                    style={[s.chip, on && s.chipOn]}
                    onPress={() => {
                      if (pickingItem) update(pickingItem.id, { cook_date: iso });
                      setPicking(null);
                    }}
                  >
                    <Text style={[s.chipText, on && s.chipTextOn]}>{dayChipLabel(addDays(weekStart, i))}</Text>
                  </Pressable>
                );
              })}
              {/* Any date: another week moves the item onto that week's cooking list. */}
              <CustomDate
                style={s.chip}
                onPick={(iso) => {
                  if (pickingItem) update(pickingItem.id, { cook_date: iso, week_start: weekKey(mondayOf(fromISO(iso))) });
                  setPicking(null);
                }}
              >
                <Text style={s.chipText}>Custom</Text>
              </CustomDate>
              {pickingItem?.cook_date ? (
                <Pressable
                  style={s.chip}
                  onPress={() => {
                    update(pickingItem.id, { cook_date: null });
                    setPicking(null);
                  }}
                >
                  <Text style={s.chipText}>No day</Text>
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      </View>
      ) : null}

      {sharing ? <ShoppingShareSheet onClose={() => setSharing(false)} /> : null}

      {/* At the very bottom: the Food dump. */}
      <FoodDump />
    </Screen>
  );
}

/** Someone's shopping list shared with you: live, and you can add, tick and delete on it. */
function FriendList({ ownerId, name, weekStart, onLeave }: { ownerId: string; name: string; weekStart: string; onLeave: () => void }) {
  const list = useFriendShopping(ownerId, weekStart);
  const done = list.items.filter((i) => i.done).length;
  return (
    <View style={{ marginTop: space.xl }}>
      <SectionLabel large right={<Text style={s.count}>{done}/{list.items.length} done</Text>}>{`${name.trim() || "A friend"}’s shopping list`}</SectionLabel>
      {list.items.map((it) => (
        <View key={it.id} style={s.row}>
          <CheckBox size={18} checked={it.done} onChange={(d) => list.setDone(it.id, d)} />
          <Body style={[{ flex: 1 }, it.done && s.done]}>{it.text}</Body>
          <RemoveButton accessibilityLabel="Remove" onPress={() => list.remove(it.id)} />
        </View>
      ))}
      <BlankItem onAdd={list.add} />
      <Pressable onPress={onLeave} hitSlop={6} style={({ pressed }) => [{ alignSelf: "flex-start", marginTop: space.sm }, pressed && { opacity: 0.6 }]}>
        <Text style={s.leave}>Stop seeing this list</Text>
      </Pressable>
    </View>
  );
}

/** An empty list row you can write in: Enter or clicking away adds it, then the row is empty again. */
function BlankItem({ onAdd, placeholder }: { onAdd: (text: string) => void; placeholder?: string }) {
  const [text, setText] = useState("");
  const commit = () => {
    if (text.trim()) onAdd(text);
    setText("");
  };
  return (
    <View style={s.row}>
      <CheckBox size={18} checked={false} faint />
      <RuleInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={commit}
        onBlur={commit}
        blurOnSubmit={false}
        placeholder={placeholder}
        accessibilityLabel="Add an item"
        style={[{ flex: 1 }, s.blankInput]}
      />
    </View>
  );
}

const s = StyleSheet.create({
  moveIcon: { fontSize: 15, color: colors.mutedForeground },
  blankInput: { borderBottomWidth: 0 },
  dayBtn: { width: 28, height: 28, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  dayTag: { borderWidth: 1, borderColor: colors.gold, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2 },
  dayTagText: { fontFamily: fonts.sans, fontSize: 9, letterSpacing: 1.4, textTransform: "uppercase", color: colors.gold },
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: { width: "100%", maxWidth: 420, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.rule, borderRadius: 6, padding: space.lg, gap: space.sm },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  sheetTitle: { flex: 1, fontFamily: fonts.displayItalic, fontSize: 22, color: colors.gold },
  sheetHint: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground },
  dayGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: space.sm },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: 6, paddingVertical: 8, paddingHorizontal: 12 },
  chipOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  chipText: { fontFamily: fonts.sans, fontSize: 13, color: colors.ink },
  chipTextOn: { color: colors.paper },
  labelRight: { flexDirection: "row", alignItems: "center", gap: space.md },
  tool: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  shareBtn: { flexDirection: "row", alignItems: "center", gap: 5 },
  shareText: { fontFamily: fonts.sansMedium, fontSize: 10, letterSpacing: 1.5, textTransform: "uppercase", color: colors.gold },
  leave: { fontFamily: fonts.sans, fontSize: 11, color: colors.mutedForeground, textDecorationLine: "underline" },
  count: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 1.5, color: colors.mutedForeground },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 8, borderBottomWidth: 1, borderStyle: "dashed", borderBottomColor: colors.rule },
  done: { textDecorationLine: "line-through", color: colors.mutedForeground },
  moreBtn: { alignSelf: "flex-end", paddingVertical: 6 },
  moreText: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 0.6, color: colors.gold },
  ideasHint: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 21, color: colors.mutedForeground },
  ideasOpen: { fontFamily: fonts.sansMedium, color: colors.gold },
  itemInput: { flex: 1, borderBottomWidth: 0, paddingVertical: 2 },
  x: { fontFamily: fonts.sans, fontSize: 11, color: colors.mutedForeground },
  schedRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.rule },
  dayShort: { fontFamily: fonts.display, fontSize: 18, color: colors.ink, width: 36 },
  dayLong: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground, width: textPx(90) },
});
