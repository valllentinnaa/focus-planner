// Settings → Account → Delete account. Asks first (type "delete"), revokes Google access for every
// connected account, then the delete-account function removes your files and the account itself —
// all planner data goes with it. Then you're signed out.
import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text } from "react-native";
import { call, calendarAvailable, useCalendarStatus } from "@/data/calendar";
import { supabase } from "@/lib/supabase";
import { colors, fonts, radius, space } from "@/theme/tokens";
import { GhostButton, RuleInput } from "./ui";

export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <GhostButton onPress={() => setOpen(true)} style={{ marginTop: space.xs }}>
        <Text style={s.link}>Delete account…</Text>
      </GhostButton>
      {open ? <DeleteSheet onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function DeleteSheet({ onClose }: { onClose: () => void }) {
  const status = useCalendarStatus();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = typed.trim().toLowerCase() === "delete" && !busy;

  const go = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      // Revoke Google access first, so no tokens are left with Google.
      if (calendarAvailable) for (const a of status.accounts) await call("disconnect", { connectionId: a.id }).catch(() => undefined);
      const { error: e } = await supabase.functions.invoke("delete-account", { body: { confirm: "delete" } });
      if (e) throw e;
      await supabase.auth.signOut();
    } catch {
      setError("Couldn't delete your account. Please try again, or email val@coddess.online.");
      setBusy(false);
    }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={s.sheet}>
          <Text style={s.title}>Delete your account?</Text>
          <Text style={s.body}>
            This deletes everything: your plans, journal, lists, presents, voice notes and images, and your Google Calendar connection.
            {"Friends lose access to anything you shared. It can't be undone."}
          </Text>
          <Text style={s.body}>Type “delete” to confirm.</Text>
          <RuleInput value={typed} onChangeText={setTyped} placeholder="delete" accessibilityLabel="Type delete to confirm" autoCapitalize="none" />
          {error ? <Text style={s.error}>{error}</Text> : null}
          <Pressable disabled={!ready} onPress={go} accessibilityRole="button" style={({ pressed }) => [s.danger, (!ready || pressed) && { opacity: 0.5 }]}>
            <Text style={s.dangerText}>{busy ? "Deleting…" : "Delete my account"}</Text>
          </Pressable>
          <GhostButton onPress={onClose} style={{ alignSelf: "center" }}>
            Keep my account
          </GhostButton>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  link: { fontFamily: fonts.sansMedium, fontSize: 12, letterSpacing: 1, textTransform: "uppercase", color: colors.wineText },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.3)", alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: { width: "100%", maxWidth: 420, backgroundColor: colors.paper, borderRadius: 10, borderWidth: 1, borderColor: colors.rule, padding: space.lg, gap: space.sm },
  title: { fontFamily: fonts.displayItalic, fontSize: 26, color: colors.gold },
  body: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 20, color: colors.mutedForeground },
  error: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.wineText },
  danger: { backgroundColor: colors.wineFill, borderRadius: radius.pill, paddingVertical: 11, alignItems: "center", marginTop: space.sm },
  dangerText: { fontFamily: fonts.sansMedium, fontSize: 13, letterSpacing: 1, textTransform: "uppercase", color: colors.onWine },
});
