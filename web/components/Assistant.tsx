"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { OfferCalc } from "@/components/OfferCalc.tsx";
import { PipelineButton } from "@/components/Pipeline.tsx";
import { Button, Chip, LeadCard, Skeleton } from "@/components/ui.tsx";
import { AlertCard } from "@/components/Alerts.tsx";
import { activeMarket, chat, context, loadRows, selectMarket, setMode, setSpec, specs, type Ctx, type DealCtx, type Msg, type ToolKind } from "@/lib/assist.ts";
import { marketSuggestions, parseSwitch, suggestionLabel } from "@/lib/markets.ts";
import { atBottom, countChange, isAppend, revealIn } from "@/lib/reveal.ts";
import { newChat, useHydrated } from "@/lib/history.ts";
import { CAP, prefs } from "@/lib/alerts.ts";
import { SIGNAL_WORDS, isBuyerQuestion, findMarket, applySpec, chipsFor, parseQuery, refineSpec, removeChip, type ChipKey, type FilterSpec } from "@/lib/assistant.ts";
import { STARTER_CREDITS, pipeline, wallet } from "@/lib/local.ts";
import { buyerReplyText, useBuyerSource } from "@/lib/buyers.ts";
import { ASK_PLACEHOLDER } from "@/lib/pitch.ts";
import type { Row } from "@/lib/types.ts";

export type AMarket = { key: string; name: string; st: string; listed: number; sigs: string[]; val: boolean };
const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()));
export const PREVIEW = "Preview: the assistant isn't connected yet";

