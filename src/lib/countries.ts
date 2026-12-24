// Countries for trip flags: guess the country from what you typed ("Lisbon", "Portugal",
// "Португалия"), show its flag, or pick one from the list. Names come from the browser
// (Intl.DisplayNames) in English, Bulgarian and your own language; popular cities are listed here.

const CODES =
  "AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PR PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW".split(
    " ",
  );

/** Cities people often travel to (and a few other names) → country. */
const PLACES: Record<string, string> = {
  lisbon: "PT", porto: "PT", madeira: "PT", algarve: "PT", лисабон: "PT",
  madrid: "ES", barcelona: "ES", seville: "ES", sevilla: "ES", valencia: "ES", malaga: "ES", mallorca: "ES", ibiza: "ES", tenerife: "ES", "canary islands": "ES", барселона: "ES", мадрид: "ES",
  paris: "FR", nice: "FR", lyon: "FR", marseille: "FR", париж: "FR",
  rome: "IT", milan: "IT", venice: "IT", florence: "IT", naples: "IT", sicily: "IT", sardinia: "IT", рим: "IT", милано: "IT", венеция: "IT",
  london: "GB", edinburgh: "GB", manchester: "GB", england: "GB", scotland: "GB", wales: "GB", uk: "GB", лондон: "GB",
  dublin: "IE", amsterdam: "NL", амстердам: "NL", brussels: "BE", bruges: "BE",
  berlin: "DE", munich: "DE", hamburg: "DE", frankfurt: "DE", берлин: "DE", мюнхен: "DE",
  vienna: "AT", salzburg: "AT", виена: "AT", zurich: "CH", geneva: "CH", prague: "CZ", прага: "CZ",
  budapest: "HU", будапеща: "HU", warsaw: "PL", krakow: "PL", bratislava: "SK",
  athens: "GR", thessaloniki: "GR", santorini: "GR", mykonos: "GR", crete: "GR", corfu: "GR", thassos: "GR", атина: "GR", солун: "GR", тасос: "GR",
  istanbul: "TR", antalya: "TR", cappadocia: "TR", истанбул: "TR", одрин: "TR", edirne: "TR",
  bucharest: "RO", букурещ: "RO", belgrade: "RS", белград: "RS", skopje: "MK", ohrid: "MK", охрид: "MK",
  sofia: "BG", plovdiv: "BG", varna: "BG", burgas: "BG", bansko: "BG", borovets: "BG", софия: "BG", пловдив: "BG", варна: "BG", бургас: "BG", банско: "BG", боровец: "BG",
  dubrovnik: "HR", split: "HR", zagreb: "HR", ljubljana: "SI", bled: "SI", kotor: "ME", budva: "ME",
  copenhagen: "DK", stockholm: "SE", oslo: "NO", helsinki: "FI", reykjavik: "IS", tallinn: "EE", riga: "LV", vilnius: "LT",
  "new york": "US", nyc: "US", "los angeles": "US", "san francisco": "US", miami: "US", "las vegas": "US", chicago: "US", hawaii: "US", usa: "US", "ню йорк": "US",
  toronto: "CA", vancouver: "CA", montreal: "CA", "mexico city": "MX", cancun: "MX", tulum: "MX",
  "rio de janeiro": "BR", "buenos aires": "AR", lima: "PE", cusco: "PE", havana: "CU",
  tokyo: "JP", kyoto: "JP", osaka: "JP", токио: "JP", seoul: "KR", beijing: "CN", shanghai: "CN", "hong kong": "HK",
  bangkok: "TH", phuket: "TH", "chiang mai": "TH", bali: "ID", jakarta: "ID", singapore: "SG", "kuala lumpur": "MY", hanoi: "VN", "ho chi minh": "VN",
  manila: "PH", delhi: "IN", mumbai: "IN", goa: "IN", maldives: "MV", "sri lanka": "LK",
  dubai: "AE", "abu dhabi": "AE", дубай: "AE", doha: "QA", marrakech: "MA", marrakesh: "MA", cairo: "EG", hurghada: "EG", "sharm el sheikh": "EG", кайро: "EG",
  "cape town": "ZA", zanzibar: "TZ", nairobi: "KE", sydney: "AU", melbourne: "AU", auckland: "NZ",
  "tel aviv": "IL", jerusalem: "IL", cyprus: "CY", paphos: "CY", larnaca: "CY", malta: "MT", valletta: "MT",
};

