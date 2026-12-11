"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";

type M = { key: string; name: string; st: string; listed: number };

export function ThemeToggle() {
  const flip = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("sfd_theme", next); } catch {}
  };
  return (
    <button type="button" onClick={flip} aria-label="Switch between dark and light theme"
      className="grid size-10 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-hover hover:text-text">
      <span aria-hidden className="when-light-hide text-lg">☀</span><span aria-hidden className="when-dark-hide text-lg">☾</span>
    </button>
  );
}

function currentMarket(path: string) { const m = path.match(/^\/m\/([^/]+)/); return m ? m[1] : ""; }

export function MarketPicker({ markets }: { markets: M[] }) {
  const path = usePathname(), router = useRouter(), cur = currentMarket(path);
  return (
    <label className="relative min-w-0">
      <span className="sr-only">Market</span>
      <select value={cur} onChange={(e) => e.target.value && router.push(`/m/${e.target.value}`)}
        className="h-10 w-full max-w-[13rem] cursor-pointer appearance-none truncate rounded-xl border border-line-strong bg-surface pl-3 pr-8 text-sm font-medium text-text hover:bg-hover focus:border-accent focus:outline-none">
        <option value="">All markets</option>
        {markets.map((m) => <option key={m.key} value={m.key}>{m.name}, {m.st}</option>)}
      </select>
      <span aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">▾</span>
    </label>
  );
}

/** Search: city or ZIP jumps to a market; on a market page, anything else searches that market's addresses and owners. */
export function SearchBox({ markets, big = false }: { markets: M[]; big?: boolean }) {
  const router = useRouter(), path = usePathname(), cur = currentMarket(path), id = useId();
  const [q, setQ] = useState(""), [open, setOpen] = useState(false), [zips, setZips] = useState<Record<string, string> | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (/^\d{3,5}$/.test(q.trim()) && !zips) fetch("/d/index.json").then((r) => r.json()).then((j) => setZips(j.zips || {})).catch(() => setZips({}));
  }, [q, zips]);
  const t = q.trim().toLowerCase();
  const byName = t.length >= 2 ? markets.filter((m) => `${m.name} ${m.st}`.toLowerCase().includes(t)).slice(0, 6) : [];
  const zipHit = /^\d{5}$/.test(t) && zips?.[t] ? markets.find((m) => m.key === zips[t]) : undefined;
  const curM = markets.find((m) => m.key === cur);
  type Opt = { label: string; sub: string; href: string };
  const opts: Opt[] = [
    ...(zipHit ? [{ label: `ZIP ${t}`, sub: `${zipHit.name}, ${zipHit.st}`, href: `/m/${zipHit.key}?q=${t}` }] : []),
    ...(curM && t ? [{ label: `“${q.trim()}”`, sub: `Search ${curM.name} addresses and owners`, href: `/m/${curM.key}?q=${encodeURIComponent(q.trim())}` }] : []),
    ...byName.map((m) => ({ label: `${m.name}, ${m.st}`, sub: m.listed ? `${m.listed.toLocaleString("en-US")} deals` : "Records coming soon", href: `/m/${m.key}` })),
  ];
  const [hi, setHi] = useState(0);
  const go = (o?: Opt) => { if (!o) return; setOpen(false); setQ(""); router.push(o.href); };
  return (
    <div ref={box} className="relative w-full" onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <label htmlFor={id} className="sr-only">Search a city, ZIP or address</label>
      <span aria-hidden className={`pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted ${big ? "text-lg" : ""}`}>⌕</span>
      <input id={id} value={q} autoComplete="off" role="combobox" aria-expanded={open && opts.length > 0} aria-controls={`${id}-list`}
        placeholder={curM ? `Search ${curM.name}: address, owner or ZIP` : "Search a city or ZIP"}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }} onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, opts.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); go(opts[hi]); }
          else if (e.key === "Escape") setOpen(false);
        }}
        className={`w-full rounded-2xl border border-line-strong bg-surface pl-11 pr-4 text-text placeholder:text-faint focus:border-accent focus:outline-none ${big ? "h-14 text-lg shadow-card" : "h-10 text-sm"}`} />
      {open && opts.length > 0 && (
        <ul id={`${id}-list`} role="listbox" className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-line-strong bg-raised p-1 shadow-card">
          {opts.map((o, i) => (
            <li key={o.href} role="option" aria-selected={i === hi}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go(o)} onMouseEnter={() => setHi(i)}
                className={`flex w-full flex-col items-start rounded-xl px-3 py-2 text-left ${i === hi ? "bg-hover" : ""}`}>
                <span className="text-sm font-medium">{o.label}</span><span className="text-xs text-muted">{o.sub}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const LINKS = [{ href: "/", label: "Home", icon: "⌂" }, { href: "/m", label: "Markets", icon: "▦" }, { href: "/assistant", label: "Assistant", icon: "✦" }];
const active = (path: string, href: string) => (href === "/" ? path === "/" : href === "/m" ? path === "/m" : path.startsWith(href));

export function TopNav({ markets }: { markets: M[] }) {
  const path = usePathname();
  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
          <Link href="/" className="flex shrink-0 items-center gap-2 font-bold tracking-tight" aria-label="SF Deals home">
            <span aria-hidden className="grid size-8 place-items-center rounded-xl bg-accent text-sm font-black text-accent-ink">SF</span>
            <span className="hidden sm:inline">SF Deals</span>
          </Link>
          <MarketPicker markets={markets} />
          <div className="hidden flex-1 md:block"><SearchBox markets={markets} /></div>
          <nav aria-label="Main" className="ml-auto hidden items-center gap-1 md:flex">
            {LINKS.slice(1).map((l) => (
              <Link key={l.href} href={l.href} aria-current={active(path, l.href) ? "page" : undefined}
                className={`rounded-xl px-3 py-2 text-sm font-medium transition hover:bg-hover ${active(path, l.href) ? "text-text" : "text-muted"}`}>{l.label}</Link>
            ))}
          </nav>
          <div className="ml-auto md:ml-0"><ThemeToggle /></div>
        </div>
      </header>
      {path !== "/" && path !== "/assistant" && <div className="mx-auto max-w-6xl px-4 pt-3 md:hidden"><SearchBox markets={markets} /></div>}
    </>
  );
}

export function MobileNav() {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
      <ul className="mx-auto grid max-w-md grid-cols-3">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} aria-current={active(path, l.href) ? "page" : undefined}
              className={`flex h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${active(path, l.href) ? "text-accent" : "text-muted"}`}>
              <span aria-hidden className="text-lg leading-none">{l.icon}</span>{l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
