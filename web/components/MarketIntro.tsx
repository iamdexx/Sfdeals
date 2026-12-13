import Link from "next/link";
import { marketIntro, type IntroMarket } from "@/lib/seo.ts";

type Link = { key: string; name: string; st: string };
const chip = "inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-3.5 py-2 text-sm font-medium text-text hover:bg-hover";

/** Server-rendered text and plain anchors for a market page, collapsed so it stays out of the way of the deal list but is
 *  in the page HTML. nearby: same-region markets; more: filler from other regions when the region is small. */
export function MarketIntro({ m, nearby, more = [] }: { m: IntroMarket; nearby: Link[]; more?: Link[] }) {
  const paras = marketIntro(m);
  const list = (items: Link[]) => <ul className="mt-2 flex flex-wrap gap-2">{items.map((x) => <li key={x.key}><Link href={`/m/${x.key}`} className={chip}>{x.name}, {x.st}</Link></li>)}</ul>;
  return (
    <details className="group mt-4 rounded-2xl border border-line bg-surface">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span>About {m.name} data and nearby markets</span>
        <span aria-hidden className="text-[10px] text-muted transition group-open:rotate-180">▾</span>
      </summary>
      <div className="space-y-4 border-t border-line px-4 py-4 text-sm leading-relaxed text-muted">
        <div className="space-y-3">{paras.map((p, i) => <p key={i}>{p}</p>)}</div>
        {nearby.length > 0 && <nav aria-label="Nearby markets"><h2 className="text-sm font-semibold text-text">Nearby markets</h2>{list(nearby)}</nav>}
        {more.length > 0 && <nav aria-label="More markets"><h2 className="text-sm font-semibold text-text">More markets</h2>{list(more)}</nav>}
        <Link href="/m" className="inline-flex min-h-11 items-center text-sm font-medium text-link hover:underline">All markets</Link>
      </div>
    </details>
  );
}