export const SLASH: { cmd: string; label: string; help: string }[] = [
  { cmd: "/offer", label: "Offer calculator", help: "How much to offer, using the deal you're on" },
  { cmd: "/buyers", label: "Cash buyers", help: "Investors buying in this city (or /buyers Phoenix)" },
  { cmd: "/pipeline", label: "Saved deals", help: "Your saved deals; on a deal page it saves the deal" },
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
  const act = activeMarket.get();
  const t = q.toLowerCase(), here = marketOf(path) ?? (act && (path === "/" || path === "/assistant" || path === "/deals") ? act : undefined), deal = ctx.deal && path.startsWith(`/m/${ctx.deal.mk}/`) ? ctx.deal : undefined;
  if (t === "/clear") { newChat(); return null; } // starts a new conversation; the previous one stays in history
  const out: Msg[] = [{ id: uid(), role: "user", text: opts.shown ?? q }];
  let go: string | null = null;
  const named = findMarket(q, markets); // display names and aliases, whole words only (lib/assistant.ts)
  const mk = named?.key ?? here, mName = markets.find((x) => x.key === mk)?.name;
  const tool = (kind: ToolKind) => /^\//.test(t) ? t.startsWith("/" + kind) || (kind === "pipeline" && t.startsWith("/add")) : false;
  const want = (re: RegExp) => !t.startsWith("/") && re.test(t);
  const sw = t.startsWith("/") ? null : parseSwitch(q, markets);
  if (sw) { // "show me Buffalo", "switch to Birmingham": one shared active market for the nav, results and tool cards
    if (sw.kind === "one") {
      const m = sw.m; selectMarket(m.key);
      const onMarket = !!here;
      if (!opts.page && (onMarket || !path.startsWith("/tools/"))) go = `/m/${m.key}`;
      out.push(say(m.listed ? `Switched to ${m.name}, ${m.st} · ${m.listed.toLocaleString("en-US")} ranked deals.`
        : `Switched to ${m.name}, ${m.st}. County records for ${m.name} aren't available yet.`,
        { switched: m.key, spec: m.listed && opts.page ? { market: m.key, limit: 6 } : undefined }));
    } else if (sw.kind === "many") out.push(say(`Which one did you mean? Pick a market.`, { pick: sw.list.map((x) => x.key) }));
    else { // FS-4: same no-match state as the market picker: keep "No market matches", then closest covered markets and All markets
      const sug = marketSuggestions(sw.target, markets), near = sug.markets;
      out.push(say(`No market matches “${sw.target}”.${near.length ? "\n" + suggestionLabel(sug) : ""}`, { pick: near.map((x) => x.key), allMarkets: true }));
    }
  } else if (t.startsWith("/alert") || want(/\b(alert|notify|digest)\b/)) {
    const metros = markets.filter((x) => x.listed && t.includes(x.name.toLowerCase())).map((x) => x.key);
    const signals = SIGNAL_WORDS.filter((x) => t.includes(x)), zips = t.match(/\b\d{5}\b/g) ?? [];
    if (metros.length || signals.length || zips.length || /week|dail/.test(t)) {
      prefs.set((p) => ({ ...p, on: true, metros: [...new Set([...p.metros, ...metros])], signals: signals.length ? signals : p.signals,
        places: zips.length ? zips.join(", ") : p.places, freq: /week/.test(t) ? "weekly" : /dail/.test(t) ? "daily" : p.freq }));
      const p = prefs.get(), names = p.metros.map((k) => markets.find((x) => x.key === k)?.name).filter(Boolean);
      out.push(say(`Deal Alerts are on: ${names.length ? names.join(", ") : "pick a metro in the Alerts tab"}${p.signals.length ? `, ${p.signals.join(", ")}` : ""}, ${p.freq}. I'll post the best new hot leads here while the app is open, at 1 credit per deal (max ${CAP} per run). Fine-tune it in the Alerts tab.`));
    } else { setMode("alerts"); out.push(say("Set your Deal Alerts preferences in the Alerts tab: metros, signals, price, neighborhoods and how often.")); }
  } else if (tool("offer") || want(/\b(offer|calculat|max(imum)? offer|arv)\b/)) {
    out.push(say(deal ? `Here's the offer calculator for ${deal.addr}. I started from the county's value estimate${deal.value ? ` ($${deal.value.toLocaleString("en-US")})` : ""}, which is usually below market, so treat this as a safe first offer.` : "Here's what you could offer on a typical $250,000 house. Tap “What to offer” on any deal to use that property's numbers.", { tool: { kind: "offer", deal } }));
  } else if (tool("buyers") || (!t.startsWith("/") && isBuyerQuestion(q))) {
    out.push(mk ? say(`Here are the most active cash buyers in ${mName}, from public deed records. Switch markets and this list follows.`, { tool: { kind: "buyers", mk, follow: true } })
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
    const prev = [...chat.get()].reverse().find((x) => x.spec?.market)?.spec;
    let spec = parseQuery(q, markets, here ?? prev?.market), refined = false;
    if (spec && prev && spec.market === prev.market && !named) { spec = refineSpec(prev, spec, q); refined = true; }
    if (spec?.market) {
      const m = markets.find((x) => x.key === spec.market)!;
      if (!m.listed) out.push(say(`County records for ${m.name} aren't available yet, so there's nothing to filter there.`));
      else {
        // A search that names another market switches the shared active market, like the header picker and "switch to X",
        // so the header, open tool cards and the composer follow the results (they used to stay on the old market on /).
        if (named && named.key === m.key && activeMarket.get() !== m.key) selectMarket(m.key);
        if (!opts.page) { setSpec(m.key, spec); if (path !== `/m/${m.key}`) go = `/m/${m.key}`; }
        out.push(say(opts.page ? `${refined ? "I narrowed your last search." : "I turned your words into the filters below."} These are real deals from the ${m.name} records; remove a chip to widen the search.`
          : `I filtered the ${m.name} list with the chips below. Every deal shown is a real record; remove a chip to widen it.`, { spec }));
      }
    } else out.push(say("I can't answer questions yet. Try a deal search like “10 hottest deals in Orange County”, or a tool: /offer, /buyers, /pipeline."));
  }
  chat.set((l) => [...l, ...out].slice(-40));
  return go;
}

export type TopDeal = Row & { mk: string; name: string };
export type Prompt = { label: string; q: string; sub?: string };

/** The conversation, with tools opening inline. `variant` sets density: the right panel, the phone sheet, the full
 *  assistant page, or the chat home (`/`), where an empty chat shows a big greeting, prompt cards and `below`. */
export function ChatView({ markets, variant, peek = false, hero, prompts, top }: {
  markets: AMarket[]; variant: "panel" | "sheet" | "page" | "home"; peek?: boolean;
  hero?: ReactNode; below?: ReactNode; prompts?: Prompt[]; top?: TopDeal[];
}) {
  const msgs = chat.use(), path = usePathname(), router = useRouter(), ctx = context.use(), w = wallet.use();
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const home = variant === "home", page = variant === "page" || home;
  const liveMk = activeMarket.use(); // the shared active market, set by the header switcher
  const here = marketOf(path) ?? (liveMk && (path === "/" || path === "/assistant" || path === "/deals") ? liveMk : undefined);
  const deal = ctx.deal && path.startsWith(`/m/${ctx.deal.mk}/`) ? ctx.deal : undefined;
  const hereM = markets.find((x) => x.key === here);
  // Panels follow the newest message. The home page only scrolls when the person sends something, so a reload keeps
  // their place (history.ts restores it) instead of jumping.
  // When a reply or tool card is appended (typed, a chip, "What to offer", "Who buys here", Save), bring its top into
  // view and flash it, so nothing lands silently below the fold. A reload or thread switch never scrolls.
  // The thread scrolls inside its own chat window (scroller); the page never grows with the conversation.
  const hydrated = useHydrated(), lastId = useRef<string | null | undefined>(undefined), scroller = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false); // scrolled up: show "Jump to latest"
  const onScroll = () => { const sc = scroller.current; if (sc) { const b = atBottom(sc); if (b === away) setAway(!b); } };
  const toLatest = () => { const sc = scroller.current; if (sc) sc.scrollTo({ top: sc.scrollHeight, behavior: "smooth" }); setAway(false); };
  useEffect(() => {
    if (!hydrated) return;
    const ids = msgs.map((m) => m.id), prev = lastId.current; lastId.current = ids.length ? ids[ids.length - 1] : null;
    const sc = scroller.current;
    if (peek || !sc) return;
    if (prev !== undefined && prev === lastId.current) return; // a message changed in place (chip edit): Results handles it
    if (!isAppend(prev, ids)) { // loaded, restored or switched thread: open at the latest message
      // An empty chat opens at its top, so the "Ask AI · preview" header is never scrolled out of view. A reload used to
      // scroll an empty thread to the bottom here, which hid the top ~16px of that header.
      const t0 = window.setTimeout(() => { sc.scrollTop = ids.length ? sc.scrollHeight : 0; setAway(false); }, 30); return () => clearTimeout(t0);
    }
    const target = [...msgs].reverse().find((m) => m.role === "assistant"), last = msgs[msgs.length - 1];
    // A reply to something the person just did (typed, a chip, What to offer, Who buys here, Save) is always brought
    // into view and flashed. Only unprompted messages (Deal Alerts) respect a scrolled-up reader and raise the pill.
    if (last?.alert && !atBottom(sc)) { const t1 = window.setTimeout(() => setAway(true), 0); return () => clearTimeout(t1); }
    const t = window.setTimeout(() => revealIn(sc.querySelector(`[data-mid="${target?.id}"]`), "start"), 60);
    return () => clearTimeout(t);
  }, [msgs, hydrated, peek]);
  const jump = away && !peek ? (
    <button type="button" onClick={toLatest} className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full border border-line-strong bg-raised px-3.5 py-1.5 text-xs font-semibold text-text shadow-card hover:bg-hover">↓ Jump to latest</button>
  ) : null;
  const run = (q: string, shown?: string) => {
    const first = home && !msgs.length;
    setText(""); const go = runQuery(q, markets, path, ctx, { page, shown }); if (go) router.push(go);
    if (first) setTimeout(() => document.getElementById("ask")?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 80);
  };
  const suggest: [string, string][] = home && prompts ? prompts.map((p) => [p.label, p.q])
    : deal ? [["What should I offer?", "/offer"], ["Save this deal", "/add"], ["Who buys here?", "/buyers"], ["My saved deals", "/pipeline"]]
    : hereM?.listed ? [[`10 hottest deals here`, `10 hottest deals in ${hereM.name}`], ["Owe the most", `deals in ${hereM.name} that owe the most`], ["Vacant", `vacant in ${hereM.name}`], ["Who buys here?", "/buyers"], ["What should I offer?", "/offer"], ["My saved deals", "/pipeline"]]
    : [["10 hottest deals in Orange County", "Give me the 10 hottest deals in Orange County"], ["Vacant in Philadelphia", "Vacant houses in Philadelphia"], ["Top deals", "/deals"], ["What should I offer?", "/offer"], ["My saved deals", "/pipeline"]];
  const slashOpen = text.startsWith("/") && !text.includes(" ");
  const slashOpts = SLASH.filter((s) => s.cmd.startsWith(text.toLowerCase()));
  const shown = peek ? msgs.slice(-1).filter((m) => m.role === "assistant") : msgs;
  const empty = !msgs.length;

  const thread = shown.map((m) => m.role === "user" ? (
    <div key={m.id} className="flex justify-end"><p className={home ? "max-w-[85%] rounded-3xl bg-hover px-4 py-2.5 text-[15px] text-text" : "max-w-[85%] rounded-2xl rounded-br-md bg-accent px-3.5 py-2 text-sm text-accent-ink"}>{m.text}</p></div>
  ) : (
    <div key={m.id} className={`scroll-mt-20 ${home ? "flex gap-3" : ""}`} data-msg="assistant" data-mid={m.id}>
      {home && <span aria-hidden className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-accent text-sm text-accent-ink">✦</span>}
      <div className="min-w-0 flex-1 space-y-3">
        <div className={home ? "text-[15px] leading-relaxed" : "max-w-[95%] rounded-2xl rounded-bl-md border border-line bg-surface px-3.5 py-2.5 text-sm"}>
          <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-med">{PREVIEW}</p>
          <BuyerText m={m} markets={markets} peek={peek} />
        </div>
        {!peek && m.switched && <SwitchCard mk={m.switched} markets={markets} />}
        {!peek && !!m.pick?.length && (
          <div className="flex flex-wrap gap-1.5" data-card="pick">{m.pick.map((k) => { const x = markets.find((y) => y.key === k); return x ? (
            <button key={k} type="button" onClick={() => run(`switch to ${x.name}, ${x.st}`, `Switch to ${x.name}, ${x.st}`)} className="min-h-11 rounded-full border border-accent/40 bg-accent-soft px-4 text-sm font-medium text-accent hover:brightness-110">{x.name}, {x.st}</button>) : null; })}
            {m.allMarkets && <Link href="/m" className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-accent hover:underline">All markets</Link>}</div>
        )}
        {!peek && m.spec && (page ? <Results spec={m.spec} markets={markets} actions={home} onChange={(s) => chat.set((l) => l.map((x) => (x.id === m.id ? { ...x, spec: s } : x)))} />
          : <div className="flex flex-wrap gap-1.5">{chipsFor(m.spec, markets).map((c) => <Chip key={c.key}>{c.label}</Chip>)}</div>)}
        {!peek && m.tool && <ToolCard tool={m.tool} markets={markets} top={top} />}
        {!peek && m.alert && <AlertCard alert={m.alert} />}
      </div>
    </div>
  ));

  const chipRow = (
    <div className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]" aria-label="Suggestions">
      {suggest.map(([label, q]) => (
        <button key={label} type="button" onClick={() => run(q, label)} className="min-h-11 shrink-0 rounded-full border border-line-strong bg-surface px-3.5 text-xs font-medium text-muted hover:bg-hover hover:text-text">{label}</button>
      ))}
    </div>
  );
  const composer = (
    <form onSubmit={(e) => { e.preventDefault(); run(text); }} className="relative">
      {slashOpen && slashOpts.length > 0 && (
        <ul role="listbox" aria-label="Commands" className="absolute inset-x-0 bottom-full z-10 mb-2 overflow-hidden rounded-2xl border border-line-strong bg-raised p-1 shadow-card">
          {slashOpts.map((s) => (
            <li key={s.cmd} role="option" aria-selected={false}><button type="button" onClick={() => run(s.cmd, s.label)} className="flex w-full items-baseline gap-3 rounded-xl px-3 py-2 text-left hover:bg-hover">
              <span className="font-mono text-sm font-semibold text-accent">{s.cmd}</span><span className="truncate text-xs text-muted">{s.help}</span></button></li>
          ))}
        </ul>
      )}
      <div data-composer={home ? "home" : undefined} className={home ? "flex min-h-14 items-end gap-2 rounded-[28px] border-[1.5px] border-[color-mix(in_srgb,var(--muted)_45%,transparent)] bg-raised p-1.5 pl-4 shadow-card transition-[border-color,box-shadow] focus-within:border-accent focus-within:shadow-card" : "flex items-end gap-2 rounded-2xl border border-line-strong bg-surface p-1.5 shadow-card focus-within:border-accent"}>
        <label htmlFor={`ask-${variant}`} className="sr-only">Ask the assistant</label>
        <textarea id={`ask-${variant}`} data-ask rows={1} value={text} onChange={(e) => setText(e.target.value)} maxLength={600}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); run(slashOpen && slashOpts.length === 1 ? slashOpts[0].cmd : text); } }}
          placeholder={home ? (hereM ? `Try: vacant houses in ${hereM.name} with back taxes` : ASK_PLACEHOLDER) : deal ? "Ask, or / for tools" : hereM ? `Search ${hereM.name}…` : "Ask or search deals…"}
          className={`max-h-40 flex-1 resize-none bg-transparent px-2 py-2 text-base text-text placeholder:text-faint focus:outline-none ${home ? "min-h-12" : "min-h-11"}`} />
        {home ? (
          <button type="submit" disabled={!text.trim()} aria-label="Send" className="grid size-11 shrink-0 place-items-center rounded-full bg-text text-lg font-bold text-bg transition hover:opacity-85 disabled:opacity-25">↑</button>
        ) : <Button type="submit" disabled={!text.trim()} aria-label="Send" className="min-h-11 px-3">↑</Button>}
      </div>
    </form>
  );
  const foot = (
    <div className="mt-1.5 flex items-center justify-between gap-3 px-1 text-[11px] text-faint">
      <span>{home ? <>{PREVIEW}. Searches run on real public records. </> : null}<span className="num font-semibold text-muted">{Math.round(w.balance)}</span> free credits · only Deal Alerts use them</span>
      {msgs.length > 0 && !peek && <button type="button" onClick={() => newChat()} className="shrink-0 hover:text-text">{home ? "New chat" : "Clear chat"}</button>}
    </div>
  );


  // Home: a chat window that fills the box the hero gives it. Only the thread scrolls; the composer stays pinned.
  if (home) return (
    <div className="flex h-full min-h-0 flex-col" data-home={empty ? "empty" : "chat"}>
      <div className="relative min-h-0 flex-1">
        <div ref={scroller} onScroll={onScroll} data-scroller className="h-full space-y-4 overflow-y-auto overscroll-contain px-1 pb-3 pt-1 [scrollbar-gutter:stable]" aria-live="polite">
          {empty ? (
            <div className="flex min-h-full flex-col justify-start gap-1">
              {hero}
              {!!prompts?.length && (
                <ul className="grid gap-2 sm:grid-cols-2" aria-label="Try asking">
                  {prompts.map((p) => (
                    <li key={p.label}><button type="button" onClick={() => run(p.q, p.label)} className="h-full w-full rounded-2xl border border-line bg-bg/60 px-3.5 py-2.5 text-left transition hover:border-line-strong hover:bg-hover">
                      <span className="block text-sm font-semibold">{p.label}</span>{p.sub && <span className="block text-xs text-muted">{p.sub}</span>}</button></li>
                  ))}
                </ul>
              )}
            </div>
          ) : thread}
          <div ref={end} />
        </div>
        {jump}
      </div>
      <div className="shrink-0 border-t border-line pt-3">{!empty && chipRow}{composer}{foot}</div>
    </div>
  );

  return (
    <div className={page ? "mx-auto flex h-[calc(100dvh-11rem)] min-h-[24rem] max-w-3xl flex-col max-md:h-[calc(100dvh-var(--tabh)-10rem)]" : "flex min-h-0 flex-1 flex-col"}>
      <div className="relative min-h-0 flex-1">
      <div ref={scroller} onScroll={onScroll} data-scroller className={`h-full space-y-4 ${peek && !shown.length ? "" : "overflow-y-auto overscroll-contain"} ${page ? "px-1 pb-3" : peek && !shown.length ? "" : "px-5 py-4 max-md:px-4 max-md:py-3"}`} aria-live="polite">
        {empty && !peek && (
          <div className="rounded-2xl border border-line bg-surface p-5 text-center">
            <div aria-hidden className="mx-auto mb-2 grid size-10 place-items-center rounded-2xl bg-accent-soft text-lg text-accent">✦</div>
            <p className="font-semibold">{deal ? `Working ${deal.addr}?` : hereM ? `Searching ${hereM.name}?` : "What are you looking for?"}</p>
            <p className="mt-1 text-sm text-muted">Type what you want in plain English, <b>/</b> for tools, or open 🔔 Alerts to get new hot leads on a schedule. {PREVIEW}: searches work by keywords on real records. You have {STARTER_CREDITS} free credits for when it launches.</p>
          </div>
        )}
        {thread}
        <div ref={end} />
      </div>
      {jump}
      </div>
      <div className={page ? "shrink-0 border-t border-line pb-2 pt-3" : "border-t border-line px-5 pb-4 pt-3 max-md:px-3 max-md:pb-3 max-md:pt-2"}>
        {chipRow}{composer}{foot}
      </div>
    </div>
  );
}

