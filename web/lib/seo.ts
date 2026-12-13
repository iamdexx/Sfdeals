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

export type IntroMarket = SeoMarket & { count: number; hot: number; updated: string; fresh: boolean; sources?: string };

/** The records line, cut at 160 characters on a word boundary. */
export function clipSources(s: string, max = 160): string {
  const t = s.replace(/\s+/g, " ").trim().replace(/[.;]+$/, "");
  if (t.length <= max) return t;
  const cut = t.slice(0, max), at = Math.max(cut.lastIndexOf(","), cut.lastIndexOf(" "));
  return cut.slice(0, at > 40 ? at : max).replace(/[,;(\s]+$/, "") + "...";
}

/** Plain sentences for the server-rendered market intro. Only counts and labels the pipeline publishes: no deal data, no
 *  legal text, no advice. */
export function marketIntro(m: IntroMarket): string[] {
  const num = (n: number) => n.toLocaleString("en-US");
  const sigs = m.sigs.filter((s) => s.label.trim().toLowerCase() !== "all" && (s.n ?? 0) > 0).map((s) => `${s.label.trim().toLowerCase()} (${num(s.n ?? 0)})`);
  const when = m.updated && Number.isFinite(Date.parse(m.updated)) ? new Date(m.updated).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : "";
  const out = [`${m.name}, ${m.st} has ${listedText(m.listed)} ranked leads from ${num(m.count)} properties checked, and ${num(m.hot)} of those properties carry a strong signal.`];
  if (sigs.length) out.push(`The signals matched here, with the number of listed leads each one appears on: ${sigs.join(", ")}.`);
  if (m.sources) out.push(`Records come from: ${clipSources(m.sources)}.`);
  out.push("Leads are ranked by a distress score: the more signs of distress on public record, the higher a property ranks. Each deal page lists the public records behind its score. Public records can be paid or closed after they are published.");
  if (when) out.push(`Data last updated ${when}.${m.fresh ? "" : " Some county records may be a few days old."}`);
  return out;
}

/** Structured data for a market page: breadcrumb and collection page only. No deals, addresses, owners, offers or listings. */
export function marketJsonLd(m: SeoMarket & { key: string; updated: string }, site: string, description: string) {
  const label = `${m.name}, ${m.st}`, url = `${site}/m/${m.key}`, ok = !!m.updated && Number.isFinite(Date.parse(m.updated));
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${site}/` },
        { "@type": "ListItem", position: 2, name: "All markets", item: `${site}/m` },
        { "@type": "ListItem", position: 3, name: label, item: url }] },
      { "@type": "CollectionPage", name: `${label} distressed property leads`, url, description,
        isPartOf: { "@type": "WebSite", name: "SF Deals", url: `${site}/` }, ...(ok ? { dateModified: new Date(m.updated).toISOString() } : {}) },
    ],
  };
}

/** Home: the site and the organization. No logo, sameAs, contact fields or SearchAction until those really exist. */
export function homeJsonLd(site: string) {
  return { "@context": "https://schema.org", "@graph": [{ "@type": "WebSite", name: "SF Deals", url: `${site}/` }, { "@type": "Organization", name: "SF Deals", url: `${site}/` }] };
}

export const allMarketsText = (count: number) => `Browse distressed-property leads across ${count} U.S. markets, grouped by state. Every market is built from county public records.`;
