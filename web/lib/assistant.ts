// Assistant core (browser only, no model). parseQuery() turns plain words into a FilterSpec by simple keywords; deals
// are always picked from our own data by applySpec(), so nothing is invented.
import type { Row } from "./types.ts";
import { ALIASES, norm } from "./markets.ts";

export type Severity = "hot" | "strong" | "med";
export type SortKey = "score" | "owed" | "value";
export type FilterSpec = { market?: string; signals?: string[]; severity?: Severity; sort?: SortKey; limit?: number; zip?: string; minScore?: number; minOwed?: number; maxValue?: number };
export type MarketRef = { key: string; name: string; st: string };

const SEVS: Severity[] = ["hot", "strong", "med"], SORTS: SortKey[] = ["score", "owed", "value"];
const posNum = (v: unknown) => (typeof v === "number" || typeof v === "string") && Number(v) > 0 ? Number(v) : undefined;

/** Keep only fields we understand, with values we can apply. Unknown markets are dropped. */
export function sanitizeSpec(raw: unknown, markets: MarketRef[]): FilterSpec {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>, out: FilterSpec = {};
  const mk = typeof r.market === "string" ? r.market.trim().toLowerCase() : "";
  const hit = markets.find((m) => m.key === mk) ?? markets.find((m) => mk && (m.name.toLowerCase() === mk || `${m.name}, ${m.st}`.toLowerCase() === mk));
  if (hit) out.market = hit.key;
  if (Array.isArray(r.signals)) { const s = r.signals.filter((x): x is string => typeof x === "string" && x.trim().length > 1).map((x) => x.trim().toLowerCase()).slice(0, 4); if (s.length) out.signals = s; }
  if (SEVS.includes(r.severity as Severity)) out.severity = r.severity as Severity;
  if (SORTS.includes(r.sort as SortKey)) out.sort = r.sort as SortKey;
  const lim = posNum(r.limit); if (lim) out.limit = Math.min(100, Math.round(lim));
  if (typeof r.zip === "string" && /^\d{5}$/.test(r.zip.trim())) out.zip = r.zip.trim();
  const ms = posNum(r.minScore); if (ms) out.minScore = Math.round(ms);
  const mo = posNum(r.minOwed); if (mo) out.minOwed = Math.round(mo);
  const mv = posNum(r.maxValue); if (mv) out.maxValue = Math.round(mv);
  return out;
}

const money = (n: number) => "$" + n.toLocaleString("en-US");
const SORT_WORD: Record<SortKey, string> = { score: "Best score first", owed: "Most owed first", value: "Highest value first" };
const SEV_WORD: Record<Severity, string> = { hot: "Hot only", strong: "Strong or hotter", med: "Medium or hotter" };
export type ChipKey = Exclude<keyof FilterSpec, "signals"> | `signal:${number}`;
/** One removable chip per filter, in plain words. */
export function chipsFor(spec: FilterSpec, markets: MarketRef[]): { key: ChipKey; label: string }[] {
  const out: { key: ChipKey; label: string }[] = [];
  const m = markets.find((x) => x.key === spec.market);
  if (m) out.push({ key: "market", label: `${m.name}, ${m.st}` });
  spec.signals?.forEach((s, i) => out.push({ key: `signal:${i}`, label: s[0].toUpperCase() + s.slice(1) }));
  if (spec.severity) out.push({ key: "severity", label: SEV_WORD[spec.severity] });
  if (spec.zip) out.push({ key: "zip", label: `ZIP ${spec.zip}` });
  if (spec.minScore) out.push({ key: "minScore", label: `Score ${spec.minScore}+` });
  if (spec.minOwed) out.push({ key: "minOwed", label: `Owes ${money(spec.minOwed)}+` });
  if (spec.maxValue) out.push({ key: "maxValue", label: `Value under ${money(spec.maxValue)}` });
  if (spec.sort && spec.sort !== "score") out.push({ key: "sort", label: SORT_WORD[spec.sort] });
  if (spec.limit) out.push({ key: "limit", label: `Top ${spec.limit}` });
  return out;
}
export function removeChip(spec: FilterSpec, key: ChipKey): FilterSpec {
  const next = { ...spec };
  if (key.startsWith("signal:")) { const i = Number(key.slice(7)); next.signals = spec.signals?.filter((_, j) => j !== i); if (!next.signals?.length) delete next.signals; }
  else delete next[key as Exclude<ChipKey, `signal:${number}`>];
  return next;
}

