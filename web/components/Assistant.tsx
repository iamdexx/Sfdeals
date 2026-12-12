"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { OfferCalc } from "@/components/OfferCalc.tsx";
import { PipelineButton } from "@/components/Pipeline.tsx";
import { Button, Chip, LeadCard, Skeleton } from "@/components/ui.tsx";
import { AlertCard } from "@/components/Alerts.tsx";
import { chat, context, loadRows, setMode, setSpec, specs, type Ctx, type DealCtx, type Msg, type ToolKind } from "@/lib/assist.ts";
import { CAP, prefs } from "@/lib/alerts.ts";
import { SIGNAL_WORDS, applySpec, chipsFor, parseQuery, removeChip, type ChipKey, type FilterSpec } from "@/lib/assistant.ts";
import { STARTER_CREDITS, pipeline, wallet } from "@/lib/local.ts";
import type { Row } from "@/lib/types.ts";

export type AMarket = { key: string; name: string; st: string; listed: number; sigs: string[]; val: boolean };
const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()));
export const PREVIEW = "Preview: the assistant isn't connected yet";

export const SLASH: { cmd: string; label: string; help: string }[] = [
  { cmd: "/offer", label: "Offer calculator", help: "Max offer, prefilled from the deal you're on" },
  { cmd: "/buyers", label: "Buyers list", help: "Cash buyers in this market (or /buyers Phoenix)" },
  { cmd: "/pipeline", label: "Pipeline", help: "Your saved deals; on a deal page it adds the deal" },
  { cmd: "/alerts", label: "Deal Alerts", help: "Set metros, signals and schedule for proactive alerts" },
  { cmd: "/deals", label: "Top deals", help: "The best-scored deals across markets" },
  { cmd: "/markets", label: "Markets", help: "Every market we cover" },
  { cmd: "/clear", label: "Clear chat", help: "Start a new conversation" },
];

const marketOf = (path: string) => path.match(/^\/m\/([^/]+)/)?.[1];
const say = (text: string, extra: Partial<Msg> = {}): Msg => ({ id: uid(), role: "assistant", text, ...extra });

/** Mock assistant: keyword parsing and tool routing in the browser. It never calls a model and never makes up deals:
 *  deal searches become filters applied to the real market list. Returns where to navigate, if anywhere. */
