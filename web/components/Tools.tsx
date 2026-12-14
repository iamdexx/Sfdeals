"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ButtonLink, Card, EmptyState, Skeleton } from "@/components/ui.tsx";
import { STAGES, pipeline, type Stage } from "@/lib/local.ts";
import { activeMarket, selectMarket } from "@/lib/assist.ts";

const CASH_SUB = "Investors who bought the most houses in a city, from public deed records. If you wholesale, these are the people to sell your contracts to.";
const RECENT_SUB = "Entities with the most recent owner changes, from county records. No sale price is published for this market, and a change can be a transfer rather than a purchase. If you wholesale, these are the people to sell your contracts to.";

type Buyer = { name?: string; buys?: number; typical?: number; last?: string; mail?: string };
type Recent = { label?: string; note?: string; buyers: Buyer[] };
const usd = (x?: number) => (x && x > 0 ? "$" + Math.round(x).toLocaleString("en-US") : "");

/** Active cash buyers per market, from data/<market>/buyers.json (deed records). */
export function BuyersList({ markets }: { markets: { key: string; name: string; st: string }[] }) {
  // Follows the shared active market, which is chosen in the Deals tab (or the header switcher); ?m= wins on first load.
  const act = activeMarket.use();
  useEffect(() => { const q = new URLSearchParams(location.search).get("m"); if (q && markets.some((x) => x.key === q)) setTimeout(() => selectMarket(q), 0); }, [markets]);
  const mk = markets.some((x) => x.key === act) ? act : "";
  const [data, setData] = useState<{ mk: string; list: Buyer[]; recent: Recent | null } | null>(null);
  useEffect(() => {
    if (!mk) return;
    let live = true;
    // buyers.json first; only when it is empty, look for data/<m>/recent_buyers.json (S2a: a date but no public price).
    fetch(`/data/${mk}/buyers.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []).then(async (j) => {
      const list: Buyer[] = Array.isArray(j) ? j : [];
      let recent: Recent | null = null;
      if (!list.length) {
        recent = await fetch(`/data/${mk}/recent_buyers.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (!recent || !Array.isArray(recent.buyers) || !recent.buyers.length) recent = null;
      }
      if (live) setData({ mk, list, recent });
    });
    return () => { live = false; };
  }, [mk]);
  const m = markets.find((x) => x.key === mk), list = data?.mk === mk ? data.list : null, recent = data?.mk === mk ? data.recent : null;
  return (
    <div className="mx-auto max-w-3xl pb-20 md:pb-0">
      <h1 className="text-2xl font-bold tracking-tight">{recent?.label || "Cash buyers"}</h1>
      <p className="mt-1 text-muted">{recent ? RECENT_SUB : CASH_SUB}</p>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
        <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-faint">Market</p><p className="truncate font-semibold">{m ? `${m.name}, ${m.st}` : "No market chosen yet"}</p></div>
        <ButtonLink href="/deals?pick=1" variant="secondary">{m ? "Change market" : "Choose a market"}</ButtonLink>
      </div>
      <div className="mt-6">
        {!mk ? <EmptyState title="Choose a market first" action={<ButtonLink href="/deals?pick=1">Choose a market</ButtonLink>}>Pick a city in the Deals tab and its cash buyers show up here.</EmptyState> : !list ? <Skeleton className="h-40" /> : !list.length && recent ? (
          <div>
            {recent.note && <p className="mb-3 text-sm text-muted">{recent.note}</p>}
            <Card className="divide-y divide-line">
              {recent.buyers.slice(0, 50).map((b, i) => (
                <div key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 max-md:pr-32">
                  <div className="min-w-0"><div className="font-semibold">{b.name}</div>{b.mail && <div className="text-sm text-muted">{b.mail}</div>}</div>
                  <div className="text-right text-sm num"><b>{b.buys} buys</b>{b.last && <div className="text-xs text-muted">last {b.last}</div>}</div>
                </div>
              ))}
            </Card>
          </div>
        ) : !list.length ? (
          <EmptyState title={`No buyer list for ${m?.name} yet`}>We list buyers where the county publishes sale records we can read. Try another market.</EmptyState>
        ) : (
          <Card className="divide-y divide-line">
            {list.slice(0, 50).map((b, i) => (
              <div key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3 max-md:pr-32">
                <div className="min-w-0"><div className="font-semibold">{b.name}</div>{b.mail && <div className="text-sm text-muted">{b.mail}</div>}</div>
                <div className="text-right text-sm num"><b>{b.buys} buys</b>{usd(b.typical) && <span className="text-muted"> · typical {usd(b.typical)}</span>}{b.last && <div className="text-xs text-muted">last {b.last}</div>}</div>
              </div>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}

/** Saved deals by stage. Lives in this browser only. */
export function PipelineBoard() {
  const items = pipeline.use();
  const move = (mk: string, id: string, stage: Stage) => pipeline.set((l) => l.map((x) => (x.mk === mk && x.id === id ? { ...x, stage } : x)));
  const drop = (mk: string, id: string) => pipeline.set((l) => l.filter((x) => !(x.mk === mk && x.id === id)));
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Saved deals</h1>
      <p className="mt-1 text-muted">Properties you saved, sorted by where you are with each one. Kept in this browser.</p>
      {!items.length ? (
        <div className="mt-6"><EmptyState title="No saved deals yet" action={<ButtonLink href="/deals">Browse deals</ButtonLink>}>Tap “Save deal” on any property to keep it here.</EmptyState></div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {STAGES.map((st) => {
            const col = items.filter((x) => x.stage === st);
            return (
              <section key={st} aria-label={st} className="rounded-2xl border border-line bg-bg/40 p-3">
                <h2 className="mb-3 flex items-center justify-between px-1 text-sm font-semibold">{st}<span className="text-faint num">{col.length}</span></h2>
                <ul className="space-y-2">
                  {col.map((x) => (
                    <li key={x.mk + x.id}><Card className="p-3">
                      <Link href={`/m/${x.mk}/${x.id}`} className="flex min-h-11 items-center font-medium hover:text-accent"><span className="truncate">{x.addr}</span></Link>
                      <div className="text-xs text-muted">{x.place} · score {x.score}</div>
                      <div className="mt-2 flex items-center gap-2">
                        <label className="sr-only" htmlFor={`st-${x.mk}-${x.id}`}>Stage</label>
                        <select id={`st-${x.mk}-${x.id}`} value={x.stage} onChange={(e) => move(x.mk, x.id, e.target.value as Stage)} className="h-11 flex-1 rounded-lg border border-line-strong bg-surface px-2 text-sm">
                          {STAGES.map((s) => <option key={s}>{s}</option>)}
                        </select>
                        <button type="button" onClick={() => drop(x.mk, x.id)} className="h-11 rounded-lg px-3 text-sm text-muted hover:bg-hover hover:text-text">Remove</button>
                      </div>
                    </Card></li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