const RANK: Record<string, number> = { hot: 0, strong: 1, med: 2, tag: 3 };
/** Filter and sort real rows. sigLabels are the market's filter labels (Row.f indexes into them). */
export function applySpec(rows: Row[], spec: FilterSpec, sigLabels: string[]): Row[] {
  const want = (spec.signals ?? []).map((s) => s.toLowerCase());
  const sigIdx = want.map((w) => sigLabels.map((l, i) => (l.toLowerCase().includes(w) || w.includes(l.toLowerCase()) ? i : -1)).filter((i) => i >= 0));
  const out = rows.filter((r) => {
    if (spec.severity && RANK[r.sev] > RANK[spec.severity]) return false;
    if (spec.zip && r.z !== spec.zip) return false;
    if (spec.minScore && r.s < spec.minScore) return false;
    if (spec.minOwed && r.w < spec.minOwed) return false;
    if (spec.maxValue && (!r.v || r.v > spec.maxValue)) return false;
    return want.every((w, k) => sigIdx[k].some((i) => r.f.includes(i)) || r.c.some(([t]) => t.toLowerCase().includes(w)));
  });
  const by = spec.sort ?? "score";
  out.sort((a, b) => (by === "owed" ? b.w - a.w : by === "value" ? b.v - a.v : 0) || b.s - a.s);
  return out.slice(0, spec.limit ?? 25);
}

/** Buyer-list questions: "buyers in Houston", "cash buyers Houston", "who buys houses in Houston?", "who's buying in Houston",
 *  "who buys here". Deal searches such as "houses in Houston" or "deals in Houston under 200k" do not match. */
export function isBuyerQuestion(text: string): boolean {
  const t = text.toLowerCase().replace(/[\u2019\u02bc`]/g, "'");
  return /\bbuyers?\b/.test(t) || /\bwho(?:'s| is| are)?\s+(?:buys|buying|bought)\b/.test(t) || /\bwho\s+bought\b/.test(t);
}

export const SIGNAL_WORDS = ["vacant", "tax sale", "tax defaulted", "foreclosure", "code", "estate", "absentee", "out of state", "condemned", "lien"];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** The market a sentence names, by its display name or by one of the aliases in markets.ts ("san francisco", "new york ny",
 *  "sf", "st louis"). Same normalization as the header search (periods dropped, so "St." = "st"). A name or alias only
 *  counts as whole words, so "sf" never matches inside "transfer" and "la" never inside "dallas". The longest match wins. */
export function findMarket<M extends MarketRef>(text: string, markets: M[]): M | undefined {
  const t = ` ${norm(text)} `;
  const phrases: [string, string][] = [
    ...markets.map((m) => [norm(m.name), m.key] as [string, string]),
    ...Object.entries(ALIASES).map(([a, key]) => [norm(a), key] as [string, string]),
  ].filter(([p, key]) => p && markets.some((m) => m.key === key)).sort((a, b) => b[0].length - a[0].length);
  for (const [p, key] of phrases) if (new RegExp(`(^| )${esc(p)}( |$)`).test(t)) return markets.find((m) => m.key === key);
  return undefined;
}

/** Keyword parser: market name, a number (how many), "hot/hottest", a ZIP and common signal words. With no market named,
 *  `here` (the market on screen) is used, but only when the words clearly ask for deals or a filter. */
export function parseQuery(text: string, markets: MarketRef[], here?: string): FilterSpec | null {
  const t = text.toLowerCase();
  const named = findMarket(text, markets);
  const dealWords = /\b(deals?|leads?|hot(test)?|propert(y|ies)|houses?|homes?|owe[sd]?|owing|top|best|show|find|value|\d{5})\b/.test(t) || SIGNAL_WORDS.some((s) => t.includes(s));
  const m = named ?? (here && dealWords ? markets.find((x) => x.key === here) : undefined);
  if (!m) return null;
  const spec: FilterSpec = { market: m.key, sort: /owe|owed|debt|tax bill/.test(t) ? "owed" : /value|expensive/.test(t) ? "value" : "score" };
  const n = t.replace(/\b\d{5}\b/g, "").match(/\b(\d{1,3})\b/); if (n) spec.limit = Math.min(100, Number(n[1]));
  if (/\bhot(test)?\b/.test(t)) spec.severity = "hot";
  const zip = t.match(/\b(\d{5})\b/); if (zip) spec.zip = zip[1];
  const sigs = SIGNAL_WORDS.filter((s) => t.includes(s));
  if (sigs.length) spec.signals = sigs;
  return spec;
}

/** A follow-up like "hot only", "top 10" or "just vacant" narrows the previous search instead of starting over.
 *  Only fields the new words mention change; everything else carries over. */
export function refineSpec(prev: FilterSpec, next: FilterSpec, text: string): FilterSpec {
  const t = text.toLowerCase(), out: FilterSpec = { ...prev };
  if (next.limit) out.limit = next.limit;
  if (next.severity) out.severity = next.severity;
  if (next.zip) out.zip = next.zip;
  if (next.signals) out.signals = [...new Set([...(prev.signals ?? []), ...next.signals])];
  if (/owe|owed|debt|tax bill|value|expensive/.test(t)) out.sort = next.sort;
  return out;
}
