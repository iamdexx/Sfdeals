// Market lookup shared by the market picker and the assistant (pure, no React, so tests can run it).

export type MarketLite = { key: string; name: string; st: string; listed?: number; short?: string };

export const STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware",
  DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico",
  NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island",
  SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington",
  WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};
const REGION_OF: Record<string, string> = {};
const REGIONS: [string, string[]][] = [
  ["West Coast", ["CA", "OR", "WA", "HI", "AK"]],
  ["Mountain & Southwest", ["AZ", "NV", "UT", "CO", "NM", "ID", "MT", "WY"]],
  ["Texas & South Central", ["TX", "OK", "LA", "AR", "KS"]],
  ["Midwest", ["OH", "MI", "IN", "IL", "WI", "MN", "IA", "MO", "NE", "ND", "SD"]],
  ["Southeast", ["FL", "GA", "AL", "MS", "TN", "KY", "NC", "SC", "VA", "WV"]],
  ["Northeast", ["NY", "PA", "MA", "CT", "RI", "NJ", "MD", "DE", "DC", "VT", "NH", "ME"]],
];
for (const [r, sts] of REGIONS) for (const s of sts) REGION_OF[s] = r;
export const regionOf = (st: string) => REGION_OF[st.toUpperCase()] ?? "Other";
export const REGION_ORDER = REGIONS.map(([r]) => r);

/** Up to n other markets with listed leads in the same region: the same state first, then states by their order in the
 *  region list (which keeps neighbours together), then the larger market. No coordinates are published, so this is the
 *  closest ordering the data supports. */
export function nearbyMarkets<M extends MarketLite>(m: M, all: M[], n = 6): M[] {
  const region = regionOf(m.st), order = REGIONS.find(([r]) => r === region)?.[1] ?? [];
  const pos = (st: string) => { const i = order.indexOf(st.toUpperCase()); return i < 0 ? 99 : i; }, here = pos(m.st);
  return all.filter((x) => x.key !== m.key && (x.listed ?? 0) > 0 && regionOf(x.st) === region)
    .sort((a, b) => (a.st === m.st ? 0 : 1) - (b.st === m.st ? 0 : 1) || Math.abs(pos(a.st) - here) - Math.abs(pos(b.st) - here) || (b.listed ?? 0) - (a.listed ?? 0) || a.name.localeCompare(b.name))
    .slice(0, n);
}

/** Nicknames people type for markets we cover. */
export const ALIASES: Record<string, string> = {
  philly: "philadel_pa", nyc: "newyork_ny", "new york city": "newyork_ny", la: "losangel_ca", "l.a.": "losangel_ca", sf: "sf",
  "san fran": "sanfranc_ca", oc: "orangeco_ca", kc: "kansasci_mo", vegas: "lasvegas_nv", slc: "saltlake_ut", "salt lake": "saltlake_ut",
  okc: "oklahoma_ok", nola: "neworlea_la", "the bay": "sanfranc_ca", charlotte: "clt", phoenix: "phx", tampa: "tpa", indy: "indianap_in",
  "san francisco": "sanfranc_ca", "san francisco ca": "sanfranc_ca", "new york": "newyork_ny", "new york ny": "newyork_ny",
  "sioux falls": "sf", "sioux falls sd": "sf", "st louis": "stl", "st louis mo": "stl",
  "dc": "washingt_va", "d.c.": "washingt_va", "washington dc": "washingt_va", jax: "jacksonv_fl", "virginia beach": "virginia_va", "inland empire": "sanberna_ca",
};

/** Lowercase, drop accents, drop periods ("St." and "st" are the same word), turn other punctuation into spaces. */
export const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\./g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** Alias lookup on an already-normalized query. Alias keys are normalized too, so "l.a." and "la" both hit. */
const ALIAS_NORM: Record<string, string> = Object.fromEntries(Object.entries(ALIASES).map(([k, v]) => [norm(k), v]));
export const aliasKey = (t: string) => ALIAS_NORM[t];

