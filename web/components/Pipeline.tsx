"use client";
import { pipeline } from "@/lib/local.ts";

/** "Save deal" toggle (adds to Saved deals, the pipeline) used on deal cards and deal pages. Saved in this browser only. */
export function PipelineButton({ mk, id, addr, place, score, compact = false }: { mk: string; id: string; addr: string; place: string; score: number; compact?: boolean }) {
  const items = pipeline.use(), saved = items.some((x) => x.mk === mk && x.id === id);
  const toggle = () => pipeline.set((list) => saved ? list.filter((x) => !(x.mk === mk && x.id === id)) : [{ mk, id, addr, place, score, stage: "New", at: Date.now() }, ...list]);
  return (
    <button type="button" onClick={toggle} aria-pressed={saved} title="Keep this property in your Saved deals list (stored in this browser)"
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border font-medium transition ${compact ? "min-h-11 px-3 text-xs" : "min-h-11 px-4 text-sm"} ${saved ? "border-accent bg-accent-soft text-accent" : "border-line-strong bg-surface text-muted hover:bg-hover hover:text-text"}`}>
      <span aria-hidden>{saved ? "✓" : "+"}</span>{saved ? "Saved" : "Save deal"}
    </button>
  );
}
