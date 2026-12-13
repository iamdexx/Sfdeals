// Page copy built only from fields the pipeline already publishes (pure, no React, so tests can run it).

export type SeoMarket = { name: string; st: string; listed: number; sigs: { label: string; n?: number }[] };

/** 2,500 is the pipeline's listing cap, not a real total, so the cap prints as "2,500+". */
export const LISTED_CAP = 2500;
export const listedText = (n: number) => (n >= LISTED_CAP ? "2,500+" : n.toLocaleString("en-US"));

/** Signal labels for copy: lowercased, no "all", no Absentee / Out of state (those are ownership flags, not distress), no
 *  labels with a digit (year-range buckets), and only labels that match at least one listed lead. */
export function signalLabels(sigs: SeoMarket["sigs"]): string[] {
  return sigs.filter((s) => (s.n ?? 1) > 0).map((s) => s.label.trim().toLowerCase())
    .filter((l) => l && l !== "all" && l !== "absentee" && l !== "out of state" && !/\d/.test(l));
}

/** Meta description for a market with listed leads: 126-155 characters for the real markets, hard-clamped at 160. */
export function marketDescription(m: SeoMarket): string {
  const labels = signalLabels(m.sigs);
  const build = (ls: string[]) => `Browse ${listedText(m.listed)} ranked distressed-property leads in ${m.name}, ${m.st}: ${ls.length ? ls.join(", ") : "absentee owners"}. Scored on distress signals from county public records.`;
  let d = build(labels.slice(0, 2));
  if (d.length > 155) d = build(labels.slice(0, 1));
  return d.length > 160 ? d.slice(0, 157).trimEnd() + "..." : d;
}

export const allMarketsText = (count: number) => `Browse distressed-property leads across ${count} U.S. markets, grouped by state. Every market is built from county public records.`;