/** Short label for tight spots such as the header market picker on phones ("Brookhaven, NY" instead of
 *  "Brookhaven (Suffolk County), NY"). Only markets whose full label does not fit are listed. */
export const SHORT_LABELS: Record<string, string> = { newyork_ny: "Brookhaven" };
export const withShortLabels = <M extends MarketLite>(markets: M[]): (M & { short?: string })[] =>
  markets.map((m) => (SHORT_LABELS[m.key] ? { ...m, short: SHORT_LABELS[m.key] } : m));

/** Type-ahead: city, state name or abbreviation. Best matches first. */
export function matchMarkets<M extends MarketLite>(q: string, markets: M[]): M[] {
  const t = norm(q); if (!t) return [...markets];
  const scored: [M, number][] = [];
  for (const m of markets) {
    const name = norm(m.name), st = m.st.toLowerCase(), stName = norm(STATE_NAMES[m.st.toUpperCase()] ?? "");
    let s = 0;
    if (name === t || aliasKey(t) === m.key) s = 100;
    else if (name.startsWith(t)) s = 80;
    else if (name.split(" ").some((w) => w.startsWith(t))) s = 70;
    else if (t.length === 2 && st === t) s = 60;
    else if (stName && (stName === t || stName.startsWith(t))) s = 50;
    else if (name.includes(t)) s = 40;
    else if (norm(`${m.name} ${m.st}`).startsWith(t) || norm(`${m.name} ${stName}`).startsWith(t)) s = 90;
    if (s) scored.push([m, s + Math.min(9, (m.listed ?? 0) / 300)]);
  }
  return scored.sort((a, b) => b[1] - a[1]).map(([m]) => m);
}

/** Sørensen–Dice similarity on character bigrams, 0..1. */
function dice(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const grams = (s: string) => { const g = new Map<string, number>(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); g.set(k, (g.get(k) ?? 0) + 1); } return g; };
  const A = grams(a), B = grams(b); let hit = 0, na = 0, nb = 0;
  for (const [k, n] of A) { na += n; hit += Math.min(n, B.get(k) ?? 0); }
  for (const n of B.values()) nb += n;
  return (2 * hit) / (na + nb);
}

/** How alike two normalized strings are, 0..1: the better of edit-distance similarity and bigram overlap. */
const alike = (a: string, b: string) => Math.max(1 - lev(a, b) / Math.max(a.length, b.length, 1), dice(a, b));

const ALIASES_BY_KEY: Record<string, string[]> = {};
for (const [k, v] of Object.entries(ALIAS_NORM)) (ALIASES_BY_KEY[v] ??= []).push(k);

/** Every spelling of a market a visitor might type: its name, its short label and its aliases. */
function spellings(m: MarketLite): string[] {
  const name = norm(m.name);
  return [name, m.short ? norm(m.short) : "", ...(ALIASES_BY_KEY[m.key] ?? [])].filter(Boolean);
}

/** Best spelling similarity at or above this counts as a genuine name, short-label or alias match. */
export const SIMILAR_MIN = 0.45;
export type Suggestions<M> = {
  markets: M[];
  /** true: at least one suggestion is a genuine spelling match ("Closest markets:").
   *  false: nothing was alike, so these are the state / most-listed fallback ("Popular markets:"). */
  similar: boolean;
};
/** closestMarkets() plus whether the suggestions came from a real spelling match or from the fallback (FS-4 label). */
export function marketSuggestions<M extends MarketLite>(q: string, markets: M[], n = 3): Suggestions<M> {
  const list = closestMarkets(q, markets, n);
  if (!list.length) return { markets: list, similar: false };
  const full = norm(q), parts = full.split(" ");
  let t = full;
  for (let k = 1; k <= 2 && k < parts.length; k++) {
    const tail = parts.slice(-k).join(" ");
    if ((tail.length === 2 && STATE_NAMES[tail.toUpperCase()]) || Object.values(STATE_NAMES).some((v) => norm(v) === tail)) { t = parts.slice(0, -k).join(" "); break; }
  }
  // Same measure closestMarkets() ranks by, checked on the suggestions actually shown: a state-narrowed list can leave
  // out the one market whose spelling matches ("bostn TX"), and then the list is not a closest-spelling list.
  const best = Math.max(...list.map((m) => Math.max(...spellings(m).map((s) => alike(t, s)))));
  return { markets: list, similar: best >= SIMILAR_MIN };
}
export const suggestionLabel = (s: { similar: boolean }) => (s.similar ? "Closest markets:" : "Popular markets:");

