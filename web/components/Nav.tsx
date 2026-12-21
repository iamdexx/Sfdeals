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
import { activeMarket, favMarkets, recentMarkets, selectMarket } from "@/lib/assist.ts";
import { pickMarket } from "@/lib/portfolio.ts";
import { groupMarkets, marketSuggestions, matchMarkets, suggestionLabel, toggleFav } from "@/lib/markets.ts";

export type M = { key: string; name: string; st: string; listed: number; short?: string };
export type MS = M & { sigs: string[]; val: boolean };

export function ThemeToggle() {
  const flip = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("sfd_theme", next); } catch {}
  };
  return (
    <button type="button" onClick={flip} aria-label="Switch between dark and light theme"
      className="grid size-11 shrink-0 place-items-center rounded-xl text-muted transition hover:bg-hover hover:text-text">
      <span aria-hidden className="when-light-hide text-lg">☀</span><span aria-hidden className="when-dark-hide text-lg">☾</span>
    </button>
  );
}

function currentMarket(path: string) { const m = path.match(/^\/m\/([^/]+)/); return m ? m[1] : ""; }

/** Market switcher: type-ahead (city, state name or abbreviation), Recent and Favorites rows, regions and states in
 *  collapsible sections, full keyboard support. Reads and writes the one shared active market (lib/assist.ts). */
