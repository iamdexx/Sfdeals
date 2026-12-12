// Assistant core shared by the server route and the browser. The model only turns a question into a FilterSpec (or a
// plain chat answer); deals are always picked from our own data by applySpec(), so the model can't invent a deal.
import type { Row } from "./types.ts";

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

/** Used only when the model is unreachable: understands "10 hottest deals in Orange County" style requests. */
export function localParse(text: string, markets: MarketRef[]): FilterSpec | null {
  const t = text.toLowerCase();
  const m = [...markets].sort((a, b) => b.name.length - a.name.length).find((x) => t.includes(x.name.toLowerCase()));
  if (!m) return null;
  const spec: FilterSpec = { market: m.key, sort: /owe|owed|debt|tax bill/.test(t) ? "owed" : /value|expensive/.test(t) ? "value" : "score" };
  const n = t.match(/\b(\d{1,3})\b/); if (n) spec.limit = Math.min(100, Number(n[1]));
  if (/\bhot(test)?\b/.test(t)) spec.severity = "hot";
  const zip = t.match(/\b(\d{5})\b/); if (zip) spec.zip = zip[1];
  const sigs = ["vacant", "tax sale", "tax defaulted", "foreclosure", "code", "estate", "absentee", "out of state", "condemned", "lien"].filter((s) => t.includes(s));
  if (sigs.length) spec.signals = sigs;
  return spec;
}

// List prices (USD per 1M tokens, International, short prompts). 1 credit = 1 US cent of list price.
export const MODELS: { id: string; inUsd: number; outUsd: number }[] = [
  { id: "qwen3.5-flash", inUsd: 0.1, outUsd: 0.4 },
  { id: "qwen3.8-flash", inUsd: 0.15, outUsd: 0.47 },
  { id: "qwen-flash", inUsd: 0.05, outUsd: 0.4 },
];
export function costUsd(model: string, promptTokens: number, completionTokens: number): number {
  const p = MODELS.find((m) => m.id === model) ?? MODELS[1];
  return (promptTokens * p.inUsd + completionTokens * p.outUsd) / 1e6;
}
export const creditsFor = (usd: number) => Math.max(0.0001, Math.round(usd * 100 * 10000) / 10000);

export function systemPrompt(markets: MarketRef[], signalWords: string[]): string {
  return [
    "You are the assistant inside SF Deals, a site that ranks distressed residential properties from public records.",
    "Reply with ONE JSON object and nothing else, in one of two shapes:",
    '1) {"kind":"filter","answer":"<one short sentence>","filter":{"market":"<market key>","signals":["<signal word>"],"severity":"hot|strong|med","sort":"score|owed|value","limit":<1-100>,"zip":"<5 digits>","minScore":<n>,"minOwed":<dollars>,"maxValue":<dollars>}}',
    "   Use it when the user wants to find, list or rank properties or deals. Omit filter fields the user did not ask for. 'hottest' or 'best' means sort score and severity hot. Never list addresses yourself; the app fills in real deals.",
    '2) {"kind":"chat","answer":"<helpful plain-English answer, under 120 words>"}',
    "   Use it for everything else (strategy, how-to, general questions). If you don't know live facts such as today's weather, say so briefly. Never invent specific properties, owners or numbers.",
    "Markets (key: name): " + markets.map((m) => `${m.key}: ${m.name} ${m.st}`).join("; "),
    "Signal words you may use: " + signalWords.join(", "),
  ].join("\n");
}
