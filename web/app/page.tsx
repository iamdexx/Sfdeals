import Link from "next/link";
import { ChatView, type Prompt, type TopDeal } from "@/components/Assistant.tsx";
import { LeadCard, MarketGrid } from "@/components/ui.tsx";
import { getMarkets } from "@/lib/data.ts";
import { ago } from "@/lib/labels.ts";

// Chat home: the assistant owns the screen (ChatGPT layout). The old homepage content (top deals, scores, assessed
// values, markets, tools) sits below the composer and inside the conversation as cards. Old home: /home-classic.
export default function Home() {
  const markets = getMarkets();
  const live = markets.filter((m) => m.listed > 0);
  const top: TopDeal[] = live.flatMap((m) => m.top.map((r) => ({ ...r, name: `${m.name}, ${m.st}` }))).sort((a, b) => b.s - a.s).slice(0, 6);
  const total = live.reduce((n, m) => n + m.listed, 0);
  const latest = markets.map((m) => m.updated).sort().at(-1);
  const am = markets.map((m) => ({ key: m.key, name: m.name, st: m.st, listed: m.listed, sigs: m.sigs.map((s) => s.label), val: m.hasValue }));
  const big = [...live].sort((a, b) => b.listed - a.listed);
  const [m1, m2, m3] = [big[0], big[1] ?? big[0], big[2] ?? big[0]];
  const sig2 = m2?.sigs[0]?.label.toLowerCase();
  const prompts: Prompt[] = m1 ? [
    { label: `10 hottest deals in ${m1.name}`, q: `Give me the 10 hottest deals in ${m1.name}`, sub: `${m1.listed.toLocaleString("en-US")} ranked deals` },
    { label: sig2 ? `${sig2[0].toUpperCase()}${sig2.slice(1)} in ${m2.name}` : `Hot deals in ${m2.name}`, q: sig2 ? `${sig2} in ${m2.name}` : `hot deals in ${m2.name}`, sub: "Filtered from county records" },
    { label: `Cash buyers in ${m3.name}`, q: `buyers in ${m3.name}`, sub: "From public deed records" },
    { label: "Top deals everywhere", q: "/deals", sub: `Best scores across ${live.length} markets` },
  ] : [];
  const hero = (
    <>
      <div aria-hidden className="mx-auto mb-5 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-accent to-emerald-400 text-2xl text-white shadow-[0_12px_32px_-12px_var(--accent)]">✦</div>
      <h1 className="text-3xl font-semibold tracking-tight md:text-5xl">What deal are you hunting today?</h1>
      <p className="mx-auto mt-3 max-w-xl text-muted md:text-lg">
        SF Deals AI searches <b className="num font-semibold text-text">{total.toLocaleString("en-US")}</b> distressed properties across {live.length} markets, ranked by how likely the owner is to sell. {latest ? `Updated ${ago(latest)}.` : ""}
      </p>
    </>
  );
  const below = (
    <div className="mt-14 space-y-10 border-t border-line pt-8">
      <section aria-labelledby="top-h">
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
          {[["/tools/offer", "＄", "Offer calculator", "Max offer from ARV and repairs"], ["/tools/buyers", "☰", "Buyers list", "Active cash buyers by market"], ["/tools/pipeline", "▤", "Pipeline", "Deals you're working"]].map(([href, icon, label, sub]) => (
            <Link key={href} href={href} className="rounded-2xl border border-line bg-surface p-4 transition hover:border-line-strong hover:bg-hover">
              <span aria-hidden className="text-accent">{icon}</span> <span className="font-semibold">{label}</span><span className="mt-0.5 block text-sm text-muted">{sub}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
  return <ChatView variant="home" markets={am} hero={hero} below={below} prompts={prompts} top={top} />;
}
