"use client";
import Link from "next/link";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MarketBrowser } from "@/components/MarketBrowser.tsx";
import { Button, Card, EmptyState, Input, Skeleton } from "@/components/ui.tsx";
import { activeMarket, favMarkets, recentMarkets, selectMarket } from "@/lib/assist.ts";
import { runQuery } from "@/components/Assistant.tsx";
import { activeThread, newChat } from "@/lib/history.ts";
import { PREVIEW } from "@/components/Assistant.tsx";
import { addonDismissed, addonInterest, dismissAddon, includedMarket, pickMarket, setInterest } from "@/lib/portfolio.ts";
import { ago } from "@/lib/labels.ts";
import { groupMarkets, marketSuggestions, matchMarkets, suggestionLabel } from "@/lib/markets.ts";
import type { Market, Row } from "@/lib/types.ts";

const NONE: Row[] = []; // module-level so MarketBrowser's effect does not see a new array on every render
const nf = (n: number) => n.toLocaleString("en-US");

/** The Deals tab: market first. Pick a market, then scroll only that market's deals, best first.
 *  The market is the app's one shared active market, so the choice carries to Cash buyers, the assistant and the header. */
export function DealsTab({ markets }: { markets: Market[] }) {
  const act = activeMarket.use();
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false); // false on the server and first paint, so no flash of the wrong view
  // /deals?pick=1 opens the chooser. Read it from the router, not window.location: on a client-side navigation (Cash buyers
  // "Change market", the homepage "All markets" links) Next renders this page before the address bar updates, so the
  // location still showed the previous page and the chooser never opened; the list then dropped ?pick=1 from the URL.
  const sp = useSearchParams();
  const wantsPick = sp.has("pick");
  // Share links (/deals?m=dallas_tx): remember m from the first render that has it. When useSearchParams resolves on the
  // client, this page renders in one commit with the deal list, whose URL sync drops ?m= before the effect below runs.
  const [shareM, setShareM] = useState<string | null>(sp.get("m"));
  if (sp.get("m") && sp.get("m") !== shareM) setShareM(sp.get("m"));
  const [changing, setChanging] = useState(wantsPick);
  const [seenPick, setSeenPick] = useState(wantsPick);
  if (wantsPick !== seenPick) { setSeenPick(wantsPick); if (wantsPick) setChanging(true); }
  const closeChooser = () => {
    setChanging(false);
    const u = new URL(location.href);
    if (u.searchParams.has("pick")) { u.searchParams.delete("pick"); history.replaceState(history.state, "", u.pathname + u.search + u.hash); }
  };
  useEffect(() => {
    const q = shareM ?? new URLSearchParams(location.search).get("m"); // share links: /deals?m=dallas_tx
    if (q && markets.some((x) => x.key === q)) selectMarket(q);
  }, [markets, shareM]);
  const inc = includedMarket.use(), interest = addonInterest.use(), dismissed = addonDismissed.use();
  const m = markets.find((x) => x.key === act), incM = markets.find((x) => x.key === inc);
  const pick = (key: string) => { pickMarket(key); closeChooser(); window.scrollTo(0, 0); }; // the first market picked becomes the included one
  const isInc = !!m && m.key === inc, extra = !!m && !!incM && !isInc; // extra: browsing a market that is not the included one

  if (!ready) return <div aria-busy="true"><Skeleton className="h-24" /><Skeleton className="mt-4 h-40" /></div>;

  if (!m || changing) return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">{m ? "Change market" : "Pick a market"}</h1>
      <p className="mt-1 text-muted">{m ? `You're looking at ${m.name}, ${m.st}.` : "Choose a city and you'll see that market's deals, best first."}</p>
      <Chooser markets={markets} current={m?.key} onPick={pick} />
      {m && <div className="mt-6"><Button variant="ghost" onClick={closeChooser}>Back to {m.name} deals</Button></div>}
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
      <DealsAsk market={m} markets={markets} />
      {m.listed > 0 && !inc && (
        <Card className="mt-3 flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="min-w-[14rem] flex-1 text-sm text-muted">In the full product, one market is included with your account and extra markets are a paid add-on, coming soon. Make {m.name} your included market?</p>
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

type Opt = { i: number; active: boolean; id: string };

function Pill({ m, on, onPick, opt }: { m: Market; on: boolean; onPick: (k: string) => void; opt?: Opt }) {
  return (
    <button type="button" onClick={() => onPick(m.key)} aria-current={on ? "true" : undefined}
      {...(opt ? { id: opt.id, role: "option", "aria-selected": opt.active } : {})}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium transition ${on ? "border-accent bg-accent-soft text-accent" : "border-line-strong bg-surface text-text hover:bg-hover"} ${opt?.active ? "outline outline-2 outline-offset-2 outline-accent" : ""}`}>
      <span>{m.name}, {m.st}</span><span className="num text-xs text-faint">{m.listed ? nf(m.listed) : "(coming soon)"}</span>
    </button>
  );
}

/** One place to choose a market: type a city or state, or tap a recent, favorite or any market grouped by state.
 *  Keyboard: the search box is a combobox over the market list (same pattern as the header picker in Nav.tsx): Up/Down move
 *  the highlight (aria-activedescendant), Enter picks the highlighted market, Escape closes the list. The market pills stay
 *  clickable and still reachable with Tab, as before. */
function Chooser({ markets, current, onPick }: { markets: Market[]; current?: string; onPick: (k: string) => void }) {
  const [q, setQ] = useState(""), [hi, setHi] = useState(0), [open, setOpen] = useState(true);
  const id = useId(), listId = id + "-list";
  const recent = recentMarkets.use(), favs = favMarkets.use();
  const groups = groupMarkets(markets);
  const by = (k: string) => markets.find((x) => x.key === k);
  const quick = [...favs, ...recent.filter((k) => !favs.includes(k))].map(by).filter((x): x is Market => !!x);
  const hits = q.trim() ? matchMarkets(q, markets).slice(0, 12) : [];
  const sug = q.trim() && !hits.length ? marketSuggestions(q, markets) : { markets: [] as Market[], similar: false }; // FS-4: suggestions when nothing matches
  const near = sug.markets;
  const flat: Market[] = q.trim() ? (hits.length ? hits : near) : [...quick, ...groups.flatMap((g) => g.states.flatMap((s) => s.markets))];
  const h = Math.min(hi, flat.length - 1);
  let n = -1; // option index in reading order, matching `flat`
  const opt = (): Opt => { const i = ++n; return { i, active: open && i === h, id: `${id}-o${i}` }; };
  const move = (d: number) => { setOpen(true); setHi(Math.max(0, Math.min(h + d, flat.length - 1))); };
  useEffect(() => { if (open && flat.length) document.getElementById(`${id}-o${h}`)?.scrollIntoView({ block: "nearest" }); }, [h, open, flat.length, id]);
  return (
    <div className="mt-5" data-chooser>
      <label className="block"><span className="sr-only">Search a city or state</span>
        <Input value={q} autoComplete="off" onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true); }} placeholder="Search a city or state, e.g. Dallas, Texas, CA" aria-label="Search a city or state"
          role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={open && flat.length ? `${id}-o${h}` : undefined}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
            else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
            else if (e.key === "Enter") { e.preventDefault(); if (open && flat[h]) onPick(flat[h].key); }
            else if (e.key === "Escape" && open) { e.preventDefault(); setOpen(false); }
          }} />
      </label>
      <div hidden={!open}>
      {q.trim() ? (
        hits.length ? (
          <div id={listId} role="listbox" aria-label="Markets" className="mt-4 flex flex-wrap gap-2">
            {hits.map((x) => <Pill key={x.key} m={x} on={x.key === current} onPick={onPick} opt={opt()} />)}
          </div>
        ) : (
          // FS-4 no-match state: the "All markets" link is not an option, so the listbox is the row of suggestions only.
          <div className="mt-4 text-sm text-muted">
            <p>No market matches “{q}”. Try a state name or abbreviation.</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <div id={listId} role="listbox" aria-label="Markets" className="contents">
                {near.length > 0 && <span role="presentation">{suggestionLabel(sug)}</span>}
                {near.map((x) => <Pill key={x.key} m={x} on={x.key === current} onPick={onPick} opt={opt()} />)}
              </div>
              <Link href="/m" className="inline-flex min-h-11 items-center px-2 font-medium text-accent hover:underline">All markets</Link>
            </div>
          </div>
        )
      ) : (<div id={listId} role="listbox" aria-label="Markets">
        {quick.length > 0 && <section role="presentation" className="mt-5"><h2 role="presentation" className="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">Recent</h2><div role="presentation" className="flex flex-wrap gap-2">{quick.map((x) => <Pill key={x.key} m={x} on={x.key === current} onPick={onPick} opt={opt()} />)}</div></section>}
        {groups.map((g) => (
          <section key={g.region} role="presentation" className="mt-6">
            <h2 role="presentation" className="text-xs font-semibold uppercase tracking-wide text-faint">{g.region}</h2>
            {g.states.map((s) => (
              <div key={s.st} role="presentation" className="mt-3"><h3 role="presentation" className="mb-1.5 text-sm font-semibold text-muted">{s.name}</h3>
                <div role="presentation" className="flex flex-wrap gap-2">{s.markets.map((x) => <Pill key={x.key} m={x} on={x.key === current} onPick={onPick} opt={opt()} />)}</div></div>
            ))}
          </section>
        ))}
      </div>)}
      </div>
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

/** A small ChatGPT-style composer, the homepage one (data-composer="home"), scoped to the selected market. Sending starts
 *  a new chat in the existing chat flow and opens it at /?c=<id>. Preview only: the label says the assistant isn't connected. */
function DealsAsk({ market, markets }: { market: Market; markets: Market[] }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const send = () => {
    const q = text.trim(); if (!q) return;
    selectMarket(market.key);
    newChat();
    runQuery(q, markets.map((x) => ({ key: x.key, name: x.name, st: x.st, listed: x.listed, sigs: x.sigs.map((s) => s.label), val: x.hasValue })), "/", {}, { page: true });
    setText("");
    // The chat history assigns the new chat its id right after the messages land; open that chat.
    let tries = 0;
    const go = () => { const id = activeThread.get(); if (id || tries++ > 20) router.push(id ? `/?c=${id}` : "/"); else setTimeout(go, 50); };
    setTimeout(go, 0);
  };
  return (
    <form className="mt-3" aria-label={`Ask about deals in ${market.name}`} onSubmit={(e) => { e.preventDefault(); send(); }}>
      <div data-composer="home" className="flex min-h-14 items-end gap-2 rounded-[28px] border-[1.5px] border-[color-mix(in_srgb,var(--muted)_45%,transparent)] bg-raised p-1.5 pl-4 shadow-card transition-[border-color,box-shadow] focus-within:border-accent focus-within:shadow-card">
        <label htmlFor="deals-ask" className="sr-only">Ask about deals in {market.name}</label>
        <textarea id="deals-ask" rows={1} value={text} onChange={(e) => setText(e.target.value)} maxLength={600}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder={`Ask about deals in ${market.name}, e.g. vacant houses`}
          className="max-h-40 min-h-12 flex-1 resize-none bg-transparent px-2 py-2 text-base text-text placeholder:text-faint focus:outline-none" />
        <button type="submit" disabled={!text.trim()} aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-full bg-text text-lg font-bold text-bg transition hover:opacity-85 disabled:opacity-25">↑</button>
      </div>
      <p className="mt-1.5 px-2 text-[11px] text-faint">{PREVIEW}. Answers open in the chat and use real public records.</p>
    </form>
  );
}
