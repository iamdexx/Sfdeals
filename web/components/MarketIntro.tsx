"use client";
import Link from "next/link";
import { useRef } from "react";
import { marketIntro, type IntroMarket } from "@/lib/seo.ts";

type MLink = { key: string; name: string; st: string };
const chip = "inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-3.5 py-2 text-sm font-medium text-text hover:bg-hover";

/** Top edge of the fixed bars stacked at the bottom of the screen (assistant bar, tab bar), or the viewport height when
 *  nothing is fixed there (desktop, where the assistant is a side panel). */
function bottomBarsTop() {
  let top = window.innerHeight;
  const bars = [...document.querySelectorAll<HTMLElement>("body *")];
  for (let pass = 0, moved = true; moved && pass < 4; pass++) {
  moved = false;
  for (const el of bars) {
    const s = getComputedStyle(el);
    if (s.position !== "fixed" || s.visibility === "hidden" || s.display === "none") continue;
    const r = el.getBoundingClientRect();
    if (r.height === 0 || r.width < window.innerWidth * 0.6) continue;
    // Bottom-anchored bars only: a bar sitting on the bottom edge, or directly on top of one already counted.
    if (r.bottom >= top - 2 && r.top < top && r.top > window.innerHeight * 0.4) { top = r.top; moved = true; }
  }
  }
  return top;
}

/** Server-rendered text and plain anchors for a market page, collapsed so it stays out of the way of the deal list but is
 *  in the page HTML. nearby: same-region markets; more: filler from other regions when the region is small.
 *  When opened, if the block's end sits under the bottom bars or below the screen, the page scrolls just far enough to
 *  show the last chips above the bars. */
export function MarketIntro({ m, nearby, more = [] }: { m: IntroMarket; nearby: MLink[]; more?: MLink[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const paras = marketIntro(m);
  const list = (items: MLink[]) => <ul className="mt-2 flex flex-wrap gap-2">{items.map((x) => <li key={x.key}><Link href={`/m/${x.key}`} className={chip}>{x.name}, {x.st}</Link></li>)}</ul>;
  const reveal = () => {
    const d = ref.current; if (!d || !d.open) return;
    requestAnimationFrame(() => {
      const limit = bottomBarsTop() - 12, bottom = d.getBoundingClientRect().bottom;
      if (bottom <= limit) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollBy({ top: bottom - limit, behavior: reduce ? "auto" : "smooth" });
    });
  };
  return (
    <details ref={ref} onToggle={reveal} className="group mt-4 rounded-2xl border border-line bg-surface">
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
