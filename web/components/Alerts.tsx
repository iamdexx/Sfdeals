"use client";
import Link from "next/link";
import { useState } from "react";
import type { AMarket } from "@/components/Assistant.tsx";
import { Button } from "@/components/ui.tsx";
import { loadRows, panel, setMode, type Msg } from "@/lib/assist.ts";
import { CAP, COST_PER_DEAL, deliverAlerts, ledger, nextDue, prefs, type AlertPrefs } from "@/lib/alerts.ts";
import { wallet } from "@/lib/local.ts";

export const ALERTS_PREVIEW = "Preview: Deal Alerts are a beta that only runs while SF Deals is open. The assistant isn't connected yet, and credits live in this browser only.";

/** Chat | Alerts switch shown in the panel header and on the assistant page. */
export function ModeTabs() {
  const mode = panel.use().mode ?? "chat";
  const tab = (m: "chat" | "alerts", label: string) => (
    <button type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
      className={`h-11 rounded-lg px-3 text-xs font-semibold transition ${mode === m ? "bg-surface text-text shadow-card" : "text-muted hover:text-text"}`}>{label}</button>
  );
  return <div role="tablist" aria-label="Assistant mode" className="flex rounded-xl bg-hover p-0.5">{tab("chat", "Chat")}{tab("alerts", "🔔 Alerts")}</div>;
}

const when = (t: number) => new Date(t).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
const num = (s: string) => Math.max(0, Math.round(Number(s.replace(/[^\d.]/g, "")) || 0));

