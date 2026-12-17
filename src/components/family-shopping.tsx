// The shopping list on the Family page — the very same list as on the Food page (this week's),
// not a copy: add, tick or delete here and it's done there too. Family members who share their
// shopping list with you show below it, and one tap shares yours with the whole family.
import { addDays, format } from "date-fns";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useState } from "react";
import { useFoodItems } from "@/data/food";
import type { FamilyMember } from "@/data/family";
import { shoppingSharingAvailable, useFriendShopping, useShoppingShares } from "@/data/shopping-share";
import { mondayOf, toISO } from "@/lib/dates";
import { colors, fonts, space } from "@/theme/tokens";
import { Hint } from "./screen";
import { CheckBox, RemoveButton, RuleInput, SectionLabel } from "./ui";

export function FamilyShopping({ members }: { members: FamilyMember[] }) {
  const monday = mondayOf(new Date());
  const week = toISO(monday);
  const shares = useShoppingShares();
  const { items, add, update, remove } = useFoodItems(week, shares.sharingWith.size > 0);
  const rows = items.filter((i) => i.list === "shopping").sort((a, b) => Number(a.done) - Number(b.done) || a.position - b.position);
  const done = rows.filter((i) => i.done).length;
  const others = members.filter((m) => !m.is_me);
  const notShared = others.filter((m) => !shares.sharingWith.has(m.user_id));
  const familyIds = new Set(others.map((m) => m.user_id));
  const theirLists = shares.sharedWithMe.filter((f) => familyIds.has(f.user_id));

  return (
    <View>
      <SectionLabel right={<Text style={s.count}>{done}/{rows.length} done</Text>}>
        {`Shopping · ${format(monday, "MMM d")} – ${format(addDays(monday, 6), "MMM d")}`}
      </SectionLabel>
      {rows.map((it) => (
        <View key={it.id} style={s.row}>
          <CheckBox checked={it.done} onChange={(v) => update(it.id, { done: v })} />
          <RuleInput
            value={it.text}
            onChangeText={(text) => update(it.id, { text })}
            autoGrow
            blurOnSubmit
            accessibilityLabel="Edit item"
            style={[s.input, it.done && s.done]}
          />
          <RemoveButton accessibilityLabel="Remove" onPress={() => remove(it.id)} />
        </View>
      ))}
      <BlankItem onAdd={(text) => add({ week_start: week, list: "shopping", text: text.trim().slice(0, 300), position: rows.length })} />

      {shoppingSharingAvailable && others.length ? (
        notShared.length ? (
          <Pressable
            onPress={() => notShared.forEach((m) => shares.setShared(m.user_id, true))}
            style={({ pressed }) => [s.shareBtn, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
          >
            <Text style={s.shareText}>Share my list with {notShared.length === others.length ? "the family" : notShared.map((m) => m.name).join(", ")}</Text>
          </Pressable>
        ) : (
          <Hint>Shared with your family — it’s the same list on the Food page.</Hint>
        )
      ) : (
        <Hint>The same list as on the Food page.</Hint>
      )}

      {theirLists.map((f) => (
        <TheirList key={f.user_id} ownerId={f.user_id} name={f.name} week={week} />
      ))}
    </View>
  );
}

/** A family member's shopping list shared with you — the same one they see on their Food page. */
function TheirList({ ownerId, name, week }: { ownerId: string; name: string; week: string }) {
  const list = useFriendShopping(ownerId, week);
  const done = list.items.filter((i) => i.done).length;
  return (
    <View style={{ marginTop: space.lg }}>
      <SectionLabel right={<Text style={s.count}>{done}/{list.items.length} done</Text>}>{`${name.trim() || "Family"}’s shopping`}</SectionLabel>
      {list.items.map((it) => (
        <View key={it.id} style={s.row}>
          <CheckBox checked={it.done} onChange={(d) => list.setDone(it.id, d)} />
          <Text style={[s.text, it.done && s.done]}>{it.text}</Text>
          <RemoveButton accessibilityLabel="Remove" onPress={() => list.remove(it.id)} />
        </View>
      ))}
      <BlankItem onAdd={list.add} />
    </View>
  );
}

function BlankItem({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState("");
  const commit = () => {
    if (text.trim()) onAdd(text);
    setText("");
  };
  return (
    <View style={s.row}>
      <CheckBox checked={false} faint />
      <RuleInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={commit}
        onBlur={commit}
        blurOnSubmit={false}
        placeholder="Add an item…"
        accessibilityLabel="Add a shopping item"
        style={[s.input, { borderBottomWidth: 0 }]}
      />
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 36, borderBottomWidth: 1, borderBottomColor: colors.rule, borderStyle: "dashed" },
  input: { flex: 1, borderBottomWidth: 0 },
  text: { flex: 1, fontFamily: fonts.sans, fontSize: 15, color: colors.ink, paddingVertical: 6 },
  done: { textDecorationLine: "line-through", color: colors.mutedForeground },
  count: { fontFamily: fonts.sans, fontSize: 11, letterSpacing: 1, color: colors.mutedForeground },
  shareBtn: { alignSelf: "flex-start", marginTop: space.sm, paddingVertical: 4 },
  shareText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 1.6, textTransform: "uppercase", color: colors.gold },
});
