// One trip as a card: its flag top left, where and when, folds open to the packing list, the
// to-dos before you go and the day-by-day plan. A dated to-do or plan item also shows up on that
// day in your week.
import { addDays, differenceInCalendarDays, eachDayOfInterval, format } from "date-fns";
import { ChevronDown, ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useTrips } from "@/data/travel";
import { countryList, countryName, flagEmoji, guessCountry } from "@/lib/countries";
import type { TripItemRow, TripRow } from "@/lib/database.types";
import { fromISO, toISO } from "@/lib/dates";
import { alpha, colors, fonts, radius, space } from "@/theme/tokens";
import { DateNav } from "./date-nav";
import { useIsWide } from "./screen";
import { CheckBox, GhostButton, OutlineButton, RemoveButton, RuleInput, SectionLabel } from "./ui";

const day = (iso: string) => format(fromISO(iso), "EEE, MMM d");
const short = (iso: string) => format(fromISO(iso), "MMM d");
export const tripRange = (t: Pick<TripRow, "start_date" | "end_date">) =>
  t.start_date === t.end_date ? format(fromISO(t.start_date), "MMM d, yyyy") : `${short(t.start_date)} – ${format(fromISO(t.end_date), "MMM d, yyyy")}`;
const HHMM = /^([01]?\d|2[0-3])[:.]([0-5]\d)$/;
const toTime = (t: string) => {
  const m = HHMM.exec(t.trim());
  return m ? `${m[1]!.padStart(2, "0")}:${m[2]}` : null;
};

