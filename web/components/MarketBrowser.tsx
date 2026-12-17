"use client";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Chip, EmptyState, LeadCard, Skeleton } from "@/components/ui.tsx";
import { ActiveChips } from "@/components/Assistant.tsx";
import { HeaderOffset } from "@/components/HeaderOffset.tsx";
import { setSpec, specs } from "@/lib/assist.ts";
import { applySpec } from "@/lib/assistant.ts";
import { matchesQuery, rowText } from "@/lib/dealsearch.ts";
import type { Market, Row } from "@/lib/types.ts";

const PAGE = 24;
type SortKey = "score" | "owed" | "value" | "addr";
const SORTS: { k: SortKey; label: string; need?: "hasOwed" | "hasValue" }[] = [
  { k: "score", label: "Most likely to sell" }, { k: "owed", label: "Owes the most", need: "hasOwed" },
  { k: "value", label: "Highest county value", need: "hasValue" }, { k: "addr", label: "Address A–Z" },
];

/** Market list: sticky filter bar (signal chips with counts, search, sort), then paged lead cards.
 *  The server renders the first page; the full compact list (/d/<market>.json) loads after first paint. */
/** `slot` puts one full-width notice inside the list, before the card at index `at` (the Deals tab uses it for the add-on prompt). */
export function MarketBrowser({ market, initial, slot, searchable = false }: { market: Market; initial: Row[]; slot?: { at: number; node: ReactNode }; searchable?: boolean }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [sig, setSig] = useState(-1), [sort, setSort] = useState<SortKey>("score"), [q, setQ] = useState(""), [n, setN] = useState(PAGE);

  useEffect(() => {
    let live = true;
    const apply = (list: Row[]) => { // URL state (?sig=&sort=&q=) is applied together with the full list
      if (!live) return;
      const p = new URLSearchParams(location.search), s = Number(p.get("sig")), so = p.get("sort") as SortKey;
      if (p.has("sig") && s >= 0 && s < market.sigs.length) setSig(s);
      if (SORTS.some((x) => x.k === so)) setSort(so);
      if (p.get("q")) setQ(p.get("q") || "");
      setRows(list);
    };
    fetch(`/d/${market.key}.json`).then((r) => r.json()).then(apply).catch(() => apply(initial));
    return () => { live = false; };
  }, [market.key, market.sigs.length, initial]);

  useEffect(() => { // keep filters in the URL so back and share work
    const p = new URLSearchParams();
    if (sig >= 0) p.set("sig", String(sig)); if (sort !== "score") p.set("sort", sort); if (q.trim()) p.set("q", q.trim());
    const url = location.pathname + (p.size ? `?${p}` : "");
    if (url !== location.pathname + location.search) history.replaceState(history.state, "", url);
  }, [sig, sort, q]);

  const all = rows ?? initial, loading = rows === null;
  const spec = specs.use()[market.key]; // filters the assistant set from plain English; real rows only
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    const out = all.filter((r) => (sig < 0 || r.f.includes(sig)) && (!t || (searchable ? matchesQuery(rowText(r, market), t) : r.a.toLowerCase().includes(t) || r.o.toLowerCase().includes(t) || r.z.startsWith(t))));
    const by: Record<SortKey, (a: Row, b: Row) => number> = {
      score: (a, b) => b.s - a.s, owed: (a, b) => b.w - a.w || b.s - a.s, value: (a, b) => b.v - a.v || b.s - a.s, addr: (a, b) => a.a.localeCompare(b.a),
    };
    out.sort(by[sort]);
    if (!spec) return out;
    const hit = applySpec(out, { ...spec, limit: spec.limit ?? out.length }, market.sigs.map((x) => x.label));
    return sort === "score" ? hit : hit.sort(by[sort]);
  }, [all, sig, sort, q, spec, market, searchable]);
  const sorts = SORTS.filter((s) => !s.need || market[s.need]);
  const busy = loading && (initial.length === 0 || sig >= 0 || q.trim() !== "" || sort !== "score" || !!spec);
  // Load the next page when the end of the list nears the screen, so a long market scrolls on instead of stopping at
  // 24 cards behind a button. The "Show more" button stays as the fallback.
  const more = useRef<HTMLDivElement>(null), hasMore = n < filtered.length;
  useEffect(() => {
    const el = more.current;
    if (!el || busy || !hasMore || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { if (es[0]?.isIntersecting) setN((x) => x + PAGE); }, { rootMargin: "800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [n, hasMore, busy]);

  return (
    <section aria-label="Deals">
      <HeaderOffset />
      <div className="sticky top-[var(--hdr)] z-30 -mx-4 border-b border-line bg-bg px-4 py-3">
        {searchable && (
          <label className="relative mb-2 block">
            <span className="sr-only">Search deals in {market.name}</span>
            <span aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">⌕</span>
            <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setN(PAGE); }} autoComplete="off"
              placeholder={`Search deals in ${market.name}: address, keyword or signal`}
              className="h-11 w-full rounded-xl border border-line-strong bg-surface pl-10 pr-3 text-base text-text placeholder:text-faint focus:border-accent focus:outline-none" />
          </label>
        )}
        {/* md and up, where the sort shares a row with the signal chips (and at xl the docked assistant panel narrows the list): the chips wrap onto more lines instead of scrolling under the sort, so every chip stays fully visible and clickable. Phones keep the sideways-scrolling row. */}
        <div className="flex flex-col gap-2 md:flex-row md:items-start">
          <div role="group" aria-label="Filter by signal" className="-my-1 flex min-w-0 flex-1 gap-2 overflow-x-auto py-1 [scrollbar-width:none] md:flex-wrap md:overflow-x-visible">
            <FilterChip on={sig < 0} onClick={() => { setSig(-1); setN(PAGE); }} label="All" n={market.listed} />
            {market.sigs.map((s, i) => s.n > 0 && <FilterChip key={s.label} on={sig === i} onClick={() => { setSig(sig === i ? -1 : i); setN(PAGE); }} label={s.label} n={s.n} />)}
          </div>
          <label className="shrink-0 max-md:self-end">
            <span className="sr-only">Sort deals</span>
            <select value={sort} onChange={(e) => { setSort(e.target.value as SortKey); setN(PAGE); }}
              className="h-11 rounded-xl border border-line-strong bg-surface px-3 text-sm font-medium text-text focus:border-accent focus:outline-none">
              {sorts.map((s) => <option key={s.k} value={s.k}>{s.label}</option>)}
            </select>
          </label>
        </div>
        <ActiveChips mk={market.key} markets={[market]} className="mt-2" />
        {q.trim() && (
          <div className="mt-2 flex items-center gap-2 text-sm text-muted">
            Results for <Chip>{q.trim()}</Chip>
            <button type="button" onClick={() => setQ("")} className="inline-flex min-h-11 items-center px-2 text-accent hover:underline">Clear</button>
          </div>
        )}
      </div>
      <p className="mt-3 text-sm text-muted num" aria-live="polite">
        {busy ? "Loading all deals…" : `${filtered.length.toLocaleString("en-US")} ${filtered.length === 1 ? "deal" : "deals"}`}
      </p>
      {busy ? (
        <div className="mt-3 grid gap-3 @2xl:grid-cols-2">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-36" />)}</div>
      ) : filtered.length ? (
        <>
          <div className="mt-3 grid gap-3 @2xl:grid-cols-2">{filtered.slice(0, n).map((r, i) => <Fragment key={r.id}>{slot && i === slot.at && <div className="@2xl:col-span-full">{slot.node}</div>}<LeadCard row={r} market={market.key} /></Fragment>)}</div>
          {n < filtered.length && (
            <div ref={more} className="mt-6 flex justify-center">
              <Button variant="secondary" onClick={() => setN(n + PAGE)}>Show more <span className="text-muted num">({(filtered.length - n).toLocaleString("en-US")} left)</span></Button>
            </div>
          )}
        </>
      ) : (
        <div className="mt-3"><EmptyState title={q.trim() ? `No deals in ${market.name} match “${q.trim()}”` : "No deals match"} action={<Button variant="secondary" onClick={() => { setSig(-1); setQ(""); setSpec(market.key, null); }}>Clear filters</Button>}>Try another signal or a shorter search.</EmptyState></div>
      )}
    </section>
  );
}

function FilterChip({ on, onClick, label, n }: { on: boolean; onClick: () => void; label: string; n: number }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium transition ${on ? "border-accent bg-accent-soft text-accent" : "border-line-strong bg-surface text-muted hover:bg-hover hover:text-text"}`}>
      {label}<span className={`num text-xs ${on ? "text-accent" : "text-faint"}`}>{n.toLocaleString("en-US")}</span>
    </button>
  );
}
