// One trip as a card: its flags top left (several countries or a continent), where and when, who's
// coming, and inside the packing list, the to-dos before you go and, once it has dates, the
// day-by-day plan laid out like the cooking schedule. A dated to-do or plan item also shows up on
// that day in your week.
import { addDays, differenceInCalendarDays, eachDayOfInterval, format } from "date-fns";
import { ChevronDown, ChevronRight, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useMates } from "@/data/connections";
import { useTrips } from "@/data/travel";
import { countryList, countryName, flagEmoji, guessCountries } from "@/lib/countries";
import type { TripItemRow, TripPersonRow, TripRow } from "@/lib/database.types";
import { fromISO, toISO } from "@/lib/dates";
import { textPx } from "@/lib/text-size";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";
import { DateNav } from "./date-nav";
import { useIsWide } from "./screen";
import { BlankRows, CheckBox, GhostButton, OutlineButton, RemoveButton, RuleInput, SectionLabel } from "./ui";

const short = (iso: string) => format(fromISO(iso), "MMM d");
export const tripRange = (t: Pick<TripRow, "start_date" | "end_date">) =>
  !t.start_date || !t.end_date
    ? "No dates yet"
    : t.start_date === t.end_date
      ? format(fromISO(t.start_date), "MMM d, yyyy")
      : `${short(t.start_date)} – ${format(fromISO(t.end_date), "MMM d, yyyy")}`;
const HHMM = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/;
const toTime = (t: string) => {
  const m = HHMM.exec(t.trim());
  return m ? `${m[1]!.padStart(2, "0")}:${m[2]}` : null;
};
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DAY_SHORT = ["SU", "M", "T", "W", "TH", "F", "SA"];

/** The trip's flags, up to four, then "+n". */
export function Flags({ codes, size = 30 }: { codes: string[]; size?: number }) {
  const shown = codes.slice(0, 4);
  return (
    <View style={s.flagCluster}>
      {shown.length ? (
        shown.map((c) => (
          <Text key={c} style={{ fontSize: size, lineHeight: size * 1.2 }}>
            {flagEmoji(c)}
          </Text>
        ))
      ) : (
        <Text style={{ fontSize: size, lineHeight: size * 1.2, opacity: 0.5 }}>🏳️</Text>
      )}
      {codes.length > 4 ? <Text style={s.small}>+{codes.length - 4}</Text> : null}
    </View>
  );
}

