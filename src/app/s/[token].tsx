// Public shopping list: anyone with the link sees this week's list and can tick things off.
// No account. They can't add or delete (that's for the owner and the people they picked).
import { format } from "date-fns";
import { Link, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSharedShopping } from "@/data/shopping-share";
import { fromISO, toISO } from "@/lib/dates";
import { colors, fonts, layout, space } from "@/theme/tokens";
import { Body, CheckBox, Display, Eyebrow } from "@/components/ui";

export default function SharedShoppingPage() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const insets = useSafeAreaInsets();
  const { list, loading, error, tick } = useSharedShopping(String(token ?? ""), toISO(new Date()));
  const owner = list?.owner.trim();
  const left = list?.items.filter((i) => !i.done).length ?? 0;

  return (
    <ScrollView style={s.root} contentContainerStyle={[s.content, { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xxl }]}>
      <View style={s.inner}>
        <Eyebrow style={{ marginBottom: 6 }}>{list ? `Week of ${format(fromISO(list.week_start), "MMM d")}` : "Shopping list"}</Eyebrow>
        <Display italic>{list ? (owner ? `${owner}’s shopping` : "Shopping list") : loading ? " " : "Not found"}</Display>

        {loading ? <Body muted style={{ marginTop: space.lg }}>Loading…</Body> : null}
        {error ? <Body muted style={{ marginTop: space.lg }}>Couldn’t load this list. Try again in a moment.</Body> : null}
        {!loading && !error && !list ? <Body muted style={{ marginTop: space.lg }}>This link doesn’t work anymore. Ask for a new one.</Body> : null}

        {list ? (
          <Body muted style={{ marginTop: space.md }}>
            {list.items.length === 0 ? "Nothing on the list yet." : left === 0 ? "All done — thank you!" : `Tick what you get. ${left} to go.`}
          </Body>
        ) : null}

        <View style={{ marginTop: space.lg }}>
          {list?.items.map((it) => (
            <View key={it.id} style={s.item}>
              <CheckBox size={22} checked={it.done} onChange={(d) => tick(it.id, d)} />
              <Text style={[s.itemText, it.done && s.done]}>{it.text}</Text>
            </View>
          ))}
        </View>

        <Link href="/" style={s.footer}>Made with Focus Planner</Link>
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: layout.gutter },
  inner: { width: "100%", maxWidth: 640, alignSelf: "center" },
  item: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: colors.rule },
  itemText: { flex: 1, fontFamily: fonts.display, fontSize: 20, color: colors.ink },
  done: { textDecorationLine: "line-through", color: colors.mutedForeground },
  footer: { marginTop: space.xxl, fontFamily: fonts.sans, fontSize: 11, letterSpacing: 1.5, textTransform: "uppercase", color: colors.mutedForeground, textAlign: "center" },
});
