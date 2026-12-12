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
              <button type="button" onClick={() => { openThread(t.id); onNavigate?.(); if (path !== "/" && path !== "/assistant") router.push(`/?c=${t.id}`); }}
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

const PRIMARY = ["/deals", "/assistant", "/tools/pipeline", "/tools/buyers"];
const SHORT: Record<string, string> = { "/deals": "Deals", "/assistant": "Ask AI", "/tools/pipeline": "Saved", "/tools/buyers": "Cash buyers" };
const tool = (href: string) => TOOLS.find((t) => t.href === href)!;
const MORE = TOOLS.filter((t) => !PRIMARY.includes(t.href)); // Offer calculator, Markets
const isChat = (path: string) => path === "/" || path === "/assistant";

/** Chat history: a drawer that only exists on the chat surfaces (/ and /assistant), like ChatGPT's collapsible sidebar. */
function HistoryDrawer({ onClose }: { onClose: () => void }) {
  const path = usePathname(), router = useRouter();
  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Your chats">
      <button type="button" aria-label="Close chats" className="absolute inset-0 bg-[#05140f]/50 backdrop-blur-[2px]" onClick={onClose} />
      <div className="hk-drawer absolute inset-y-0 left-0 flex w-80 max-w-[86vw] flex-col border-r border-line bg-surface shadow-[0_30px_80px_-20px_rgba(5,20,15,.6)]">
        <div className="flex h-14 items-center justify-between px-4"><span className="font-display text-lg font-bold">Your chats</span>
          <button type="button" onClick={onClose} aria-label="Close chats" className="grid size-9 place-items-center rounded-xl text-muted hover:bg-hover">×</button></div>
        <div className="px-3"><button type="button" onClick={() => { newChat(); onClose(); if (path !== "/") router.push("/"); }}
          className="flex h-11 w-full items-center gap-2 rounded-xl bg-accent px-3 text-sm font-semibold text-accent-ink shadow-glow hover:brightness-110"><span aria-hidden>✎</span>New chat</button></div>
        <div className="flex-1 overflow-y-auto px-3 py-3"><History onNavigate={onClose} /></div>
        <p className="border-t border-line px-4 py-3 text-xs text-faint">Chats are saved in this browser only.</p>
      </div>
    </div>
  );
}

