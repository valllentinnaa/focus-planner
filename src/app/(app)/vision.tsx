// The vision board on its own page (Settings → Pages puts it in the menu or under More): the same
// board as at the bottom of the 12W page, for the current 12 weeks.
import { Hint, PageTitle, Screen } from "@/components/screen";
import { VisionBoard } from "@/components/vision-board";
import { useCurrentQuarter } from "@/data/quarter";

export default function VisionScreen() {
  const { quarter, loading } = useCurrentQuarter();
  return (
    <Screen>
      <PageTitle eyebrow="12 weeks" title="Vision board" />
      {quarter ? (
        <VisionBoard quarterId={quarter.id} startOpen />
      ) : loading ? null : (
        <Hint>Start your 12 weeks on the 12W page; the vision board goes with them.</Hint>
      )}
    </Screen>
  );
}
