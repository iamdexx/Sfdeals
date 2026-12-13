"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { MarketBrowser } from "@/components/MarketBrowser.tsx";
import { Button, Card, EmptyState, Input, Skeleton } from "@/components/ui.tsx";
import { activeMarket, favMarkets, recentMarkets, selectMarket } from "@/lib/assist.ts";
import { ago } from "@/lib/labels.ts";
import { groupMarkets, matchMarkets } from "@/lib/markets.ts";
import type { Market, Row } from "@/lib/types.ts";

const NONE: Row[] = []; // module-level so MarketBrowser's effect does not see a new array on every render
const nf = (n: number) => n.toLocaleString("en-US");

/** The Deals tab: market first. Pick a market, then scroll only that market's deals, best first.
 *  The market is the app's one shared active market, so the choice carries to Cash buyers, the assistant and the header. */
export function DealsTab({ markets }: { markets: Market[] }) {
  const act = activeMarket.use();
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false); // false on the server and first paint, so no flash of the wrong view
  const [changing, setChanging] = useState(() => typeof location !== "undefined" && new URLSearchParams(location.search).has("pick")); // /deals?pick=1 opens the chooser
  useEffect(() => {
    const q = new URLSearchParams(location.search).get("m"); // share links: /deals?m=dallas_tx
    if (q && markets.some((x) => x.key === q)) selectMarket(q);
  }, [markets]);
  const m = markets.find((x) => x.key === act);
  const pick = (key: string) => { selectMarket(key); setChanging(false); window.scrollTo(0, 0); };

  if (!ready) return <div aria-busy="true"><Skeleton className="h-24" /><Skeleton className="mt-4 h-40" /></div>;

  if (!m || changing) return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">{m ? "Change market" : "Pick a market"}</h1>
      <p className="mt-1 text-muted">{m ? `You're looking at ${m.name}, ${m.st}.` : "Choose a city and you'll see that market's deals, best first."}</p>
      <Chooser markets={markets} current={m?.key} onPick={pick} />
      {m && <div className="mt-6"><Button variant="ghost" onClick={() => setChanging(false)}>Back to {m.name} deals</Button></div>}
    </div>
  );

  return (
    <div>
      <Card className="flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-faint">Deals in</p>
          <h1 className="truncate text-2xl font-bold tracking-tight">{m.name}, {m.st}</h1>
          <p className="mt-0.5 text-sm text-muted num">{m.listed > 0
            ? `${nf(m.listed)} ranked deals · ${nf(m.hot)} strong signals${m.updated ? ` · updated ${ago(m.updated)}` : ""}`
            : "County records coming soon"}</p>
        </div>
        <Button variant="secondary" onClick={() => setChanging(true)}>Change market</Button>
      </Card>
      <div className="mt-4">
        {m.listed > 0 ? <MarketBrowser key={m.key} market={m} initial={NONE} /> : (
          <EmptyState icon="⌛" title={`County records for ${m.name} aren't available yet`} action={<Button variant="secondary" onClick={() => setChanging(true)}>Choose another market</Button>}>
            We&apos;re working on getting this county&apos;s public distress records. Deals will appear here as soon as they&apos;re in.
          </EmptyState>
        )}
      </div>
    </div>
  );
}

function Pill({ m, on, onPick }: { m: Market; on: boolean; onPick: (k: string) => void }) {
  return (
    <button type="button" onClick={() => onPick(m.key)} aria-current={on ? "true" : undefined}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition ${on ? "border-accent bg-accent-soft text-accent" : "border-line-strong bg-surface text-text hover:bg-hover"}`}>
      <span>{m.name}, {m.st}</span><span className="num text-xs text-faint">{m.listed ? nf(m.listed) : "soon"}</span>
    </button>
  );
}

/** One place to choose a market: type a city or state, or tap a recent, favorite or any market grouped by state. */
function Chooser({ markets, current, onPick }: { markets: Market[]; current?: string; onPick: (k: string) => void }) {
  const [q, setQ] = useState("");
  const recent = recentMarkets.use(), favs = favMarkets.use();
  const groups = groupMarkets(markets);
  const by = (k: string) => markets.find((x) => x.key === k);
  const quick = [...favs, ...recent.filter((k) => !favs.includes(k))].map(by).filter((x): x is Market => !!x);
  const hits = q.trim() ? matchMarkets(q, markets).slice(0, 12) : [];
  return (
    <div className="mt-5">
      <label className="block"><span className="sr-only">Search a city or state</span>
        <Input value={q} autoComplete="off" onChange={(e) => setQ(e.target.value)} placeholder="Search a city or state, e.g. Dallas, Texas, CA" aria-label="Search a city or state" />
      </label>
      {q.trim() ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {hits.length ? hits.map((x) => <Pill key={x.key} m={x} on={x.key === current} onPick={onPick} />) : <p className="text-sm text-muted">No market matches “{q}”. Try a state name or abbreviation.</p>}
        </div>
      ) : (<>
        {quick.length > 0 && <section aria-label="Recent and favorite markets" className="mt-5"><h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">Recent</h2><div className="flex flex-wrap gap-2">{quick.map((x) => <Pill key={x.key} m={x} on={x.key === current} onPick={onPick} />)}</div></section>}
        {groups.map((g) => (
          <section key={g.region} aria-label={g.region} className="mt-6">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-faint">{g.region}</h2>
            {g.states.map((s) => (
              <div key={s.st} className="mt-3"><h3 className="mb-1.5 text-sm font-semibold text-muted">{s.name}</h3>
                <div className="flex flex-wrap gap-2">{s.markets.map((x) => <Pill key={x.key} m={x} on={x.key === current} onPick={onPick} />)}</div></div>
            ))}
          </section>
        ))}
      </>)}
    </div>
  );
}
