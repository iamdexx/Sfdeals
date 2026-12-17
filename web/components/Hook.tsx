"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { runQuery } from "@/components/Assistant.tsx";
import { activeMarket, loadRows } from "@/lib/assist.ts";
import { newChat } from "@/lib/history.ts";
import { ago, scoreBand, BAND_PIN } from "@/lib/labels.ts";
import { CTA, CTA_NOTE, HEADLINE, SUBHEAD, type Stats } from "@/lib/pitch.ts";
import type { Pulse, PulseItem, Row } from "@/lib/types.ts";

// The homepage hook: pitch, proof numbers and a live feed of real public-record events (generated/pulse.json).
// Every number here is counted at build time from the pipeline output.

const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;
const reduced = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Server HTML shows the real number; in the browser it counts up from 0 once (skipped for reduced motion). */
function CountUp({ value, ms = 1400 }: { value: number; ms?: number }) {
  const [v, setV] = useState(value);
  useIso(() => {
    if (reduced()) return;
    let raf = 0; const t0 = performance.now();
    const step = (t: number) => { const p = Math.min(1, (t - t0) / ms); setV(Math.round(value * (1 - Math.pow(1 - p, 3)))); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  const final = value.toLocaleString("en-US");
  return <span className="num inline-block text-left" style={{ minWidth: `${final.length * 0.62}em` }} data-final={value}>{v.toLocaleString("en-US")}</span>;
}

/** Markets the homepage feeds can switch to (key and display name only). */
export type FeedMarket = { key: string; name: string; st: string };
const noSub = () => () => {};
const TOP_N = 12; // same list length as the build-time "Hottest now" list

/** The market the header dropdown picked, once the page is interactive. "" on the server and during hydration, so the
 *  first paint is always the server-rendered default (all markets) and a saved market never causes a hydration mismatch. */
function usePickedMarket(markets: FeedMarket[]) {
  const act = activeMarket.use();
  const live = useSyncExternalStore(noSub, () => true, () => false);
  return live && act && markets.some((m) => m.key === act) ? act : "";
}

/** Top deals of one market from the same static file the Deals tab loads (/d/<market>.json, best first). */
function useMarketTop(mk: string) {
  const [got, setGot] = useState<{ mk: string; rows: Row[] } | null>(null);
  useEffect(() => {
    if (!mk) return;
    let on = true;
    loadRows(mk).then((rows) => { if (on) setGot({ mk, rows: rows.slice(0, TOP_N) }); });
    return () => { on = false; };
  }, [mk]);
  return { rows: got && got.mk === mk ? got.rows : null, loading: !!mk && !(got && got.mk === mk) };
}

const NOTE = "flex min-h-[19.5rem] items-center justify-center rounded-2xl border border-dashed border-line px-3 py-2.5 text-center text-sm text-muted";


export type HotItem = { mk: string; id: string; a: string; place: string; s: number; sev: string; sig: string; v: number };
const money = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : `${n}`);

/** Hottest now: the best-scored deal per market, in the same compact ticking card as the live-records feed. */
export function HotFeed({ items: base, markets = [] }: { items: HotItem[]; markets?: FeedMarket[] }) {
  const mk = usePickedMarket(markets), m = markets.find((x) => x.key === mk);
  const { rows, loading } = useMarketTop(mk);
  // No market picked: the build-time list (top deal per market). Market picked: that market's top deals.
  const items: HotItem[] = !mk || !m ? base : (rows ?? []).map((r) => ({ mk, id: r.id, a: r.a, place: `${m.name}, ${m.st}`, s: r.s, sev: r.sev, sig: r.c[0]?.[0] ?? "", v: r.v }));
  const note = loading ? "Loading…" : mk && rows && !rows.length ? `No hot leads in ${m?.name ?? "this market"} yet.` : "";
  const [i, setI] = useState(0), [seenMk, setSeenMk] = useState(mk);
  if (seenMk !== mk) { setSeenMk(mk); setI(0); } // restart the ticker at the top when the market changes
  useEffect(() => {
    if (reduced() || items.length <= 5) return;
    const t = setInterval(() => setI((x) => (x + 1) % items.length), 3400);
    return () => clearInterval(t);
  }, [items.length, mk]);
  const shown = Array.from({ length: Math.min(5, items.length) }, (_, k) => items[(i + k) % items.length]);
  return (
    <div className="relative h-full rounded-3xl border border-line bg-surface p-4 shadow-card" data-hot>
      <div className="flex min-h-8 items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-link"><span aria-hidden className="relative flex size-2"><span className="hk-dot absolute inline-flex size-full rounded-full bg-accent" /><span className="relative inline-flex size-2 rounded-full bg-accent" /></span>Hottest now</p>
        <Link href="/deals" className="-my-2 inline-flex min-h-11 items-center text-xs text-muted hover:text-text">See all →</Link>
      </div>
      <p className="mt-2 min-h-12 text-sm text-muted">{mk && m ? <>The top-scored deals in {m.name}, {m.st} right now, from {m.name}&apos;s public records.</> : <>The top-scored deal in each market right now, from {base.length} markets.</>}</p>
      {note ? <p className={`mt-3 ${NOTE}`} role="status">{note}</p> : <ul className="mt-3 space-y-2" aria-live="off">
        {shown.map((x, k) => (
          <li key={x.mk + x.id + (k === 0 ? i : "")} className={k === 0 ? "hk-in" : ""}>
            <Link href={`/m/${x.mk}/${x.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-raised px-3 py-2.5 transition hover:border-line-strong hover:bg-hover">
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl text-sm font-bold num ${BAND_PIN[scoreBand(x.s, x.sev)]}`} title="Seller score">{x.s}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-text">{x.a || "Address on file"}</span>
                <span className="block truncate text-xs text-faint">{x.sig ? `${x.sig} · ` : ""}{x.place}</span>
              </span>
              {x.v > 0 && <span className="shrink-0 text-right text-[11px] leading-tight text-faint"><b className="block text-xs text-text num">{money(x.v)}</b>county value</span>}
            </Link>
          </li>
        ))}
      </ul>}
    </div>
  );
}

export function Feed({ items: base, recent7, markets = [] }: { items: PulseItem[]; recent7: number; markets?: FeedMarket[] }) {
  const mk = usePickedMarket(markets), m = markets.find((x) => x.key === mk);
  const { rows, loading } = useMarketTop(mk);
  // No market picked: the build-time recent public-record events. Market picked: that market's top deals, same rows.
  const items: PulseItem[] = !mk || !m ? base : (rows ?? []).map((r) => ({ mk, name: m.name, st: m.st, id: r.id, a: r.a, z: r.z, s: r.s, sev: r.sev, sig: r.c[0]?.[0] ?? "", at: 0 }));
  const note = loading ? "Loading…" : mk && rows && !rows.length ? `No hot leads in ${m?.name ?? "this market"} yet.` : "";
  const [i, setI] = useState(0), [seenMk, setSeenMk] = useState(mk);
  if (seenMk !== mk) { setSeenMk(mk); setI(0); } // restart the ticker at the top when the market changes
  useEffect(() => {
    if (reduced() || items.length <= 5) return;
    const t = setInterval(() => setI((x) => (x + 1) % items.length), 2800);
    return () => clearInterval(t);
  }, [items.length, mk]);
  const shown = Array.from({ length: Math.min(5, items.length) }, (_, k) => items[(i + k) % items.length]);
  return (
    <div className="relative h-full rounded-3xl border border-line bg-surface p-4 shadow-card" data-feed>
      <div className="flex min-h-8 items-start justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-link">
          <span aria-hidden className="relative flex size-2"><span className="hk-dot absolute inline-flex size-full rounded-full bg-accent" /><span className="relative inline-flex size-2 rounded-full bg-accent" /></span>
          Live from public records
        </p>
        <Link href="/deals?pick=1" className="-my-2 inline-flex min-h-11 items-center text-xs text-muted hover:text-text">All markets →</Link>
      </div>
      <p className="mt-2 min-h-12 text-sm text-muted"><b className="text-lg text-text"><CountUp value={recent7} /></b> new code cases, tax notices and filings hit our records in the last 7 days.</p>
      {note ? <p className={`mt-3 ${NOTE}`} role="status">{note}</p> : <ul className="mt-3 space-y-2" aria-live="off">
        {shown.map((x, k) => (
          <li key={x.mk + x.id + (k === 0 ? i : "")} className={k === 0 ? "hk-in" : ""}>
            <Link href={`/m/${x.mk}/${x.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-raised px-3 py-2.5 transition hover:border-line-strong hover:bg-hover">
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl text-sm font-bold num ${BAND_PIN[scoreBand(x.s, x.sev)]}`} title="Seller score">{x.s}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-text">{x.sig}</span>
                <span className="block truncate text-xs text-faint">{x.a || "Address on file"} · {x.name}, {x.st}</span>
              </span>
              <span className="shrink-0 text-[11px] text-faint" suppressHydrationWarning>{x.at ? ago(new Date(x.at).toISOString()) : ""}</span>
            </Link>
          </li>
        ))}
      </ul>}
    </div>
  );
}

/** First screen: the pitch on the left and the chat window on the right (desktop), both inside one viewport. On phones
 *  the pitch is compact and the chat window below it uses the dynamic viewport height. The chat scrolls inside its own
 *  window, so the page never grows with the conversation. */
export function Hero({ pulse, chat, display = "font-display" }: { pulse: Pulse; chat: React.ReactNode; display?: string }) {
  const stats: Stats = { markets: pulse.markets, leads: pulse.leads, scanned: pulse.scanned, feeds: pulse.feedsOk };
  const h = HEADLINE(stats);
  // Starts a NEW chat (its own /?c=<id>) showing today's top deals, then scrolls to it. Never reuses an old chat.
  const go = (e: React.MouseEvent) => {
    e.preventDefault(); newChat(); runQuery("/deals", [], "/", {}, { page: true, shown: CTA });
    setTimeout(() => document.getElementById("ask")?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "nearest" }), 80);
  };
  const proof: [number, string][] = [[pulse.markets, "metros covered"], [pulse.leads, "ranked seller leads"], [pulse.scanned, "properties scanned"], [pulse.feedsOk, "public-record feeds"]];
  return (
    <section aria-labelledby="hero-h" data-hero className="relative isolate -mx-4 overflow-hidden bg-raised text-text sm:mx-0 sm:rounded-[32px] md:h-[calc(100dvh-7.5rem)] md:max-h-[60rem] md:min-h-[32rem]">
      <div className="grid gap-5 px-4 pb-4 pt-5 md:h-full md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:grid-rows-[minmax(0,1fr)] md:gap-8 md:px-8 md:py-6 lg:px-10">
        <div className="hk-rise flex min-h-0 min-w-0 flex-col md:justify-center md:pb-[8%]" data-pitch>
          <p className="inline-flex max-w-full items-center gap-2 self-start rounded-full border border-accent/40 bg-accent-soft px-3 py-1 text-xs font-medium text-text">
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-accent" /><span className="truncate">{pulse.refreshed24h} metros refreshed in the last 24 hours{pulse.latest ? <span suppressHydrationWarning> · latest {ago(pulse.latest)}</span> : null}</span>
          </p>
          <h1 id="hero-h" className={`${display} mt-4 text-[1.85rem] font-extrabold leading-[1.05] tracking-[-0.03em] [overflow-wrap:anywhere] sm:text-4xl md:text-[2rem] lg:text-[2.3rem] xl:text-[2.6rem]`}>
            {h.lead} <span className="text-link">{h.hit}</span>
            {h.soon && <span className="ml-2 inline-block translate-y-[-0.3em] whitespace-nowrap rounded-full border border-med/40 bg-med-bg px-2.5 py-1 align-middle font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-med">Coming soon</span>}
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted max-md:line-clamp-3 md:mt-4 md:line-clamp-4 lg:text-base">{SUBHEAD(stats)}</p>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 md:mt-6">
            <a href="#ask" onClick={go} data-cta className="group inline-flex h-12 items-center gap-3 rounded-2xl bg-accent px-6 text-base font-bold text-accent-ink transition hover:-translate-y-0.5 hover:brightness-110">
              {CTA}<span aria-hidden className="transition group-hover:translate-x-1">→</span>
            </a>
            <span className="text-xs text-faint max-md:hidden">{CTA_NOTE}</span>
          </div>
          <dl className="mt-5 grid grid-cols-[repeat(4,auto)] justify-between gap-x-3 border-t border-line pt-4 md:mt-7">
            {proof.map(([v, label]) => (
              <div key={label}><dt className="sr-only">{label}</dt><dd><span className="block whitespace-nowrap text-base font-bold tracking-tight sm:text-xl md:text-base xl:text-xl 2xl:text-2xl"><CountUp value={v} /></span><span className="block text-[10px] leading-tight text-faint sm:text-xs">{label}</span></dd></div>
            ))}
          </dl>
        </div>
        <div id="ask" aria-label="Ask AI" className="hk-rise flex min-h-0 scroll-mt-16 flex-col overflow-hidden rounded-[24px] border border-line bg-surface p-3 text-text shadow-card max-md:h-[calc(100dvh-var(--tabh)-4.5rem)] max-md:min-h-[24rem] md:h-full md:p-4" style={{ animationDelay: "120ms" }}>
          {chat}
        </div>
      </div>
    </section>
  );
}

/** Fades and lifts a section in when it scrolls into view (instant under reduced motion). */
export function Reveal({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (reduced() || !("IntersectionObserver" in window)) { el.classList.add("in"); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { el.classList.add("in"); io.disconnect(); } }, { rootMargin: "0px 0px -10% 0px" });
    io.observe(el); return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${className}`} style={{ transitionDelay: `${delay}ms` }}>{children}</div>;
}