/** Continents (and "anywhere") for trips that span several countries. */
export const REGIONS: { code: string; name: string; flag: string; aliases: string[] }[] = [
  { code: "europe", name: "Europe", flag: "🇪🇺", aliases: ["europe", "европа", "eu"] },
  { code: "asia", name: "Asia", flag: "🌏", aliases: ["asia", "азия", "southeast asia"] },
  { code: "africa", name: "Africa", flag: "🌍", aliases: ["africa", "африка"] },
  { code: "north-america", name: "North America", flag: "🌎", aliases: ["north america", "северна америка"] },
  { code: "south-america", name: "South America", flag: "🌎", aliases: ["south america", "latin america", "южна америка"] },
  { code: "oceania", name: "Oceania", flag: "🌏", aliases: ["oceania", "australia and new zealand", "океания"] },
  { code: "world", name: "Around the world", flag: "🌐", aliases: ["world", "around the world", "world trip", "околосветско"] },
];

/** 🇵🇹 from "PT"; a continent's sign from "europe". */
export function flagEmoji(code: string | null | undefined) {
  const region = REGIONS.find((r) => r.code === code);
  if (region) return region.flag;
  if (!code || !/^[A-Za-z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

const display = (lang: string) => {
  try {
    return new Intl.DisplayNames([lang], { type: "region" });
  } catch {
    return null;
  }
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

let names: Map<string, string> | null = null;
/** Country names (English, Bulgarian, your language) → code. */
function nameIndex() {
  if (names) return names;
  names = new Map();
  const langs = ["en", "bg", typeof navigator !== "undefined" ? navigator.language : "en"];
  for (const lang of langs) {
    const d = display(lang);
    if (!d) continue;
    for (const c of CODES) {
      const n = d.of(c);
      if (n && n !== c) names.set(norm(n), c);
    }
  }
  for (const [k, v] of Object.entries(PLACES)) names.set(norm(k), v);
  for (const r of REGIONS) for (const a of r.aliases) names.set(norm(a), r.code);
  return names;
}

/** The country a place most likely is in, or null ("Lisbon, Portugal" → PT). */
export function guessCountry(place: string): string | null {
  const text = norm(place);
  if (!text) return null;
  const idx = nameIndex();
  if (idx.has(text)) return idx.get(text)!;
  // The longest known name inside what was typed ("weekend in lisbon" → lisbon).
  let best: { code: string; len: number } | null = null;
  for (const [name, code] of idx) {
    if (name.length < 3) continue;
    if ((" " + text + " ").includes(" " + name + " ") && (!best || name.length > best.len)) best = { code, len: name.length };
  }
  return best?.code ?? null;
}

/** Every country and continent a place list mentions ("Lisbon, Madrid & Morocco" → PT, ES, MA). */
export function guessCountries(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(/,|;|\/|&|\+| and | и |→|->|–| - /i)) {
    const c = guessCountry(part);
    if (c && !out.includes(c)) out.push(c);
  }
  if (!out.length) {
    const c = guessCountry(text);
    if (c) out.push(c);
  }
  return out;
}

/** Continents first, then all countries by English name, for the picker. */
export function countryList(): { code: string; name: string }[] {
  const d = display("en");
  return [
    ...REGIONS.map((r) => ({ code: r.code, name: r.name })),
    ...CODES.map((code) => ({ code, name: d?.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name)),
  ];
}

export function countryName(code: string | null | undefined) {
  if (!code) return "";
  return REGIONS.find((r) => r.code === code)?.name ?? display("en")?.of(code) ?? code;
}