/** A deal from a chat result, as tool context (offer prefill, pipeline, buyers). */
function dealCtx(r: Row, m: AMarket): DealCtx {
  return { mk: m.key, id: r.id, addr: r.a || "Address not listed", place: `${m.name}, ${m.st}`, score: r.s, value: r.v, owed: r.w, owner: r.o };
}
/** Opens a tool inline in the chat for one deal card, the same replies runQuery gives on a deal page. */
export function dealTool(kind: "offer" | "pipeline" | "buyers", r: Row, m: AMarket) {
  const d = dealCtx(r, m);
  const label = kind === "offer" ? "What should I offer" : kind === "pipeline" ? "Save this deal" : "Who buys here";
  let reply: Msg;
  if (kind === "offer") reply = say(`Here's the offer calculator for ${d.addr}. I started from the county's value estimate${d.value ? ` ($${d.value.toLocaleString("en-US")})` : ""}, which is usually below market, so treat this as a safe first offer.`, { tool: { kind: "offer", deal: d } });
  else if (kind === "pipeline") {
    if (!pipeline.get().some((x) => x.mk === d.mk && x.id === d.id))
      pipeline.set((l) => [{ mk: d.mk, id: d.id, addr: d.addr, place: d.place, score: d.score, stage: "New", at: Date.now() }, ...l]);
    reply = say(`${d.addr} is in your pipeline. Here's where it stands.`, { tool: { kind: "pipeline", deal: d } });
  } else reply = say(`Here are the most active cash buyers in ${m.name}, from public deed records, for ${d.addr}.`, { tool: { kind: "buyers", mk: m.key, deal: d } });
  chat.set((l) => [...l, { id: uid(), role: "user" as const, text: `${label} · ${d.addr}` }, reply].slice(-40));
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

type Buyer = { name?: string; buys?: number; typical?: number; last?: string; mail?: string };
function SwitchCard({ mk, markets }: { mk: string; markets: AMarket[] }) {
  const m = markets.find((x) => x.key === mk); if (!m) return null;
  return (
    <div data-card="switch" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-accent/30 bg-accent-soft px-3.5 py-2.5 text-sm">
      <span aria-hidden className="grid size-6 place-items-center rounded-full bg-accent text-xs text-accent-ink">✓</span>
      <span>Market: <b>{m.name}, {m.st}</b></span><span className="num text-muted">{m.listed ? `${m.listed.toLocaleString("en-US")} ranked deals` : "records not available yet"}</span>
      <Link href={`/m/${m.key}`} className="ml-auto text-xs font-semibold text-accent hover:underline">Open market →</Link>
    </div>
  );
}

/** Assistant reply text. A buyer reply follows the market its list is for, so a market whose list comes from
 *  recent_buyers.json (no public price) is not described as cash buyers. */
function BuyerText({ m, markets, peek }: { m: Msg; markets: AMarket[]; peek: boolean }) {
  const live = activeMarket.use();
  const tool = m.tool?.kind === "buyers" ? m.tool : undefined;
  const mk = tool ? (tool.follow && live ? live : tool.mk ?? tool.deal?.mk) : undefined;
  const src = useBuyerSource(mk);
  return <p className={peek ? "line-clamp-2" : "whitespace-pre-wrap"}>{tool ? buyerReplyText(m.text, src, mk, markets) : m.text}</p>;
}

export function ToolCard({ tool, markets, top }: { tool: NonNullable<Msg["tool"]>; markets: AMarket[]; top?: TopDeal[] }) {
  const live = activeMarket.use(), bmk = tool.follow && live ? live : tool.mk;
  const head = (title: string, href: string) => (
    <div className="mb-2 flex items-center justify-between gap-2"><span className="text-sm font-semibold">{title}</span><Link href={href} className="shrink-0 text-xs font-medium text-accent hover:underline">Open full page →</Link></div>
  );
  const box = "rounded-2xl border border-accent/25 bg-raised p-3 shadow-card";
  if (tool.kind === "offer") return <div className={box} data-tool="offer">{head(tool.deal ? `Offer · ${tool.deal.addr}` : "Offer calculator", "/tools/offer")}<OfferCalc compact arv={tool.deal?.value} /></div>;
  if (tool.kind === "buyers") return <BuyersTool box={box} mk={bmk!} name={markets.find((m) => m.key === bmk)?.name ?? ""} head={head} />;
  if (tool.kind === "pipeline") return <div className={box} data-tool="pipeline">{head("Saved deals", "/tools/pipeline")}<PipeMini deal={tool.deal} mk={live} markets={markets} /></div>;
  if (tool.kind === "deals") return <div className={box} data-tool="deals">{head("Top deals", "/deals")}{top?.length ? <div className="grid gap-3 md:grid-cols-2">{top.slice(0, 4).map((r) => <LeadCard key={r.mk + r.id} row={r} market={r.mk} marketName={r.name} />)}</div> : <p className="text-sm text-muted">The highest-scored deals in every market, ranked from public records.</p>}</div>;
  return <div className={box} data-tool="markets">{head("Markets", "/m")}<div className="flex flex-wrap gap-1.5">{markets.filter((m) => m.listed).slice(0, 14).map((m) => <Link key={m.key} href={`/m/${m.key}`}><Chip>{m.name}</Chip></Link>)}</div></div>;
}

type RecentBuyers = { label?: string; note?: string; buyers: Buyer[] };

/** Lead card / chat buyer section. buyers.json first; when it is empty and data/<m>/recent_buyers.json exists (S2a),
 *  that list is shown under its own label and note, with no price. */
function BuyersTool({ box, mk, name, head }: { box: string; mk: string; name: string; head: (title: string, href: string) => ReactNode }) {
  const [data, setData] = useState<{ mk: string; list: Buyer[]; recent: RecentBuyers | null } | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/data/${mk}/buyers.json`).then((r) => (r.ok ? r.json() : [])).catch(() => []).then(async (j) => {
      const list: Buyer[] = Array.isArray(j) ? j : [];
      let recent: RecentBuyers | null = null;
      if (!list.length) {
        recent = await fetch(`/data/${mk}/recent_buyers.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
        if (!recent || !Array.isArray(recent.buyers) || !recent.buyers.length) recent = null;
      }
      if (live) setData({ mk, list, recent });
    });
    return () => { live = false; };
  }, [mk]);
  const d = data?.mk === mk ? data : null, recent = d?.recent ?? null;
  const title = recent ? `${recent.label || "Recent entity buyers (price not public)"} · ${name}` : `Cash buyers · ${name}`;
  return (
    <div className={box} data-tool="buyers">{head(title, `/tools/buyers?m=${mk}`)}
      {!d ? <Skeleton className="h-24" /> : d.list.length ? (
        <ul className="divide-y divide-line text-sm">
          {d.list.slice(0, 6).map((b, i) => <li key={i} className="flex items-baseline justify-between gap-3 py-1.5"><span className="min-w-0 truncate font-medium">{b.name}</span><span className="shrink-0 text-xs text-muted num">{b.buys} buys{b.typical ? ` · ~$${Math.round(b.typical / 1000)}K` : ""}</span></li>)}
        </ul>
      ) : recent ? (
        <div>
          {recent.note && <p className="mb-1 text-xs text-muted">{recent.note}</p>}
          <ul className="divide-y divide-line text-sm">
            {recent.buyers.slice(0, 6).map((b, i) => (
              <li key={i} className="flex items-baseline justify-between gap-3 py-1.5">
                <span className="min-w-0"><span className="block truncate font-medium">{b.name}</span>{b.mail && <span className="block truncate text-xs text-muted">{b.mail}</span>}</span>
                <span className="shrink-0 text-right text-xs text-muted num">{b.buys} buys{b.last && <span className="block">last {b.last}</span>}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="text-sm text-muted">No buyer list for this market yet. We list buyers where the county publishes sale records we can read.</p>}
    </div>
  );
}

function PipeMini({ deal, mk, markets }: { deal?: DealCtx; mk?: string; markets: AMarket[] }) {
  const all = pipeline.use(), here = mk ? all.filter((x) => x.mk === mk) : [];
  const items = mk ? [...here, ...all.filter((x) => x.mk !== mk)] : all, mName = markets.find((x) => x.key === mk)?.name;
  return (
    <div className="space-y-2">
      {deal && <PipelineButton mk={deal.mk} id={deal.id} addr={deal.addr} place={deal.place} score={deal.score} compact />}
      {mName && all.length > 0 && <p className="text-xs text-muted">{here.length} of {all.length} saved deals are in {mName}{here.length ? "; they're listed first" : ""}.</p>}
      {items.length ? (
        <ul className="divide-y divide-line text-sm">{items.slice(0, 5).map((x) => <li key={x.mk + x.id} className="flex justify-between gap-3 py-1.5"><Link href={`/m/${x.mk}/${x.id}`} className="min-w-0 truncate font-medium hover:text-accent">{x.addr}</Link><span className="shrink-0 text-xs text-muted">{x.stage}</span></li>)}</ul>
      ) : <p className="text-sm text-muted">Nothing saved yet. On any deal, ask me to “add to pipeline”.</p>}
    </div>
  );
}

function Results({ spec, markets, onChange, actions = false }: { spec: FilterSpec; markets: AMarket[]; onChange: (s: FilterSpec) => void; actions?: boolean }) {
  const m = markets.find((x) => x.key === spec.market);
  const [data, setData] = useState<{ mk: string; rows: Row[] } | null>(null);
  useEffect(() => { if (m) loadRows(m.key).then((rows) => setData({ mk: m.key, rows })); }, [m]);
  const chips = chipsFor(spec, markets);
  const rows = m && data?.mk === m.key ? applySpec(data.rows, spec, m.sigs) : null;
  // Any chip change (add, remove, market) re-filters the real rows above; this makes the change visible: the results
  // scroll into view, the list flashes and the count animates ("12 → 7 deals").
  const box = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null), sig = JSON.stringify(spec), count = rows?.length ?? null;
  const seen = useRef<{ sig: string; count: number | null }>({ sig, count: null });
  const [delta, setDelta] = useState<{ from: number; to: number; k: number } | null>(null), bump = useRef(0);
  useEffect(() => {
    if (count === null) return;
    const was = seen.current; seen.current = { sig, count };
    if (was.sig === sig || was.count === null) return;
    const k = ++bump.current;
    const t1 = window.setTimeout(() => { setDelta({ from: was.count!, to: count, k }); revealIn(box.current, "start"); }, 30);
    const t2 = window.setTimeout(() => setDelta((d) => (d?.k === k ? null : d)), 3200);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [sig, count]);
  const add: [string, FilterSpec | null][] = m ? [
    ["Hot only", spec.severity === "hot" ? null : { ...spec, severity: "hot" }],
    ["Top 10", spec.limit === 10 ? null : { ...spec, limit: 10 }],
    ["Owes the most", spec.sort === "owed" ? null : { ...spec, sort: "owed" }],
    ["Vacant", spec.signals?.includes("vacant") ? null : { ...spec, signals: [...(spec.signals ?? []), "vacant"] }],
  ] : [];
  return (
    <div ref={box} className="scroll-mt-20 rounded-2xl border border-line bg-bg/40 p-3" data-results>
      {m && actions && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-sm" data-card="market">
          <b>{m.name}, {m.st}</b><span className="num text-muted">{m.listed.toLocaleString("en-US")} ranked deals</span>
          {m.sigs.slice(0, 4).map((s) => <Chip key={s}>{s}</Chip>)}
          <Link href={`/m/${m.key}`} className="-my-2 ml-auto inline-flex min-h-11 items-center text-xs font-medium text-accent hover:underline">Open market →</Link>
        </div>
      )}
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center gap-2 rounded-xl bg-bg/90 px-1 py-1.5 backdrop-blur" aria-label="Filters">
        {count !== null && <span key={delta?.k ?? "n"} className={`num rounded-full px-2.5 py-1 text-xs font-semibold ${delta ? "count-pop bg-accent text-accent-ink" : "bg-hover text-muted"}`} aria-live="polite" data-count>
          {delta ? countChange(delta.from, delta.to) : `${count} deal${count === 1 ? "" : "s"}`}</span>}
        {chips.map((c) => (
          <button key={c.key} type="button" onClick={() => onChange(removeChip(spec, c.key as ChipKey))} aria-label={`Remove filter ${c.label}`}
            className="inline-flex h-11 items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-3 text-sm font-medium text-accent hover:brightness-110">
            {c.label}<span aria-hidden>×</span>
          </button>
        ))}
        {!chips.length && <span className="text-sm text-muted">No filters left.</span>}
        {add.map(([label, next]) => next && (
          <button key={label} type="button" onClick={() => onChange(next)} aria-label={`Add filter ${label}`} data-add={label}
            className="inline-flex h-11 items-center gap-1 rounded-full border border-dashed border-line-strong px-3 text-sm font-medium text-muted hover:border-accent hover:text-accent">+ {label}</button>
        ))}
      </div>
      {!m ? (
        <div className="mt-3 text-sm text-muted">Pick a market to search:
          <div className="mt-2 flex flex-wrap gap-1.5">{markets.filter((x) => x.listed).slice(0, 12).map((x) => <button key={x.key} type="button" onClick={() => onChange({ ...spec, market: x.key })}><Chip>{x.name}</Chip></button>)}</div>
        </div>
      ) : !rows ? <div className="mt-3 grid gap-3 md:grid-cols-2"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
        : !rows.length ? <p className="mt-3 text-sm text-muted">No deals match. Remove a filter to widen the search.</p>
        : (<>
          <div ref={list} className="mt-3 grid gap-3 md:grid-cols-2">{rows.map((r) => actions ? (
            <div key={r.id} className="min-w-0 space-y-1.5" data-card="deal">
              <LeadCard row={r} market={m.key} />
              <div className="flex flex-wrap gap-1.5 px-1">{(["offer", "buyers", "pipeline"] as const).map((k) => (
                <button key={k} type="button" onClick={() => dealTool(k, r, m)} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full border border-line-strong px-2.5 text-xs font-medium text-muted hover:bg-hover hover:text-text">
                  {k === "offer" ? "＄ What to offer" : k === "buyers" ? "☰ Who buys here" : "▤ Save"}</button>))}</div>
            </div>
          ) : <LeadCard key={r.id} row={r} market={m.key} />)}</div>
          <Link href={`/m/${m.key}`} className="mt-3 inline-block text-sm font-medium text-accent hover:underline">Open the full {m.name} list →</Link>
        </>)}
    </div>
  );
}
