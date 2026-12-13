// Central human-label map and formatting helpers. Everything shown to a user that comes from a status, a field key or a
// pipeline code passes through here. Pure functions only: shared by the build-time data step, the server and the client.

export type Sev = "hot" | "strong" | "med" | "tag";
export const SEV_ORDER: Record<Sev, number> = { hot: 0, strong: 1, med: 2, tag: 3 };
/** Score-band color ramp for score pins and badges. The top tier is the app's existing "hot" severity (a hot lead),
 *  shown in the bright green; every other deal is colored by its score: under 40 stone, 40-59 dusty blue-gray, 60-69 ochre,
 *  70-79 amber, 80 and up (scores are clamped at 100 for the bands; raw scores can exceed it) brick. */
export type ScoreBand = "b0" | "b1" | "b2" | "b3" | "b4" | "top";
export function scoreBand(score: number, sev: string): ScoreBand {
  if (sev === "hot") return "top";
  const s = Math.min(100, Math.max(0, Number(score) || 0));
  return s < 40 ? "b0" : s < 60 ? "b1" : s < 70 ? "b2" : s < 80 ? "b3" : "b4";
}
export const BAND_PIN: Record<ScoreBand, string> = {
  b0: "bg-band-0 text-band-ink", b1: "bg-band-1 text-band-ink", b2: "bg-band-2 text-band-ink",
  b3: "bg-band-3 text-band-ink", b4: "bg-band-4 text-band-ink", top: "bg-hot-tag-bg text-hot-tag",
};

export const SEV_WORD: Record<Sev, string> = { hot: "Hot", strong: "Strong", med: "Medium", tag: "Tag only" };

const LABELS: Record<string, string> = {
  not_run: "Not checked yet", ok: "", stale: "", missing: "", failed: "", partial: "", unavailable: "",
  tag_only: "", optional: "", research_only: "", unverified: "Not verified", failed_sources: "", stale_reason: "",
};
const EMPTY = new Set(["", "undefined", "null", "none", "nan", "n/a", "na"]);