/** "Tools" menu: the less-used destinations, each with its one-line description. */
function ToolsMenu() {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), path = usePathname();
  const [lp, setLp] = useState(path);
  if (lp !== path) { setLp(path); setOpen(false); }
  return (
    <div ref={box} className="relative" onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
        className="flex h-9 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-white/75 hover:bg-white/10 hover:text-white">Tools <span aria-hidden className="text-[10px]">▾</span></button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-line-strong bg-raised p-1.5 text-text shadow-card">
          {MORE.map((t) => (
            <Link key={t.href} role="menuitem" href={t.href} className="flex gap-3 rounded-xl px-3 py-2.5 hover:bg-hover">
              <span aria-hidden className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">{t.icon}</span>
              <span><span className="block text-sm font-semibold">{t.label}</span><span className="block text-xs leading-snug text-muted">{t.desc}</span></span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Credits() {
  const w = wallet.use();
  return <Link href="/assistant" title="Free AI credits. Only Deal Alerts use them today." className="flex h-9 items-center gap-1.5 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-3 text-xs font-semibold text-emerald-100 hover:bg-emerald-300/20"><span aria-hidden className="text-emerald-300">✦</span><span className="num">{Math.round(w.balance)}</span><span className="max-lg:sr-only">credits</span></Link>;
}

/** Phone: bottom tab bar (Home, Deals, Ask AI, Saved, More). More opens a sheet with the rest. */
function TabBar({ markets }: { markets: M[] }) {
  const path = usePathname(), [more, setMore] = useState(false);
  const [lp, setLp] = useState(path);
  if (lp !== path) { setLp(path); setMore(false); }
  const tabs = [{ href: "/", label: "Home", icon: "⌂" }, { href: "/deals", label: "Deals", icon: "◆" }, { href: "/assistant", label: "Ask AI", icon: "✦" }, { href: "/tools/pipeline", label: "Saved", icon: "▤" }];
  const on = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  return (
    <>
      <nav aria-label="Main" className="ink-panel fixed inset-x-0 bottom-0 z-40 border-t border-white/10 md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <ul className="grid h-[3.75rem] grid-cols-5">
          {tabs.map((t) => (
            <li key={t.href}><Link href={t.href} title={t.href === "/" ? "Home" : tool(t.href).desc} aria-current={on(t.href) ? "page" : undefined}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${on(t.href) ? "text-emerald-300" : "text-white/60"}`}>
              <span aria-hidden className="text-lg leading-none">{t.icon}</span>{t.label}</Link></li>
          ))}
          <li><button type="button" onClick={() => setMore(true)} className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-white/60"><span aria-hidden className="text-lg leading-none">⋯</span>More</button></li>
        </ul>
      </nav>
      {more && (
        <div className="fixed inset-0 z-[60] md:hidden" role="dialog" aria-modal="true" aria-label="More">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-[#05140f]/50" onClick={() => setMore(false)} />
          <div className="hk-sheet absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-[28px] border-t border-line bg-surface p-4 shadow-card" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
            <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" />
            <ul className="space-y-1">
              {[tool("/tools/buyers"), ...MORE].map((t) => (
                <li key={t.href}><Link href={t.href} className="flex gap-3 rounded-2xl px-3 py-3 hover:bg-hover">
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">{t.icon}</span>
                  <span><span className="block font-semibold">{t.label}</span><span className="block text-sm leading-snug text-muted">{t.desc}</span></span></Link></li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between rounded-2xl bg-hover px-3 py-2"><span className="text-sm text-muted">Market</span><MarketPicker markets={markets} /></div>
            <div className="mt-2 flex items-center justify-between rounded-2xl bg-hover px-3 py-1"><span className="text-sm text-muted">Theme</span><ThemeToggle /></div>
          </div>
        </div>
      )}
    </>
  );
}

function openCommand() { window.dispatchEvent(new Event("sfd:command")); }

/** Slim top bar in the hero's ink-green: logo, market switcher, 4 primary destinations, Tools menu, search, credits,
 *  theme. Chat history is a drawer on the chat surfaces only. Phones get a bottom tab bar. */
export function AppShell({ markets, children }: { markets: MS[]; children: React.ReactNode }) {
  const [hist, setHist] = useState(false), path = usePathname();
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setHist(false); }
  const L = usePanelLayout(), home = path === "/", chatty = isChat(path);
  useThreadSync(path);
  const iconBtn = "grid size-9 shrink-0 place-items-center rounded-full text-white/75 hover:bg-white/10 hover:text-white";
  return (
    <div className={`${home ? "chat-home" : ""} ${L.docked ? "ap-docked" : ""}`} style={{ "--apw": `${L.w}px` } as React.CSSProperties}>
      <header className="ink-panel sticky top-0 z-30 border-b border-white/10 text-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-1.5 px-3 md:px-4">
          {chatty && <button type="button" onClick={() => setHist(true)} aria-label="Your chats" title="Your chats and New chat" className={iconBtn}>☰</button>}
          <Link href="/" onClick={() => newChat()} className="mr-1 flex shrink-0 items-center gap-2 font-display text-[17px] font-extrabold tracking-tight" aria-label="SF Deals home">
            <span aria-hidden className="grid size-8 place-items-center rounded-xl bg-emerald-400 text-sm font-black text-[#032018] shadow-[0_0_24px_-4px_rgba(52,211,153,.8)]">SF</span><span className="max-sm:hidden">SF Deals</span>
          </Link>
          <div className="hidden md:block"><MarketPicker markets={markets} /></div>
          <nav aria-label="Main" className="ml-1 hidden items-center gap-0.5 md:flex">
            {PRIMARY.map((h) => {
              const on = path.startsWith(h);
              return <Link key={h} href={h} title={tool(h).desc} aria-current={on ? "page" : undefined}
                className={`flex h-9 items-center rounded-full px-3 text-sm font-medium transition ${on ? "bg-emerald-300/15 text-emerald-200" : "text-white/75 hover:bg-white/10 hover:text-white"}`}>{SHORT[h]}</Link>;
            })}
            <ToolsMenu />
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <button type="button" onClick={openCommand} aria-label="Search or ask (⌘K)" title="Search a city, ZIP or address, or ask the assistant (⌘K)" className={iconBtn}>⌕</button>
            {chatty && <button type="button" onClick={() => newChat()} aria-label="New chat" title="Start a new chat" className={`${iconBtn} md:hidden`}>✎</button>}
            <div className="hidden sm:block"><Credits /></div>
            <div className="hidden md:block [&_button]:text-white/75 [&_button:hover]:bg-white/10"><ThemeToggle /></div>
          </div>
        </div>
      </header>
      {hist && <HistoryDrawer onClose={() => setHist(false)} />}
      <CommandBar markets={markets} />
      <main id="main" className={home ? "@container mx-auto max-w-6xl px-4 pb-28 pt-3 md:pb-10 md:pt-5" : `@container mx-auto max-w-6xl px-4 pt-6 ${L.open && !L.docked ? "pb-[50dvh]" : "pb-28 md:pb-24"}`}>{children}</main>
      <AssistPanel markets={markets} />
      <TabBar markets={markets} />
    </div>
  );
}
