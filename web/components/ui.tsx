import Link from "next/link";
import { PipelineButton } from "@/components/Pipeline.tsx";
import type { ComponentProps, ReactNode } from "react";
import { SEV_WORD, compactMoney, type Sev } from "@/lib/labels.ts";
import type { Market, Row } from "@/lib/types.ts";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const BTN = {
  primary: "bg-accent text-accent-ink hover:brightness-110 shadow-glow",
  secondary: "bg-raised text-text border border-line-strong hover:bg-hover",
  ghost: "text-muted hover:text-text hover:bg-hover",
};
type BtnProps = { variant?: keyof typeof BTN; className?: string };
export function Button({ variant = "primary", className, ...p }: BtnProps & ComponentProps<"button">) {
  return <button type="button" {...p} className={cx("inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition disabled:opacity-50", BTN[variant], className)} />;
}
export function ButtonLink({ variant = "primary", className, ...p }: BtnProps & ComponentProps<typeof Link>) {
  return <Link {...p} className={cx("inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition", BTN[variant], className)} />;
}
export function Input({ className, ...p }: ComponentProps<"input">) {
  return <input {...p} className={cx("h-11 w-full rounded-xl border border-line-strong bg-surface px-4 text-base text-text placeholder:text-faint focus:border-accent focus:outline-none", className)} />;
}
export function Card({ className, ...p }: ComponentProps<"div">) {
  return <div {...p} className={cx("rounded-[1.25rem] border border-line bg-surface shadow-card", className)} />;
}

const SEV_CLS: Record<Sev, string> = {
  hot: "text-hot bg-hot/12 border-hot/30", strong: "text-strong bg-strong/12 border-strong/30",
  med: "text-med bg-med/12 border-med/30", tag: "text-tag bg-tag/10 border-tag/25",
};
// Severity tags stay quiet: neutral text, hairline border, no fill; only the small dot carries the colour. The big
// ScoreBadge is the one loud severity signal on a card.
const DOT_CLS: Record<Sev, string> = { hot: "bg-hot", strong: "bg-strong", med: "bg-med", tag: "bg-tag" };
/** A small ⓘ that explains a term on hover, tap or keyboard focus. */
export function Tip({ text }: { text: string }) {
  return (
    <span className="group relative inline-flex">
      <button type="button" aria-label={text} title={text} className="grid size-4 place-items-center rounded-full text-[11px] leading-none text-faint hover:text-accent focus:text-accent">ⓘ</button>
      <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden w-60 -translate-x-1/2 rounded-xl border border-line-strong bg-raised p-2.5 text-left text-xs font-normal normal-case leading-snug tracking-normal text-text shadow-card group-hover:block group-focus-within:block">{text}</span>
    </span>
  );
}
export const COUNTY_VALUE_TIP = "The county tax assessor's estimate of what the property is worth. It's used for property tax and is often below what it would actually sell for.";
export const OWES_TIP = "Unpaid property taxes or liens on public record. Owners who owe a lot are often more willing to sell.";

export function Chip({ sev = "tag", children, className }: { sev?: Sev; children: ReactNode; className?: string }) {
  if (sev === "tag") return <span className={cx("inline-flex max-w-full items-center gap-1.5 truncate rounded-full border px-2.5 py-1 text-xs font-medium", SEV_CLS.tag, className)}><span className="truncate">{children}</span></span>;
  return <span className={cx("inline-flex max-w-full items-center gap-1.5 truncate rounded-full border border-line px-2 py-0.5 text-[11px] font-normal text-muted", className)}>
    <span aria-hidden className={cx("size-1.5 shrink-0 rounded-full", DOT_CLS[sev])} /><span className="truncate">{children}</span></span>;
}
export function ScoreBadge({ score, sev, size = "md" }: { score: number; sev: Sev; size?: "md" | "lg" }) {
  return (
    <div aria-label={`Score ${score}, ${SEV_WORD[sev]}`} title="Seller score: the more signs on public record that the owner may sell (back taxes, code cases, vacancy), the higher it goes." className={cx("flex shrink-0 flex-col items-center justify-center rounded-2xl border num", SEV_CLS[sev], sev === "hot" && "shadow-[0_0_14px_-8px_currentColor]", size === "lg" ? "size-20" : "size-14")}>
      <span className={cx("font-bold leading-none", size === "lg" ? "text-3xl" : "text-xl")}>{score}</span>
      <span className="mt-1 text-[10px] font-semibold uppercase tracking-wide opacity-90">{SEV_WORD[sev]}</span>
    </div>
  );
}
export function EmptyState({ title, children, action, icon = "◎" }: { title: string; children?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center px-6 py-12 text-center">
      <div aria-hidden className="mb-4 grid size-14 place-items-center rounded-2xl bg-accent-soft text-2xl text-accent">{icon}</div>
      <h2 className="text-xl font-semibold">{title}</h2>
      {children && <div className="mt-2 max-w-md text-muted">{children}</div>}
      {action && <div className="mt-6 flex flex-wrap justify-center gap-3">{action}</div>}
    </Card>
  );
}
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("skeleton rounded-xl", className)} />;
}

/** One lead in a list: address first, owner and ZIP, the score badge, up to three severity chips, add-to-pipeline. */
export function LeadCard({ row, market, marketName }: { row: Row; market: string; marketName?: string }) {
  const meta = [row.o, row.z, marketName].filter(Boolean).join(" · ");
  const [lead, ...rest] = row.c; // the strongest signal reads as the one-line explanation; the others are quiet tags
  return (
    <div className="lift card-in relative isolate min-w-0 rounded-[1.25rem] border border-line bg-surface p-4 shadow-card">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[17px] font-semibold leading-snug tracking-tight">
            <Link href={`/m/${market}/${row.id}`} className="after:absolute after:inset-0 after:rounded-2xl hover:text-accent">{row.a || "Address not listed"}</Link>
          </h3>
          {lead && <p className="mt-1 line-clamp-2 text-sm leading-snug text-text/85">{lead[0]}</p>}
          {meta && <p className="mt-1 truncate text-xs text-faint">{meta}</p>}
          {rest.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{rest.map(([t, s]) => <Chip key={t} sev={s} className="max-w-[16rem]">{t}</Chip>)}</div>}
        </div>
        <ScoreBadge score={row.s} sev={row.sev} />
      </div>
      <div className="mt-3 flex items-center gap-4 border-t border-line pt-3 text-sm text-muted num">
        {row.v > 0 && <span title={COUNTY_VALUE_TIP}>County value <b className="font-semibold text-text">{compactMoney(row.v)}</b></span>}
        {row.w > 0 && <span title={OWES_TIP}>Owes <b className="font-semibold text-text">{compactMoney(row.w)}</b></span>}
        <span className="relative z-10 ml-auto"><PipelineButton compact mk={market} id={row.id} addr={row.a} place={marketName || [row.z].filter(Boolean).join("")} score={row.s} /></span>
      </div>
    </div>
  );
}

/** Grid of market tiles with their deal counts. */
export function MarketGrid({ markets }: { markets: Market[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
      {markets.map((m) => (
        <li key={m.key} className="min-w-0">
          <Link href={`/m/${m.key}`} className="lift block h-full rounded-[1.25rem] border border-line bg-surface p-4 shadow-card">
            <div className="truncate font-semibold">{m.name}</div><div className="text-sm text-muted">{m.st}</div>
            <div className="mt-3 text-sm num">{m.listed ? <><b className="text-lg text-text">{m.listed.toLocaleString("en-US")}</b> <span className="text-muted">deals</span></> : <span className="text-muted">Records coming soon</span>}</div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

