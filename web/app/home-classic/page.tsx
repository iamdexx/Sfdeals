import type { Metadata } from "next";
import { SearchBox } from "@/components/Nav.tsx";
import { ButtonLink, LeadCard, MarketGrid } from "@/components/ui.tsx";
import { getMarkets } from "@/lib/data.ts";
import { ago } from "@/lib/labels.ts";

// The previous homepage, kept for comparison with the chat home at /.
export const metadata: Metadata = { title: "Classic home" };

export default function HomeClassic() {
  const markets = getMarkets();
  const live = markets.filter((m) => m.listed > 0);
  const top = live.flatMap((m) => m.top.map((r) => ({ ...r, name: `${m.name}, ${m.st}` }))).sort((a, b) => b.s - a.s).slice(0, 6);
  const total = live.reduce((n, m) => n + m.listed, 0);
  const latest = markets.map((m) => m.updated).sort().at(-1);
  const pick = markets.map((m) => ({ key: m.key, name: m.name, st: m.st, listed: m.listed }));
  return (
    <div className="space-y-14">
      <section className="pt-4 text-center md:pt-12">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface px-3 py-1 text-xs font-medium text-muted">
          <span aria-hidden className="size-1.5 rounded-full bg-accent" /> {latest ? `Updated ${ago(latest)}` : "Updated daily"} from public records
        </p>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold leading-[1.08] tracking-tight md:text-5xl">
          Find motivated sellers <span className="text-accent">before anyone else.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-lg text-muted">
          <span className="num font-semibold text-text">{total.toLocaleString("en-US")}</span> distressed properties across {live.length} markets, ranked by how likely the owner is to sell.
        </p>
        <div className="mx-auto mt-8 max-w-xl text-left"><SearchBox markets={pick} big /></div>
      </section>

      <section aria-labelledby="top-h">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div><h2 id="top-h" className="text-2xl font-bold tracking-tight">Top deals right now</h2><p className="text-muted">The highest score in each market.</p></div>
        </div>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{top.map((r) => <LeadCard key={r.mk + r.id} row={r} market={r.mk} marketName={r.name} />)}</div>
      </section>

      <section aria-labelledby="mk-h" id="markets">
        <div className="mb-4 flex items-end justify-between gap-4">
          <div><h2 id="mk-h" className="text-2xl font-bold tracking-tight">Markets</h2><p className="text-muted">Pick a city to see every ranked deal.</p></div>
          <ButtonLink href="/m" variant="ghost">See all</ButtonLink>
        </div>
        <MarketGrid markets={[...live].sort((a, b) => b.listed - a.listed).slice(0, 12)} />
      </section>
    </div>
  );
}
