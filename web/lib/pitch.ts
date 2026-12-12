// Homepage pitch copy. All options live here; change HEADLINE / SUBHEAD to swap what ships (one-line change).
// Numbers come from generated/pulse.json at build time. Never hard-code a stat here.
// The Workstation is a parked spec (docs/specs/custom-workstation.md), not built: copy that mentions it must say
// "soon" and show the Coming soon tag. The assistant is a keyword preview, so keep its preview label wherever it appears.

export type Stats = { markets: number; leads: number; scanned: number; feeds: number };
const fmt = (n: number) => n.toLocaleString("en-US");
const big = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")} million` : fmt(n));

/** `lead` is plain, `hit` is the accented part, `soon` shows a Coming soon tag after it. */
export type Headline = { lead: string; hit: string; soon: boolean };
export const HEADLINES: ((s: Stats) => Headline)[] = [
  (s) => ({ lead: `The AI that finds off-market deals in ${s.markets} markets,`, hit: "and soon builds your whole workspace around them.", soon: true }),
  (s) => ({ lead: "Ask for deals in plain English.", hit: `Get ranked off-market leads from ${s.markets} markets in seconds.`, soon: false }),
  (s) => ({ lead: "Other tools hand you a database.", hit: `SF Deals hands you the deal, in plain English, across ${s.markets} markets.`, soon: false }),
];

export const SUBHEADS: ((s: Stats) => string)[] = [
  (s) => `SF Deals scans ${big(s.scanned)} properties in public records across ${s.markets} metros, scores every owner on how likely they are to sell, and answers in plain English. Coming soon: an AI-built workstation with your own numbers, layout and pinned tools.`,
  (s) => `Type what you want, like “vacant houses in Dallas with back taxes”, and get real, ranked leads in three seconds. ${fmt(s.leads)} leads from ${fmt(s.feeds)} public-record feeds today. Your own AI-built workstation is next.`,
];

export const HEADLINE = HEADLINES[0];
export const SUBHEAD = SUBHEADS[0];

/** The one dominant call to action, and the line under it. */
export const CTA = "Show me today's hottest deals";
export const CTA_NOTE = "Free. No sign-up. Real addresses and owners.";

/** Composer invite and the example prompts under it (the 3-second test: obvious what to type). */
export const ASK_TITLE = "Ask for deals the way you'd ask a partner";
export const ASK_PLACEHOLDER = "Try: vacant houses in Dallas with back taxes";
