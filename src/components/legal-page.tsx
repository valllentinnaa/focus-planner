// A privacy / terms page: plain, readable text on paper. Public (works signed in or out).
import { Link } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { LegalDoc } from "@/lib/legal";
import { colors, fonts, space } from "@/theme/tokens";
import { GhostButton } from "./ui";

export function LegalPage({ doc, other }: { doc: LegalDoc; other: { href: "/privacy" | "/terms"; label: string } }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ backgroundColor: colors.paper }} contentContainerStyle={[s.page, { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xxl }]}>
      <View style={s.col}>
        <View style={s.top}>
          <Link href="/" asChild>
            <GhostButton>‹ Focus Planner</GhostButton>
          </Link>
          <Link href={other.href} asChild>
            <GhostButton>{other.label}</GhostButton>
          </Link>
        </View>
        <Text style={s.title} accessibilityRole="header">
          {doc.title}
        </Text>
        <Text style={s.updated}>Last updated {doc.updated}</Text>
        <Text style={s.p}>{doc.intro}</Text>
        {doc.sections.map((sec) => (
          <View key={sec.heading} style={{ gap: space.sm }}>
            <Text style={s.h} accessibilityRole="header">
              {sec.heading}
            </Text>
            {sec.paragraphs.map((p, i) => (
              <Text key={i} style={s.p}>
                {p}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  page: { paddingHorizontal: space.lg, alignItems: "center" },
  col: { width: "100%", maxWidth: 680, gap: space.lg },
  top: { flexDirection: "row", justifyContent: "space-between" },
  title: { fontFamily: fonts.displayItalic, fontSize: 44, color: colors.gold },
  updated: { fontFamily: fonts.sans, fontSize: 12, letterSpacing: 1.5, textTransform: "uppercase", color: colors.mutedForeground, marginTop: -space.sm },
  h: { fontFamily: fonts.sansSemiBold, fontSize: 13, letterSpacing: 2.2, textTransform: "uppercase", color: colors.mutedForeground, marginTop: space.sm },
  p: { fontFamily: fonts.sans, fontSize: 15, lineHeight: 24, color: colors.ink },
});
