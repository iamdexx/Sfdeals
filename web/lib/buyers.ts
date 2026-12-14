"use client";
import { useEffect, useState } from "react";

/** Which buyer list a market shows: "cash" (buyers.json, sale prices published), "recent" (recent_buyers.json, S2a:
 *  owner changes with no public price) or "none". Same order as the buyer lists: buyers.json first, recent only when it is empty. */
export type BuyerSource = "cash" | "recent" | "none";
const cache = new Map<string, Promise<BuyerSource>>();

export function buyerSource(mk: string): Promise<BuyerSource> {
  let p = cache.get(mk);
  if (!p) {
    p = fetch("/data/" + mk + "/buyers.json").then((r) => (r.ok ? r.json() : [])).catch(() => [])
      .then(async (j) => {
        if (Array.isArray(j) && j.length) return "cash" as const;
        const rec = await fetch("/data/" + mk + "/recent_buyers.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
        return rec && Array.isArray(rec.buyers) && rec.buyers.length ? "recent" as const : "none" as const;
      });
    cache.set(mk, p);
  }
  return p;
}

/** undefined while loading, or when there is no market. */
export function useBuyerSource(mk?: string): BuyerSource | undefined {
  const [s, setS] = useState<{ mk: string; src: BuyerSource } | null>(null);
  useEffect(() => {
    if (!mk) return;
    let live = true;
    buyerSource(mk).then((src) => { if (live) setS({ mk, src }); });
    return () => { live = false; };
  }, [mk]);
  return mk && s?.mk === mk ? s.src : undefined;
}

/** Text of a buyer reply. Markets whose list comes from recent_buyers.json get wording that claims neither cash nor
 *  purchases; every other market keeps the cash-buyer wording it was written with. */
export function buyerReplyText(text: string, src: BuyerSource | undefined, mk: string | undefined, markets: { key: string; name: string }[]): string {
  if (src !== "recent" || !mk) return text;
  const name = markets.find((m) => m.key === mk)?.name ?? "this market";
  if (text.startsWith("These companies bought the most property for cash")) return "These entities had the most recent owner changes in " + name + " (county records, price not public, market-wide; we can't narrow to this ZIP yet).";
  if (text.startsWith("Here are the most active cash buyers")) return "Here are the entities with the most recent owner changes in " + name + ", from county records. No sale price is published for this market" + (text.includes("Switch markets") ? ". Switch markets and this list follows." : ".");
  return text;
}
