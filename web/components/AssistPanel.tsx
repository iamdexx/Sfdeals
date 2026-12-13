"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { AlertsView, ModeTabs } from "@/components/Alerts.tsx";
import { ChatView, PREVIEW, runQuery, type AMarket } from "@/components/Assistant.tsx";
import { ask, context, loadRows, panel, type DealCtx, type ToolKind } from "@/lib/assist.ts";
import { deliverAlerts } from "@/lib/alerts.ts";

const WIDE = "(min-width: 1280px)";
function useWide() {
  return useSyncExternalStore(
    (f) => { const q = matchMedia(WIDE); q.addEventListener("change", f); return () => q.removeEventListener("change", f); },
    () => matchMedia(WIDE).matches, () => true);
}
export const isDealPage = (path: string) => /^\/m\/[^/]+\/[^/]+/.test(path);
const autoOpen = (path: string) => /^\/m\/[^/]+/.test(path);

/** Shared by the shell (to make room) and the panel. Docked = a right-side column at 1280px and up. */
export function usePanelLayout() {
  const p = panel.use(), path = usePathname(), wide = useWide();
  // The chat home is the assistant; deal pages have their own deal chat (components/DealChat.tsx).
  const onPage = path === "/assistant" || path === "/" || isDealPage(path);
  const open = !onPage && (p.open ?? autoOpen(path));
  return { open, docked: open && wide, wide, w: p.w, full: p.full, onPage, mode: p.mode ?? "chat" };
}

const TOOL_CMD: Record<ToolKind, string> = { offer: "/offer", buyers: "/buyers", pipeline: "/pipeline", deals: "/deals", markets: "/markets" };

/** The assistant is always one keystroke away: a resizable right panel on wide screens, a bottom sheet on phones and
 *  small laptops (a slim bar that never covers the list unless expanded). Hidden on /assistant and the chat home (/), which are full pages. */
