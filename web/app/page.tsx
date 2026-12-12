import Link from "next/link";
import { Bricolage_Grotesque } from "next/font/google";
import { Hero } from "@/components/Hook.tsx";
import { ASK_TITLE } from "@/lib/pitch.ts";
import { TOOLS } from "@/lib/nav.ts";
import { ChatView, type Prompt, type TopDeal } from "@/components/Assistant.tsx";
import { LeadCard, MarketGrid } from "@/components/ui.tsx";
import { getMarkets, getPulse } from "@/lib/data.ts";

const display = Bricolage_Grotesque({ subsets: ["latin"], weight: ["700", "800"], display: "swap" });

// Home: the hook (pitch, real proof numbers, live public-record feed, one CTA) above the fold; the assistant is the
// interaction layer right below it; top deals, markets and tools follow. Copy lives in lib/pitch.ts. Old home: /home-classic.
export default function Home() {
  const markets = getMarkets();
  const live = markets.filter((m) => m.listed > 0);
  const top: TopDeal[] = live.flatMap((m) => m.top.map((r) => ({ ...r, name: `${m.name}, ${m.st}` }))).sort((a, b) => b.s - a.s).slice(0, 6);
  const am = markets.map((m) => ({ key: m.key, name: m.name, st: m.st, listed: m.listed, sigs: m.sigs.map((s) => s.label), val: m.hasValue }));
  const big = [...live].sort((a, b) => b.listed - a.listed);
  const [m1, m2, m3] = [big[0], big[1] ?? big[0], big[2] ?? big[0]];
  const sig2 = m2?.sigs[0]?.label.toLowerCase();
  const prompts: Prompt[] = m1 ? [
    { label: `10 hottest deals in ${m1.name}`, q: `Give me the 10 hottest deals in ${m1.name}`, sub: `${m1.listed.toLocaleString("en-US")} ranked properties` },
    { label: sig2 ? `${sig2[0].toUpperCase()}${sig2.slice(1)} in ${m2.name}` : `Hot deals in ${m2.name}`, q: sig2 ? `${sig2} in ${m2.name}` : `hot deals in ${m2.name}`, sub: "Straight from county records" },
    { label: `Who buys houses in ${m3.name}?`, q: `buyers in ${m3.name}`, sub: "Cash buyers from deed records" },
    { label: "What should I offer on a house?", q: "what should I offer", sub: "Plain-English offer calculator" },
  ] : [];
  const hero = (
    <>
      <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">{ASK_TITLE}</h2>
      <p className="mx-auto mt-2 max-w-xl text-muted">Type a city, a ZIP or what you&apos;re after. You get real properties back, ranked by how likely the owner is to sell.</p>
    </>
  );
  const below = (
    <div className="mt-14 space-y-10 border-t border-line pt-8">
      <section aria-labelledby="top-h" id="today" className="scroll-mt-20">
        <div className="mb-3 flex items-end justify-between gap-4">
          <div><h2 id="top-h" className="text-lg font-semibold tracking-tight">Top deals right now</h2><p className="text-sm text-muted">The highest score in each market.</p></div>
          <Link href="/deals" className="shrink-0 text-sm font-medium text-accent hover:underline">All top deals →</Link>
        </div>
        <div className="grid gap-3 md:grid-cols-2">{top.map((r) => <LeadCard key={r.mk + r.id} row={r} market={r.mk} marketName={r.name} />)}</div>
      </section>
      <section aria-labelledby="mk-h" id="markets">
        <div className="mb-3 flex items-end justify-between gap-4">
          <div><h2 id="mk-h" className="text-lg font-semibold tracking-tight">Markets</h2><p className="text-sm text-muted">Pick a city to see every ranked deal.</p></div>
          <Link href="/m" className="shrink-0 text-sm font-medium text-accent hover:underline">See all →</Link>
        </div>
        <MarketGrid markets={big.slice(0, 9)} />
      </section>
      <section aria-labelledby="tools-h">
        <h2 id="tools-h" className="mb-3 text-lg font-semibold tracking-tight">Tools</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          {TOOLS.filter((t) => t.href.startsWith("/tools/")).map(({ href, icon, label, desc: sub }) => (
            <Link key={href} href={href} className="rounded-2xl border border-line bg-surface p-4 transition hover:border-line-strong hover:bg-hover">
              <span aria-hidden className="text-accent">{icon}</span> <span className="font-semibold">{label}</span><span className="mt-0.5 block text-sm text-muted">{sub}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
  return (
    <>
      <Hero pulse={getPulse()} display={display.className} />
      <div id="ask" className="scroll-mt-4"><ChatView variant="home" markets={am} hero={hero} below={below} prompts={prompts} top={top} /></div>
    </>
  );
}