/** Deal Alerts preferences, saved in this browser. */
export function AlertsView({ markets }: { markets: AMarket[] }) {
  const p = prefs.use(), led = ledger.use(), w = wallet.use();
  const [busy, setBusy] = useState(false);
  const set = (v: Partial<AlertPrefs>) => prefs.set((x) => ({ ...x, ...v }));
  const live = markets.filter((m) => m.listed > 0);
  const chosen = live.filter((m) => p.metros.includes(m.key));
  const sigOpts = [...new Set(chosen.flatMap((m) => m.sigs.map((s) => s.toLowerCase())))].sort();
  const hasPrice = chosen.some((m) => m.val);
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const label = "text-xs font-semibold uppercase tracking-wide text-faint";
  const check = async () => { setBusy(true); await deliverAlerts(markets, loadRows, true); setBusy(false); setMode("chat"); };

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3" data-alerts>
      <p className="rounded-xl border border-med/30 bg-med/10 px-3 py-2 text-xs text-med">{ALERTS_PREVIEW}</p>
      <label className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2.5">
        <span><span className="block text-sm font-semibold">Deal Alerts</span><span className="text-xs text-muted">Best new hot leads, posted into this chat {p.freq === "weekly" ? "weekly" : "daily"}.</span></span>
        <input type="checkbox" checked={p.on} onChange={(e) => set({ on: e.target.checked })} aria-label="Deal Alerts on" className="size-5 accent-[var(--accent)]" />
      </label>

      <div>
        <div className={label}>Metros</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {chosen.map((m) => <button key={m.key} type="button" onClick={() => set({ metros: toggle(p.metros, m.key) })} aria-label={`Remove ${m.name}`} className="inline-flex h-7 items-center gap-1 rounded-full border border-accent/40 bg-accent-soft px-2.5 text-xs font-medium text-accent">{m.name}<span aria-hidden>×</span></button>)}
          <select aria-label="Add a metro" value="" onChange={(e) => e.target.value && set({ metros: [...p.metros, e.target.value] })}
            className="h-7 rounded-full border border-line-strong bg-surface px-2 text-xs text-muted focus:border-accent focus:outline-none">
            <option value="">+ Add metro</option>{live.filter((m) => !p.metros.includes(m.key)).map((m) => <option key={m.key} value={m.key}>{m.name}, {m.st}</option>)}
          </select>
        </div>
      </div>

      <div>
        <div className={label}>Distress signals</div>
        {!chosen.length ? <p className="mt-1 text-xs text-muted">Pick a metro to see its signals.</p> : (
          <div className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Signals">
            {sigOpts.map((s) => { const on = p.signals.includes(s); return (
              <button key={s} type="button" aria-pressed={on} onClick={() => set({ signals: toggle(p.signals, s) })}
                className={`h-11 rounded-full border px-3 text-xs font-medium ${on ? "border-accent bg-accent-soft text-accent" : "border-line-strong text-muted hover:bg-hover"}`}>{s[0].toUpperCase() + s.slice(1)}</button>); })}
          </div>
        )}
        <p className="mt-1 text-[11px] text-faint">None selected = any hot lead.</p>
      </div>

      <div>
        <div className={label}>Price range (assessed value)</div>
        {hasPrice ? (
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <input aria-label="Minimum value" inputMode="numeric" placeholder="Min $" value={p.min || ""} onChange={(e) => set({ min: num(e.target.value) })} className="h-11 rounded-lg border border-line-strong bg-surface px-3 text-sm focus:border-accent focus:outline-none" />
            <input aria-label="Maximum value" inputMode="numeric" placeholder="Max $" value={p.max || ""} onChange={(e) => set({ max: num(e.target.value) })} className="h-11 rounded-lg border border-line-strong bg-surface px-3 text-sm focus:border-accent focus:outline-none" />
          </div>
        ) : <p className="mt-1 text-xs text-muted">{chosen.length ? "Not available: these county records don't include property values." : "Pick a metro first."}</p>}
      </div>

      <label className="block"><span className={label}>Neighborhoods</span>
        <input value={p.places} onChange={(e) => set({ places: e.target.value })} placeholder="ZIPs or street/city words, comma-separated (optional)"
          className="mt-1.5 h-11 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm focus:border-accent focus:outline-none" />
      </label>

      <div>
        <div className={label}>Frequency</div>
        <div className="mt-1.5 flex gap-2">
          {(["daily", "weekly"] as const).map((f) => <button key={f} type="button" aria-pressed={p.freq === f} onClick={() => set({ freq: f })} className={`h-11 flex-1 rounded-lg border text-xs font-semibold capitalize ${p.freq === f ? "border-accent bg-accent-soft text-accent" : "border-line-strong text-muted"}`}>{f}</button>)}
        </div>
      </div>

      <div className="rounded-xl border border-line bg-bg/50 p-3 text-xs text-muted">
        <div className="flex justify-between"><span>Cost</span><b className="text-text">{COST_PER_DEAL} credit per deal · max {CAP} per run</b></div>
        <div className="mt-1 flex justify-between"><span>Alerts used</span><b className="num text-text" data-ledger>{led.used} credits</b></div>
        <div className="mt-1 flex justify-between"><span>Balance</span><b className="num text-text">{Math.floor(w.balance)} credits</b></div>
        <div className="mt-1 flex justify-between"><span>Next check</span><b className="text-text">{!p.on ? "Off" : !p.metros.length ? "Pick a metro" : p.last ? when(nextDue(p)) : "Now"}</b></div>
        {w.balance < 1 && <p className="mt-2 font-semibold text-hot">Out of credits: alerts are paused.</p>}
      </div>
      <Button className="w-full" disabled={!p.on || !p.metros.length || busy} onClick={check}>{busy ? "Checking…" : "Check now"}</Button>
    </div>
  );
}

/** An alert posted by the assistant: real deals only, each linking to its page, with the credit cost. */
export function AlertCard({ alert }: { alert: NonNullable<Msg["alert"]> }) {
  return (
    <div className="rounded-2xl border border-accent/30 bg-raised p-3 shadow-card" data-alert>
      <div className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold"><span>🔔 Deal Alert</span><span className="text-xs font-normal text-faint">{when(alert.at)}</span></div>
      <ul className="divide-y divide-line">
        {alert.items.map((it) => (
          <li key={it.mk + it.id}><Link href={`/m/${it.mk}/${it.id}`} className="flex items-center gap-3 py-2 hover:text-accent">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-hot/30 bg-hot/10 text-sm font-bold text-hot num">{it.s}</span>
            <span className="min-w-0"><span className="block truncate text-sm font-medium">{it.a || "Address not listed"}</span><span className="block truncate text-xs text-muted">{it.place} {it.z}{it.chip ? ` · ${it.chip}` : ""}</span></span>
          </Link></li>
        ))}
      </ul>
      <div className="mt-2 flex justify-between border-t border-line pt-2 text-[11px] text-muted">
        <span>Cost: <b className="text-text">{alert.cost} credits</b></span><span>Alerts used {alert.total} credits · {alert.left} left</span>
      </div>
    </div>
  );
}
