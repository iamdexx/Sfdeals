"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ask } from "@/lib/assist.ts";
import { TOOLS } from "@/lib/nav.ts";

type M = { key: string; name: string; st: string; listed: number };
type Item = { group: string; label: string; sub?: string; href: string; run?: () => void };

/** Cmd-K / Ctrl-K: jump to a tool, a market or a ZIP, search the current market, or ask the assistant. */
export function CommandBar({ markets }: { markets: M[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false), [q, setQ] = useState(""), [hi, setHi] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
      else if (e.key === "Escape") setOpen(false);
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey); window.addEventListener("sfd:command", onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("sfd:command", onOpen); };
  }, []);
  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 0); }, [open]);
  if (!open) return null;

  const t = q.trim(), tl = t.toLowerCase();
  const cur = typeof location !== "undefined" ? location.pathname.match(/^\/m\/([^/]+)/)?.[1] : undefined;
  const curM = markets.find((m) => m.key === cur);
  const items: Item[] = [
    ...(t ? [{ group: "Assistant", label: `Ask: “${t}”`, sub: "Plain-English search, or / for a tool", href: "#ask", run: () => ask(t) }] : []),
    ...(t && curM ? [{ group: "Search", label: `Find “${t}” in ${curM.name}`, sub: "Address, owner or ZIP", href: `/m/${curM.key}?q=${encodeURIComponent(t)}` }] : []),
    ...TOOLS.filter((x) => !tl || x.label.toLowerCase().includes(tl)).map((x) => ({ group: "Tools", label: x.label, href: x.href })),
    ...markets.filter((m) => tl.length >= 1 && `${m.name} ${m.st}`.toLowerCase().includes(tl)).slice(0, 8)
      .map((m) => ({ group: "Markets", label: `${m.name}, ${m.st}`, sub: m.listed ? `${m.listed.toLocaleString("en-US")} deals` : "Records coming soon", href: `/m/${m.key}` })),
  ];
  const go = (it?: Item) => { if (!it) { if (t) { setOpen(false); setQ(""); ask(t); } return; } setOpen(false); setQ(""); if (it.run) it.run(); else router.push(it.href); };
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/40 px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Command bar" onMouseDown={() => setOpen(false)}>
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-line-strong bg-raised shadow-card" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-line px-4">
          <span aria-hidden className="text-muted">⌕</span>
          <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setHi(0); }} aria-label="Search or ask"
            placeholder="Jump to a market or tool, or ask: 10 hottest deals in Orange County"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, items.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); go(items[hi]); }
            }}
            className="h-14 w-full bg-transparent text-base text-text placeholder:text-faint focus:outline-none" />
          <kbd className="rounded-md border border-line-strong px-1.5 text-xs text-muted">Esc</kbd>
        </div>
        <ul role="listbox" aria-label="Results" className="max-h-[55vh] overflow-y-auto p-2">
          {items.map((it, i) => (
            <li key={it.group + it.href} role="option" aria-selected={i === hi}>
              <button type="button" onClick={() => go(it)} onMouseEnter={() => setHi(i)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left ${i === hi ? "bg-hover" : ""}`}>
                <span className="min-w-0"><span className="block truncate text-sm font-medium">{it.label}</span>{it.sub && <span className="block truncate text-xs text-muted">{it.sub}</span>}</span>
                <span className="shrink-0 text-xs text-faint">{it.group}</span>
              </button>
            </li>
          ))}
          {!items.length && <li className="px-3 py-6 text-center text-sm text-muted">No matches. Press Enter to ask the assistant.</li>}
        </ul>
      </div>
    </div>
  );
}
