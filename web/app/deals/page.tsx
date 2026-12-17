import { Suspense } from "react";
import type { Metadata } from "next";
import { DealsTab } from "@/components/DealsTab.tsx";
import { getMarkets } from "@/lib/data.ts";

export const metadata: Metadata = { title: "Deals", description: "Pick a market, then scroll its ranked distressed-property deals from public records." };

// Market first: the visitor picks a market (the app's one shared active market), then sees only that market's deals.
export default function Deals() {
  const markets = getMarkets().map((m) => ({ key: m.key, name: m.name, st: m.st, count: m.count, hot: m.hot, listed: m.listed, updated: m.updated, fresh: m.fresh, sigs: m.sigs, hasValue: m.hasValue, hasOwed: m.hasOwed })); // no top rows: keep the page payload small
  // Suspense: DealsTab reads ?pick=1 with useSearchParams.
  return <Suspense fallback={<div aria-busy="true" />}><DealsTab markets={markets} /></Suspense>;
}
