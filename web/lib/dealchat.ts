// Deal-scoped chat (pure, testable). Every answer comes from the lead's own public-record data. No model calls.
import type { Sev } from "./labels.ts";

export type DealSignal = { label: string; sev: Sev; facts: [string, string][] };
export type Dossier = {
  mk: string; id: string; addr: string; place: string; zip: string; owner: string; mail: string; absentee: string;
  value: number; owed: number; score: number; sev: Sev; signals: DealSignal[]; landuse: string; year: number; sqft: number; sale: string;
};
export type DealIntent = "offer" | "buyers" | "situation" | "dossier" | "help";

/** Keyword routing, like the homepage assistant. */
export function routeDeal(text: string): DealIntent {
  const t = text.toLowerCase();
  if (/\b(offer|price|pay|worth|arv|mao|fair|calculat|how much)\b/.test(t)) return "offer";
  if (/\b(buyers?|bought|investors?|nearby|cash)\b/.test(t)) return "buyers";
  if (/\b(owner|situation|story|why|distress|signals?|happening|going on|records?)\b/.test(t)) return "situation";
  if (/\b(dossier|summary|details?|facts?|overview|info)\b/.test(t)) return "dossier";
  return "help";
}

const DATE_KEY = /date|filed|opened|recorded|issued|sale|due|since|year|as of/i;
const ESTATE = /obit|deceas|death|estate|probate|heir/i;
/** Signal dates we actually have (facts whose key looks like a date). */
export const signalDate = (s: DealSignal) => s.facts.find(([k]) => DATE_KEY.test(k))?.[1] ?? "";
/** Plain words for a signal label; anything estate- or obituary-derived is only ever a "possible estate". */
export const signalWord = (label: string) => (ESTATE.test(label) ? "Possible estate (from public records)" : label[0].toUpperCase() + label.slice(1));

const money = (n: number) => "$" + Math.round(n).toLocaleString("en-US");

/** Dossier rows: only fields that exist in the data. */
export function dossierRows(d: Dossier): [string, string][] {
  return ([
    ["Owner", d.owner], ["Address", [d.addr, d.place, d.zip].filter(Boolean).join(", ")], ["Seller score", String(d.score)],
    ["County value estimate", d.value > 0 ? money(d.value) : ""], ["Owed on record", d.owed > 0 ? money(d.owed) : ""],
    ["Occupancy", d.absentee], ["Property type", d.landuse], ["Year built", d.year ? String(d.year) : ""],
    ["Living area", d.sqft ? `${d.sqft.toLocaleString("en-US")} sq ft` : ""], ["Last sale", d.sale],
  ] as [string, string][]).filter(([, v]) => v);
}

/** "What's the owner's situation?": public-record facts only, hedged. Never guesses about health, death, divorce or
 *  money beyond what the records say. */
export function situation(d: Dossier): string[] {
  const out: string[] = [];
  const sigs = d.signals.filter((s) => s.sev !== "tag");
  if (!sigs.length && !d.absentee && !d.owed) return ["The public records we have show no distress signals for this property. It's listed because of its ownership pattern only."];
  out.push(`Here is what public records show. They describe the property, not the person, and may already be resolved.`);
  if (d.absentee) out.push(`Occupancy: ${d.absentee}${/absentee|out of state|mail/i.test(d.absentee) ? ", based on the owner's mailing address being different from the property" : ""}.`);
  for (const s of sigs.slice(0, 6)) {
    const when = signalDate(s);
    if (ESTATE.test(s.label)) out.push(`A record suggests a possible estate${when ? ` (${when})` : ""}. That is not confirmation of anything about the owner; verify with the county before reaching out.`);
    else out.push(`${signalWord(s.label)}${when ? ` (${when})` : ""}: on public record.`);
  }
  if (d.owed > 0) out.push(`Records show about ${money(d.owed)} owed on the property (for example taxes or liens). It may have been paid since.`);
  out.push("Check the current status of each record before you contact the owner.");
  return out;
}

export const DEAL_PROMPTS: [string, string][] = [
  ["What's a fair offer here?", "What's a fair offer here?"],
  ["Who else bought nearby?", "Who else bought nearby?"],
  ["What's the owner's situation?", "What's the owner's situation?"],
];
