// The Vision page (Settings → Pages puts it in the menu or under More): the board you chose to open
// first (say, your year board) and all your boards, each labelled with the 12Ws it's on.
import { PageTitle, Screen } from "@/components/screen";
import { VisionHome } from "@/components/vision-boards";
import { useCurrentQuarter } from "@/data/quarter";

export default function VisionScreen() {
  const { quarter, loading } = useCurrentQuarter();
  return (
    <Screen>
      <PageTitle eyebrow="Your vision" title="Vision board" />
      {loading ? null : <VisionHome quarterId={quarter?.id ?? null} />}
    </Screen>
  );
}
