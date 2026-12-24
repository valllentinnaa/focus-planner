// Food → Shopping list → Share: pick people (they can add, tick and delete on your list) and/or
// make a link anyone can open without an account to see this week's list and tick things off.
import { X } from "lucide-react-native";
import { useState } from "react";
import { Modal, Platform, Pressable, Share, StyleSheet, Switch, Text, View } from "react-native";
import { useMates, sharingErrorText } from "@/data/connections";
import { shoppingUrl, useShoppingLink, useShoppingShares } from "@/data/shopping-share";
import { alpha, colors, fonts, space } from "@/theme/tokens";
import { GhostButton, OutlineButton } from "./ui";

async function shareListLink(url: string): Promise<"shared" | "copied"> {
  const message = `My shopping list — tick off what you get: ${url}`;
  if (Platform.OS === "web" && typeof navigator !== "undefined") {
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title: "Shopping list", text: message, url });
        return "shared";
      } catch {
        /* cancelled — fall back to copy */
      }
    }
    await navigator.clipboard?.writeText(url);
    return "copied";
  }
  await Share.share({ message });
  return "shared";
}

export function ShoppingShareSheet({ onClose }: { onClose: () => void }) {
  const mates = useMates();
  const shares = useShoppingShares();
  const link = useShoppingLink();
  const url = link.token ? shoppingUrl(link.token) : null;
  const [copied, setCopied] = useState(false);
  const error = shares.error ?? link.error;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={s.backdrop} onPress={onClose}>
        <Pressable style={s.sheet}>
          <View style={s.head}>
            <Text style={s.title}>Share your shopping list</Text>
            <Pressable accessibilityLabel="Close" hitSlop={10} onPress={onClose}>
              <X size={18} color={colors.mutedForeground} strokeWidth={1.75} />
            </Pressable>
          </View>

          <Text style={s.group}>With people</Text>
          <Text style={s.hint}>They see this week’s list in their Food tab and can add, tick and delete. Only the shopping list — never your cooking.</Text>
          {mates.length === 0 ? (
            <Text style={[s.hint, { fontStyle: "italic" }]}>Connect with someone first: Settings → Share my profile.</Text>
          ) : (
            mates.map((m) => {
              const on = shares.sharingWith.has(m.user_id);
              return (
                <Pressable key={m.user_id} style={s.person} onPress={() => shares.setShared(m.user_id, !on)}>
                  <Text style={s.personName}>{m.name || "Someone"}</Text>
                  <Switch
                    value={on}
                    onValueChange={(v) => shares.setShared(m.user_id, v)}
                    trackColor={{ true: colors.gold, false: colors.ruleStrong }}
                    thumbColor={colors.paper}
                    {...({ activeThumbColor: colors.paper } as object)}
                  />
                </Pressable>
              );
            })
          )}

          <Text style={[s.group, { marginTop: space.md }]}>With a link</Text>
          <Text style={s.hint}>Anyone with the link sees this week’s list and can tick things off — no account needed. They can’t add or delete.</Text>
          {url ? (
            <>
              <Text style={s.url} numberOfLines={1}>{url}</Text>
              <View style={s.actions}>
                <OutlineButton
                  gold
                  onPress={async () => {
                    if ((await shareListLink(url)) === "copied") {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }
                  }}
                >
                  {copied ? "Copied" : "Share link"}
                </OutlineButton>
                <GhostButton disabled={link.busy} onPress={link.turnOff}>
                  Turn off link
                </GhostButton>
              </View>
            </>
          ) : (
            <View style={s.actions}>
              <OutlineButton gold disabled={link.busy} onPress={link.create}>
                Make a link
              </OutlineButton>
            </View>
          )}
          {error ? <Text style={s.error}>{sharingErrorText(error)}</Text> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: alpha("ink", "55"), alignItems: "center", justifyContent: "center", padding: space.lg },
  sheet: { width: "100%", maxWidth: 440, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.rule, borderRadius: 8, padding: space.xl, gap: space.sm },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  title: { flex: 1, fontFamily: fonts.displayItalic, fontSize: 24, color: colors.gold },
  group: { fontFamily: fonts.sansSemiBold, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground, marginTop: space.sm },
  hint: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground },
  person: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 6 },
  personName: { fontFamily: fonts.sans, fontSize: 15, color: colors.ink },
  url: { fontFamily: fonts.sans, fontSize: 13, color: colors.ink, marginTop: 4 },
  actions: { flexDirection: "row", alignItems: "center", gap: space.md, marginTop: space.sm },
  error: { fontFamily: fonts.sans, fontSize: 12, color: colors.destructive, marginTop: space.sm },
});
