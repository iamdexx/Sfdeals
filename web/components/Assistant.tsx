"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Chip, LeadCard, Skeleton } from "@/components/ui.tsx";
import { applySpec, chipsFor, localParse, removeChip, type ChipKey, type FilterSpec } from "@/lib/assistant.ts";
import { charge, localStore, wallet, STARTER_CREDITS } from "@/lib/local.ts";
import type { Row } from "@/lib/types.ts";

export type AMarket = { key: string; name: string; st: string; listed: number; sigs: string[] };
type Msg = { id: string; role: "user" | "assistant"; text: string; spec?: FilterSpec | null; credits?: number; note?: string; error?: boolean };
const chat = localStore<Msg[]>("sfd_chat", []);
const rowsCache = new Map<string, Promise<Row[]>>();
const loadRows = (mk: string) => rowsCache.get(mk) ?? rowsCache.set(mk, fetch(`/d/${mk}.json`).then((r) => r.json()).catch(() => [])).get(mk)!;
const fmt = (c: number) => (c < 0.01 ? c.toFixed(4) : c.toFixed(2));
const SUGGEST = ["Give me the 10 hottest deals in Orange County", "Vacant houses in Philadelphia that owe the most", "How do I open a call with a motivated seller?"];

export function Assistant({ markets }: { markets: AMarket[] }) {
  const msgs = chat.use(), w = wallet.use();
  const [text, setText] = useState(""), [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null), started = useRef(false);

  async function send(q: string) {
    q = q.trim(); if (!q || busy) return;
    setText(""); setBusy(true);
    const history = chat.get().slice(-6).map((m) => ({ role: m.role, content: m.text }));
    chat.set((l) => [...l, { id: crypto.randomUUID(), role: "user" as const, text: q }].slice(-40));
    let reply: Msg;
    try {
      const res = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: q, history, balance: wallet.get().balance }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok) {
        charge(j.credits, q.slice(0, 60));
        reply = { id: crypto.randomUUID(), role: "assistant", text: j.answer || (j.filter ? "Here are the matching deals." : "…"), spec: j.filter, credits: j.credits };
      } else {
        const spec = j.offline ? localParse(q, markets) : null;
        reply = spec ? { id: crypto.randomUUID(), role: "assistant", text: "The AI is offline, so I read your request directly. No credits used.", spec, credits: 0 }
          : { id: crypto.randomUUID(), role: "assistant", text: j.error || "Something went wrong. Try again.", error: true };
      }
    } catch { reply = { id: crypto.randomUUID(), role: "assistant", text: "You seem to be offline. Try again when you're connected.", error: true }; }
    chat.set((l) => [...l, reply].slice(-40));
    setBusy(false);
  }
  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; });
  useEffect(() => { // ?q= from the command bar runs once
    if (started.current) return; started.current = true;
    const q = new URLSearchParams(location.search).get("q");
    if (q) { history.replaceState(null, "", "/assistant"); setTimeout(() => sendRef.current(q), 0); }
  }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs.length, busy]);
  const setSpec = (id: string, spec: FilterSpec) => chat.set((l) => l.map((m) => (m.id === id ? { ...m, spec } : m)));

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-8rem)] max-w-3xl flex-col">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold tracking-tight">Assistant</h1><p className="text-sm text-muted">Ask in plain English. Deal searches use our real records.</p></div>
        <div className="text-right text-sm"><div className="num font-semibold">{fmt(w.balance)} credits</div><div className="text-xs text-muted">1 credit = 1¢ of AI cost</div></div>
      </div>
      <div className="flex-1 space-y-5">
        {!msgs.length && (
          <div className="rounded-2xl border border-line bg-surface p-6 text-center shadow-card">
            <div aria-hidden className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-accent-soft text-xl text-accent">✦</div>
            <p className="font-semibold">What are you looking for?</p>
            <p className="mt-1 text-sm text-muted">You start with {STARTER_CREDITS} free credits. Most questions cost a small fraction of one credit.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">{SUGGEST.map((s) => <button key={s} type="button" onClick={() => send(s)} className="rounded-full border border-line-strong bg-surface px-3 py-1.5 text-sm hover:bg-hover">{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m) => m.role === "user" ? (
          <div key={m.id} className="flex justify-end"><p className="max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-accent-ink">{m.text}</p></div>
        ) : (
          <div key={m.id} className="space-y-3">
            <div className={`max-w-[92%] rounded-2xl rounded-bl-md border px-4 py-3 ${m.error ? "border-hot/30 bg-hot/10" : "border-line bg-surface"}`}>
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.credits != null && <p className="mt-1.5 text-xs text-faint num">{m.credits ? `Cost: ${fmt(m.credits)} credits` : "No credits used"}</p>}
            </div>
            {m.spec && <Results spec={m.spec} markets={markets} onChange={(s) => setSpec(m.id, s)} />}
          </div>
        ))}
        {busy && <div className="flex gap-2 px-2" aria-label="Thinking"><Skeleton className="h-3 w-3 rounded-full" /><Skeleton className="h-3 w-3 rounded-full" /><Skeleton className="h-3 w-3 rounded-full" /></div>}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(text); }} className="sticky bottom-0 mt-6 bg-gradient-to-t from-bg via-bg to-transparent pb-4 pt-4">
        <div className="flex items-end gap-2 rounded-2xl border border-line-strong bg-surface p-2 shadow-card focus-within:border-accent">
          <label htmlFor="ask" className="sr-only">Message the assistant</label>
          <textarea id="ask" rows={1} value={text} onChange={(e) => setText(e.target.value)} maxLength={600}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }}
            placeholder={w.balance > 0 ? "Ask anything, e.g. 10 hottest deals in Orange County" : "You're out of credits"}
            className="max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-base text-text placeholder:text-faint focus:outline-none" />
          <Button type="submit" disabled={busy || !text.trim()} aria-label="Send">Send</Button>
        </div>
        {msgs.length > 0 && <button type="button" onClick={() => chat.set([])} className="mt-2 text-xs text-muted hover:text-text">Clear conversation</button>}
      </form>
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
      ) : !m.listed ? (
        <p className="mt-3 text-sm text-muted">County records for {m.name} aren&apos;t available yet. <Link href="/m" className="text-accent hover:underline">Browse other markets</Link></p>
      ) : !rows ? (
        <div className="mt-3 grid gap-3 md:grid-cols-2"><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
      ) : (
        <>
          <p className="mt-3 text-sm text-muted num">{rows.length ? `${rows.length} ${rows.length === 1 ? "deal" : "deals"} in ${m.name}` : "No deals match. Remove a filter to widen the search."}</p>
          <div className="mt-2 grid gap-3 md:grid-cols-2">{rows.map((r) => <LeadCard key={r.id} row={r} market={m.key} marketName={`${m.name}, ${m.st}`} />)}</div>
        </>
      )}
    </div>
  );
}