/** Pick a flag: type a country or tap one. */
export function FlagPicker({ value, onPick, onClose }: { value: string | null; onPick: (code: string | null) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const list = countryList().filter((c) => !q.trim() || c.name.toLowerCase().includes(q.trim().toLowerCase()) || c.code === q.trim().toUpperCase());
  return (
    <View style={s.picker}>
      <RuleInput value={q} onChangeText={setQ} placeholder="Find a country…" autoFocus />
      <View style={s.flags}>
        {list.slice(0, 40).map((c) => (
          <Pressable key={c.code} onPress={() => onPick(c.code)} accessibilityLabel={c.name} style={({ pressed }) => [s.flagChip, value === c.code && s.flagChipOn, pressed && { opacity: 0.6 }]}>
            <Text style={s.flagChipText}>
              {flagEmoji(c.code)} {c.name}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={s.row}>
        <GhostButton onPress={() => onPick(null)}>No flag</GhostButton>
        <GhostButton onPress={onClose}>Close</GhostButton>
      </View>
    </View>
  );
}

/** The form for a new trip: where and when (the flag guesses itself from the place). */
export function NewTrip({ onDone }: { onDone: (id: string | null) => void }) {
  const t = useTrips();
  const today = toISO(new Date());
  const [destination, setDestination] = useState("");
  const [start, setStart] = useState(toISO(addDays(new Date(), 14)));
  const [end, setEnd] = useState(toISO(addDays(new Date(), 20)));
  const [country, setCountry] = useState<string | null | undefined>(undefined); // undefined: guess
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const flag = country === undefined ? guessCountry(destination) : country;
  return (
    <View style={[s.card, s.form]}>
      <View style={s.formHead}>
        <Pressable onPress={() => setPicking(!picking)} accessibilityLabel="Choose the flag" style={s.flagBox}>
          <Text style={s.flagBig}>{flagEmoji(flag) || "🏳️"}</Text>
        </Pressable>
        <RuleInput value={destination} onChangeText={setDestination} placeholder="Where to?" autoFocus maxLength={120} style={s.destInput} />
      </View>
      {picking ? (
        <FlagPicker
          value={flag ?? null}
          onPick={(c) => {
            setCountry(c);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      ) : null}
      <View style={s.row}>
        <Text style={s.small}>From</Text>
        <DateNav label={short(start)} isoValue={start} onPick={(iso) => { setStart(iso); if (end < iso) setEnd(iso); }} />
        <Text style={s.small}>to</Text>
        <DateNav label={format(fromISO(end), "MMM d, yyyy")} isoValue={end} onPick={(iso) => setEnd(iso < start ? start : iso)} />
        <Text style={s.small}>
          {differenceInCalendarDays(fromISO(end), fromISO(start)) + 1} days{start < today ? " · already started" : ""}
        </Text>
      </View>
      <View style={s.row}>
        <OutlineButton
          gold
          disabled={!destination.trim() || busy}
          onPress={async () => {
            setBusy(true);
            setError("");
            try {
              onDone(await t.create({ destination: destination.trim(), country: flag ?? null, start_date: start, end_date: end }));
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
      <RuleInput
        value={item.text}
        onChangeText={(v) => t.setText(item, v)}
        onBlur={() => t.commitPack(item)}
        autoFocus={focus}
        placeholder={item.kind === "pack" ? "Something to pack" : item.kind === "todo" ? "Something to do" : "What's on"}
        maxLength={500}
        style={[s.itemInput, item.done && s.done]}
      />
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
      {showDate ? (
        item.item_date ? (
          <DateNav label={short(item.item_date)} isoValue={item.item_date} onPick={(iso) => t.setDate(item, iso)} />
        ) : (
          <DateNav label="+ date" isoValue={minDate ?? toISO(new Date())} onPick={(iso) => t.setDate(item, iso)} />
        )
      ) : null}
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
  const wide = useIsWide();
  const [open, setOpen] = useState(startOpen);
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [sure, setSure] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const pack = t.itemsOf(trip.id, "pack");
  const todos = t.itemsOf(trip.id, "todo");
  const plan = t.itemsOf(trip.id, "plan");
  const days = eachDayOfInterval({ start: fromISO(trip.start_date), end: fromISO(trip.end_date) }).map(toISO);
  const today = toISO(new Date());
  const now = trip.start_date <= today && today <= trip.end_date;
  const until = differenceInCalendarDays(fromISO(trip.start_date), fromISO(today));
  const packed = pack.filter((p) => p.done).length;
  const status = now ? "Travelling now" : until > 0 ? (until === 1 ? "Tomorrow" : `In ${until} days`) : "Done";

  return (
    <View style={[s.card, now && s.cardNow]}>
      <View style={s.head}>
        <Pressable onPress={() => setPicking(!picking)} accessibilityLabel={trip.country ? `Flag: ${countryName(trip.country)}. Change` : "Add a flag"} style={s.flagBox}>
          <Text style={s.flagBig}>{flagEmoji(trip.country) || "🏳️"}</Text>
        </Pressable>
        <Pressable onPress={() => setOpen(!open)} style={s.headText} accessibilityRole="button" accessibilityState={{ expanded: open }}>
          {editing ? (
            <RuleInput value={trip.destination} onChangeText={(v) => t.update(trip, { destination: v })} maxLength={120} style={s.destInput} autoFocus />
          ) : (
            <Text style={s.dest}>{trip.destination || "Trip"}</Text>
          )}
          <Text style={s.small}>
            {tripRange(trip)} · {status}
            {pack.length ? ` · packed ${packed}/${pack.length}` : ""}
          </Text>
        </Pressable>
        <Pressable onPress={() => setOpen(!open)} hitSlop={8} accessibilityLabel={open ? "Fold" : "Open"}>
          {open ? <ChevronDown size={18} color={colors.mutedForeground} /> : <ChevronRight size={18} color={colors.mutedForeground} />}
        </Pressable>
      </View>
      {picking ? (
        <FlagPicker
          value={trip.country}
          onPick={(c) => {
            t.update(trip, { country: c });
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      ) : null}

      {open ? (
        <View style={{ gap: space.lg }}>
          <View style={s.row}>
            <GhostButton onPress={() => setEditing(!editing)}>{editing ? "Done" : "Rename"}</GhostButton>
            <DateNav label={short(trip.start_date)} isoValue={trip.start_date} onPick={(iso) => t.update(trip, { start_date: iso, ...(iso > trip.end_date ? { end_date: iso } : {}) })} />
            <Text style={s.small}>→</Text>
            <DateNav label={format(fromISO(trip.end_date), "MMM d, yyyy")} isoValue={trip.end_date} onPick={(iso) => t.update(trip, { end_date: iso < trip.start_date ? trip.start_date : iso })} />
          </View>

          <View style={[s.sections, wide && s.sectionsWide]}>
            <View style={s.section}>
              <SectionLabel>Packing</SectionLabel>
              {pack.map((i) => (
                <ItemRow key={i.id} item={i} focus={focusId === i.id} />
              ))}
              <GhostButton style={s.addBtn} onPress={() => setFocusId(t.addItem(trip.id, "pack"))}>+ Add</GhostButton>
              <Text style={s.hint}>“every trip” items come along next time too; tap it for “this trip” only.</Text>
            </View>

            <View style={s.section}>
              <SectionLabel>Before you go</SectionLabel>
              {todos.map((i) => (
                <ItemRow key={i.id} item={i} showDate minDate={today} focus={focusId === i.id} />
              ))}
              <GhostButton style={s.addBtn} onPress={() => setFocusId(t.addItem(trip.id, "todo"))}>+ Add</GhostButton>
              <Text style={s.hint}>Give one a date and it shows up on that day in your week.</Text>
            </View>
          </View>

          <View style={s.section}>
            <SectionLabel>Day by day</SectionLabel>
            {days.map((d) => {
              const list = plan.filter((p) => p.item_date === d).sort((a, b) => (a.item_time ?? "99").localeCompare(b.item_time ?? "99") || a.position - b.position);
              return (
                <View key={d} style={s.day}>
                  <Text style={s.dayLabel}>{day(d)}</Text>
                  {list.map((i) => (
                    <ItemRow key={i.id} item={i} focus={focusId === i.id} />
                  ))}
                  <GhostButton style={s.addBtn} onPress={() => setFocusId(t.addItem(trip.id, "plan", "", { item_date: d }))}>+ Plan</GhostButton>
                </View>
              );
            })}
          </View>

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
  formHead: { flexDirection: "row", alignItems: "center", gap: space.md },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  headText: { flex: 1, gap: 2 },
  flagBox: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: alpha("gold", "18") },
  flagBig: { fontSize: 30, lineHeight: 36 },
  dest: { fontFamily: fonts.displayItalic, fontSize: 28, color: colors.ink },
  destInput: { flex: 1, fontSize: 22 },
  error: { fontFamily: fonts.sans, fontSize: 13, color: colors.wineText },
  small: { fontFamily: fonts.sans, fontSize: 13, color: colors.mutedForeground },
  hint: { fontFamily: fonts.sans, fontSize: 12, color: colors.mutedForeground, marginTop: 2 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  sections: { gap: space.lg },
  sectionsWide: { flexDirection: "row", alignItems: "flex-start" },
  section: { flex: 1, gap: 2 },
  itemRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  itemInput: { flex: 1 },
  timeInput: { width: 56, textAlign: "center" },
  done: { textDecorationLine: "line-through", color: colors.mutedForeground },
  keep: { fontSize: 10, letterSpacing: 1, color: colors.mutedForeground },
  keepOn: { color: colors.gold },
  addBtn: { alignSelf: "flex-start" },
  day: { gap: 2, paddingVertical: space.xs },
  dayLabel: { fontFamily: fonts.sansMedium, fontSize: 13, color: colors.gold, letterSpacing: 0.5 },
  picker: { gap: space.sm },
  flags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  flagChip: { borderWidth: 1, borderColor: colors.rule, borderRadius: radius.sm, paddingVertical: 4, paddingHorizontal: 8 },
  flagChipOn: { borderColor: colors.gold, backgroundColor: alpha("gold", "18") },
  flagChipText: { fontFamily: fonts.sans, fontSize: 13, color: colors.ink },
});
