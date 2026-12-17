"use client";
import { useSyncExternalStore } from "react";
import type { FilterSpec } from "./assistant.ts";
import type { Row } from "./types.ts";
import { localStore } from "./local.ts";

// Shared state for the assistant panel, the market list and the tools. Browser only; no model, no server.

/** A small in-memory store (resets on reload). */
function memStore<T>(initial: T) {
  let v = initial;
  const subs = new Set<() => void>();
  const get = () => v;
  const set = (n: T | ((p: T) => T)) => { v = typeof n === "function" ? (n as (p: T) => T)(v) : n; subs.forEach((f) => f()); };
  const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
  const use = () => useSyncExternalStore(subscribe, get, () => initial);
  return { get, set, use };
}

/** What is on screen, so the assistant can offer tools with the right context. */
export type DealCtx = { mk: string; id: string; addr: string; place: string; score: number; value: number; owed: number; owner: string };
export type Ctx = { mk?: string; deal?: DealCtx };
export const context = memStore<Ctx>({});

/** Assistant filters applied to a market's real list, per market. */
export const specs = memStore<Record<string, FilterSpec>>({});
export const setSpec = (mk: string, spec: FilterSpec | null) => specs.set((s) => { const n = { ...s }; if (spec) n[mk] = spec; else delete n[mk]; return n; });

export type ToolKind = "offer" | "buyers" | "pipeline" | "deals" | "markets";
export type AlertItem = { mk: string; place: string; id: string; a: string; z: string; s: number; v: number; chip: string };
export type Msg = { id: string; role: "user" | "assistant"; text: string; spec?: FilterSpec | null; tool?: { kind: ToolKind; mk?: string; deal?: DealCtx; follow?: boolean };
  /** Market keys to choose from (ambiguous or unknown market names). */ pick?: string[];
  /** FS-4: show an All markets link to /m after the picks (unknown market names). */ allMarkets?: boolean;
  /** The market the assistant just switched to (confirmation card). */ switched?: string;
  alert?: { at: number; items: AlertItem[]; cost: number; total: number; left: number } };
export const chat = localStore<Msg[]>("sfd_chat", []);

/** Panel: open is null until the person chooses, so market and deal pages can open it by default. */
export const panel = localStore<{ open: boolean | null; w: number; full: boolean; mode?: "chat" | "alerts" }>("sfd_panel", { open: null, w: 480, full: false, mode: "chat" });
export const setMode = (mode: "chat" | "alerts") => panel.set((p) => ({ ...p, mode }));

/** Ask the assistant from anywhere (command bar, deal page buttons). */
export const ask = (text: string) => window.dispatchEvent(new CustomEvent("sfd:ask", { detail: text }));
export const openTool = (kind: ToolKind) => window.dispatchEvent(new CustomEvent("sfd:tool", { detail: kind }));

const rowsCache = new Map<string, Promise<Row[]>>();
/** One market's full compact list (real records), fetched once per page load. */
export const loadRows = (mk: string): Promise<Row[]> =>
  rowsCache.get(mk) ?? rowsCache.set(mk, fetch(`/d/${mk}.json`).then((r) => (r.ok ? r.json() : [])).catch(() => [])).get(mk)!;

/** The active market, in one place: the nav switcher, the assistant, tool cards and the Recent row all read this.
 *  Market pages (/m/<key>) set it from the URL; the assistant sets it when asked to switch. */
export const activeMarket = localStore<string>("sfd_market", "");
export const recentMarkets = localStore<string[]>("sfd_recent_markets", []);
export const favMarkets = localStore<string[]>("sfd_fav_markets", []);
export function selectMarket(key: string) {
  if (!key) return;
  if (activeMarket.get() !== key) activeMarket.set(key);
  const r = recentMarkets.get(); if (r[0] !== key) recentMarkets.set([key, ...r.filter((k) => k !== key)].slice(0, 4));
  const c = context.get(); if (c.mk !== key && !c.deal) context.set({ ...c, mk: key });
}
