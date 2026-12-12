"use client";
import { chat, type AlertItem, type Msg } from "./assist.ts";
import { localStore, wallet } from "./local.ts";
import type { Row } from "./types.ts";

// Deal Alerts (beta preview). No backend, no accounts, no push: it runs in this browser while the app is open, on open
// and on a timer. Each run takes REAL hot leads matching the preferences that weren't sent before (top N on the first
// run), posts them into the chat and spends 1 browser credit per deal, at most CAP per run.

export const CAP = 10, COST_PER_DEAL = 1;
export type Freq = "daily" | "weekly";
export type AlertPrefs = { on: boolean; metros: string[]; signals: string[]; min: number; max: number; places: string; freq: Freq; last: number };
export const DEFAULT_PREFS: AlertPrefs = { on: false, metros: [], signals: [], min: 0, max: 0, places: "", freq: "daily", last: 0 };
export const prefs = localStore<AlertPrefs>("sfd_alerts", DEFAULT_PREFS);
/** Lead ids already delivered (per market), so later runs only send new ones. */
export const seen = localStore<Record<string, string[]>>("sfd_alerts_seen", {});
export const ledger = localStore<{ used: number; runs: { at: number; deals: number; cost: number }[] }>("sfd_alerts_ledger", { used: 0, runs: [] });

export const PERIOD: Record<Freq, number> = { daily: 864e5, weekly: 7 * 864e5 };
export const nextDue = (p: AlertPrefs) => (p.last ? p.last + PERIOD[p.freq] : Date.now());
export const isDue = (p: AlertPrefs, now = Date.now()) => p.on && p.metros.length > 0 && now >= nextDue(p);

type Mkt = { key: string; name: string; st: string; sigs: string[] };
/** Pure matcher (tested): hot leads in the chosen metros that fit signals, price and places, best score first. */
export function matchLeads(rows: Row[], m: Mkt, p: Pick<AlertPrefs, "signals" | "min" | "max" | "places">): Row[] {
  const want = p.signals.map((s) => s.toLowerCase());
  const places = p.places.split(/[,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
  const zips = places.filter((x) => /^\d{5}$/.test(x)), words = places.filter((x) => !/^\d{5}$/.test(x));
  return rows.filter((r) => {
    if (r.sev !== "hot") return false;
    if (p.min && !(r.v >= p.min)) return false;
    if (p.max && !(r.v > 0 && r.v <= p.max)) return false;
    if (places.length && !(zips.includes(r.z) || words.some((w) => r.a.toLowerCase().includes(w) || m.name.toLowerCase().includes(w)))) return false;
    if (!want.length) return true;
    const labels = r.f.map((i) => (m.sigs[i] || "").toLowerCase());
    return want.some((w) => labels.some((l) => l && (l === w || l.includes(w))) || r.c.some(([t]) => t.toLowerCase().includes(w)));
  }).sort((a, b) => b.s - a.s);
}

let running = false;
const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()));

/** Runs one alert check if due (or `force`), posting a card into the chat. Returns the number of deals delivered. */
export async function deliverAlerts(markets: Mkt[], load: (mk: string) => Promise<Row[]>, force = false): Promise<number> {
  const p = prefs.get();
  if (running || !p.on || !p.metros.length || (!force && !isDue(p))) return 0;
  running = true;
  try {
    const now = Date.now(), bal = Math.floor(wallet.get().balance);
    const post = (m: Partial<Msg> & { text: string }) => chat.set((l) => [...l, { id: uid(), role: "assistant" as const, ...m }].slice(-40));
    if (bal < COST_PER_DEAL) {
      prefs.set((x) => ({ ...x, last: now }));
      post({ text: "Deal Alerts are paused: you're out of browser credits. No more alerts will be delivered." });
      return 0;
    }
    const first = !p.last, sent = seen.get();
    const found: AlertItem[] = [];
    for (const mk of p.metros) {
      const m = markets.find((x) => x.key === mk); if (!m) continue;
      const done = new Set(sent[mk] ?? []);
      for (const r of matchLeads(await load(mk), m, p)) if (!done.has(r.id)) found.push({ mk, place: `${m.name}, ${m.st}`, id: r.id, a: r.a, z: r.z, s: r.s, v: r.v, chip: r.c[0]?.[0] ?? "" });
    }
    found.sort((a, b) => b.s - a.s);
    const n = Math.min(CAP, found.length, Math.floor(bal / COST_PER_DEAL)), items = found.slice(0, n), cost = n * COST_PER_DEAL;
    prefs.set((x) => ({ ...x, last: now }));
    if (!n) { post({ text: first ? "Deal Alerts are on. No hot leads match your preferences right now; I'll check again on schedule while the app is open." : "Deal Alerts checked: no new hot leads match since the last check. No credits used." }); return 0; }
    seen.set((s) => { const out = { ...s }; for (const it of items) out[it.mk] = [...(out[it.mk] ?? []), it.id].slice(-5000); return out; });
    wallet.set((w) => ({ balance: Math.max(0, w.balance - cost) }));
    ledger.set((l) => ({ used: l.used + cost, runs: [...l.runs, { at: now, deals: n, cost }].slice(-50) }));
    post({ text: `${first ? "Your first Deal Alert: the top" : "Deal Alert:"} ${n} ${first ? "" : "new "}hot ${n === 1 ? "lead" : "leads"} matching your preferences.${found.length > n ? ` ${found.length - n} more match; they'll come in later runs.` : ""}`,
      alert: { at: now, items, cost, total: ledger.get().used, left: Math.floor(wallet.get().balance) } });
    return n;
  } finally { running = false; }
}
