// Trips: where, when, a packing list (your usual items come along to every trip), to-dos before
// you go and a day-by-day plan. Dated to-dos and plan items also sit in your week (the database
// keeps them in step). Travelling mode switches itself on for the trip's dates.
import { useAway } from "./away";
import { useItems } from "./items";
import type { TripItemRow, TripRow } from "@/lib/database.types";

/** The first trip's packing list, until you have your own (edit or delete freely). */
export const EXAMPLE_PACKING = [
  "Passport / ID",
  "Phone charger",
  "Adapter",
  "Toothbrush & toothpaste",
  "Skincare",
  "Medicines",
  "Pyjamas",
  "Underwear & socks",
  "Comfortable shoes",
  "Sunglasses",
  "Headphones",
  "Book",
];

export const awayKey = (tripId: string) => `trip:${tripId}`;

export function useTrips() {
  const trips = useItems({ table: "trips", filters: {}, orderBy: ["start_date"] });
  const items = useItems({ table: "trip_items", filters: {}, orderBy: ["position", "created_at"] });
  const defaults = useItems({ table: "packing_defaults", filters: {}, orderBy: ["position", "created_at"] });
  const away = useAway();

  const itemsOf = (tripId: string, kind: TripItemRow["kind"]) =>
    items.items.filter((i) => i.trip_id === tripId && i.kind === kind).sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
  const awayOf = (tripId: string) => away.periods.find((p) => p.source_key === awayKey(tripId)) ?? null;
  const hasDefault = (text: string) => defaults.items.some((d) => d.text.trim().toLowerCase() === text.trim().toLowerCase());
  const addDefault = (text: string) => {
    if (text.trim() && !hasDefault(text)) defaults.add({ text: text.trim(), position: defaults.items.length });
  };
  const removeDefault = (text: string) => {
    for (const d of defaults.items) if (d.text.trim().toLowerCase() === text.trim().toLowerCase()) defaults.remove(d.id);
  };

  return {
    trips: trips.items,
    loading: trips.loading || items.loading || defaults.loading,
    itemsOf,
    defaults: defaults.items,

    /** A new trip: your usual packing list (or the example one, the first time) and travelling mode for its dates. */
    create: async (t: { destination: string; country: string | null; start_date: string; end_date: string }) => {
      // The trip is saved first: its packing items need it to exist.
      const id = await trips.addAsync({ ...t, notes: "" });
      const first = defaults.items.length === 0 && trips.items.length === 0;
      const list = defaults.items.length ? defaults.items.map((d) => d.text) : first ? EXAMPLE_PACKING : [];
      items.addMany(list.map((text, i) => ({ trip_id: id, kind: "pack" as const, text, keep: true, position: i, done: false, item_date: null, item_time: null })));
      if (first) defaults.addMany(EXAMPLE_PACKING.map((text, i) => ({ text, position: i })));
      away.add({ kind: "travel", start_date: t.start_date, end_date: t.end_date, title: t.destination, source_key: awayKey(id) });
      return id;
    },
    update: (trip: TripRow, change: Partial<Pick<TripRow, "destination" | "country" | "start_date" | "end_date" | "notes">>) => {
      trips.update(trip.id, change);
      const next = { ...trip, ...change };
      const p = awayOf(trip.id);
      if (p && (change.start_date || change.end_date || change.destination !== undefined))
        away.update(p.id, { start_date: next.start_date, end_date: next.end_date, title: next.destination });
    },
    remove: (trip: TripRow) => {
      const p = awayOf(trip.id);
      if (p) away.remove(p.id);
      trips.remove(trip.id);
    },

    addItem: (tripId: string, kind: TripItemRow["kind"], text = "", extra: Partial<Pick<TripItemRow, "item_date" | "item_time">> = {}) => {
      const id = items.add({ trip_id: tripId, kind, text, keep: true, done: false, item_date: null, item_time: null, position: itemsOf(tripId, kind).length, ...extra });
      return id;
    },
    /** Saving a packing item's text also updates your usual list (when it's kept for every trip). */
    setText: (item: TripItemRow, text: string) => items.update(item.id, { text }),
    /** When you leave a packing line: put it on your usual list if it's kept. */
    commitPack: (item: TripItemRow) => {
      if (item.kind === "pack" && item.keep) addDefault(item.text);
    },
    toggle: (item: TripItemRow) => items.update(item.id, { done: !item.done }),
    setDate: (item: TripItemRow, item_date: string | null, item_time: string | null = item.item_time) => items.update(item.id, { item_date, item_time: item_date ? item_time : null }),
    /** Packing: keep it for every trip (on your usual list), or just this one. */
    setKeep: (item: TripItemRow, keep: boolean) => {
      items.update(item.id, { keep });
      if (keep) addDefault(item.text);
      else removeDefault(item.text);
    },
    removeItem: (item: TripItemRow) => items.remove(item.id),
  };
}