export function runQuery(q: string, markets: AMarket[], path: string, ctx: Ctx, opts: { page?: boolean; shown?: string } = {}): string | null {
  q = q.trim(); if (!q) return null;
  const t = q.toLowerCase(), here = marketOf(path), deal = ctx.deal && path.startsWith(`/m/${ctx.deal.mk}/`) ? ctx.deal : undefined;
  if (t === "/clear") { chat.set([]); return null; }
  const out: Msg[] = [{ id: uid(), role: "user", text: opts.shown ?? q }];
  let go: string | null = null;
  const named = [...markets].sort((a, b) => b.name.length - a.name.length).find((x) => t.includes(x.name.toLowerCase()));
  const mk = named?.key ?? here, mName = markets.find((x) => x.key === mk)?.name;
  const tool = (kind: ToolKind) => /^\//.test(t) ? t.startsWith("/" + kind) || (kind === "pipeline" && t.startsWith("/add")) : false;
  const want = (re: RegExp) => !t.startsWith("/") && re.test(t);
  if (t.startsWith("/alert") || want(/\b(alert|notify|digest)\b/)) {
    const metros = markets.filter((x) => x.listed && t.includes(x.name.toLowerCase())).map((x) => x.key);
    const signals = SIGNAL_WORDS.filter((x) => t.includes(x)), zips = t.match(/\b\d{5}\b/g) ?? [];
    if (metros.length || signals.length || zips.length || /week|dail/.test(t)) {
      prefs.set((p) => ({ ...p, on: true, metros: [...new Set([...p.metros, ...metros])], signals: signals.length ? signals : p.signals,
        places: zips.length ? zips.join(", ") : p.places, freq: /week/.test(t) ? "weekly" : /dail/.test(t) ? "daily" : p.freq }));
      const p = prefs.get(), names = p.metros.map((k) => markets.find((x) => x.key === k)?.name).filter(Boolean);
      out.push(say(`Deal Alerts are on: ${names.length ? names.join(", ") : "pick a metro in the Alerts tab"}${p.signals.length ? `, ${p.signals.join(", ")}` : ""}, ${p.freq}. I'll post the best new hot leads here while the app is open, at 1 credit per deal (max ${CAP} per run). Fine-tune it in the Alerts tab.`));
    } else { setMode("alerts"); out.push(say("Set your Deal Alerts preferences in the Alerts tab: metros, signals, price, neighborhoods and how often.")); }
  } else if (tool("offer") || want(/\b(offer|calculat|max(imum)? offer|arv)\b/)) {
    out.push(say(deal ? `Here's the offer calculator for ${deal.addr}. I filled in the assessed value${deal.value ? ` ($${deal.value.toLocaleString("en-US")})` : ""} as a starting ARV. That's a tax value, so adjust it to recent nearby sales.` : "Here's the offer calculator. Open a deal and I'll prefill it with that property's values.", { tool: { kind: "offer", deal } }));
  } else if (tool("buyers") || want(/\bbuyers?\b/)) {
    out.push(mk ? say(`Here are the most active cash buyers in ${mName}, from public deed records.`, { tool: { kind: "buyers", mk } })
      : say("Which market? Try “buyers in Phoenix”, or open a market and ask again."));
  } else if (tool("pipeline") || want(/\b(pipeline|add (this|it)|save (this|it))\b/)) {
    if (deal && (t.startsWith("/add") || /\b(add|save)\b/.test(t)) && !pipeline.get().some((x) => x.mk === deal.mk && x.id === deal.id))
      pipeline.set((l) => [{ mk: deal.mk, id: deal.id, addr: deal.addr, place: deal.place, score: deal.score, stage: "New", at: Date.now() }, ...l]);
    out.push(say(deal ? `${deal.addr} is in your pipeline. Here's where it stands.` : "Here's your pipeline. It lives in this browser.", { tool: { kind: "pipeline", deal } }));
  } else if (tool("deals") || want(/^(top|best) deals$/)) {
    out.push(say("Here are the top-scored deals across every market.", { tool: { kind: "deals" } }));
  } else if (tool("markets")) {
    out.push(say("Here are all the markets we cover.", { tool: { kind: "markets" } }));
  } else if (t.startsWith("/")) {
    out.push(say(`Commands: ${SLASH.map((s) => s.cmd).join(", ")}. Or just type what you're looking for.`));
  } else {
    const spec = parseQuery(q, markets, here);
    if (spec?.market) {
      const m = markets.find((x) => x.key === spec.market)!;
      if (!m.listed) out.push(say(`County records for ${m.name} aren't available yet, so there's nothing to filter there.`));
      else {
        if (!opts.page) { setSpec(m.key, spec); if (path !== `/m/${m.key}`) go = `/m/${m.key}`; }
        out.push(say(opts.page ? `I turned your words into the filters below. These are real deals from the ${m.name} records; remove a chip to widen the search.`
          : `I filtered the ${m.name} list with the chips below. Every deal shown is a real record; remove a chip to widen it.`, { spec }));
      }
    } else out.push(say("I can't answer questions yet. Try a deal search like “10 hottest deals in Orange County”, or a tool: /offer, /buyers, /pipeline."));
  }
  chat.set((l) => [...l, ...out].slice(-40));
  return go;
}

