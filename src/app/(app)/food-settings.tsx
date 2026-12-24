// Settings → Food page: choose which sections it shows. Food ideas always show.
import { Link, useLocalSearchParams } from "expo-router";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { useSettings } from "@/data/profile";
import { FOOD_SECTIONS, foodShown, setFoodShown } from "@/lib/food-layout";
import { colors, fonts, space } from "@/theme/tokens";
import { PageTitle, Screen } from "@/components/screen";
import { GhostButton, SectionLabel } from "@/components/ui";

export default function FoodSettingsScreen() {
  const { settings, update, saveError } = useSettings();
  const fromFood = useLocalSearchParams<{ from?: string }>().from === "food";
  const layout = settings.foodLayout;
  return (
    <Screen>
      <Link href={fromFood ? "/food" : "/settings"} asChild>
        <GhostButton style={{ alignSelf: "flex-start" }}>{fromFood ? "‹ Food" : "‹ Settings"}</GhostButton>
      </Link>
      <PageTitle eyebrow="Settings" title="Food" />
      <View style={{ maxWidth: 480 }}>
        {saveError ? <Text style={s.error}>{"Couldn't save. Check your connection and try again."}</Text> : null}
        <SectionLabel>Sections</SectionLabel>
        <Text style={s.hint}>{"Food ideas are always there. Turning a section off keeps what's in it."}</Text>
        <View style={{ marginTop: space.sm }}>
          {FOOD_SECTIONS.map((f) => {
            const on = foodShown(layout, f.key);
            return (
              <Pressable key={f.key} style={s.row} onPress={() => update({ foodLayout: setFoodShown(layout, f.key, !on) })}>
                <Text style={s.rowLabel}>{f.label}</Text>
                <Switch
                  accessibilityLabel={f.label}
                  value={on}
                  onValueChange={(v) => update({ foodLayout: setFoodShown(layout, f.key, v) })}
                  trackColor={{ true: colors.gold, false: colors.ruleStrong }}
                  thumbColor={colors.paper}
                  {...({ activeThumbColor: colors.paper } as object)}
                />
              </Pressable>
            );
          })}
        </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  error: { fontFamily: fonts.sans, fontSize: 13, color: colors.destructive },
  hint: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 6 },
  rowLabel: { fontFamily: fonts.sans, fontSize: 14, color: colors.ink },
});
