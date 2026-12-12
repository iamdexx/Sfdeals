// Homepage pitch copy. All options live here; change HEADLINE / SUBHEAD to swap what ships (one-line change).
// Numbers come from generated/pulse.json at build time. Never hard-code a stat here.

export type Stats = { markets: number; leads: number; scanned: number; feeds: number };
const fmt = (n: number) => n.toLocaleString("en-US");
const big = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")} million` : fmt(n));

/** Headline options. `lead` is plain, `hit` is the accented second half. */
export const HEADLINES = [
  { lead: "Find off-market deals", hit: "before the other investors in your city do." },
  { lead: "Distressed properties leave a paper trail.", hit: "We read it first." },
  { lead: "Stop driving for dollars.", hit: "The deals are already in public records." },
] as const;

export const SUBHEADS = [
  (s: Stats) => `AI scans ${big(s.scanned)} properties in public records across ${s.markets} metros, flags the owners showing real signs of distress, and ranks every lead so you call the right people first.`,
  (s: Stats) => `Tax defaults, code violations, vacancies and liens from ${fmt(s.feeds)} county and city feeds, scored and ranked every few hours. You get the list; you make the call.`,
] as const;

export const HEADLINE = HEADLINES[0];
export const SUBHEAD = SUBHEADS[0];

/** The one dominant call to action, and the line under it. */
export const CTA = "Show me today's hottest deals";
export const CTA_NOTE = "Free. No sign-up. Real addresses and owners.";

/** Composer invite and the example prompts under it (the 3-second test: obvious what to type). */
export const ASK_TITLE = "Ask for deals the way you'd ask a partner";
export const ASK_PLACEHOLDER = "Try: vacant houses in Dallas with back taxes";