/** The conversation, with tools opening inline. `variant` sets density: the right panel, the phone sheet, or the full page. */
export function ChatView({ markets, variant, peek = false }: { markets: AMarket[]; variant: "panel" | "sheet" | "page"; peek?: boolean }) {
  const msgs = chat.use(), path = usePathname(), router = useRouter(), ctx = context.use(), w = wallet.use();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const page = variant === "page", here = marketOf(path);
  const deal = ctx.deal && path.startsWith(`/m/${ctx.deal.mk}/`) ? ctx.deal : undefined;
  const hereM = markets.find((x) => x.key === here);
  useEffect(() => { if (!peek) end.current?.scrollIntoView({ block: "end" }); }, [msgs.length, peek]);
  const run = (q: string, shown?: string) => { setText(""); const go = runQuery(q, markets, path, ctx, { page, shown }); if (go) router.push(go); };
  const suggest: [string, string][] = deal
    ? [["Run offer calculator", "/offer"], ["Add to pipeline", "/add"], ["Show buyers", "/buyers"], ["Open pipeline", "/pipeline"]]
    : hereM?.listed ? [[`10 hottest deals here`, `10 hottest deals in ${hereM.name}`], ["Most owed", `deals in ${hereM.name} that owe the most`], ["Vacant", `vacant in ${hereM.name}`], ["Show buyers", "/buyers"], ["Offer calculator", "/offer"], ["Pipeline", "/pipeline"]]
    : [["10 hottest deals in Orange County", "Give me the 10 hottest deals in Orange County"], ["Vacant in Philadelphia", "Vacant houses in Philadelphia"], ["Top deals", "/deals"], ["Offer calculator", "/offer"], ["Pipeline", "/pipeline"]];
  const slashOpen = text.startsWith("/") && !text.includes(" ");
  const slashOpts = SLASH.filter((s) => s.cmd.startsWith(text.toLowerCase()));
  const shown = peek ? msgs.slice(-1).filter((m) => m.role === "assistant") : msgs;

  return (
    <div className={page ? "mx-auto flex min-h-[calc(100dvh-8rem)] max-w-3xl flex-col" : "flex min-h-0 flex-1 flex-col"}>
      <div className={`min-h-0 flex-1 space-y-4 ${page ? "" : peek && !shown.length ? "" : "overflow-y-auto px-4 py-3"}`} aria-live="polite">
        {!msgs.length && !peek && (
          <div className="rounded-2xl border border-line bg-surface p-5 text-center">
            <div aria-hidden className="mx-auto mb-2 grid size-10 place-items-center rounded-2xl bg-accent-soft text-lg text-accent">✦</div>
            <p className="font-semibold">{deal ? `Working ${deal.addr}?` : hereM ? `Searching ${hereM.name}?` : "What are you looking for?"}</p>
            <p className="mt-1 text-sm text-muted">Type what you want in plain English, <b>/</b> for tools, or open 🔔 Alerts to get new hot leads on a schedule. {PREVIEW}: searches work by keywords on real records. You have {STARTER_CREDITS} free credits for when it launches.</p>
          </div>
        )}
        {shown.map((m) => m.role === "user" ? (
          <div key={m.id} className="flex justify-end"><p className="max-w-[85%] rounded-2xl rounded-br-md bg-accent px-3.5 py-2 text-sm text-accent-ink">{m.text}</p></div>
        ) : (
          <div key={m.id} className="space-y-2" data-msg="assistant">
            <div className="max-w-[95%] rounded-2xl rounded-bl-md border border-line bg-surface px-3.5 py-2.5 text-sm">
              <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-med">{PREVIEW}</p>
              <p className={peek ? "line-clamp-2" : "whitespace-pre-wrap"}>{m.text}</p>
            </div>
            {!peek && m.spec && (page ? <Results spec={m.spec} markets={markets} onChange={(s) => chat.set((l) => l.map((x) => (x.id === m.id ? { ...x, spec: s } : x)))} />
              : <div className="flex flex-wrap gap-1.5">{chipsFor(m.spec, markets).map((c) => <Chip key={c.key}>{c.label}</Chip>)}</div>)}
            {!peek && m.tool && <ToolCard tool={m.tool} markets={markets} />}
            {!peek && m.alert && <AlertCard alert={m.alert} />}
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className={page ? "sticky bottom-0 mt-6 bg-gradient-to-t from-bg via-bg to-transparent pb-4 pt-4" : "border-t border-line px-3 pb-3 pt-2"}>
        <div className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]" aria-label="Suggestions">
          {suggest.map(([label, q]) => (
            <button key={label} type="button" onClick={() => run(q, label)} className="shrink-0 rounded-full border border-line-strong bg-surface px-3 py-1 text-xs font-medium text-muted hover:bg-hover hover:text-text">{label}</button>
          ))}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); run(text); }} className="relative">
          {slashOpen && slashOpts.length > 0 && (
            <ul role="listbox" aria-label="Commands" className="absolute inset-x-0 bottom-full z-10 mb-2 overflow-hidden rounded-2xl border border-line-strong bg-raised p-1 shadow-card">
              {slashOpts.map((s) => (
                <li key={s.cmd} role="option" aria-selected={false}><button type="button" onClick={() => run(s.cmd, s.label)} className="flex w-full items-baseline gap-3 rounded-xl px-3 py-2 text-left hover:bg-hover">
                  <span className="font-mono text-sm font-semibold text-accent">{s.cmd}</span><span className="truncate text-xs text-muted">{s.help}</span></button></li>
              ))}
            </ul>
          )}
          <div className="flex items-end gap-2 rounded-2xl border border-line-strong bg-surface p-1.5 shadow-card focus-within:border-accent">
            <label htmlFor={`ask-${variant}`} className="sr-only">Ask the assistant</label>
            <textarea id={`ask-${variant}`} data-ask rows={1} value={text} onChange={(e) => setText(e.target.value)} maxLength={600}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); run(slashOpen && slashOpts.length === 1 ? slashOpts[0].cmd : text); } }}
              placeholder={deal ? "Ask, or / for tools" : hereM ? `Search ${hereM.name}…` : "Ask or search deals…"}
              className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-base text-text placeholder:text-faint focus:outline-none" />
            <Button type="submit" disabled={!text.trim()} aria-label="Send" className="min-h-10 px-3">↑</Button>
          </div>
        </form>
        <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] text-faint">
          <span><span className="num font-semibold text-muted">{Math.round(w.balance)}</span> free credits · only Deal Alerts use them</span>
          {msgs.length > 0 && !peek && <button type="button" onClick={() => chat.set([])} className="hover:text-text">Clear chat</button>}
        </div>
      </div>
    </div>
  );
}