/** Suggestions for a search that matched nothing (FS-4): up to n covered markets, closest spelling first, compared
 *  against names and aliases. Only when no market's spelling is at least loosely alike (best score under 0.45, e.g.
 *  "Springfield"), fall back to the markets in the state the query names, if any, then the markets with the most
 *  listed deals. Always real markets from the list passed in; never more than n. */
export function closestMarkets<M extends MarketLite>(q: string, markets: M[], n = 3): M[] {
  const full = norm(q); if (!full || !markets.length) return [];
  // A trailing state ("bostn MA", "springfield, Missouri") narrows the suggestions to that state when we cover it.
  const parts = full.split(" ");
  let st = "", t = full;
  for (let k = 1; k <= 2 && k < parts.length && !st; k++) {
    const tail = parts.slice(-k).join(" ");
    st = tail.length === 2 && STATE_NAMES[tail.toUpperCase()] ? tail.toUpperCase() : Object.keys(STATE_NAMES).find((a) => norm(STATE_NAMES[a]) === tail) ?? "";
    if (st) t = parts.slice(0, -k).join(" ");
  }
  const pool = st && markets.some((m) => m.st.toUpperCase() === st) ? markets.filter((m) => m.st.toUpperCase() === st) : markets;
  const ranked = pool.map((m) => [m, Math.max(...spellings(m).map((s) => alike(t, s)))] as const)
    .sort((a, b) => b[1] - a[1] || (b[0].listed ?? 0) - (a[0].listed ?? 0) || a[0].name.localeCompare(b[0].name));
  if (ranked[0][1] >= SIMILAR_MIN) return ranked.slice(0, n).map(([m]) => m);
  const bySize = (a: M, b: M) => (b.listed ?? 0) - (a.listed ?? 0) || a.name.localeCompare(b.name);
  const inState = st ? pool.filter((m) => m.st.toUpperCase() === st).sort(bySize) : [];
  const rest = [...markets].sort(bySize).filter((m) => !inState.includes(m));
  return [...inState, ...rest].slice(0, n);
}

function lev(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) { const tmp = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = tmp; }
  }
  return d[b.length];
}

/** Optimal string alignment distance: like lev(), but a swap of two adjacent letters costs 1 ("balitmore" -> "baltimore"). */
function osa(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) d[i][0] = i;
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}

