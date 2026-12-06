// Ideas — a bucket per life area. Lines arrive by writing here or from the Clipboard (pick the
// area first). An idea can go into this week, or into the 12W dump.
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { IdeaList } from "@/components/idea-list";
import { Hint, PageTitle, Screen, useIsWide } from "@/components/screen";
import { SectionLabel } from "@/components/ui";
import { useIdeas } from "@/data/ideas";
import { AREAS, AREA_LABELS } from "@/lib/tasks";
import { colors, fonts, space } from "@/theme/tokens";

export default function IdeasScreen() {
  const ideas = useIdeas();
  const wide = useIsWide();
  const [notice, setNotice] = useState<string | null>(null);
  const run = (p: Promise<unknown>, ok: string) =>
    p.then(() => setNotice(ok)).catch(() => setNotice("Couldn't move it — please try again."));

  return (
    <Screen>
      <PageTitle eyebrow="Bucket" title="Ideas" />
      <Hint>Park ideas by life area. Add one to this week when it&apos;s time, or move it to your 12W dump.</Hint>
      {notice ? <Text style={s.notice}>{notice}</Text> : null}
      <View style={[s.cols, !wide && { flexDirection: "column" }]}>
        {AREAS.map((area) => (
          <View key={area} style={wide ? s.colWide : undefined}>
            <SectionLabel>{AREA_LABELS[area]}</SectionLabel>
            <IdeaList
              area={area}
              ideas={ideas.ideas}
              onAdd={(text) => ideas.add({ area, text, position: ideas.nextPos(area) })}
              onEdit={(id, text) => ideas.update(id, { text })}
              onRemove={(id) => ideas.remove(id)}
              onToWeek={(idea) => run(ideas.toWeek(idea), "Added to this week.")}
              onToDump={(idea) => run(ideas.toDump(idea), "Moved to your 12W dump.")}
            />
          </View>
        ))}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  cols: { flexDirection: "row", gap: space.xl, marginTop: space.lg },
  colWide: { flex: 1, flexBasis: 0, minWidth: 0 },
  notice: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.gold, marginTop: space.sm },
});
