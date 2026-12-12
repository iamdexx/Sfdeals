import type { Fact, Sev } from "./labels.ts";

/** One lead in a market list (public/d/<market>.json, compact so phones download little). */
export type Row = {
  id: string; a: string; z: string; o: string; s: number; v: number; w: number;
  sev: Sev; c: [string, Sev][]; f: number[];
};
export type Market = {
  key: string; name: string; st: string; count: number; hot: number; listed: number;
  updated: string; fresh: boolean; sigs: { label: string; n: number }[];
  hasValue: boolean; hasOwed: boolean;
};
export type Deal = {
  id: string; tag: string; addr: string; zip: string; city: string; county: string; owner: string; mail: string;
  absentee: string; landuse: string; units: number; sqft: number; year: number; value: number; sale: string;
  score: number; sev: Sev; chips: [string, Sev][];
  signals: { label: string; sev: Sev; facts: Fact[]; note: string; link: string }[];
  links: { label: string; href: string }[];
};
