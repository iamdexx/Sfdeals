"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { runQuery } from "@/components/Assistant.tsx";
import { newChat } from "@/lib/history.ts";
import { ago } from "@/lib/labels.ts";
import { CTA, CTA_NOTE, HEADLINE, SUBHEAD, type Stats } from "@/lib/pitch.ts";
import type { Pulse, PulseItem } from "@/lib/types.ts";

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

function Feed({ items, recent7 }: { items: PulseItem[]; recent7: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (reduced() || items.length <= 5) return;
    const t = setInterval(() => setI((x) => (x + 1) % items.length), 2800);
    return () => clearInterval(t);
  }, [items.length]);
  const shown = Array.from({ length: Math.min(5, items.length) }, (_, k) => items[(i + k) % items.length]);
  const sevCls = (s: string) => (s === "hot" ? "bg-rose-500/15 text-rose-300 ring-rose-400/30" : s === "strong" ? "bg-orange-500/15 text-orange-300 ring-orange-400/30" : "bg-amber-400/15 text-amber-200 ring-amber-300/30");
  return (
    <div className="relative rounded-3xl border border-white/10 bg-white/[0.06] p-4 shadow-[0_30px_80px_-30px_rgba(0,0,0,.8)] backdrop-blur-md md:p-5" data-feed>
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-emerald-300">
          <span aria-hidden className="relative flex size-2"><span className="hk-dot absolute inline-flex size-full rounded-full bg-emerald-400" /><span className="relative inline-flex size-2 rounded-full bg-emerald-400" /></span>
          Live from public records
        </p>
        <Link href="/deals" className="text-xs text-white/60 hover:text-white">All top deals →</Link>
      </div>
      <p className="mt-2 text-sm text-white/70"><b className="text-lg text-white"><CountUp value={recent7} /></b> new code cases, tax notices and filings hit our records in the last 7 days.</p>
      <ul className="mt-3 space-y-2" aria-live="off">
        {shown.map((x, k) => (
          <li key={x.mk + x.id + (k === 0 ? i : "")} className={k === 0 ? "hk-in" : ""}>
            <Link href={`/m/${x.mk}/${x.id}`} className="flex items-center gap-3 rounded-2xl border border-white/5 bg-black/20 px-3 py-2.5 transition hover:border-emerald-400/40 hover:bg-black/30">
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl text-sm font-bold ring-1 num ${sevCls(x.sev)}`} title="Seller score">{x.s}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-white">{x.sig}</span>
                <span className="block truncate text-xs text-white/55">{x.a || "Address on file"} · {x.name}, {x.st}</span>
              </span>
              <span className="shrink-0 text-[11px] text-white/45" suppressHydrationWarning>{ago(new Date(x.at).toISOString())}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Hero({ pulse, display = "font-display" }: { pulse: Pulse; display?: string }) {
  const stats: Stats = { markets: pulse.markets, leads: pulse.leads, scanned: pulse.scanned, feeds: pulse.feedsOk };
  const h = HEADLINE(stats);
  // Starts a NEW chat (its own /?c=<id>) showing today's top deals, then scrolls to it. Never reuses an old chat.
  const go = (e: React.MouseEvent) => {
    e.preventDefault(); newChat(); runQuery("/deals", [], "/", {}, { page: true, shown: CTA });
    setTimeout(() => document.getElementById("ask")?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" }), 80);
  };
  const proof: [number, string][] = [[pulse.markets, "metros covered"], [pulse.leads, "ranked seller leads"], [pulse.scanned, "properties scanned"], [pulse.feedsOk, "public-record feeds"]];
  return (
    <section aria-labelledby="hero-h" data-hero className="relative isolate -mx-4 overflow-hidden bg-[#05140f] text-white sm:mx-0 sm:mt-2 sm:rounded-[32px] sm:shadow-[0_40px_120px_-40px_rgba(4,120,87,.55)]">
      <div aria-hidden className="absolute inset-0 -z-10 bg-[radial-gradient(900px_420px_at_15%_-10%,rgba(16,185,129,.35),transparent_60%),radial-gradient(700px_380px_at_95%_10%,rgba(45,212,191,.18),transparent_60%),linear-gradient(180deg,#05140f,#071d16)]" />
      <div aria-hidden className="absolute inset-0 -z-10 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_75%)]" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[46%] opacity-70 [mask-image:linear-gradient(to_top,black_55%,transparent)] md:h-[52%]" dangerouslySetInnerHTML={{ __html: "<svg viewBox=\"0 0 1260 320\" preserveAspectRatio=\"xMidYMax slice\" xmlns=\"http://www.w3.org/2000/svg\" aria-hidden=\"true\" class=\"h-full w-full\"><defs><linearGradient id=\"wall\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#1d3b32\"/><stop offset=\"1\" stop-color=\"#0c211b\"/></linearGradient><linearGradient id=\"roof\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop offset=\"0\" stop-color=\"#2b4d42\"/><stop offset=\"1\" stop-color=\"#163129\"/></linearGradient><linearGradient id=\"scan\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#34d399\" stop-opacity=\"0\"/><stop offset=\".5\" stop-color=\"#34d399\" stop-opacity=\".35\"/><stop offset=\"1\" stop-color=\"#34d399\" stop-opacity=\"0\"/></linearGradient></defs><path d=\"M4 230 L70 188 L136 230 Z\" fill=\"url(#roof)\"/><rect x=\"10\" y=\"230\" width=\"120\" height=\"70\" fill=\"url(#wall)\"/><rect x=\"24\" y=\"246\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"98\" y=\"246\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"60\" y=\"270\" width=\"20\" height=\"30\" rx=\"2\" fill=\"#0a1f19\"/><ellipse cx=\"18\" cy=\"296\" rx=\"19\" ry=\"10\" fill=\"#14532d\" opacity=\".9\"/><path d=\"M136 205 L234 205 L234 197 L136 197 Z\" fill=\"url(#roof)\"/><rect x=\"140\" y=\"205\" width=\"90\" height=\"95\" fill=\"url(#wall)\"/><rect x=\"154\" y=\"221\" width=\"18\" height=\"20\" fill=\"#3b2f22\"/><path d=\"M154 225 L172 235 M154 236 L172 227\" stroke=\"#7a5c3a\" stroke-width=\"3\"/><rect x=\"198\" y=\"221\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#fde68a\" opacity=\"0.85\"/><rect x=\"175\" y=\"270\" width=\"20\" height=\"30\" rx=\"2\" fill=\"#0a1f19\"/><ellipse cx=\"148\" cy=\"296\" rx=\"16\" ry=\"10\" fill=\"#14532d\" opacity=\".9\"/><path d=\"M234 240 L305 198 L376 240 Z\" fill=\"url(#roof)\"/><rect x=\"240\" y=\"240\" width=\"130\" height=\"60\" fill=\"url(#wall)\"/><rect x=\"254\" y=\"256\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#fde68a\" opacity=\"0.85\"/><rect x=\"296\" y=\"256\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"338\" y=\"256\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"295\" y=\"270\" width=\"20\" height=\"30\" rx=\"2\" fill=\"#0a1f19\"/><ellipse cx=\"248\" cy=\"296\" rx=\"20\" ry=\"10\" fill=\"#14532d\" opacity=\".9\"/><path d=\"M374 215 L402 185 L458 185 L486 215 Z\" fill=\"url(#roof)\"/><rect x=\"380\" y=\"215\" width=\"100\" height=\"85\" fill=\"url(#wall)\"/><rect x=\"394\" y=\"231\" width=\"18\" height=\"20\" fill=\"#3b2f22\"/><path d=\"M394 235 L412 245 M394 246 L412 237\" stroke=\"#7a5c3a\" stroke-width=\"3\"/><rect x=\"448\" y=\"231\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#fde68a\" opacity=\"0.85\"/><rect x=\"420\" y=\"270\" width=\"20\" height=\"30\" rx=\"2\" fill=\"#0a1f19\"/><ellipse cx=\"388\" cy=\"296\" rx=\"17\" ry=\"10\" fill=\"#14532d\" opacity=\".9\"/><path d=\"M484 235 L560 193 L636 235 Z\" fill=\"url(#roof)\"/><rect x=\"490\" y=\"235\" width=\"140\" height=\"65\" fill=\"url(#wall)\"/><rect x=\"504\" y=\"251\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"551\" y=\"251\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"598\" y=\"251\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#fde68a\" opacity=\"0.85\"/><rect x=\"550\" y=\"270\" width=\"20\" height=\"30\" rx=\"2\" fill=\"#0a1f19\"/><ellipse cx=\"498\" cy=\"296\" rx=\"21\" ry=\"10\" fill=\"#14532d\" opacity=\".9\"/><path d=\"M636 200 L739 200 L739 192 L636 192 Z\" fill=\"url(#roof)\"/><rect x=\"640\" y=\"200\" width=\"95\" height=\"100\" fill=\"url(#wall)\"/><rect x=\"654\" y=\"216\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"703\" y=\"216\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"677.5\" y=\"270\" width=\"20\" height=\"30\" rx=\"2\" fill=\"#0a1f19\"/><ellipse cx=\"648\" cy=\"296\" rx=\"21\" ry=\"10\" fill=\"#14532d\" opacity=\".9\"/><path d=\"M739 228 L807.5 186 L876 228 Z\" fill=\"url(#roof)\"/><rect x=\"745\" y=\"228\" width=\"125\" height=\"72\" fill=\"url(#wall)\"/><rect x=\"759\" y=\"244\" width=\"18\" height=\"20\" fill=\"#3b2f22\"/><path d=\"M759 248 L777 258 M759 259 L777 250\" stroke=\"#7a5c3a\" stroke-width=\"3\"/><rect x=\"838\" y=\"244\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"797.5\" y=\"270\" width=\"20\" height=\"30\" rx=\"2\" fill=\"#0a1f19\"/><ellipse cx=\"753\" cy=\"296\" rx=\"24\" ry=\"10\" fill=\"#14532d\" opacity=\".9\"/><path d=\"M874 212 L902 182 L968 182 L996 212 Z\" fill=\"url(#roof)\"/><rect x=\"880\" y=\"212\" width=\"110\" height=\"88\" fill=\"url(#wall)\"/><rect x=\"894\" y=\"228\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"958\" y=\"228\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"925\" y=\"270\" width=\"20\" height=\"30\" rx=\"2\" fill=\"#0a1f19\"/><ellipse cx=\"888\" cy=\"296\" rx=\"18\" ry=\"10\" fill=\"#14532d\" opacity=\".9\"/><path d=\"M994 236 L1070 194 L1146 236 Z\" fill=\"url(#roof)\"/><rect x=\"1000\" y=\"236\" width=\"140\" height=\"64\" fill=\"url(#wall)\"/><rect x=\"1014\" y=\"252\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"1061\" y=\"252\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"1108\" y=\"252\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#fde68a\" opacity=\"0.85\"/><rect x=\"1060\" y=\"270\" width=\"20\" height=\"30\" rx=\"2\" fill=\"#0a1f19\"/><ellipse cx=\"1008\" cy=\"296\" rx=\"21\" ry=\"10\" fill=\"#14532d\" opacity=\".9\"/><path d=\"M1146 208 L1254 208 L1254 200 L1146 200 Z\" fill=\"url(#roof)\"/><rect x=\"1150\" y=\"208\" width=\"100\" height=\"92\" fill=\"url(#wall)\"/><rect x=\"1164\" y=\"224\" width=\"18\" height=\"20\" fill=\"#3b2f22\"/><path d=\"M1164 228 L1182 238 M1164 239 L1182 230\" stroke=\"#7a5c3a\" stroke-width=\"3\"/><rect x=\"1218\" y=\"224\" width=\"18\" height=\"20\" rx=\"2\" fill=\"#0f2a22\" opacity=\"1\"/><rect x=\"1190\" y=\"270\" width=\"20\" height=\"30\" rx=\"2\" fill=\"#0a1f19\"/><ellipse cx=\"1158\" cy=\"296\" rx=\"17\" ry=\"10\" fill=\"#14532d\" opacity=\".9\"/><rect x=\"0\" y=\"300\" width=\"1260\" height=\"20\" fill=\"#08170f\"/><rect class=\"hk-scan\" x=\"-160\" y=\"80\" width=\"160\" height=\"220\" fill=\"url(#scan)\"/><g class=\"hk-bob\" style=\"animation-delay:0s\"><circle cx=\"185\" cy=\"184\" r=\"5\" fill=\"#34d399\"/><circle cx=\"185\" cy=\"184\" r=\"5\" fill=\"none\" stroke=\"#34d399\" class=\"hk-ping\"/><rect x=\"161\" y=\"146\" width=\"48\" height=\"28\" rx=\"14\" fill=\"#052e22\" stroke=\"#34d399\" stroke-width=\"1.5\"/><text x=\"185\" y=\"165\" text-anchor=\"middle\" font-size=\"14\" font-weight=\"700\" fill=\"#a7f3d0\" font-family=\"ui-sans-serif,system-ui\">120</text></g><g class=\"hk-bob\" style=\"animation-delay:0.6s\"><circle cx=\"430\" cy=\"194\" r=\"5\" fill=\"#34d399\"/><circle cx=\"430\" cy=\"194\" r=\"5\" fill=\"none\" stroke=\"#34d399\" class=\"hk-ping\"/><rect x=\"406\" y=\"156\" width=\"48\" height=\"28\" rx=\"14\" fill=\"#052e22\" stroke=\"#34d399\" stroke-width=\"1.5\"/><text x=\"430\" y=\"175\" text-anchor=\"middle\" font-size=\"14\" font-weight=\"700\" fill=\"#a7f3d0\" font-family=\"ui-sans-serif,system-ui\">95</text></g><g class=\"hk-bob\" style=\"animation-delay:1.2s\"><circle cx=\"790\" cy=\"209\" r=\"5\" fill=\"#34d399\"/><circle cx=\"790\" cy=\"209\" r=\"5\" fill=\"none\" stroke=\"#34d399\" class=\"hk-ping\"/><rect x=\"766\" y=\"171\" width=\"48\" height=\"28\" rx=\"14\" fill=\"#052e22\" stroke=\"#34d399\" stroke-width=\"1.5\"/><text x=\"790\" y=\"190\" text-anchor=\"middle\" font-size=\"14\" font-weight=\"700\" fill=\"#a7f3d0\" font-family=\"ui-sans-serif,system-ui\">88</text></g><g class=\"hk-bob\" style=\"animation-delay:1.7999999999999998s\"><circle cx=\"1195\" cy=\"194\" r=\"5\" fill=\"#34d399\"/><circle cx=\"1195\" cy=\"194\" r=\"5\" fill=\"none\" stroke=\"#34d399\" class=\"hk-ping\"/><rect x=\"1171\" y=\"156\" width=\"48\" height=\"28\" rx=\"14\" fill=\"#052e22\" stroke=\"#34d399\" stroke-width=\"1.5\"/><text x=\"1195\" y=\"175\" text-anchor=\"middle\" font-size=\"14\" font-weight=\"700\" fill=\"#a7f3d0\" font-family=\"ui-sans-serif,system-ui\">74</text></g></svg>" }} />
      <div className="px-5 pb-36 pt-9 md:px-12 md:pb-44 md:pt-12">
        <div className="hk-rise min-w-0">
          <p className="inline-flex max-w-full items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-200">
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-emerald-400" /><span className="truncate">{pulse.refreshed24h} metros refreshed in the last 24 hours{pulse.latest ? <span suppressHydrationWarning> · latest {ago(pulse.latest)}</span> : null}</span>
          </p>
          <h1 id="hero-h" className={`${display} mt-5 max-w-[22ch] text-[2.2rem] font-extrabold leading-[1.03] tracking-[-0.035em] [overflow-wrap:anywhere] sm:text-5xl lg:max-w-[24ch] lg:text-[3.5rem]`}>
            {h.lead} <span className="bg-gradient-to-r from-emerald-300 via-teal-200 to-lime-200 bg-clip-text text-transparent">{h.hit}</span>
            {h.soon && <span className="ml-2 inline-block translate-y-[-0.3em] whitespace-nowrap rounded-full border border-amber-300/50 bg-amber-300/15 px-2.5 py-1 align-middle font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-200">Coming soon</span>}
          </h1>
        </div>
        <div className="mt-7 grid gap-10 md:grid-cols-[1.05fr_.95fr] md:gap-10">
          <div className="hk-rise min-w-0" style={{ animationDelay: "80ms" }}>
            <p className="max-w-xl text-base leading-relaxed text-white/75 md:text-lg">{SUBHEAD(stats)}</p>
            <div className="mt-7 flex flex-col items-start gap-3">
              <a href="#ask" onClick={go} data-cta className="group inline-flex h-14 items-center gap-3 rounded-2xl bg-emerald-400 px-7 text-base font-bold text-[#032018] shadow-[0_18px_40px_-12px_rgba(52,211,153,.8)] transition hover:-translate-y-0.5 hover:bg-emerald-300 focus-visible:outline-white">
                {CTA}<span aria-hidden className="transition group-hover:translate-x-1">→</span>
              </a>
              <span className="text-sm text-white/55">{CTA_NOTE}</span>
            </div>
            <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-white/10 pt-6">
              {proof.map(([v, label]) => (
                <div key={label} className="min-w-0"><dt className="sr-only">{label}</dt><dd><span className="block text-2xl font-bold tracking-tight md:text-3xl"><CountUp value={v} /></span><span className="text-xs text-white/55">{label}</span></dd></div>
              ))}
            </dl>
          </div>
          <div className="hk-rise min-w-0" style={{ animationDelay: "160ms" }}><Feed items={pulse.feed} recent7={pulse.recent7} /></div>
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
