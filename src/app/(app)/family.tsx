// Family: one shared to-do list for your family circle (people you're connected with).
// Give a to-do a person and a day and it shows up in that person's week — ticking, renaming or
// moving it there updates it here too (the database keeps both in step).
import { addDays, format } from "date-fns";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSettings } from "@/data/profile";
import { familyAvailable, familyErrorText, useFamily, useFamilyTasks, type Family } from "@/data/family";
import type { FamilyTaskRow } from "@/lib/database.types";
import { dayChipLabel, fromISO, toISO } from "@/lib/dates";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";
import { Hint, PageTitle, Screen } from "@/components/screen";
import { CheckBox, GhostButton, OutlineButton, RemoveButton, RuleInput, SectionLabel } from "@/components/ui";
import { CustomDate } from "@/components/custom-date";
import { ShareProfileSection } from "@/components/share-profile";
import { FamilyShopping } from "@/components/family-shopping";
import { IdeaList } from "@/components/idea-list";
import { useIdeas } from "@/data/ideas";

export default function FamilyScreen() {
  const fam = useFamily();
  const { settings } = useSettings();

  return (
    <Screen>
      <PageTitle eyebrow="Shared to-dos" title={fam.family?.name ?? "Family"} />
      {!familyAvailable ? (
        <Hint>Family needs an account — it isn’t part of the demo.</Hint>
      ) : fam.loading ? (
        <Hint>Loading…</Hint>
      ) : fam.error ? (
        <Hint>{familyErrorText(fam.error)}</Hint>
      ) : fam.family ? (
        <FamilyHome family={fam.family} fam={fam} />
      ) : (
        <StartFamily fam={fam} ownerName={settings.ownerName} />
      )}
    </Screen>
  );
}

type Fam = ReturnType<typeof useFamily>;

