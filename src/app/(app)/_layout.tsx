import { Redirect, Stack, useRouter } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { takePendingLink } from "@/data/circles";
import { useSettings } from "@/data/profile";
import { colors } from "@/theme/tokens";
import { preloadPages } from "@/lib/preload-pages";
import { useWeeklyPlanning } from "@/data/weekly-planning";
import { useAway } from "@/data/away";
import { useVacationBackdrop } from "@/lib/vacation-backdrop";

export const unstable_settings = { anchor: "index" };

export default function AppLayout() {
  const router = useRouter();
  const { settings, loading } = useSettings();
  // Opened a circle invite or profile link while signed out? Back to it once signed in —
  // for a brand-new account, right after first-run setup.
  const ready = !loading && settings.onboarded;
  useEffect(() => {
    if (!ready) return;
    takePendingLink()
      .then((path) => path && router.push(path))
      .catch(() => undefined);
  }, [ready, router]);

  // On vacation or travelling today: the same background on every page (pages stay mounted, so
  // tying it to one page left it on or off depending on where you'd been).
  const away = useAway();
  useVacationBackdrop(ready && !!away.now);

  // Sunday's "Weekly planning" task, once per week.
  useWeeklyPlanning(ready, settings.weeklyPlanning);

  // Web: fetch the other pages' code in the background once the app is idle.
  useEffect(() => {
    if (ready) preloadPages();
  }, [ready]);

  // Don't show any page until we know whether this account has been set up: otherwise a brand-new
  // account sees the Week for a moment before the setup questions. (Returning users have the
  // profile cached, so this is instant for them.)
  if (loading) return <View style={{ flex: 1, backgroundColor: colors.paper }} />;
  // New account: first-run setup before the planner.
  if (!settings.onboarded) return <Redirect href="/welcome" />;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "fade",
        contentStyle: { backgroundColor: colors.paper },
      }}
    />
  );
}
