import type { Metadata } from "next";
import { LeadCard } from "@/components/ui.tsx";
import { getMarkets, getRows } from "@/lib/data.ts";

export const metadata: Metadata = { title: "Top deals" };

export default function Deals() {
  const markets = getMarkets().filter((m) => m.listed > 0);
  const rows = markets.flatMap((m) => getRows(m.key).slice(0, 3).map((r) => ({ r, m }))).sort((a, b) => b.r.s - a.r.s).slice(0, 60);
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Top deals</h1>
      <p className="mt-1 text-muted">The three best-scored deals in every market, highest first. Open a market for its full list.</p>
      <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{rows.map(({ r, m }) => <LeadCard key={m.key + r.id} row={r} market={m.key} marketName={`${m.name}, ${m.st}`} />)}</div>
    </div>
  );
}
