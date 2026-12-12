import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { Deal, Market, Pulse, Row } from "./types.ts";

// Server-side reads of the build-time data (scripts/prepare-data.mjs). Cached per process.
const GEN = path.join(process.cwd(), "generated");
const PUB = path.join(process.cwd(), "public", "d");
export type MarketFull = Market & { top: (Row & { mk: string })[] };
let markets: MarketFull[] | null = null;
const deals = new Map<string, Record<string, Deal>>();

export function getMarkets(): MarketFull[] {
  return (markets ??= JSON.parse(fs.readFileSync(path.join(GEN, "markets.json"), "utf8")));
}
export function getMarket(key: string): MarketFull | null {
  return getMarkets().find((m) => m.key === key) ?? null;
}
export function getRows(key: string): Row[] {
  try { return JSON.parse(fs.readFileSync(path.join(PUB, `${key}.json`), "utf8")); } catch { return []; }
}
export function getDeal(key: string, id: string): Deal | null {
  if (!getMarket(key)) return null;
  let d = deals.get(key);
  if (!d) { d = JSON.parse(fs.readFileSync(path.join(GEN, "deals", `${key}.json`), "utf8")) as Record<string, Deal>; deals.set(key, d); }
  return d[id] ?? null;
}

let pulse: Pulse | null = null;
/** Homepage pulse: real counts and the most recent public-record events, computed at build time. */
export function getPulse(): Pulse {
  return (pulse ??= JSON.parse(fs.readFileSync(path.join(GEN, "pulse.json"), "utf8")));
}
