"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { AssistPanel, usePanelLayout } from "@/components/AssistPanel.tsx";
import { CommandBar } from "@/components/CommandBar.tsx";
import { wallet } from "@/lib/local.ts";
import { activeThread, deleteThread, newChat, openThread, threads, useThreadSync } from "@/lib/history.ts";
import { ageGroup } from "@/lib/threads.ts";
import { TOOLS } from "@/lib/nav.ts";

export type M = { key: string; name: string; st: string; listed: number };
export type MS = M & { sigs: string[]; val: boolean };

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

const isActive = (path: string, href: string) => (href === "/m" ? path === "/m" || (path.startsWith("/m/")) : path.startsWith(href));

function History({ onNavigate }: { onNavigate?: () => void }) {
  const list = threads.use(), active = activeThread.use(), router = useRouter(), path = usePathname();
  const [now] = useState(() => Date.now());
  if (!list.length) return <p className="px-3 py-1 text-xs text-faint">Your chats show up here.</p>;
  const shown = list.slice(0, 20), groups = shown.map((t) => ageGroup(t.at, now));
  return (
    <ul className="space-y-0.5">
      {shown.map((t, i) => {
        const head = i === 0 || groups[i] !== groups[i - 1] ? groups[i] : "";
        const on = path === "/" && t.id === active;
        return (
          <li key={t.id}>
            {head && <p className="px-3 pb-1 pt-2 text-[11px] font-semibold text-faint">{head}</p>}
            <div className={`group flex items-center rounded-xl ${on ? "bg-hover" : "hover:bg-hover"}`}>
              <button type="button" onClick={() => { openThread(t.id); onNavigate?.(); if (path !== "/") router.push("/"); }}
                className={`min-h-9 min-w-0 flex-1 truncate px-3 text-left text-sm ${on ? "font-medium text-text" : "text-muted"}`}>{t.title}</button>
              <button type="button" onClick={() => deleteThread(t.id)} aria-label={`Delete chat ${t.title}`}
                className="mr-1 grid size-7 shrink-0 place-items-center rounded-lg text-faint opacity-0 hover:text-text focus:opacity-100 group-hover:opacity-100 max-lg:opacity-100">×</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function SideNav({ onNavigate, markets }: { onNavigate?: () => void; markets: M[] }) {
  const path = usePathname(), w = wallet.use(), router = useRouter();
  const live = [...markets].filter((m) => m.listed > 0).sort((a, b) => b.listed - a.listed).slice(0, 10);
  const sec = "px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wide text-faint";
  const item = (on: boolean) => `flex min-h-9 items-center gap-3 rounded-xl px-3 text-sm transition ${on ? "bg-accent-soft font-medium text-accent" : "text-muted hover:bg-hover hover:text-text"}`;
  return (
    <div className="flex h-full flex-col">
      <Link href="/" onClick={onNavigate} className="flex h-14 shrink-0 items-center gap-2 px-5 font-bold tracking-tight" aria-label="SF Deals home">
        <span aria-hidden className="grid size-8 place-items-center rounded-xl bg-accent text-sm font-black text-accent-ink">SF</span>SF Deals
      </Link>
      <div className="px-3">
        <button type="button" onClick={() => { newChat(); onNavigate?.(); if (path !== "/") router.push("/"); }}
          className="flex h-10 w-full items-center gap-2 rounded-xl border border-line-strong px-3 text-sm font-semibold hover:bg-hover">
          <span aria-hidden>✎</span>New chat<span aria-hidden className="ml-auto text-accent">✦</span>
        </button>
      </div>
      <nav aria-label="Chats, markets and tools" className="flex-1 overflow-y-auto px-3 pb-2">
        <p className={sec}>Chats</p>
        <History onNavigate={onNavigate} />
        <p className={sec}>Markets</p>
        <ul className="space-y-0.5">
          {live.map((m) => (
            <li key={m.key}><Link href={`/m/${m.key}`} onClick={onNavigate} aria-current={path.startsWith(`/m/${m.key}`) ? "page" : undefined} className={item(path.startsWith(`/m/${m.key}`))}>
              <span className="min-w-0 flex-1 truncate">{m.name}, {m.st}</span><span className="num text-xs text-faint">{m.listed.toLocaleString("en-US")}</span></Link></li>
          ))}
          <li><Link href="/m" onClick={onNavigate} title={TOOLS[0].desc} className={item(path === "/m")}><span className="flex-1">All markets</span><span aria-hidden>→</span></Link></li>
        </ul>
        <p className={sec}>Tools</p>
        <ul className="space-y-0.5">
          {TOOLS.filter((l) => l.href !== "/m").map((l) => {
            const on = isActive(path, l.href);
            return (
              <li key={l.href}>
                <Link href={l.href} onClick={onNavigate} title={l.desc} aria-current={on ? "page" : undefined} className={`${item(on)} items-start py-1.5`}>
                  <span aria-hidden className="mt-0.5 w-5 shrink-0 text-center text-base">{l.icon}</span>
                  <span className="min-w-0"><span className="block">{l.label}</span><span className="block text-[11px] font-normal leading-snug text-faint">{l.desc}</span></span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="space-y-1 border-t border-line p-3">
        <Link href="/assistant" onClick={onNavigate} className="flex items-center justify-between rounded-xl px-3 py-2 text-sm hover:bg-hover">
          <span className="text-muted" title="Free credits for the AI assistant. Only Deal Alerts use them today.">Free AI credits</span><b className="num">{w.balance.toFixed(w.balance < 10 ? 2 : 0)}</b>
        </Link>
        <div className="flex items-center justify-between px-1"><span className="px-2 text-xs text-faint">Theme</span><ThemeToggle /></div>
      </div>
    </div>
  );
}

function openCommand() { window.dispatchEvent(new Event("sfd:command")); }

export function AppShell({ markets, children }: { markets: MS[]; children: React.ReactNode }) {
  const [open, setOpen] = useState(false), path = usePathname();
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setOpen(false); } // close the drawer after navigation
  const L = usePanelLayout(), home = path === "/";
  useThreadSync();
  return (
    <div className={`lg:pl-64 ${home ? "chat-home" : ""} ${L.docked ? "ap-docked" : ""}`} style={{ "--apw": `${L.w}px` } as React.CSSProperties}>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-line bg-bg lg:block"><SideNav markets={markets} /></aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line bg-surface shadow-card"><SideNav markets={markets} onNavigate={() => setOpen(false)} /></div>
        </div>
      )}
      {home ? (
        <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur-xl lg:hidden">
          <div className="flex h-14 items-center gap-2 px-3">
            <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="grid size-10 shrink-0 place-items-center rounded-xl text-lg text-muted hover:bg-hover hover:text-text">☰</button>
            <span className="font-bold tracking-tight">SF Deals <span className="text-accent">AI</span></span>
            <button type="button" onClick={newChat} aria-label="New chat" className="ml-auto grid size-10 shrink-0 place-items-center rounded-xl text-lg text-muted hover:bg-hover hover:text-text">✎</button>
          </div>
        </header>
      ) : (
      <header className="sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4">
          <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="grid size-10 shrink-0 place-items-center rounded-xl text-lg text-muted hover:bg-hover hover:text-text lg:hidden">☰</button>
          <Link href="/" className="mr-1 grid size-8 shrink-0 place-items-center rounded-xl bg-accent text-sm font-black text-accent-ink lg:hidden" aria-label="SF Deals home">SF</Link>
          <MarketPicker markets={markets} />
          <button type="button" onClick={openCommand}
            className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 text-left text-sm text-faint hover:bg-hover">
            <span aria-hidden>⌕</span><span className="truncate">Search or ask the assistant</span>
            <kbd className="ml-auto hidden rounded-md border border-line-strong px-1.5 text-xs text-muted sm:inline">⌘K</kbd>
          </button>
        </div>
      </header>
      )}
      <CommandBar markets={markets} />
      <main id="main" className={home ? "@container mx-auto max-w-5xl px-4 pb-6 lg:pt-4" : `@container mx-auto max-w-6xl px-4 pt-6 ${L.open && !L.docked ? "pb-[50dvh]" : "pb-24"}`}>{children}</main>
      <AssistPanel markets={markets} />
    </div>
  );
}
