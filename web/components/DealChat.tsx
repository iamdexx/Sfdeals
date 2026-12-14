"use client";
import { useEffect, useRef, useState } from "react";
import { PREVIEW, ToolCard, type AMarket } from "@/components/Assistant.tsx";
import { useHydrated } from "@/lib/history.ts";
import { localStore } from "@/lib/local.ts";
import { DEAL_PROMPTS, dossierRows, routeDeal, signalDate, signalWord, situation, type Dossier } from "@/lib/dealchat.ts";
import { atBottom, isAppend, revealIn } from "@/lib/reveal.ts";
import { buyerReplyText, useBuyerSource } from "@/lib/buyers.ts";

// A chat scoped to one property. Own thread per deal (sfd_deal_chats, keyed market/lead), separate from homepage chats.
type DMsg = { id: string; role: "user" | "assistant"; text: string; card?: "dossier" | "offer" | "buyers" | "situation" };
type DThread = { addr: string; at: number; msgs: DMsg[] };
export const dealChats = localStore<Record<string, DThread>>("sfd_deal_chats", {});
const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()));
export const DEAL_ASK = "sfd:deal-ask";
const opener = (d: Dossier): DMsg[] => [{ id: "dossier", role: "assistant", text: `Here's what we have on ${d.addr || "this property"}. Ask me about it.`, card: "dossier" }];

export function DealAskButton({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(DEAL_ASK, { detail: q }))}
      className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl border border-accent/40 bg-accent-soft px-4 text-sm font-semibold text-accent hover:brightness-110">
      <span aria-hidden>✦</span>{children}
    </button>
  );
}

function Dossier({ d }: { d: Dossier }) {
  const sigs = d.signals.filter((s) => s.sev !== "tag");
  return (
    <div className="rounded-2xl border border-line bg-surface p-3 text-sm" data-card="dossier">
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">{dossierRows(d).map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="num text-right font-medium">{v}</dd></div>)}</dl>
      {sigs.length > 0 && (
        <div className="mt-3 border-t border-line pt-2"><p className="text-xs font-semibold uppercase tracking-wide text-faint">Public records</p>
          <ul className="mt-1 space-y-1">{sigs.map((s, i) => { const when = signalDate(s); return <li key={i} className="flex justify-between gap-3"><span>{signalWord(s.label)}</span><span className="num shrink-0 text-muted">{when}</span></li>; })}</ul></div>
      )}
    </div>
  );
}

/** Deal chat message text; a buyers reply uses no-price wording when the market's list comes from recent_buyers.json. */
function DealMsgText({ m, mk, market }: { m: DMsg; mk: string; market: AMarket }) {
  const src = useBuyerSource(m.card === "buyers" ? mk : undefined);
  return <p className="whitespace-pre-wrap">{m.card === "buyers" ? buyerReplyText(m.text, src, mk, [market]) : m.text}</p>;
}

