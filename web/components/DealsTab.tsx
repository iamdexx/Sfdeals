"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { MarketBrowser } from "@/components/MarketBrowser.tsx";
import { Button, Card, EmptyState, Input, Skeleton } from "@/components/ui.tsx";
import { activeMarket, favMarkets, recentMarkets, selectMarket } from "@/lib/assist.ts";
import { addonDismissed, addonInterest, dismissAddon, includedMarket, pickMarket, setInterest } from "@/lib/portfolio.ts";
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
  const inc = includedMarket.use(), interest = addonInterest.use(), dismissed = addonDismissed.use();
  const m = markets.find((x) => x.key === act), incM = markets.find((x) => x.key === inc);
  const pick = (key: string) => { pickMarket(key); setChanging(false); window.scrollTo(0, 0); }; // the first market picked becomes the included one
  const isInc = !!m && m.key === inc, extra = !!m && !!incM && !isInc; // extra: browsing a market that is not the included one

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
          <p className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-faint">Deals in
            {isInc && <span className="rounded-full border border-accent/40 bg-accent-soft px-2.5 py-0.5 text-[11px] normal-case tracking-normal text-accent">✓ Your included market</span>}</p>
          <h1 className="truncate text-2xl font-bold tracking-tight">{m.name}, {m.st}</h1>
          <p className="mt-0.5 text-sm text-muted">{m.listed > 0 ? (m.updated ? `Updated ${ago(m.updated)}` : "Updated from public records") : "County records coming soon"}</p>
        </div>
        <Button variant="secondary" onClick={() => setChanging(true)}>Change market</Button>
      </Card>
      {m.listed > 0 && !inc && (
        <Card className="mt-3 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="min-w-0 flex-1 text-sm text-muted">In the full product, one market is included with your account and extra markets are a paid add-on, coming soon. Make {m.name} your included market?</p>
          <Button variant="secondary" onClick={() => includedMarket.set(m.key)}>Make {m.name} my included market</Button>
        </Card>
      )}
      {extra && incM && (
        <div role="note" className="mt-3 rounded-2xl border border-line-strong bg-accent-soft p-4">
          <p className="text-sm"><b className="font-semibold">This isn&apos;t your included market ({incM.name}, {incM.st}).</b> Additional markets are a paid add-on in the full product, coming soon. Browsing {m.name} is free for now and nothing is locked.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => selectMarket(incM.key)}>Back to {incM.name}</Button>
            <Button variant="ghost" onClick={() => includedMarket.set(m.key)}>Make {m.name} my included market</Button>
          </div>
        </div>
      )}
      <div className="mt-4">
        {m.listed > 0 ? <MarketBrowser key={m.key} market={m} initial={NONE} searchable slot={extra ? { at: 2, node: <AddonPrompt market={m} state={interest.includes(m.key) ? "interested" : dismissed.includes(m.key) ? "dismissed" : "open"} /> } : undefined} /> : (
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

/** "Add this market to your portfolio": a paid add-on that is not for sale yet. Non-blocking, no price, no payment, no login.
 *  The two answers are remembered in this browser only. */
function AddonPrompt({ market, state }: { market: Market; state: "open" | "dismissed" | "interested" }) {
  const name = `${market.name}, ${market.st}`;
  if (state === "interested") return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent-soft p-4 text-sm">
      <p className="min-w-0 flex-1"><b className="font-semibold">Noted: you&apos;re interested in adding {name}.</b> Saved on this device only. Add-ons aren&apos;t for sale yet and nothing was charged.</p>
      <Button variant="ghost" onClick={() => setInterest(market.key, false)}>Undo</Button>
    </div>
  );
  if (state === "dismissed") return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface px-4 py-2 text-sm text-muted">
      <span className="min-w-0 flex-1">Add {name} to your portfolio · paid add-on, coming soon</span>
      <Button variant="ghost" onClick={() => setInterest(market.key, true)}>Notify me</Button>
    </div>
  );
  return (
    <section aria-label="Add this market to your portfolio" className="rounded-2xl border border-accent/40 bg-surface p-4 shadow-card">
      <h2 className="text-base font-semibold">Add {name} to your portfolio?</h2>
      <p className="mt-1 text-sm text-muted">Extra markets are a paid add-on, coming soon. There&apos;s no price yet, and nothing to buy or pay today. You can keep browsing this market free for now.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => setInterest(market.key, true)}>Notify me</Button>
        <Button variant="secondary" onClick={() => dismissAddon(market.key)}>Not now</Button>
      </div>
    </section>
  );
}
