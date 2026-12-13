import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MarketBrowser } from "@/components/MarketBrowser.tsx";
import { JsonLd } from "@/components/JsonLd.tsx";
import { MarketIntro } from "@/components/MarketIntro.tsx";
import { ButtonLink, EmptyState } from "@/components/ui.tsx";
import { getMarket, getMarkets, getRows } from "@/lib/data.ts";
import { ago } from "@/lib/labels.ts";
import { nearbyMarkets } from "@/lib/markets.ts";
import { marketDescription, marketJsonLd } from "@/lib/seo.ts";
import { SITE, pageMeta } from "@/lib/site.ts";

type P = { params: Promise<{ market: string }> };
export const dynamicParams = false;
export function generateStaticParams() { return getMarkets().map((m) => ({ market: m.key })); }
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const m = getMarket((await params).market);
  if (!m) return {};
  // Markets with no listed leads are an empty shell: keep them out of search results until they have deals.
  if (m.listed === 0) return { title: `${m.name}, ${m.st} (coming soon)`, robots: { index: false, follow: true } };
  const title = `${m.name}, ${m.st} distressed property deals`, description = marketDescription(m);
  return { title, description, ...pageMeta({ title: `${title} · SF Deals`, description, path: "/m/" + m.key }) };
}

export default async function MarketPage({ params }: P) {
  const m = getMarket((await params).market);
  if (!m) notFound();
  const all = getMarkets(), near = nearbyMarkets(m, all).map(({ key, name, st }) => ({ key, name, st }));
  // Small regions have fewer than 6 neighbours: top up with the largest markets elsewhere, under their own heading.
  const more = near.length < 6 ? all.filter((x) => x.listed > 0 && x.key !== m.key && !near.some((n) => n.key === x.key)).sort((a, b) => b.listed - a.listed || a.name.localeCompare(b.name)).slice(0, 6 - near.length).map(({ key, name, st }) => ({ key, name, st })) : [];
  const nearby = getMarkets().filter((x) => x.st === m.st && x.key !== m.key && x.listed > 0).slice(0, 4);
  return (
    <div>
      {m.listed > 0 && <JsonLd data={marketJsonLd(m, SITE, marketDescription(m))} />}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 text-sm text-muted"><Link href="/" className="-mx-2 inline-flex min-h-11 items-center px-2 hover:text-text">Home</Link> <span aria-hidden>/</span> <Link href="/m" className="-mx-2 inline-flex min-h-11 items-center px-2 hover:text-text">All markets</Link> <span aria-hidden>/</span> <span className="text-text">{m.name}, {m.st}</span></nav>
      <header className="mt-3 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{m.name}, {m.st}</h1>
          <p className="mt-1 text-muted">{m.listed === 0 ? "Coming soon" : m.updated ? `Updated ${ago(m.updated)}` : "Updated from public records"}{!m.fresh && m.listed > 0 ? " · some county records may be a few days old" : ""}</p>
        </div>
        {m.listed > 0 && (
          <dl className="flex gap-3">
            <Stat label="Ranked deals" value={m.listed} />
            <Stat label="Strong signals" value={m.hot} accent />
            <Stat label="Properties checked" value={m.count} className="hidden sm:block" />
          </dl>
        )}
      </header>
      {m.listed > 0 && <MarketIntro m={m} nearby={near} more={more} />}
      <div className="mt-6">
        {m.listed > 0 ? <MarketBrowser market={m} initial={getRows(m.key).slice(0, 24)} /> : (
          <EmptyState icon="⌛" title={`County records for ${m.name} aren't available yet`}
            action={<>{nearby.map((x) => <ButtonLink key={x.key} href={`/m/${x.key}`} variant="secondary">{x.name}</ButtonLink>)}<ButtonLink href="/deals?pick=1" variant="ghost">All markets</ButtonLink></>}>
            We&apos;re working on getting the county&apos;s public distress records for {m.name}. Deals will appear here as soon as they&apos;re in.{nearby.length ? " In the meantime, nearby markets have deals today." : ""}
          </EmptyState>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, accent, className = "" }: { label: string; value: number; accent?: boolean; className?: string }) {
  return (
    <div className={`rounded-2xl border border-line bg-surface px-4 py-2.5 ${className}`}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={`num text-xl font-bold ${accent ? "text-hot" : ""}`}>{value.toLocaleString("en-US")}</dd>
    </div>
  );
}
