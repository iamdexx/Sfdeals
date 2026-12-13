import type { Fact, Sev } from "./labels.ts";

/** One lead in a market list (public/d/<market>.json, compact so phones download little). */
export type Row = {
  id: string; a: string; z: string; o: string; s: number; v: number; w: number;
  sev: Sev; c: [string, Sev][]; f: number[];
};
export type Market = {
  key: string; name: string; st: string; count: number; hot: number; listed: number;
  updated: string; fresh: boolean; sigs: { label: string; n: number }[];
  /** Parked market (data/status.json status "blocked"): listed is 0 and it counts toward no totals. */
  blocked?: boolean;
  hasValue: boolean; hasOwed: boolean;
  /** Where the records come from, in the pipeline's own words (data/markets.json "sources"). */
  sources?: string;
};
export type Deal = {
  id: string; tag: string; addr: string; zip: string; city: string; county: string; owner: string; mail: string;
  absentee: string; landuse: string; units: number; sqft: number; year: number; value: number; sale: string;
  score: number; sev: Sev; chips: [string, Sev][];
  signals: { label: string; sev: Sev; facts: Fact[]; note: string; link: string }[];
  links: { label: string; href: string }[];
};
/** Build-time homepage stats (generated/pulse.json). Every number is counted from the pipeline output. */
export type PulseItem = { mk: string; name: string; st: string; id: string; a: string; z: string; s: number; sev: Sev; sig: string; at: number };
export type Pulse = {
  built: string; markets: number; leads: number; scanned: number; hot: number; feeds: number; feedsOk: number;
  recent7: number; recent30: number; refreshed24h: number; latest: string; feed: PulseItem[];
};