export function DealChat({ d, market }: { d: Dossier; market: AMarket }) {
  const key = `${d.mk}/${d.id}`, all = dealChats.use(), hydrated = useHydrated();
  const msgs = all[key]?.msgs ?? opener(d);
  const [text, setText] = useState(""), [open, setOpen] = useState(false), [away, setAway] = useState(false);
  const sc = useRef<HTMLDivElement>(null), lastId = useRef<string | null | undefined>(undefined);
  const ctx = { mk: d.mk, id: d.id, addr: d.addr, place: d.place, score: d.score, value: d.value, owed: d.owed, owner: d.owner };
  const save = (next: DMsg[]) => dealChats.set((m) => ({ ...m, [key]: { addr: d.addr, at: Date.now(), msgs: next.slice(-40) } }));
  const ask = (q: string) => {
    q = q.trim(); if (!q) return; setText("");
    if (!window.matchMedia?.("(min-width: 1024px)").matches) setOpen(true); // phones: open the sheet; desktop panel is always open
    const i = routeDeal(q), u: DMsg = { id: uid(), role: "user", text: q };
    const r: DMsg = i === "offer" ? { id: uid(), role: "assistant", text: `Here's a starting offer for ${d.addr}, from the county's value estimate${d.value ? ` ($${d.value.toLocaleString("en-US")})` : ""}. County values usually run below market, so treat it as a safe first number and adjust.`, card: "offer" }
      : i === "buyers" ? { id: uid(), role: "assistant", text: `These companies bought the most property for cash in ${market.name} (deed records, market-wide; we can't narrow to this ZIP yet).`, card: "buyers" }
      : i === "situation" ? { id: uid(), role: "assistant", text: situation(d).join("\n"), card: "situation" }
      : i === "dossier" ? { id: uid(), role: "assistant", text: "Here's the property file again.", card: "dossier" }
      : { id: uid(), role: "assistant", text: "I can answer three things about this deal for now: a fair offer, who buys around here, and what the public records say about the owner's situation." };
    save([...(dealChats.get()[key]?.msgs ?? opener(d)), u, r]);
  };
  useEffect(() => { const on = (e: Event) => ask(String((e as CustomEvent).detail || "")); window.addEventListener(DEAL_ASK, on); return () => window.removeEventListener(DEAL_ASK, on); });
  useEffect(() => { // new reply: bring it into view inside the chat and flash it; a reload opens at the latest message
    if (!hydrated || !sc.current) return;
    const ids = msgs.map((m) => m.id), prev = lastId.current; lastId.current = ids[ids.length - 1];
    if (prev === lastId.current) return;
    const el = sc.current;
    if (!isAppend(prev, ids)) { const t0 = setTimeout(() => { el.scrollTop = el.scrollHeight; }, 30); return () => clearTimeout(t0); }
    const t = setTimeout(() => revealIn(el.querySelector(`[data-mid="${ids[ids.length - 1]}"]`), "start"), 60);
    return () => clearTimeout(t);
  }, [msgs, hydrated, open]);

  const body = (
    <div className="flex h-full min-h-0 flex-col" data-deal-chat>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 py-2">
        <p className="min-w-0 truncate text-sm font-semibold"><span aria-hidden className="text-accent">✦ </span>Ask about this deal</p>
        <div className="flex items-center gap-2 text-xs text-muted">
          {all[key] && <button type="button" onClick={() => dealChats.set((m) => { const n = { ...m }; delete n[key]; return n; })} className="hover:text-text">New chat</button>}
          <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-2 py-1 hover:bg-hover lg:hidden" aria-label="Close deal chat">✕</button>
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        <div ref={sc} data-scroller onScroll={() => { const el = sc.current; if (el) setAway(!atBottom(el)); }} className="h-full space-y-4 overflow-y-auto overscroll-contain px-3 py-3" aria-live="polite">
          {msgs.map((m) => m.role === "user" ? (
            <div key={m.id} className="flex justify-end"><p className="max-w-[85%] rounded-2xl rounded-br-md bg-accent px-3.5 py-2 text-sm text-accent-ink">{m.text}</p></div>
          ) : (
            <div key={m.id} data-mid={m.id} className="space-y-2">
              <div className="rounded-2xl rounded-bl-md border border-line bg-surface px-3.5 py-2.5 text-sm">
                <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-med">{PREVIEW}</p>
                <DealMsgText m={m} mk={d.mk} market={market} />
              </div>
              {m.card === "dossier" && <Dossier d={d} />}
              {m.card === "offer" && <ToolCard tool={{ kind: "offer", deal: ctx }} markets={[market]} />}
              {m.card === "buyers" && <ToolCard tool={{ kind: "buyers", mk: d.mk, deal: ctx }} markets={[market]} />}
            </div>
          ))}
        </div>
        {away && <button type="button" onClick={() => { sc.current?.scrollTo({ top: sc.current.scrollHeight, behavior: "smooth" }); setAway(false); }} className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full border border-line-strong bg-raised px-3 py-1 text-xs font-semibold shadow-card">↓ Jump to latest</button>}
      </div>
      <div className="shrink-0 border-t border-line p-2">
        <div className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 [scrollbar-width:none]" aria-label="Suggested questions">
          {DEAL_PROMPTS.map(([label, q]) => <button key={label} type="button" onClick={() => ask(q)} data-deal-prompt={label} className="min-h-11 shrink-0 rounded-full border border-line-strong bg-surface px-3.5 text-xs font-medium text-muted hover:bg-hover hover:text-text">{label}</button>)}
        </div>
        <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="flex items-end gap-2 rounded-2xl border border-line-strong bg-surface p-1.5 focus-within:border-accent">
          <label htmlFor="deal-ask" className="sr-only">Ask about this deal</label>
          <input id="deal-ask" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} placeholder="Ask about this property…" className="h-11 min-w-0 flex-1 bg-transparent px-2 text-base text-text placeholder:text-faint focus:outline-none md:text-sm" />
          <button type="submit" disabled={!text.trim()} aria-label="Send" className="grid size-11 place-items-center rounded-xl bg-accent text-accent-ink disabled:opacity-40">↑</button>
        </form>
      </div>
    </div>
  );
  return (
    <>
      <aside aria-label="Deal chat" className="sticky top-20 hidden h-[calc(100dvh-7rem)] min-h-[26rem] overflow-hidden rounded-[1.25rem] border border-line bg-bg/70 shadow-card lg:block">{body}</aside>
      <div className="lg:hidden">
        {open ? (
          <div className="fixed inset-x-0 bottom-[var(--tabh)] z-40 h-[80dvh] overflow-hidden rounded-t-3xl border border-line bg-bg shadow-[0_-20px_60px_-20px_rgba(0,0,0,.4)]" role="dialog" aria-label="Deal chat">{body}</div>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className="fixed inset-x-3 bottom-[calc(var(--tabh)+0.75rem)] z-40 flex items-center gap-2 rounded-2xl border border-line-strong bg-raised px-4 py-3 text-left text-sm font-semibold shadow-card" data-deal-open>
            <span aria-hidden className="text-accent">✦</span>Ask about this deal<span className="ml-auto text-xs font-normal text-muted">{all[key] ? `${all[key].msgs.length} messages` : "Preview"}</span>
          </button>
        )}
      </div>
    </>
  );
}
