// Your family circle: pick who's in it (from people you're connected with), then add or take
// people out. Used in Settings → Family and on the Family page before a family exists. The family
// is a real circle, so it also shows in Presents (wishlists work there as with any circle).
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { familyAvailable, familyErrorText, useFamily, type Family } from "@/data/family";
import { colors, fonts, radius, space } from "@/theme/tokens";
import { Hint } from "./screen";
import { ShareProfileSection } from "./share-profile";
import { CheckBox, GhostButton, OutlineButton, SectionLabel } from "./ui";

type Fam = ReturnType<typeof useFamily>;

/** Settings → Family: the picker when there's no family yet, otherwise the people in it. */
export function FamilyCircleSettings({ ownerName }: { ownerName: string }) {
  const fam = useFamily();
  if (!familyAvailable) return null;
  return (
    <View>
      <SectionLabel>Family</SectionLabel>
      {fam.loading ? (
        <Hint>Loading…</Hint>
      ) : fam.error ? (
        <Hint>{familyErrorText(fam.error)}</Hint>
      ) : fam.family ? (
        <FamilyMembersEditor family={fam.family} fam={fam} />
      ) : (
        <PickFamily fam={fam} ownerName={ownerName} />
      )}
    </View>
  );
}

/** No family yet: your friends (connections and circle-mates) to pick from. */
export function PickFamily({ fam, ownerName }: { fam: Fam; ownerName: string }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const free = fam.candidates.filter((c) => !c.in_a_family);
  const toggle = (id: string) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (!fam.candidates.length)
    return (
      <View>
        <Hint>Your family circle is made from people you’re connected with. Connect first — send them your link.</Hint>
        <View style={{ marginTop: space.lg }}>
          <ShareProfileSection name={ownerName} />
        </View>
      </View>
    );

  return (
    <View>
      <Hint>Who’s in your family? Pick from your friends — it becomes your family circle (you’ll see it in Presents too).</Hint>
      {fam.candidates.map((c) => (
        <Pressable
          key={c.user_id}
          disabled={c.in_a_family}
          onPress={() => toggle(c.user_id)}
          style={[s.pickRow, c.in_a_family && { opacity: 0.45 }]}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: picked.has(c.user_id), disabled: c.in_a_family }}
        >
          <CheckBox checked={picked.has(c.user_id)} onChange={c.in_a_family ? undefined : () => toggle(c.user_id)} />
          <Text style={s.name}>{c.name}</Text>
          {c.in_a_family ? <Text style={s.meta}>already in a family</Text> : null}
        </Pressable>
      ))}
      {!free.length ? <Hint>Everyone you’re connected with is already in a family.</Hint> : null}
      <OutlineButton
        gold
        disabled={!picked.size || fam.busy}
        style={[{ marginTop: space.lg, alignSelf: "flex-start" }, !picked.size && { opacity: 0.5 }]}
        onPress={async () => {
          setError(null);
          try {
            await fam.create([...picked]);
          } catch (e) {
            setError(familyErrorText(e));
          }
        }}
      >
        Make our family
      </OutlineButton>
      {error ? <Hint>{error}</Hint> : null}
    </View>
  );
}

/** The people in your family: the owner can take people out, anyone can add their friends or leave. */
export function FamilyMembersEditor({ family, fam }: { family: Family; fam: Fam }) {
  const [error, setError] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const addable = fam.candidates.filter((c) => !c.in_a_family);
  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(familyErrorText(e));
    }
  };

  return (
    <View>
      <View style={s.chips}>
        {family.members.map((m) => (
          <View key={m.user_id} style={[s.member, m.is_me && s.memberMe]}>
            <Text style={s.memberText}>{m.is_me ? "You" : m.name}</Text>
            {family.is_owner && !m.is_me ? (
              <Pressable onPress={() => run(() => fam.remove(m.user_id))} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Take ${m.name} out of the family`}>
                <Text style={s.memberX}>×</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>
      {addable.length ? (
        <>
          <Text style={s.group}>Add from your friends</Text>
          <View style={s.chips}>
            {addable.map((c) => (
              <Pressable key={c.user_id} onPress={() => run(() => fam.add(c.user_id))} disabled={fam.busy} style={s.add} accessibilityRole="button" accessibilityLabel={`Add ${c.name} to the family`}>
                <Text style={s.addText}>+ {c.name}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
      {error ? <Hint>{error}</Hint> : null}
      {confirmLeave ? (
        <View style={[s.chips, { marginTop: space.sm }]}>
          <Text style={s.meta}>Leave the family? Your to-dos from it leave your week.</Text>
          <GhostButton onPress={() => setConfirmLeave(false)}>No</GhostButton>
          <GhostButton onPress={() => run(() => fam.remove(family.members.find((m) => m.is_me)!.user_id))}>
            <Text style={s.danger}>Leave</Text>
          </GhostButton>
        </View>
      ) : (
        <GhostButton style={{ alignSelf: "flex-start", marginTop: space.sm }} onPress={() => setConfirmLeave(true)}>
          <Text style={s.meta}>Leave family</Text>
        </GhostButton>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  pickRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.sm },
  name: { fontFamily: fonts.sans, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground },
  danger: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.destructive },
  group: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground, marginTop: space.lg, marginBottom: space.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  member: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 14, backgroundColor: colors.card },
  memberMe: { borderColor: colors.gold },
  memberText: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.ink },
  memberX: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 16, color: colors.mutedForeground },
  add: { borderWidth: 1, borderStyle: "dashed", borderColor: colors.gold, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 14 },
  addText: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.gold },
});