/** Plain words for any key or status value. Internal statuses are hidden (""); unknown snake_case becomes "Sentence case". */
export function human(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "";
  const s = String(v).trim();
  if (EMPTY.has(s.toLowerCase())) return "";
  if (Object.prototype.hasOwnProperty.call(LABELS, s)) return LABELS[s];
  if (/^[A-Za-z0-9]+(_[A-Za-z0-9]+)+$/.test(s)) { const t = s.replace(/_+/g, " ").toLowerCase(); return t[0].toUpperCase() + t.slice(1); }
  if (s === s.toUpperCase() && /[A-Z]{3}/.test(s) && !/\d{3}/.test(s)) return s.toLowerCase().replace(/(^|[\s\-/(])([a-z])/g, (_, a, b) => a + b.toUpperCase());
  return s;
}

/** Text that must never reach a user: raw snake_case keys, JS empties, pipeline status words. */
export const RAW_TOKEN = /\b[a-z]+_[a-z_]+\b|\bundefined\b|\bnull\b|\bNaN\b|\bstale_reason\b|\bfailed_sources\b/;

const KEEP_WHOLE = /unconfirmed possible estate|letter/i;
/** Short chip text from a pipeline "why" label: drops the parenthetical source note, keeps the meaning. */
export function shortLabel(w: string): string {
  const s = human(w);
  if (!s) return "";
  const t = KEEP_WHOLE.test(s) ? s : s.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : "";
}

const WEAK = ["absentee", "out of state", "investor owned"];
export function sevOf(label: string, weight?: unknown, tagOnly?: unknown): Sev {
  if (WEAK.includes(label) || tagOnly) return "tag";
  if (typeof weight === "number") return weight >= 40 ? "hot" : weight >= 30 ? "strong" : weight >= 15 ? "med" : "tag";
  return /sheriff|bank|condemned|land tax|trustee|tax sale|pre-foreclosure|foreclos/i.test(label) ? "hot"
    : /tax|vacant|secure|fire/i.test(label) ? "strong"
    : /citation|violation|code|abatement|complaint|permit|structural|evict|lien/i.test(label) ? "med" : "tag";
}

export function money(n: unknown): string {
  const x = Number(n);
  return Number.isFinite(x) && x > 0 ? "$" + Math.round(x).toLocaleString("en-US") : "";
}
export function compactMoney(n: unknown): string {
  const x = Number(n);
  if (!Number.isFinite(x) || x <= 0) return "";
  return x >= 1e6 ? "$" + (x / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : x >= 1e3 ? "$" + Math.round(x / 1e3) + "K" : "$" + Math.round(x);
}
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Jul 29, 2024" from ISO strings, epoch ms or a bare year. "" for anything unparseable. */
export function dateText(v: unknown): string {
  if (v == null || v === "" || v === 0) return "";
  if (typeof v === "number" && v > 1e11) v = new Date(v).toISOString();
  const s = String(v).trim();
  if (/^\d{4}$/.test(s)) return s;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${MONTHS[+m[2] - 1] ?? ""} ${+m[3]}, ${m[1]}`.trim();
  const u = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (u) return `${MONTHS[+u[1] - 1] ?? ""} ${+u[2]}, ${u[3]}`;
  return "";
}
export function ago(iso: string | null | undefined, now = Date.now()): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return "";
  const m = Math.max(0, Math.round((now - t) / 60000));
  return m < 2 ? "just now" : m < 60 ? `${m} min ago` : m < 48 * 60 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
}
export const num = (n: unknown) => (Number.isFinite(Number(n)) ? Number(n).toLocaleString("en-US") : "");

// Signal record fields worth showing, in display order, with their human names. Anything not listed is not shown.
const MONEY_F: [string, string][] = [["owed", "Owed"], ["amount", "Amount owed"], ["min_bid", "Minimum bid"], ["lien", "Lien"], ["due", "Due"], ["judgment", "Judgment"], ["interest", "Interest"], ["price", "Sale price"], ["yearly_tax", "Yearly tax"]];
const DATE_F: [string, string][] = [["opened", "Opened"], ["date", "Date"], ["filed", "Filed"], ["since", "Since"], ["deed_date", "Deed date"], ["sale_date", "Sale date"], ["noticed", "Noticed"], ["inspected", "Inspected"], ["mailed", "Notice mailed"], ["comply_by", "Comply by"], ["status_date", "Status date"], ["closed", "Closed"]];
const TEXT_F: [string, string][] = [["status", "Status"], ["kind", "Type"], ["case_type", "Type"], ["type", "Type"], ["case", "Case"], ["tax_year", "Tax year"], ["years", "Years behind"], ["lender", "Lender"], ["agency", "Agency"], ["plaintiff", "Plaintiff"], ["tier", "Tier"], ["occupancy", "Occupancy"], ["reason", "Reason"], ["condition", "Condition"]];
const NOTE_F = ["desc", "note", "what", "violation", "action"];

export type Fact = [string, string];
export function signalFacts(e: Record<string, unknown>): { facts: Fact[]; note: string } {
  const facts: Fact[] = [];
  for (const [k, name] of MONEY_F) { const v = money(e[k]); if (v) facts.push([name, v]); }
  for (const [k, name] of DATE_F) { const v = dateText(e[k]); if (v) { facts.push([name, v]); break; } }
  const seen = new Set<string>();
  for (const [k, name] of TEXT_F) {
    if (seen.has(name)) continue;
    const v = human(e[k]);
    if (v && v.length <= 60) { facts.push([name, v]); seen.add(name); }
  }
  let note = "";
  for (const k of NOTE_F) { const v = human(e[k]); if (v && v.length > 2) { note = v.length > 280 ? v.slice(0, 277).trimEnd() + "…" : v; break; } }
  if (typeof e.value === "string" && !note) { const v = human(e.value); if (v && !/^\d+$/.test(v)) note = v; }
  return { facts, note };
}

/** Parse the market's lookup snippet ('AIN {tag}: <a href="...">LA County Assessor</a> · ...') into safe links. */
export function lookupLinks(html: string | undefined, tag: string, addr: string): { label: string; href: string }[] {
  if (!html) return [];
  const out: { label: string; href: string }[] = [];
  const re = /<a\s[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const href = m[1].replace(/\{tag\}/g, encodeURIComponent(tag)).replace(/\{addr\}/g, encodeURIComponent(addr)).replace(/&amp;/g, "&");
    if (/^https?:\/\//.test(href)) out.push({ label: m[2].replace(/\{tag\}/g, tag).trim(), href });
  }
  return out;
}

/** URL-safe lead id from a parcel tag ("110.68-4-1./1102" -> "110-68-4-1-1102"). */
export const slugTag = (t: string) => String(t).trim().replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "lead";