export function AssistPanel({ markets }: { markets: AMarket[] }) {
  const L = usePanelLayout(), path = usePathname(), router = useRouter();
  const setP = (v: Partial<ReturnType<typeof panel.get>>) => panel.set((p) => ({ ...p, ...v }));
  const env = useRef({ markets, path, onPage: L.onPage, wide: L.wide });
  useEffect(() => { env.current = { markets, path, onPage: L.onPage, wide: L.wide }; });
  useEffect(() => { // command bar and deal-page buttons talk to the assistant through window events
    const onAsk = (e: Event) => {
      const q = String((e as CustomEvent).detail || ""), E = env.current;
      if (isDealPage(E.path)) { window.dispatchEvent(new CustomEvent("sfd:deal-ask", { detail: q === "/offer" ? "What's a fair offer here?" : q === "/buyers" ? "Who else bought nearby?" : q })); return; }
      if (!E.onPage) panel.set((p) => ({ ...p, open: true, full: !E.wide && q.startsWith("/") ? true : p.full }));
      const go = runQuery(q, E.markets, E.path, context.get(), { page: E.onPage, shown: q.startsWith("/") ? undefined : undefined });
      if (go) router.push(go);
    };
    const onTool = (e: Event) => onAsk(new CustomEvent("x", { detail: TOOL_CMD[(e as CustomEvent).detail as ToolKind] }));
    window.addEventListener("sfd:ask", onAsk); window.addEventListener("sfd:tool", onTool);
    return () => { window.removeEventListener("sfd:ask", onAsk); window.removeEventListener("sfd:tool", onTool); };
  }, [router]);

  useEffect(() => { // Deal Alerts: check on open and every minute while the app is open (delivers only when due)
    const tick = () => { void deliverAlerts(env.current.markets, loadRows); };
    tick(); const t = setInterval(tick, 60_000);
    return () => clearInterval(t);
  }, []);

  const drag = (e: React.PointerEvent) => {
    e.preventDefault();
    const move = (ev: PointerEvent) => setP({ w: Math.round(Math.max(320, Math.min(640, window.innerWidth - ev.clientX))) });
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  if (L.onPage) return null;

  const title = (
    <div className="flex items-center gap-2">
      <span aria-hidden className="grid size-7 place-items-center rounded-lg bg-accent text-sm text-accent-ink">✦</span>
      <span className="font-semibold max-sm:sr-only">Assistant</span>
      <span title={PREVIEW} className="rounded-full border border-med/40 bg-med/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-med">Preview</span>
    </div>
  );
  const iconBtn = "grid size-9 place-items-center rounded-lg text-muted hover:bg-hover hover:text-text";

  if (!L.open) return (
    <button type="button" onClick={() => setP({ open: true })} aria-label="Open assistant"
      className="fixed bottom-[calc(var(--tabh)+1.25rem)] right-5 z-40 flex h-12 items-center gap-2 rounded-full bg-accent px-5 font-semibold text-accent-ink shadow-[0_12px_32px_-12px_var(--accent)] hover:brightness-110">
      <span aria-hidden>✦</span>Ask AI
    </button>
  );

  if (L.docked) return (
    <aside aria-label="Assistant" data-panel="docked" className="fixed inset-y-0 right-0 z-30 flex w-[var(--ap)] flex-col border-l border-line bg-surface">
      <div role="separator" aria-orientation="vertical" aria-label="Resize assistant" onPointerDown={drag} onDoubleClick={() => setP({ w: 400 })}
        className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize hover:bg-accent/20" />
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
        {title}
        <div className="flex items-center gap-1"><ModeTabs /><button type="button" onClick={() => setP({ open: false })} aria-label="Collapse assistant" className={iconBtn}>»</button></div>
      </div>
      {L.mode === "alerts" ? <AlertsView markets={markets} /> : <ChatView markets={markets} variant="panel" />}
    </aside>
  );

  return ( // phone and small laptop: bottom sheet. Peek shows the input, chips and the latest reply; expand for the chat.
    <section aria-label="Assistant" data-panel={L.full ? "full" : "peek"}
      className={`fixed inset-x-0 bottom-[var(--tabh)] z-40 flex flex-col rounded-t-3xl border border-b-0 border-line-strong bg-surface shadow-[0_-12px_40px_-16px_rgba(5,20,15,.45)] ${L.full ? "h-[calc(88dvh-var(--tabh))]" : "max-h-[46dvh]"}`}
      style={{ paddingBottom: "var(--tabh-pad)" }}>
      <div className="flex shrink-0 items-center justify-between px-4 pt-2">
        <button type="button" onClick={() => setP({ full: !L.full })} className="flex items-center gap-2" aria-label={L.full ? "Shrink assistant" : "Expand assistant"}>{title}</button>
        <div className="flex items-center gap-0.5">
          <ModeTabs />
          <button type="button" onClick={() => setP({ full: !L.full })} aria-label={L.full ? "Shrink assistant" : "Expand assistant"} className={iconBtn}>{L.full ? "▾" : "▴"}</button>
          <button type="button" onClick={() => setP({ open: false, full: false })} aria-label="Close assistant" className={iconBtn}>×</button>
        </div>
      </div>
      {/* Collapsed on phones: a slim one-line bar (title row only). The chat opens when the bar is expanded. */}
      {L.full && (L.mode === "alerts" ? <AlertsView markets={markets} /> : <ChatView markets={markets} variant="sheet" peek={false} />)}
    </section>
  );
}

export function AssistantPage({ markets }: { markets: AMarket[] }) {
  return (
    <div>
      <div className="mx-auto mb-4 flex max-w-3xl items-center justify-between gap-3">
        <div><h1 className="text-2xl font-bold tracking-tight">Assistant <span className="ml-1 rounded-full border border-med/40 bg-med/10 px-2 py-0.5 align-middle text-xs font-semibold text-med">Preview</span></h1>
          <p className="text-sm text-muted">The brain of SF Deals: search in plain English, open any tool, or set Deal Alerts. Deal results always come from our real records.</p></div>
        <ModeTabs />
      </div>
      <PageBody markets={markets} />
    </div>
  );
}

/** Tells the assistant which deal is on screen, so its tools open with this deal's values. */
export function DealContext({ deal }: { deal: DealCtx }) {
  useEffect(() => { context.set({ mk: deal.mk, deal }); return () => context.set({}); }, [deal]);
  return null;
}

export function AskButton({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <button type="button" onClick={() => ask(q)}
      className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-xl border border-accent/40 bg-accent-soft px-4 text-sm font-semibold text-accent hover:brightness-110">
      <span aria-hidden>✦</span>{children}
    </button>
  );
}

function PageBody({ markets }: { markets: AMarket[] }) {
  const mode = panel.use().mode ?? "chat";
  return mode === "alerts" ? <div className="mx-auto flex max-w-xl flex-col rounded-2xl border border-line bg-surface shadow-card"><AlertsView markets={markets} /></div> : <ChatView markets={markets} variant="page" />;
}
