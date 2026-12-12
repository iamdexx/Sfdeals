"use client";
import { useSyncExternalStore } from "react";

// Tiny localStorage-backed stores (credits, chat history, pipeline). Same-tab updates notify subscribers; other tabs
// update through the storage event. The server render always sees the initial value.
export function localStore<T>(key: string, initial: T) {
  const subs = new Set<() => void>();
  let raw: string | null = null, cache: T = initial;
  const get = (): T => {
    if (typeof window === "undefined") return initial;
    let r: string | null = null;
    try { r = localStorage.getItem(key); } catch {}
    if (r !== raw) { raw = r; try { cache = r == null ? initial : (JSON.parse(r) as T); } catch { cache = initial; } }
    return cache;
  };
  const set = (v: T | ((prev: T) => T)) => {
    const next = typeof v === "function" ? (v as (p: T) => T)(get()) : v;
    try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
    subs.forEach((f) => f());
  };
  const subscribe = (f: () => void) => {
    subs.add(f);
    const onStorage = (e: StorageEvent) => { if (e.key === key) f(); };
    window.addEventListener("storage", onStorage);
    return () => { subs.delete(f); window.removeEventListener("storage", onStorage); };
  };
  const use = () => useSyncExternalStore(subscribe, get, () => initial);
  return { get, set, use };
}

export const STARTER_CREDITS = 100;
export type LedgerEntry = { at: number; credits: number; note: string };
export const wallet = localStore<{ balance: number; ledger: LedgerEntry[] }>("sfd_credits", { balance: STARTER_CREDITS, ledger: [] });
export function charge(credits: number, note: string) {
  wallet.set((w) => ({ balance: Math.max(0, +(w.balance - credits).toFixed(4)), ledger: [{ at: Date.now(), credits, note }, ...w.ledger].slice(0, 200) }));
}

export type Stage = "New" | "Contacted" | "Offer" | "Under contract";
export const STAGES: Stage[] = ["New", "Contacted", "Offer", "Under contract"];
export type PipeItem = { mk: string; id: string; addr: string; place: string; score: number; stage: Stage; at: number };
export const pipeline = localStore<PipeItem[]>("sfd_pipeline", []);
