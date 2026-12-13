import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DealContext } from "@/components/AssistPanel.tsx";
import { DealAskButton, DealChat } from "@/components/DealChat.tsx";
import { PipelineButton } from "@/components/Pipeline.tsx";
import { Card, Chip, ScoreBadge } from "@/components/ui.tsx";
import { getDeal, getMarket, getMarkets, getRows } from "@/lib/data.ts";
import { SEV_WORD, money, num } from "@/lib/labels.ts";

type P = { params: Promise<{ market: string; lead: string }> };
// The top deals per market are pre-rendered; every other deal renders on first visit and is then cached.
export const dynamicParams = true;
export const revalidate = false;
export function generateStaticParams() {
  return getMarkets().flatMap((m) => getRows(m.key).slice(0, 8).map((r) => ({ market: m.key, lead: r.id })));
}
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { market, lead } = await params, d = getDeal(market, lead), m = getMarket(market);
  // Deal pages carry a street address in the title and owner/parcel fields in the body: keep them out of search results.
  return d && m ? { title: `${d.addr}, ${m.name} ${m.st}`, description: `Score ${d.score}: ${d.chips.map((c) => c[0]).slice(0, 3).join(", ")}.`, robots: { index: false, follow: true } } : { robots: { index: false } };
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export default async function DealPage({ params }: P) {
  const { market, lead } = await params;
  const m = getMarket(market), d = getDeal(market, lead);
  if (!m || !d) notFound();
  const q = encodeURIComponent(`${d.addr}, ${d.city || m.name} ${m.st} ${d.zip}`);
  const links = [
    { label: "Google Maps", href: `https://www.google.com/maps?q=${q}` },
    { label: "Zillow", href: `https://www.zillow.com/homes/${q}_rb/` },
    ...d.links, ...d.signals.filter((s) => s.link).map((s) => ({ label: `Source record: ${cap(s.label).slice(0, 40)}`, href: s.link })),
  ].filter((l, i, a) => a.findIndex((x) => x.href === l.href) === i);
  const facts: [string, string][] = ([
    ["Owner", d.owner], ["Mailing address", d.mail], ["Occupancy", d.absentee], ["County value estimate", money(d.value)],
    ["Property type", d.landuse], ["Units", d.units > 1 ? String(d.units) : ""], ["Living area", d.sqft ? `${num(d.sqft)} sq ft` : ""],
    ["Year built", d.year ? String(d.year) : ""], ["Last sale", d.sale], ["Parcel ID", d.tag], ["County", d.county],
  ] as [string, string][]).filter(([, v]) => v);
  const strong = d.chips.filter((c) => c[1] !== "tag").length;
  const owed = getRows(m.key).find((r) => r.id === d.id)?.w ?? 0;
  const dossier = { mk: m.key, id: d.id, addr: d.addr, place: `${d.city || m.name}, ${m.st}`, zip: d.zip, owner: d.owner, mail: d.mail, absentee: d.absentee,
    value: d.value, owed, score: d.score, sev: d.sev, landuse: d.landuse, year: d.year, sqft: d.sqft, sale: d.sale,
    signals: d.signals.map((s) => ({ label: s.label, sev: s.sev, facts: s.facts.map(([k, v]) => [String(k), String(v)] as [string, string]) })) };
  const am = { key: m.key, name: m.name, st: m.st, listed: m.listed, sigs: m.sigs.map((s) => s.label), val: m.hasValue };
  const ctx = { mk: m.key, id: d.id, addr: d.addr, place: `${m.name}, ${m.st}`, score: d.score, value: d.value, owed, owner: d.owner };

  return (
    <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
    <article className="min-w-0 max-lg:pb-20">
      <DealContext deal={ctx} />
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
        <Link href="/" className="-mx-2 inline-flex min-h-11 items-center px-2 hover:text-text">Home</Link> <span aria-hidden>/</span> <Link href={`/m/${m.key}`} className="-mx-2 inline-flex min-h-11 items-center px-2 hover:text-text">{m.name}</Link> <span aria-hidden>/</span> <span className="text-text">Deal</span>
      </nav>

      <header className="mt-4 flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight md:text-4xl">{d.addr || "Address not listed"}</h1>
          <p className="mt-1 text-muted">{[d.city || m.name, m.st, d.zip].filter(Boolean).join(", ").replace(`, ${m.st}, `, `, ${m.st} `)}</p>
          <div className="mt-4 flex flex-wrap gap-1.5">{d.chips.map(([t, s]) => <Chip key={t} sev={s}>{t}</Chip>)}</div>
        </div>
        <ScoreBadge score={d.score} sev={d.sev} size="lg" />
      </header>

      <div className="mt-5 flex flex-wrap gap-2">
        <PipelineButton mk={m.key} id={d.id} addr={d.addr} place={`${m.name}, ${m.st}`} score={d.score} />
        <DealAskButton q="What's a fair offer here?">What to offer</DealAskButton>
        <DealAskButton q="Who else bought nearby?">Who buys here</DealAskButton>
      </div>

      <Card className="mt-6 p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-faint">Why this deal</h2>
        <p className="mt-2 text-lg leading-relaxed">
          {d.absentee ? `${d.absentee}. ` : ""}{strong ? `${strong} distress ${strong === 1 ? "signal" : "signals"} on public record` : "Flagged by ownership pattern only"}; overall rating <b className={`text-${d.sev}`}>{SEV_WORD[d.sev].toLowerCase()}</b>.
        </p>
        <p className="mt-2 text-sm text-muted">Public records can be paid or closed after they&apos;re published. Check the current status before you reach out.</p>
      </Card>

      {d.signals.length > 0 && (
        <section aria-labelledby="sig-h" className="mt-8">
          <h2 id="sig-h" className="text-xl font-bold">The public records behind the score</h2>
          <ul className="mt-3 space-y-3">
            {d.signals.map((s, i) => (
              <li key={i}><Card className="p-4">
                <div className="flex items-start justify-between gap-3"><h3 className="font-semibold">{cap(s.label)}</h3><Chip sev={s.sev} className="shrink-0">{SEV_WORD[s.sev]}</Chip></div>
                {s.facts.length > 0 && <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">{s.facts.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="num text-sm font-medium">{v}</dd></div>)}</dl>}
                {s.note && <p className="mt-3 line-clamp-3 text-sm text-muted">{s.note}</p>}
                {s.link && <a href={s.link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline">View source record ↗</a>}
              </Card></li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="prop-h" className="mt-8">
        <h2 id="prop-h" className="text-xl font-bold">Property and owner</h2>
        <Card className="mt-3 divide-y divide-line">
          {facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-3 text-sm"><span className="text-muted">{k}</span><span className="text-right font-medium num">{v}</span></div>)}
        </Card>
      </section>

      <section aria-labelledby="links-h" className="mt-8">
        <h2 id="links-h" className="text-xl font-bold">Look it up</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {links.map((l) => <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center rounded-xl border border-line-strong bg-surface px-4 text-sm font-medium hover:bg-hover">{l.label} <span aria-hidden className="ml-1 text-muted">↗</span></a>)}
        </div>
      </section>
    </article>
    <DealChat d={dossier} market={am} />
    </div>
  );
}
