// Travel: your trips as cards (the next one open), "+ New trip", and past trips folded below.
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChevronDown, ChevronRight } from "lucide-react-native";
import { Hint, PageTitle, Screen } from "@/components/screen";
import { NewTrip, TripCard } from "@/components/trip-card";
import { OutlineButton } from "@/components/ui";
import { useTrips } from "@/data/travel";
import { toISO } from "@/lib/dates";
import { colors, fonts, space } from "@/theme/tokens";

export default function TravelScreen() {
  const t = useTrips();
  const [adding, setAdding] = useState(false);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [showPast, setShowPast] = useState(false);
  const today = toISO(new Date());
  // Trips without dates count as coming (someday); past ones have ended.
  const coming = t.trips.filter((x) => !x.end_date || x.end_date >= today);
  const past = t.trips.filter((x) => !!x.end_date && x.end_date < today).reverse();
  return (
    <Screen>
      <PageTitle eyebrow="Trips" title="Travel" />
      <View style={{ gap: space.md }}>
        {adding ? (
          <NewTrip
            onDone={(id) => {
              setAdding(false);
              if (id) setJustAdded(id);
            }}
          />
        ) : (
          <OutlineButton gold style={{ alignSelf: "flex-start" }} onPress={() => setAdding(true)}>
            + New trip
          </OutlineButton>
        )}
        {!t.loading && !t.trips.length && !adding ? (
          <Hint>Add a trip: where and when. You get a packing list, to-dos before you go and a plan for each day, and while you&apos;re away your week goes simple.</Hint>
        ) : null}
        {coming.map((trip, i) => (
          <TripCard key={trip.id} trip={trip} startOpen={i === 0 || trip.id === justAdded} />
        ))}
        {past.length ? (
          <View style={{ gap: space.md, marginTop: space.md }}>
            <Pressable onPress={() => setShowPast(!showPast)} style={s.pastHead} accessibilityRole="button" accessibilityState={{ expanded: showPast }}>
              {showPast ? <ChevronDown size={16} color={colors.mutedForeground} /> : <ChevronRight size={16} color={colors.mutedForeground} />}
              <Text style={s.pastLabel}>Past trips ({past.length})</Text>
            </Pressable>
            {showPast ? past.map((trip) => <TripCard key={trip.id} trip={trip} startOpen={false} />) : null}
          </View>
        ) : null}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  pastHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  pastLabel: { fontFamily: fonts.sansSemiBold, fontSize: 13, letterSpacing: 2.2, textTransform: "uppercase", color: colors.mutedForeground },
});
