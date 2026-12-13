import type { Metadata } from "next";
import { MarketGrid } from "@/components/ui.tsx";
import { getMarkets } from "@/lib/data.ts";
import { allMarketsText } from "@/lib/seo.ts";
import { pageMeta } from "@/lib/site.ts";

export function generateMetadata(): Metadata {
  const description = allMarketsText(getMarkets().length);
  return { title: "All markets", description, ...pageMeta({ title: "All markets · SF Deals", description, path: "/m" }) };
}

export default function Markets() {
  const markets = getMarkets();
  const states = [...new Set(markets.map((m) => m.st))].sort();
  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight">All markets</h1>
      <p className="mt-1 text-muted">{allMarketsText(markets.length)}</p>
      <div className="mt-8 space-y-8">
        {states.map((st) => (
          <section key={st} aria-label={st}>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-faint">{st}</h2>
            <MarketGrid markets={markets.filter((m) => m.st === st)} />
          </section>
        ))}
      </div>
    </div>
  );
}