/** Removable chips for the assistant filters applied to a market list. */
export function ActiveChips({ mk, markets, className = "mb-2" }: { mk: string; markets: { key: string; name: string; st: string }[]; className?: string }) {
  const spec = specs.use()[mk];
  if (!spec) return null;
  const chips = chipsFor(spec, markets).filter((c) => c.key !== "market");
  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`} aria-label="Assistant filters">
      <span className="text-xs font-semibold text-accent">✦ Filters</span>
      {chips.map((c) => (
        <button key={c.key} type="button" onClick={() => { const n = removeChip(spec, c.key as ChipKey); setSpec(mk, chipsFor(n, markets).some((x) => x.key !== "market") ? n : null); }}
          aria-label={`Remove filter ${c.label}`} className="inline-flex h-7 items-center gap-1 rounded-full border border-accent/40 bg-accent-soft px-2.5 text-xs font-medium text-accent hover:brightness-110">
          {c.label}<span aria-hidden>×</span>
        </button>
      ))}
      <button type="button" onClick={() => setSpec(mk, null)} className="text-xs text-muted hover:text-text">Clear</button>
    </div>
  );
}

type Buyer = { name?: string; buys?: number; typical?: number; last?: string };
function ToolCard({ tool, markets }: { tool: NonNullable<Msg["tool"]>; markets: AMarket[] }) {
  const head = (title: string, href: string) => (
    <div className="mb-2 flex items-center justify-between gap-2"><span className="text-sm font-semibold">{title}</span><Link href={href} className="shrink-0 text-xs font-medium text-accent hover:underline">Open full page →</Link></div>
  );
  const box = "rounded-2xl border border-accent/25 bg-raised p-3 shadow-card";
  if (tool.kind === "offer") return <div className={box} data-tool="offer">{head(tool.deal ? `Offer · ${tool.deal.addr}` : "Offer calculator", "/tools/offer")}<OfferCalc compact arv={tool.deal?.value} /></div>;
  if (tool.kind === "buyers") return <div className={box} data-tool="buyers">{head(`Buyers · ${markets.find((m) => m.key === tool.mk)?.name ?? ""}`, `/tools/buyers?m=${tool.mk}`)}<BuyersMini mk={tool.mk!} /></div>;
  if (tool.kind === "pipeline") return <div className={box} data-tool="pipeline">{head("Pipeline", "/tools/pipeline")}<PipeMini deal={tool.deal} /></div>;
  if (tool.kind === "deals") return <div className={box} data-tool="deals">{head("Top deals", "/deals")}<p className="text-sm text-muted">The highest-scored deals in every market, ranked from public records.</p></div>;
  return <div className={box} data-tool="markets">{head("Markets", "/m")}<div className="flex flex-wrap gap-1.5">{markets.filter((m) => m.listed).slice(0, 14).map((m) => <Link key={m.key} href={`/m/${m.key}`}><Chip>{m.name}</Chip></Link>)}</div></div>;
}

function BuyersMini({ mk }: { mk: string }) {
  const [data, setData] = useState<{ mk: string; list: Buyer[] } | null>(null);
  useEffect(() => { let live = true; fetch(`/data/${mk}/buyers.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((j) => live && setData({ mk, list: Array.isArray(j) ? j : [] })); return () => { live = false; }; }, [mk]);
  const list = data?.mk === mk ? data.list : null;
  if (!list) return <Skeleton className="h-24" />;
  if (!list.length) return <p className="text-sm text-muted">No buyer list for this market yet. We list buyers where the county publishes sale records we can read.</p>;
  return (
    <ul className="divide-y divide-line text-sm">
      {list.slice(0, 6).map((b, i) => <li key={i} className="flex items-baseline justify-between gap-3 py-1.5"><span className="min-w-0 truncate font-medium">{b.name}</span><span className="shrink-0 text-xs text-muted num">{b.buys} buys{b.typical ? ` · ~$${Math.round(b.typical / 1000)}K` : ""}</span></li>)}
    </ul>
  );
}