export function MarketPicker({ markets }: { markets: M[] }) {
  const path = usePathname(), router = useRouter(), fromPath = currentMarket(path), id = useId();
  const act = activeMarket.use(), recent = recentMarkets.use(), favs = favMarkets.use();
  const cur = markets.find((m) => m.key === (fromPath || act));
  const [open, setOpen] = useState(false), [q, setQ] = useState(""), [hi, setHi] = useState(0), [shut, setShut] = useState<Record<string, boolean>>({});
  const box = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null);
  const [lp, setLp] = useState(path);
  if (lp !== path) { setLp(path); setOpen(false); }
  useEffect(() => { if (open) { setTimeout(() => input.current?.focus(), 0); } }, [open]);
  // Close when a pointer goes down outside the picker. This replaces closing on blur: WebKit (Safari on Mac, every
  // browser on iPhone and iPad) does not focus a <button> when it is tapped or clicked, so pressing a market row blurred
  // the search box with relatedTarget null, the blur handler read that as focus leaving the picker and unmounted the list
  // before the click reached the row. The header then stayed on the old market (e.g. East Texas (Longview)).
  useEffect(() => {
    if (!open) return;
    const onDown = (ev: PointerEvent) => { if (!box.current?.contains(ev.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [open]);
  const byKey = (k: string) => markets.find((m) => m.key === k);
  const hits = q.trim() ? matchMarkets(q, markets) : [];
  const sug = q.trim() && !hits.length ? marketSuggestions(q, markets) : { markets: [] as M[], similar: false }; // FS-4: suggestions when nothing matches
  const near = sug.markets;
  const groups = q.trim() ? [] : groupMarkets(markets);
  const flat: M[] = q.trim() ? (hits.length ? hits : near) : [...favs.map(byKey), ...recent.filter((k) => !favs.includes(k)).map(byKey)].filter((m): m is M => !!m)
    .concat(groups.flatMap((g) => shut[g.region] ? [] : g.states.flatMap((s) => s.markets)));
  // On the chat home, the Deals tab and Cash buyers, picking a market switches it in place: those pages follow the
  // shared active market, so the visitor stays where they are instead of being sent to the market page.
  const stay = path === "/" || path === "/assistant" || path === "/deals" || path === "/tools/buyers";
  const go = (m?: M) => {
    if (!m) return;
    pickMarket(m.key); setOpen(false); setQ("");
    if (!stay) { router.push(`/m/${m.key}`); return; }
    // On the homepage the deal feeds sit below the first screen, so bring them into view after an active pick: the
    // visitor sees the picked market's deals right away. Only on a pick, never on load or reload.
    if (path === "/") requestAnimationFrame(() => document.getElementById("today")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }));
  };
  const row = (m: M, i: number) => {
    const on = favs.includes(m.key);
    return (
      <li key={m.key + ":" + i} id={`${id}-o${i}`} role="option" aria-selected={i === hi} className={`group flex items-center rounded-xl ${i === hi ? "bg-hover" : ""}`} onMouseEnter={() => setHi(i)}>
        <button type="button" onClick={() => go(m)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 text-left text-sm">
          <span className="min-w-0 flex-1 truncate"><b className="font-medium">{m.name}</b>, {m.st}</span>
          <span className="num text-xs text-faint">{m.listed ? m.listed.toLocaleString("en-US") : "(coming soon)"}</span>
        </button>
        <button type="button" onClick={() => favMarkets.set((l) => toggleFav(l, m.key))} aria-pressed={on} aria-label={on ? `Remove ${m.name} from favorites` : `Add ${m.name} to favorites`}
          className={`mr-1 grid size-11 place-items-center rounded-lg ${on ? "text-med" : "text-faint opacity-60 hover:opacity-100"}`}>{on ? "★" : "☆"}</button>
      </li>
    );
  };
  let i = -1; const next = () => ++i;
  return (
    <div ref={box} className="relative" onBlur={(ev) => { const to = ev.relatedTarget as Node | null; if (to && !box.current?.contains(to)) setOpen(false); }}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open} aria-controls={id}
        title="Switch market: type a city or state, or pick a recent or favorite one"
        className="flex h-11 max-w-[14rem] items-center gap-2 rounded-full border border-line-strong bg-surface pl-3 pr-2.5 text-sm font-medium text-text hover:bg-hover">
        <span aria-hidden className="text-link">◎</span><span className="truncate">{cur ? `${cur.short ?? cur.name}, ${cur.st}` : "All markets"}</span><span aria-hidden className="text-[10px] text-muted">▾</span>
      </button>
      {open && (
        <div className="fixed inset-x-2 top-16 z-[70] flex max-h-[75dvh] flex-col overflow-hidden rounded-2xl border border-line-strong bg-raised text-text shadow-card md:absolute md:inset-x-auto md:left-0 md:top-full md:mt-2 md:w-[22rem]">
          <div className="border-b border-line p-2">
            <label htmlFor={id + "q"} className="sr-only">Find a market</label>
            <input id={id + "q"} ref={input} value={q} autoComplete="off" role="combobox" aria-expanded={open} aria-controls={id} aria-autocomplete="list" aria-activedescendant={flat.length ? `${id}-o${Math.min(hi, flat.length - 1)}` : undefined} placeholder="City or state, e.g. buf, Alabama, NY"
              onChange={(ev) => { setQ(ev.target.value); setHi(0); }}
              onKeyDown={(ev) => {
                if (ev.key === "ArrowDown") { ev.preventDefault(); setHi((h) => Math.min(h + 1, flat.length - 1)); }
                else if (ev.key === "ArrowUp") { ev.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
                else if (ev.key === "Enter") { ev.preventDefault(); go(flat[hi]); }
                else if (ev.key === "Escape") { ev.preventDefault(); setOpen(false); }
              }}
              className="h-11 w-full rounded-xl border border-line-strong bg-surface px-3 text-base text-text placeholder:text-faint focus:border-accent focus:outline-none md:text-sm" />
          </div>
          <ul id={id} role="listbox" aria-label="Markets" className="flex-1 overflow-y-auto p-1.5">
            {q.trim() ? (hits.length ? hits.map((m) => row(m, next())) : (
              <li className="px-3 py-3 text-sm text-muted">
                <p className="py-1">No market matches “{q}”. Try a state name or abbreviation.</p>
                <ClosestLine near={near} label={suggestionLabel(sug)} hi={hi} next={next} onPick={go} onHover={setHi} onAll={() => setOpen(false)} optId={id} />
              </li>
            )) : (<>
              {favs.length > 0 && <><li role="presentation" className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-faint">★ Favorites</li>{favs.map(byKey).filter((m): m is M => !!m).map((m) => row(m, next()))}</>}
              {recent.filter((k) => !favs.includes(k)).length > 0 && <><li role="presentation" className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-faint">Recent</li>{recent.filter((k) => !favs.includes(k)).map(byKey).filter((m): m is M => !!m).map((m) => row(m, next()))}</>}
              {groups.map((g) => (
                <li key={g.region} role="presentation">
                  <button type="button" onClick={() => setShut((x) => ({ ...x, [g.region]: !x[g.region] }))} aria-expanded={!shut[g.region]}
                    className="flex w-full items-center justify-between px-3 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wide text-faint hover:text-text">
                    {g.region}<span aria-hidden>{shut[g.region] ? "+" : "–"}</span></button>
                  {!shut[g.region] && <ul role="group" aria-label={g.region}>{g.states.map((s) => (
                    <li key={s.st} role="presentation"><p className="px-3 pt-1 text-[11px] text-faint">{s.name}</p><ul role="group">{s.markets.map((m) => row(m, next()))}</ul></li>
                  ))}</ul>}
                </li>
              ))}
            </>)}
          </ul>
          <Link href="/m" onClick={() => setOpen(false)} className="border-t border-line px-4 py-2.5 text-sm font-medium text-accent hover:bg-hover">See all markets on one page →</Link>
        </div>
      )}
    </div>
  );
}

/** FS-4: under "No market matches", one line of up to 3 covered markets (each picks that market like a normal result)
 *  and an "All markets" link to /m. */
function ClosestLine({ near, label, hi, next, onPick, onHover, onAll, optId }: { near: M[]; label: string; hi: number; next: () => number; onPick: (m: M) => void; onHover: (i: number) => void; onAll: () => void; optId: string }) {
  const link = "inline-flex min-h-11 items-center rounded-lg px-1.5 font-medium text-link underline-offset-2 hover:bg-hover hover:underline";
  return (
    <p className="flex flex-wrap items-center gap-x-0.5">
      {near.length > 0 && <span className="pr-1">{label}</span>}
      {near.map((m) => { const i = next(); return (
        <button key={m.key} type="button" onClick={() => onPick(m)} onMouseEnter={() => onHover(i)} aria-label={`Switch to ${m.name}, ${m.st}`} role="option" aria-selected={i === hi} id={`${optId}-o${i}`} className={`${link} ${i === hi ? "bg-hover" : ""}`}>{m.name}, {m.st}</button>
      ); })}
      <Link href="/m" onClick={onAll} className={`${link} text-accent`}>All markets</Link>
    </p>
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
        className={`w-full rounded-2xl border border-line-strong bg-surface pl-11 pr-4 text-text placeholder:text-faint focus:border-accent focus:outline-none ${big ? "h-14 text-lg shadow-card" : "h-11 text-sm"}`} />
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
                className={`min-h-11 min-w-0 flex-1 truncate px-3 text-left text-sm ${on ? "font-medium text-text" : "text-muted"}`}>{t.title}</button>
              <button type="button" onClick={() => deleteThread(t.id)} aria-label={`Delete chat ${t.title}`}
                className="mr-1 grid size-11 shrink-0 place-items-center rounded-lg text-faint opacity-0 hover:text-text focus:opacity-100 group-hover:opacity-100 max-lg:opacity-100">×</button>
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
const MORE = TOOLS.filter((t) => !PRIMARY.includes(t.href)); // Offer calculator. Markets are chosen in the Deals tab, not here.
const isChat = (path: string) => path === "/" || path === "/assistant";

/** Chat history: a drawer that only exists on the chat surfaces (/ and /assistant), like ChatGPT's collapsible sidebar. */
function HistoryDrawer({ onClose }: { onClose: () => void }) {
  const path = usePathname(), router = useRouter();
  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-label="Your chats">
      <button type="button" aria-label="Close chats" className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="hk-drawer absolute inset-y-0 left-0 flex w-80 max-w-[86vw] flex-col border-r border-line bg-surface shadow-card">
        <div className="flex h-14 items-center justify-between px-4"><span className="font-display text-lg font-bold">Your chats</span>
          <button type="button" onClick={onClose} aria-label="Close chats" className="grid size-11 place-items-center rounded-xl text-muted hover:bg-hover">×</button></div>
        <div className="px-3"><button type="button" onClick={() => { newChat(); onClose(); if (path !== "/") router.push("/"); }}
          className="flex h-11 w-full items-center gap-2 rounded-xl bg-accent px-3 text-sm font-semibold text-accent-ink hover:brightness-110"><span aria-hidden>✎</span>New chat</button></div>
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
        className="flex h-11 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted hover:bg-hover hover:text-text">Tools <span aria-hidden className="text-[10px]">▾</span></button>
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
  return <Link href="/assistant" title="Free AI credits. Only Deal Alerts use them today." className="flex h-11 items-center gap-1.5 rounded-full border border-line-strong bg-raised px-3 text-xs font-semibold text-text hover:bg-hover"><span aria-hidden className="text-link">✦</span><span className="num">{Math.round(w.balance)}</span><span className="max-lg:sr-only">credits</span></Link>;
}

/** Phone: bottom tab bar (Home, Deals, Ask AI, Saved, More). More opens a sheet with the rest. */
function TabBar() {
  const path = usePathname(), [more, setMore] = useState(false);
  const [lp, setLp] = useState(path);
  if (lp !== path) { setLp(path); setMore(false); }
  const tabs = [{ href: "/", label: "Home", icon: "⌂" }, { href: "/deals", label: "Deals", icon: "◆" }, { href: "/assistant", label: "Ask AI", icon: "✦" }, { href: "/tools/pipeline", label: "Saved", icon: "▤" }];
  const on = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  return (
    <>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface md:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <ul className="grid h-[3.75rem] grid-cols-5">
          {tabs.map((t) => (
            <li key={t.href}><Link href={t.href} title={t.href === "/" ? "Home" : tool(t.href).desc} aria-current={on(t.href) ? "page" : undefined}
              className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${on(t.href) ? "text-link" : "text-muted"}`}>
              <span aria-hidden className="text-lg leading-none">{t.icon}</span>{t.label}</Link></li>
          ))}
          <li><button type="button" onClick={() => setMore(true)} className="flex h-full w-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted"><span aria-hidden className="text-lg leading-none">⋯</span>More</button></li>
        </ul>
      </nav>
      {more && (
        <div className="fixed inset-0 z-[60] md:hidden" role="dialog" aria-modal="true" aria-label="More">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/45" onClick={() => setMore(false)} />
          <div className="hk-sheet absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-[28px] border-t border-line bg-surface p-4 shadow-card" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
            <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" />
            <ul className="space-y-1">
              {[tool("/tools/buyers"), ...MORE].map((t) => (
                <li key={t.href}><Link href={t.href} className="flex gap-3 rounded-2xl px-3 py-3 hover:bg-hover">
                  <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">{t.icon}</span>
                  <span><span className="block font-semibold">{t.label}</span><span className="block text-sm leading-snug text-muted">{t.desc}</span></span></Link></li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between rounded-2xl bg-hover px-3 py-1"><span className="text-sm text-muted">Theme</span><ThemeToggle /></div>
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
  const pageMk = currentMarket(path);
  useEffect(() => { if (pageMk && markets.some((m) => m.key === pageMk)) selectMarket(pageMk); }, [pageMk, markets]);
  // Keep the width variable the head script set (layout.tsx) in sync when the panel is resized, reset or restored.
  useEffect(() => { document.documentElement.style.setProperty("--apw-saved", `${L.w}px`); }, [L.w]);
  const iconBtn = "grid size-11 shrink-0 place-items-center rounded-full text-muted hover:bg-hover hover:text-text";
  return (
    <div className={`${home ? "chat-home" : ""} ${L.docked ? "ap-docked" : ""}`} style={{ "--apw": "var(--apw-saved, 480px)" } as React.CSSProperties}>
      <header className="sticky top-0 z-[45] border-b border-line bg-surface text-text">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-1.5 px-3 md:px-4">
          {chatty && <button type="button" onClick={() => setHist(true)} aria-label="Your chats" title="Your chats and New chat" className={iconBtn}>☰</button>}
          <Link href="/" onClick={() => newChat()} className="mr-1 flex min-h-11 min-w-11 shrink-0 items-center gap-2 font-display text-[17px] font-extrabold tracking-tight" aria-label="SF Deals home">
            <span aria-hidden className="grid size-8 place-items-center rounded-xl bg-accent text-sm font-black text-accent-ink">SF</span><span className="max-sm:hidden">SF Deals</span>
          </Link>
          <div className="min-w-0 max-md:[&_button>span:nth-child(2)]:max-w-[7.5rem]"><MarketPicker markets={markets} /></div>
          <nav aria-label="Main" className="ml-1 hidden items-center gap-0.5 md:flex">
            {PRIMARY.map((h) => {
              const on = path.startsWith(h);
              return <Link key={h} href={h} title={tool(h).desc} aria-current={on ? "page" : undefined}
                className={`flex h-11 items-center rounded-full px-3 text-sm font-medium transition ${on ? "bg-accent-soft text-link" : "text-muted hover:bg-hover hover:text-text"}`}>{SHORT[h]}</Link>;
            })}
            <ToolsMenu />
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <button type="button" onClick={openCommand} aria-label="Search or ask (⌘K)" title="Search a city, ZIP or address, or ask the assistant (⌘K)" className={iconBtn}>⌕</button>
            {chatty && <button type="button" onClick={() => newChat()} aria-label="New chat" title="Start a new chat" className={`${iconBtn} md:hidden`}>✎</button>}
            <div className="hidden sm:block"><Credits /></div>
            <div className="hidden md:block [&_button]:text-muted [&_button:hover]:bg-hover"><ThemeToggle /></div>
          </div>
        </div>
      </header>
      {hist && <HistoryDrawer onClose={() => setHist(false)} />}
      <CommandBar markets={markets} />
      <main id="main" className={home ? "@container mx-auto max-w-6xl px-4 pb-28 pt-3 md:pb-10 md:pt-5" : `@container mx-auto max-w-6xl px-4 pt-6 ${L.open && !L.docked ? (L.full ? "pb-[50dvh]" : "pb-[calc(var(--tabh)+5rem)] md:pb-24") : "pb-28 md:pb-24"}`}>{children}</main>
      <footer className="mx-auto max-w-6xl px-4 pb-24 md:pb-8"><Link href="/m" className="inline-flex min-h-11 items-center text-sm font-medium text-muted hover:text-text">Market index</Link></footer>
      <AssistPanel markets={markets} />
      <TabBar />
    </div>
  );
}
