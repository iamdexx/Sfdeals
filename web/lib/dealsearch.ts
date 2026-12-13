// Search inside one market's deal list (the Deals tab). Pure, so tests can run it.
import type { Row } from "./types.ts";

/** Everyday words people type, mapped to words that appear in the signal labels of the records. */
const SYNONYMS: Record<string, string[]> = {
  probate: ["estate", "probate", "heir", "deceased", "died", "executor", "conservator"],
  estate: ["estate", "probate", "heir", "deceased", "died", "executor"],
  inherited: ["estate", "heir", "deceased"],
  deceased: ["deceased", "died", "estate", "heir"],
  violation: ["violation", "code", "complaint", "case"],
  violations: ["violation", "code", "complaint", "case"],
  taxes: ["tax"],
  delinquent: ["delinquent", "unpaid", "past due", "behind", "arrears", "back taxes", "owed"],
  blight: ["blight", "nuisance", "junk", "weeds", "trash", "overgrown"],
  abandoned: ["abandoned", "vacant"],
  boarded: ["boarded", "board up"],
  demolition: ["demolition", "demolish"],
  foreclosure: ["foreclosure", "foreclosing", "sheriff", "trustee"],
};
const STOP = new Set(["a", "an", "the", "in", "on", "of", "with", "and", "for", "to", "deals", "deal", "properties", "property", "houses", "house", "homes", "home", "show", "find", "me"]);

const flat = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** Text a row can be found by: address, owner, ZIP, its signal labels, and the market's name (the city). */
export function rowText(r: Row, market: { name: string; st: string; sigs: { label: string }[] }): string {
  return flat([r.a, r.o, r.z, ...r.c.map(([t]) => t), ...r.f.map((i) => market.sigs[i]?.label ?? ""), market.name, market.st].join(" "));
}

/** Every word of the query must match (synonyms count). An empty query matches everything. */
export function matchesQuery(text: string, q: string): boolean {
  const words = flat(q).split(" ").filter((w) => w && !STOP.has(w));
  if (!words.length) return true;
  return words.every((w) => (SYNONYMS[w] ?? [w]).some((alt) => text.includes(alt)) || (/^\d+$/.test(w) && text.includes(w)));
}