/** Pick flags: countries and continents, as many as the trip covers. */
export function FlagPicker({ value, onChange, onClose }: { value: string[]; onChange: (codes: string[]) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const all = countryList();
  const list = all.filter((c) => !q.trim() || c.name.toLowerCase().includes(q.trim().toLowerCase()) || c.code === q.trim().toUpperCase());
  const toggle = (code: string) => onChange(value.includes(code) ? value.filter((c) => c !== code) : [...value, code]);
  return (
    <View style={s.picker}>
      <RuleInput value={q} onChangeText={setQ} placeholder="Find a country or continent…" autoFocus />
      <View style={s.chips}>
        {[...value.map((c) => all.find((x) => x.code === c) ?? { code: c, name: c }), ...list.filter((c) => !value.includes(c.code)).slice(0, 36)].map((c) => {
          const on = value.includes(c.code);
          return (
            <Pressable key={c.code} onPress={() => toggle(c.code)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={({ pressed }) => [s.chip, on && s.chipOn, pressed && { opacity: 0.6 }]}>
              <Text style={s.chipText}>
                {flagEmoji(c.code)} {c.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <GhostButton style={{ alignSelf: "flex-start" }} onPress={onClose}>
        Done
      </GhostButton>
    </View>
  );
}

type Who = { friend_id?: string; email?: string; name?: string };
const whoLabel = (p: Who, mates: { user_id: string; name: string }[]) => (p.friend_id ? (mates.find((m) => m.user_id === p.friend_id)?.name ?? "Friend") : p.name?.trim() || p.email || "");

/** Who's coming: app friends, emails, names, or just a number of others. */
function PeoplePicker({ people, others, onAdd, onRemove, onOthers }: { people: (Who & { key: string })[]; others: number; onAdd: (w: Who) => void; onRemove: (key: string) => void; onOthers: (n: number) => void }) {
  const mates = useMates();
  const [text, setText] = useState("");
  const add = () => {
    const v = text.trim();
    if (!v) return;
    onAdd(EMAIL.test(v) ? { email: v } : { name: v.slice(0, 120) });
    setText("");
  };
  const free = mates.filter((m) => !people.some((p) => p.friend_id === m.user_id));
  return (
    <View style={{ gap: space.xs }}>
      <View style={s.chips}>
        {people.map((p) => (
          <View key={p.key} style={[s.chip, s.chipOn, s.personChip]}>
            <Text style={s.chipText}>{whoLabel(p, mates)}</Text>
            <Pressable onPress={() => onRemove(p.key)} accessibilityLabel={`Remove ${whoLabel(p, mates)}`} hitSlop={6}>
              <X size={12} color={colors.mutedForeground} />
            </Pressable>
          </View>
        ))}
        <View style={s.counter}>
          <Pressable onPress={() => onOthers(Math.max(0, others - 1))} accessibilityLabel="One fewer" hitSlop={6}>
            <Text style={s.counterBtn}>−</Text>
          </Pressable>
          <Text style={s.chipText}>{others ? `+${others} more` : "others"}</Text>
          <Pressable onPress={() => onOthers(Math.min(99, others + 1))} accessibilityLabel="One more" hitSlop={6}>
            <Text style={s.counterBtn}>+</Text>
          </Pressable>
        </View>
      </View>
      <View style={s.row}>
        <RuleInput value={text} onChangeText={setText} onSubmitEditing={add} placeholder="Add a name or an email" maxLength={320} style={{ flex: 1, minWidth: 180 }} />
        <GhostButton onPress={add}>Add</GhostButton>
      </View>
      {free.length ? (
        <View style={s.chips}>
          {free.map((m) => (
            <Pressable key={m.user_id} onPress={() => onAdd({ friend_id: m.user_id })} style={({ pressed }) => [s.chip, pressed && { opacity: 0.6 }]}>
              <Text style={s.chipText}>+ {m.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** The form for a new trip: where (flags guess themselves), dates if you know them, who's coming. */
export function NewTrip({ onDone }: { onDone: (id: string | null) => void }) {
  const t = useTrips();
  const today = toISO(new Date());
  const [destination, setDestination] = useState("");
  const [dates, setDates] = useState(false);
  const [start, setStart] = useState(toISO(addDays(new Date(), 14)));
  const [end, setEnd] = useState(toISO(addDays(new Date(), 20)));
  const [picked, setPicked] = useState<string[] | null>(null); // null: guess from the place
  const [picking, setPicking] = useState(false);
  const [who, setWho] = useState<(Who & { key: string })[]>([]);
  const [others, setOthers] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const flags = picked ?? guessCountries(destination);
  return (
    <View style={[s.card, s.form]}>
      <View style={s.head}>
        <Pressable onPress={() => setPicking(!picking)} accessibilityLabel="Choose the flags" style={s.flagBox}>
          <Flags codes={flags} />
        </Pressable>
        <RuleInput value={destination} onChangeText={setDestination} placeholder="Where to? (one place or a few)" autoFocus maxLength={120} style={s.destInput} />
      </View>
      {picking ? <FlagPicker value={flags} onChange={setPicked} onClose={() => setPicking(false)} /> : null}
      {dates ? (
        <View style={s.row}>
          <Text style={s.small}>From</Text>
          <DateNav label={short(start)} isoValue={start} onPick={(iso) => { setStart(iso); if (end < iso) setEnd(iso); }} />
          <Text style={s.small}>to</Text>
          <DateNav label={format(fromISO(end), "MMM d, yyyy")} isoValue={end} onPick={(iso) => setEnd(iso < start ? start : iso)} />
          <Text style={s.small}>
            {differenceInCalendarDays(fromISO(end), fromISO(start)) + 1} days{start < today ? " · already started" : ""}
          </Text>
          <GhostButton onPress={() => setDates(false)}>No dates yet</GhostButton>
        </View>
      ) : (
        <GhostButton style={{ alignSelf: "flex-start" }} onPress={() => setDates(true)}>
          + Add dates
        </GhostButton>
      )}
      <SectionLabel>Who&apos;s coming</SectionLabel>
      <PeoplePicker
        people={who}
        others={others}
        onAdd={(w) => setWho((cur) => [...cur, { ...w, key: `${Date.now()}-${cur.length}` }])}
        onRemove={(key) => setWho((cur) => cur.filter((x) => x.key !== key))}
        onOthers={setOthers}
      />
      <View style={s.row}>
        <OutlineButton
          gold
          disabled={!destination.trim() || busy}
          onPress={async () => {
            setBusy(true);
            setError("");
            try {
              const id = await t.create(
                { destination: destination.trim(), countries: flags, start_date: dates ? start : null, end_date: dates ? end : null, others },
                who.map(({ key: _key, ...w }) => w),
              );
              onDone(id);
            } catch {
              setError("Couldn't save the trip. Try again.");
              setBusy(false);
            }
          }}
        >
          {busy ? "Adding…" : "Add trip"}
        </OutlineButton>
        <GhostButton onPress={() => onDone(null)}>Cancel</GhostButton>
      </View>
      {error ? <Text style={s.error}>{error}</Text> : null}
    </View>
  );
}

function ItemRow({ item, showDate, minDate, focus }: { item: TripItemRow; showDate?: boolean; minDate?: string; focus?: boolean }) {
  const t = useTrips();
  const [time, setTime] = useState(item.item_time?.slice(0, 5) ?? "");
  return (
    <View style={s.itemRow}>
      <CheckBox checked={item.done} onChange={() => t.toggle(item)} />
      {item.kind === "plan" ? (
        <RuleInput
          value={time}
          onChangeText={setTime}
          onBlur={() => {
            const v = toTime(time);
            setTime(v ?? "");
            if (item.item_date) t.setDate(item, item.item_date, v);
          }}
          placeholder="time"
          maxLength={5}
          style={s.timeInput}
          accessibilityLabel="Time"
        />
      ) : null}
      <RuleInput
        value={item.text}
        onChangeText={(v) => t.setText(item, v)}
        onBlur={() => t.commitPack(item)}
        autoFocus={focus}
        placeholder={item.kind === "pack" ? "Something to pack" : item.kind === "todo" ? "Something to do" : "What's on"}
        maxLength={500}
        style={[s.itemInput, item.done && s.done]}
      />
      {showDate ? <DateNav label={item.item_date ? short(item.item_date) : "+ date"} isoValue={item.item_date ?? minDate ?? toISO(new Date())} onPick={(iso) => t.setDate(item, iso)} /> : null}
      {item.kind === "pack" ? (
        <GhostButton onPress={() => t.setKeep(item, !item.keep)} accessibilityLabel={item.keep ? "On your usual list: tap for just this trip" : "Just this trip: tap to keep for every trip"}>
          <Text style={[s.keep, item.keep && s.keepOn]}>{item.keep ? "every trip" : "this trip"}</Text>
        </GhostButton>
      ) : null}
      <RemoveButton accessibilityLabel="Remove" onPress={() => t.removeItem(item)} />
    </View>
  );
}

export function TripCard({ trip, startOpen }: { trip: TripRow; startOpen: boolean }) {
  const t = useTrips();
  const mates = useMates();
  const wide = useIsWide();
  const [open, setOpen] = useState(startOpen);
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [sure, setSure] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const pack = t.itemsOf(trip.id, "pack");
  const todos = t.itemsOf(trip.id, "todo");
  const plan = t.itemsOf(trip.id, "plan");
  const people: TripPersonRow[] = t.peopleOf(trip.id);
  const today = toISO(new Date());
  const dated = !!trip.start_date && !!trip.end_date;
  const days = dated ? eachDayOfInterval({ start: fromISO(trip.start_date!), end: fromISO(trip.end_date!) }).map(toISO) : [];
  const now = dated && trip.start_date! <= today && today <= trip.end_date!;
  const until = dated ? differenceInCalendarDays(fromISO(trip.start_date!), fromISO(today)) : null;
  const packed = pack.filter((p) => p.done).length;
  const status = until === null ? "" : now ? "Travelling now" : until > 0 ? (until === 1 ? "Tomorrow" : `In ${until} days`) : "Done";
  const names = people.map((p) => whoLabel({ friend_id: p.friend_id ?? undefined, email: p.email ?? undefined, name: p.name }, mates)).filter(Boolean);
  const withLine = names.length || trip.others ? `With ${[...names, ...(trip.others ? [`${trip.others} more`] : [])].join(", ")}` : "";
  const flagNames = trip.countries.map(countryName).join(", ");

  return (
    <View style={[s.card, now && s.cardNow]}>
      <View style={s.head}>
        <Pressable onPress={() => setPicking(!picking)} accessibilityLabel={flagNames ? `Flags: ${flagNames}. Change` : "Add flags"} style={s.flagBox}>
          <Flags codes={trip.countries} />
        </Pressable>
        <Pressable onPress={() => setOpen(!open)} style={s.headText} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          {editing ? (
            <RuleInput value={trip.destination} onChangeText={(v) => t.update(trip, { destination: v })} maxLength={120} style={s.destInput} autoFocus />
          ) : (
            <Text style={s.dest}>{trip.destination || "Trip"}</Text>
          )}
          <Text style={s.small}>{[tripRange(trip), status, pack.length ? `packed ${packed}/${pack.length}` : ""].filter(Boolean).join(" · ")}</Text>
          {withLine ? <Text style={s.small}>{withLine}</Text> : null}
        </Pressable>
        <Pressable onPress={() => setOpen(!open)} hitSlop={8} accessibilityLabel={open ? "Fold" : "Open"}>
          {open ? <ChevronDown size={18} color={colors.mutedForeground} /> : <ChevronRight size={18} color={colors.mutedForeground} />}
        </Pressable>
      </View>
      {picking ? <FlagPicker value={trip.countries} onChange={(countries) => t.update(trip, { countries })} onClose={() => setPicking(false)} /> : null}

      {open ? (
        <View style={{ gap: space.lg }}>
          <View style={s.row}>
            <GhostButton onPress={() => setEditing(!editing)}>{editing ? "Done" : "Rename"}</GhostButton>
            {dated ? (
              <>
                <DateNav label={short(trip.start_date!)} isoValue={trip.start_date!} onPick={(iso) => t.update(trip, { start_date: iso, ...(iso > trip.end_date! ? { end_date: iso } : {}) })} />
                <Text style={s.small}>→</Text>
                <DateNav label={format(fromISO(trip.end_date!), "MMM d, yyyy")} isoValue={trip.end_date!} onPick={(iso) => t.update(trip, { end_date: iso < trip.start_date! ? trip.start_date! : iso })} />
                <GhostButton onPress={() => t.update(trip, { start_date: null, end_date: null })}>Remove dates</GhostButton>
              </>
            ) : (
              <GhostButton onPress={() => t.update(trip, { start_date: toISO(addDays(new Date(), 14)), end_date: toISO(addDays(new Date(), 20)) })}>+ Add dates</GhostButton>
            )}
          </View>

          <View>
            <SectionLabel>Who&apos;s coming</SectionLabel>
            <PeoplePicker
              people={people.map((p) => ({ key: p.id, friend_id: p.friend_id ?? undefined, email: p.email ?? undefined, name: p.name }))}
              others={trip.others}
              onAdd={(w) => t.addPerson(trip.id, w)}
              onRemove={(id) => t.removePerson(id)}
              onOthers={(others) => t.update(trip, { others })}
            />
          </View>

          <View style={[s.sections, wide && s.sectionsWide]}>
            <View style={s.section}>
              <SectionLabel>Packing</SectionLabel>
              {pack.map((i) => (
                <ItemRow key={i.id} item={i} focus={focusId === i.id} />
              ))}
              <BlankRows
                count={1}
                ruleless
                placeholder="Something to pack…"
                onWrite={(text, focus) => {
                  const id = t.addItem(trip.id, "pack", text);
                  if (focus) setFocusId(id);
                }}
              />
              <Text style={s.hint}>“every trip” items come along next time too; tap it for “this trip” only.</Text>
            </View>

            <View style={s.section}>
              <SectionLabel>Before you go</SectionLabel>
              {todos.map((i) => (
                <ItemRow key={i.id} item={i} showDate minDate={today} focus={focusId === i.id} />
              ))}
              <BlankRows
                count={1}
                ruleless
                placeholder="Something to do…"
                onWrite={(text, focus) => {
                  const id = t.addItem(trip.id, "todo", text);
                  if (focus) setFocusId(id);
                }}
              />
              <Text style={s.hint}>Give one a date and it shows up on that day in your week.</Text>
            </View>
          </View>

          {/* Day by day: only once the trip has dates, laid out like the cooking schedule. */}
          {dated ? (
            <View>
              <SectionLabel>Day by day</SectionLabel>
              {days.map((d) => {
                const date = fromISO(d);
                const list = plan.filter((p) => p.item_date === d).sort((a, b) => (a.item_time ?? "99").localeCompare(b.item_time ?? "99") || a.position - b.position);
                return (
                  <View key={d} style={s.schedRow}>
                    <Text style={s.dayShort}>{DAY_SHORT[date.getDay()]}</Text>
                    <Text style={s.dayLong}>
                      {format(date, "EEEE")}
                      {"\n"}
                      {format(date, "MMM d")}
                    </Text>
                    <View style={{ flex: 1 }}>
                      {list.map((i) => (
                        <ItemRow key={i.id} item={i} focus={focusId === i.id} />
                      ))}
                      <BlankRows
                        count={1}
                        ruleless
                        placeholder={list.length ? "Anything else…" : "What's on…"}
                        onWrite={(text, focus) => {
                          const id = t.addItem(trip.id, "plan", text, { item_date: d });
                          if (focus) setFocusId(id);
                        }}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <Text style={s.hint}>Add dates and you get a plan for each day, and travelling mode turns on while you&apos;re away.</Text>
          )}

          <View style={s.row}>
            {sure ? (
              <>
                <Text style={s.small}>Delete this trip and everything on it?</Text>
                <GhostButton onPress={() => t.remove(trip)}>Yes, delete</GhostButton>
                <GhostButton onPress={() => setSure(false)}>No</GhostButton>
              </>
            ) : (
              <GhostButton onPress={() => setSure(true)}>Delete trip</GhostButton>
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.ruleStrong, borderRadius: radius.md, padding: space.md, gap: space.md, backgroundColor: alpha("card", "80") },
  cardNow: { borderColor: colors.gold },
  form: { borderColor: colors.gold },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  headText: { flex: 1, gap: 2 },
  flagBox: { minWidth: 56, minHeight: 56, paddingHorizontal: 8, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: alpha("gold", "18") },
  flagCluster: { flexDirection: "row", alignItems: "center", gap: 2 },
  dest: { fontFamily: fonts.displayItalic, fontSize: 28, color: colors.ink },
  destInput: { flex: 1, fontSize: 22 },
  small: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
  error: { fontFamily: fonts.sans, fontSize: 13, color: colors.wineText },
  hint: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground, marginTop: 2 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  sections: { gap: space.lg },
  sectionsWide: { flexDirection: "row", alignItems: "flex-start" },
  section: { flex: 1, gap: 2 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  itemInput: { flex: 1 },
  timeInput: { width: 52, textAlign: "center", fontSize: 13 },
  done: { textDecorationLine: "line-through", color: colors.mutedForeground },
  keep: { fontSize: 10, letterSpacing: 1, color: colors.mutedForeground },
  keepOn: { color: colors.gold },
  // Like the cooking schedule.
  schedRow: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.rule },
  dayShort: { fontFamily: fonts.display, fontSize: 18, color: colors.ink, width: 36 },
  dayLong: { fontFamily: fonts.sans, fontSize: 10, letterSpacing: 2, textTransform: "uppercase", color: colors.mutedForeground, width: textPx(90), lineHeight: 15 },
  picker: { gap: space.sm },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" },
  chip: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.sm, paddingVertical: 4, paddingHorizontal: 8 },
  chipOn: { borderColor: colors.gold, backgroundColor: alpha("gold", "18") },
  chipText: { fontFamily: fonts.sans, fontSize: 13, color: colors.ink },
  personChip: { flexDirection: "row", alignItems: "center", gap: 6 },
  counter: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: colors.rule, borderRadius: radius.sm, paddingVertical: 3, paddingHorizontal: 8 },
  counterBtn: { fontFamily: fonts.sansMedium, fontSize: 15, color: colors.gold },
});