export type Resolve<M> = { kind: "one"; m: M } | { kind: "many"; list: M[] } | { kind: "none"; near: M[] };
/** A spoken market name to one market, a pick list, or the closest suggestions. */
export function resolveMarket<M extends MarketLite>(raw: string, markets: M[]): Resolve<M> {
  let t = norm(raw).replace(/^the /, "").replace(/\b(deals?|leads?|market|area|metro|properties|listings?)$/, "").trim();
  t = t.replace(/,/g, " ").replace(/\s+/g, " ").trim();
  const ak = aliasKey(t);
  if (ak) { const m = markets.find((x) => x.key === ak); if (m) return { kind: "one", m }; }
  // "buffalo ny" / "birmingham alabama": split off a trailing state
  const parts = t.split(" ");
  for (let k = 1; k <= 2 && k < parts.length; k++) {
    const tail = parts.slice(-k).join(" "), head = parts.slice(0, -k).join(" ");
    const st = tail.length === 2 ? tail.toUpperCase() : Object.keys(STATE_NAMES).find((a) => norm(STATE_NAMES[a]) === tail);
    if (st) { const hit = markets.filter((m) => m.st.toUpperCase() === st && norm(m.name) === head); if (hit.length === 1) return { kind: "one", m: hit[0] }; }
  }
  const exact = markets.filter((m) => norm(m.name) === t);
  if (exact.length === 1) return { kind: "one", m: exact[0] };
  if (exact.length > 1) return { kind: "many", list: exact };
  const pre = markets.filter((m) => norm(m.name).startsWith(t) || norm(m.name).split(" ").some((w) => w === t));
  if (pre.length === 1 && t.length >= 3) return { kind: "one", m: pre[0] };
  if (pre.length > 1) return { kind: "many", list: pre.slice(0, 6) };
  const near = [...markets].map((m) => [m, osa(t, norm(m.name))] as const).sort((a, b) => a[1] - b[1] || lev(t, norm(a[0].name)) - lev(t, norm(b[0].name)));
  // Typo tolerance for the chat's auto-switch: one edit, where swapping two neighbouring letters ("balitmore") counts
  // as one. The old plain-distance limit grew with length (2 edits from 8 letters), so "Atlantis" switched to Atlanta.
  if (near[0] && near[0][1] <= 1 && (near[1]?.[1] ?? 99) > near[0][1]) return { kind: "one", m: near[0][0] };
  return { kind: "none", near: near.slice(0, 3).map(([m]) => m) };
}

const SWITCH = /^(?:(?:please|can you|could you|now)\s+)*(show me|switch(?: me)? to|change (?:the )?(?:market )?to|go to|take me to|jump to|open|move to|let'?s (?:look at|do))\s+(.+?)[.!?]*$/i;
/** "show me Buffalo", "switch to Birmingham", "go to Boston deals". Explicit verbs (switch/go/take me/jump/change/move)
 *  always count as a switch, even with no match; "show me"/"open" only when the rest is a market name, so
 *  "show me vacant houses in Dallas" stays a deal search. */
export function parseSwitch<M extends MarketLite>(text: string, markets: M[]): (Resolve<M> & { target: string }) | null {
  const m = text.trim().match(SWITCH); if (!m) return null;
  const verb = m[1].toLowerCase(), target = m[2].trim();
  const r = resolveMarket(target, markets);
  const soft = verb === "show me" || verb === "open";
  if (soft && r.kind !== "one" && !(r.kind === "many" && r.list.length > 1 && target.split(/\s+/).length <= 2)) return null;
  if (soft && r.kind === "one" && norm(target).split(" ").length > norm(r.m.name).split(" ").length + 2) return null;
  return { ...r, target };
}

/** Most recent first, no duplicates, capped. */
export const pushRecent = (list: string[], key: string, max = 4) => [key, ...list.filter((k) => k !== key)].slice(0, max);
export const toggleFav = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);

/** Region → state → markets, for the picker's collapsible sections. */
export function groupMarkets<M extends MarketLite>(markets: M[]): { region: string; states: { st: string; name: string; markets: M[] }[] }[] {
  const by = new Map<string, Map<string, M[]>>();
  for (const m of markets) {
    const r = regionOf(m.st); if (!by.has(r)) by.set(r, new Map());
    const s = by.get(r)!; s.set(m.st, [...(s.get(m.st) ?? []), m]);
  }
  return [...REGION_ORDER, "Other"].filter((r) => by.has(r)).map((region) => ({
    region,
    states: [...by.get(region)!.entries()].sort((a, b) => (STATE_NAMES[a[0]] ?? a[0]).localeCompare(STATE_NAMES[b[0]] ?? b[0]))
      .map(([st, ms]) => ({ st, name: STATE_NAMES[st] ?? st, markets: ms.sort((a, b) => a.name.localeCompare(b.name)) })),
  }));
}