// ---------- no family yet ----------
function StartFamily({ fam, ownerName }: { fam: Fam; ownerName: string }) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const free = fam.candidates.filter((c) => !c.in_a_family);
  const toggle = (id: string) => setPicked((cur) => {
    const next = new Set(cur);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  return (
    <View style={s.col}>
      <Text style={s.lede}>A shared to-do list for the people at home. Give a to-do a person and a day, and it shows up in their week.</Text>
      {!fam.candidates.length ? (
        <>
          <Hint>Your family circle is made from people you’re connected with. Connect first — send them your link.</Hint>
          <View style={{ marginTop: space.lg }}>
            <ShareProfileSection name={ownerName} />
          </View>
        </>
      ) : (
        <>
          <SectionLabel>Who’s in your family?</SectionLabel>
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
        </>
      )}
    </View>
  );
}

// ---------- the family ----------
function FamilyHome({ family, fam }: { family: Family; fam: Fam }) {
  const list = useFamilyTasks(family.id);
  const [draft, setDraft] = useState("");
  const [showDone, setShowDone] = useState(false);
  const open = list.tasks.filter((t) => !t.done);
  const done = list.tasks.filter((t) => t.done);
  const names = new Map(family.members.map((m) => [m.user_id, m.is_me ? "You" : m.name]));

  return (
    <View style={s.col}>
      <Members family={family} fam={fam} />

      <View style={{ marginTop: space.xl }}>
        <SectionLabel>To do</SectionLabel>
        {list.loading ? <Hint>Loading…</Hint> : null}
        {open.map((t) => (
          <FamilyRow key={t.id} task={t} family={family} names={names} list={list} />
        ))}
        <View style={s.addRow}>
          <Text style={s.plus}>+</Text>
          <RuleInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Add a family to-do…"
            maxLength={500}
            style={{ flex: 1 }}
            blurOnSubmit={false}
            onSubmitEditing={() => {
              list.add(draft);
              setDraft("");
            }}
          />
        </View>
        {!list.loading && !list.tasks.length ? (
          <Hint>Add what needs doing. Pick who and which day, and it lands in their week.</Hint>
        ) : null}
        {list.error ? <Hint>{familyErrorText(list.error)}</Hint> : null}
      </View>

      {done.length ? (
        <View style={{ marginTop: space.xl }}>
          <Pressable onPress={() => setShowDone((v) => !v)} accessibilityRole="button">
            <Text style={s.doneToggle}>{showDone ? "▾" : "▸"} Done · {done.length}</Text>
          </Pressable>
          {showDone ? done.map((t) => <FamilyRow key={t.id} task={t} family={family} names={names} list={list} />) : null}
        </View>
      ) : null}

      <View style={{ marginTop: space.xxl }}>
        <FamilyShopping members={family.members} />
      </View>

      <FamilyIdeas familyId={family.id} />
    </View>
  );
}

/** Family ideas (bottom of the page, like Food / Presents ideas): folded; → puts a line on the to-do list. */
function FamilyIdeas({ familyId }: { familyId: string }) {
  const ideas = useIdeas();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const n = ideas.ideas.filter((i) => i.area === "family").length;
  return (
    <View style={{ marginTop: space.xl }}>
      <SectionLabel large right={<GhostButton onPress={() => setOpen(!open)}>{open ? "Hide" : n ? `Show ${n}` : "Open"}</GhostButton>}>Family ideas</SectionLabel>
      {open ? (
        <View style={{ marginTop: space.sm, gap: space.sm }}>
          {error ? <Hint>{error}</Hint> : null}
          <IdeaList
            area="family"
            ideas={ideas.ideas}
            placeholder="a family idea…"
            onAdd={(text) => ideas.add({ area: "family", text, position: n })}
            onEdit={(id, text) => ideas.update(id, { text })}
            onRemove={(id) => ideas.remove(id)}
            onError={setError}
            moveTo={(idea) => [{ title: "Family", options: [{ label: "To-do list", go: () => ideas.toFamily(idea, familyId) }] }]}
          />
        </View>
      ) : null}
    </View>
  );
}

function Members({ family, fam }: { family: Family; fam: Fam }) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
      <View style={s.members}>
        {family.members.map((m) => (
          <View key={m.user_id} style={[s.member, m.is_me && s.memberMe]}>
            <Text style={s.memberText}>{m.is_me ? "You" : m.name}</Text>
            {family.is_owner && !m.is_me ? (
              <Pressable onPress={() => run(() => fam.remove(m.user_id))} hitSlop={8} accessibilityLabel={`Take ${m.name} out of the family`}>
                <Text style={s.memberX}>×</Text>
              </Pressable>
            ) : null}
          </View>
        ))}
        {addable.length ? (
          <Pressable onPress={() => setAdding((v) => !v)} style={s.addMember} accessibilityRole="button">
            <Text style={s.addMemberText}>{adding ? "Close" : "+ Add"}</Text>
          </Pressable>
        ) : null}
      </View>
      {adding ? (
        <View style={s.chips}>
          {addable.map((c) => (
            <Pressable key={c.user_id} onPress={() => run(() => fam.add(c.user_id))} style={s.chip} disabled={fam.busy}>
              <Text style={s.chipText}>+ {c.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {error ? <Hint>{error}</Hint> : null}
      <GhostButton
        style={{ alignSelf: "flex-start", marginTop: space.sm }}
        onPress={() => run(() => fam.remove(family.members.find((m) => m.is_me)!.user_id))}
      >
        <Text style={s.leave}>Leave family</Text>
      </GhostButton>
    </View>
  );
}

type List = ReturnType<typeof useFamilyTasks>;

function FamilyRow({ task, family, names, list }: { task: FamilyTaskRow; family: Family; names: Map<string, string>; list: List }) {
  const [text, setText] = useState(task.text);
  const [seen, setSeen] = useState(task.text);
  const [open, setOpen] = useState<"who" | "when" | null>(null);
  // Someone else (or the week) renamed it: show the new text.
  if (task.text !== seen) {
    setSeen(task.text);
    setText(task.text);
  }
  const commit = () => {
    const t = text.trim();
    if (!t) return setText(task.text);
    if (t !== task.text) list.update(task.id, { text: t });
  };

  const who = task.assignee_id ? names.get(task.assignee_id) ?? "Someone" : null;
  const today = new Date();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const status = task.week_start && who
    ? task.due_date
      ? `In ${who === "You" ? "your" : `${who}’s`} week`
      : `In ${who === "You" ? "your" : `${who}’s`} week of ${format(fromISO(task.week_start), "MMM d")}`
    : task.due_date && !who
      ? "Pick someone to put it in their week"
      : null;

  return (
    <View style={s.row}>
      <View style={s.rowTop}>
        <CheckBox checked={task.done} onChange={(v) => list.update(task.id, { done: v })} />
        <RuleInput
          value={text}
          onChangeText={setText}
          onBlur={commit}
          onSubmitEditing={commit}
          maxLength={500}
          autoGrow
          style={[{ flex: 1 }, task.done && s.doneText]}
        />
        <RemoveButton onPress={() => list.remove(task.id)} accessibilityLabel="Delete" />
      </View>
      <View style={s.meta2}>
        <Pressable onPress={() => setOpen(open === "who" ? null : "who")} style={[s.tag, who && s.tagOn]} accessibilityRole="button" accessibilityLabel="Who">
          <Text style={[s.tagText, who && s.tagTextOn]}>{who ?? "Anyone"}</Text>
        </Pressable>
        <Pressable onPress={() => setOpen(open === "when" ? null : "when")} style={[s.tag, task.due_date && s.tagOn]} accessibilityRole="button" accessibilityLabel="Which day">
          <Text style={[s.tagText, task.due_date && s.tagTextOn]}>{task.due_date ? dayChipLabel(fromISO(task.due_date), today) : "No day"}</Text>
        </Pressable>
        {status ? <Text style={s.status}>{status}</Text> : null}
      </View>

      {open === "who" ? (
        <View style={s.chips}>
          <Chip on={!task.assignee_id} label="Anyone" onPress={() => { list.update(task.id, { assignee_id: null }); setOpen(null); }} />
          {family.members.map((m) => (
            <Chip key={m.user_id} on={task.assignee_id === m.user_id} label={m.is_me ? "Me" : m.name} onPress={() => { list.update(task.id, { assignee_id: m.user_id }); setOpen(null); }} />
          ))}
        </View>
      ) : null}
      {open === "when" ? (
        <View style={s.chips}>
          {days.map((d) => (
            <Chip key={toISO(d)} on={task.due_date === toISO(d)} label={dayChipLabel(d, today)} onPress={() => { list.update(task.id, { due_date: toISO(d) }); setOpen(null); }} />
          ))}
          <CustomDate style={s.chip} onPick={(iso) => { list.update(task.id, { due_date: iso }); setOpen(null); }}>
            <Text style={s.chipText}>Other…</Text>
          </CustomDate>
          {task.due_date ? <Chip on={false} label="No day" onPress={() => { list.update(task.id, { due_date: null }); setOpen(null); }} /> : null}
        </View>
      ) : null}
    </View>
  );
}

function Chip({ on, label, onPress }: { on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, on && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: on }}>
      <Text style={[s.chipText, on && { color: colors.gold }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  col: { maxWidth: 640, marginTop: space.lg },
  lede: { fontFamily: fonts.displayItalic, fontSize: 22, lineHeight: 28, color: colors.ink, marginBottom: space.lg },
  pickRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.sm },
  name: { fontFamily: fonts.sans, fontSize: 15, color: colors.ink },
  meta: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground },
  members: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  member: { flexDirection: "row", alignItems: "center", gap: 6, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 14, backgroundColor: colors.card },
  memberMe: { borderColor: colors.gold },
  memberText: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.ink },
  memberX: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 16, color: colors.mutedForeground },
  addMember: { paddingVertical: 6, paddingHorizontal: 10 },
  addMemberText: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 1.6, textTransform: "uppercase", color: colors.gold },
  leave: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground },
  addRow: { flexDirection: "row", alignItems: "center", gap: space.md, marginTop: space.sm },
  plus: { width: 18, textAlign: "center", fontFamily: fonts.sans, fontSize: 18, color: colors.gold },
  row: { paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: alpha("rule", "99"), borderStyle: "dashed" },
  rowTop: { flexDirection: "row", alignItems: "center", gap: space.md },
  doneText: { textDecorationLine: "line-through", color: colors.mutedForeground },
  meta2: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 4, marginLeft: 18 + space.md },
  tag: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.pill, paddingVertical: 2, paddingHorizontal: 10 },
  tagOn: { borderColor: colors.gold, backgroundColor: alpha("gold", "18") },
  tagText: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground },
  tagTextOn: { color: colors.ink },
  status: { fontFamily: fonts.displayItalic, fontSize: 13, color: colors.gold, marginLeft: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: space.sm, marginLeft: 18 + space.md },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.pill, paddingVertical: 6, paddingHorizontal: 12 },
  chipOn: { borderColor: colors.gold, backgroundColor: alpha("gold", "22") },
  chipText: { fontFamily: fonts.sansMedium, fontSize: 12, color: colors.ink },
  doneToggle: { fontFamily: fonts.sansMedium, fontSize: 11, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground },
});