function PipeMini({ deal }: { deal?: DealCtx }) {
  const items = pipeline.use();
  return (
    <div className="space-y-2">
      {deal && <PipelineButton mk={deal.mk} id={deal.id} addr={deal.addr} place={deal.place} score={deal.score} compact />}
      {items.length ? (
        <ul className="divide-y divide-line text-sm">{items.slice(0, 5).map((x) => <li key={x.mk + x.id} className="flex justify-between gap-3 py-1.5"><Link href={`/m/${x.mk}/${x.id}`} className="min-w-0 truncate font-medium hover:text-accent">{x.addr}</Link><span className="shrink-0 text-xs text-muted">{x.stage}</span></li>)}</ul>
      ) : <p className="text-sm text-muted">Nothing saved yet. On any deal, ask me to “add to pipeline”.</p>}
    </div>
  );
}

function Results({ spec, markets, onChange }: { spec: FilterSpec; markets: AMarket[]; onChange: (s: FilterSpec) => void }) {
  const m = markets.find((x) => x.key === spec.market);
  const [data, setData] = useState<{ mk: string; rows: Row[] } | null>(null);
  useEffect(() => { if (m) loadRows(m.key).then((rows) => setData({ mk: m.key, rows })); }, [m]);
  const chips = chipsFor(spec, markets);
  const rows = m && data?.mk === m.key ? applySpec(data.rows, spec, m.sigs) : null;
  return (
    <div className="rounded-2xl border border-line bg-bg/40 p-3">
      <div className="flex flex-wrap items-center gap-2" aria-label="Filters">
        {chips.map((c) => (
          <button key={c.key} type="button" onClick={() => onChange(removeChip(spec, c.key as ChipKey))} aria-label={`Remove filter ${c.label}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-3 text-sm font-medium text-accent hover:brightness-110">
            {c.label}<span aria-hidden>×</span>
          </button>
        ))}
        {!chips.length && <span className="text-sm text-muted">No filters left.</span>}
      </div>
      {!m ? (
        <div className="mt-3 text-sm text-muted">Pick a market to search:
          <div className="mt-2 flex flex-wrap gap-1.5">{markets.filter((x) => x.listed).slice(0, 12).map((x) => <button key={x.key} type="button" onClick={() => onChange({ ...spec, market: x.key })}><Chip>{x.name}</Chip></button>)}</div>
        </div>
      ) : !rows ? <div className="mt-3 grid gap-3 md:grid-cols-2"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
        : !rows.length ? <p className="mt-3 text-sm text-muted">No deals match. Remove a filter to widen the search.</p>
        : (<>
          <div className="mt-3 grid gap-3 md:grid-cols-2">{rows.map((r) => <LeadCard key={r.id} row={r} market={m.key} />)}</div>
          <Link href={`/m/${m.key}`} className="mt-3 inline-block text-sm font-medium text-accent hover:underline">Open the full {m.name} list →</Link>
        </>)}
    </div>
  );
}
