import { marketIntro, type IntroMarket } from "@/lib/seo.ts";

/** Server-rendered text for a market page, collapsed so it stays out of the way of the deal list but is in the page HTML. */
export function MarketIntro({ m }: { m: IntroMarket }) {
  const paras = marketIntro(m);
  return (
    <details className="group mt-4 rounded-2xl border border-line bg-surface">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span>About {m.name} data</span>
        <span aria-hidden className="text-[10px] text-muted transition group-open:rotate-180">▾</span>
      </summary>
      <div className="space-y-3 border-t border-line px-4 py-4 text-sm leading-relaxed text-muted">
        {paras.map((p, i) => <p key={i}>{p}</p>)}
      </div>
    </details>
  );
}
