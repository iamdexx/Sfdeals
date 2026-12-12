import Link from "next/link";
import { PipelineButton } from "@/components/Pipeline.tsx";
import type { ComponentProps, ReactNode } from "react";
import { SEV_WORD, compactMoney, type Sev } from "@/lib/labels.ts";
import type { Market, Row } from "@/lib/types.ts";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const BTN = {
  primary: "bg-accent text-accent-ink hover:brightness-110 shadow-[0_8px_24px_-12px_var(--accent)]",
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
  return <div {...p} className={cx("rounded-2xl border border-line bg-surface shadow-card", className)} />;
}

const SEV_CLS: Record<Sev, string> = {
  hot: "text-hot bg-hot/12 border-hot/30", strong: "text-strong bg-strong/12 border-strong/30",
  med: "text-med bg-med/12 border-med/30", tag: "text-tag bg-tag/10 border-tag/25",
};
export function Chip({ sev = "tag", children, className }: { sev?: Sev; children: ReactNode; className?: string }) {
  return <span className={cx("inline-flex max-w-full items-center gap-1.5 truncate rounded-full border px-2.5 py-1 text-xs font-medium", SEV_CLS[sev], className)}>
    {sev !== "tag" && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-current" />}<span className="truncate">{children}</span></span>;
}
export function ScoreBadge({ score, sev, size = "md" }: { score: number; sev: Sev; size?: "md" | "lg" }) {
  return (
    <div aria-label={`Score ${score}, ${SEV_WORD[sev]}`} className={cx("flex shrink-0 flex-col items-center justify-center rounded-2xl border num", SEV_CLS[sev], size === "lg" ? "size-20" : "size-14")}>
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
  return (
    <div className="relative min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:border-line-strong">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold">
            <Link href={`/m/${market}/${row.id}`} className="after:absolute after:inset-0 after:rounded-2xl hover:text-accent">{row.a || "Address not listed"}</Link>
          </h3>
          {meta && <p className="mt-0.5 truncate text-sm text-muted">{meta}</p>}
          <div className="mt-3 flex flex-wrap gap-1.5">{row.c.map(([t, s]) => <Chip key={t} sev={s} className="max-w-[16rem]">{t}</Chip>)}</div>
        </div>
        <ScoreBadge score={row.s} sev={row.sev} />
      </div>
      <div className="mt-3 flex items-center gap-4 border-t border-line pt-3 text-sm text-muted num">
        {row.v > 0 && <span>Assessed <b className="font-semibold text-text">{compactMoney(row.v)}</b></span>}
        {row.w > 0 && <span>Owed <b className="font-semibold text-text">{compactMoney(row.w)}</b></span>}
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
          <Link href={`/m/${m.key}`} className="block h-full rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:border-line-strong hover:bg-raised">
            <div className="truncate font-semibold">{m.name}</div><div className="text-sm text-muted">{m.st}</div>
            <div className="mt-3 text-sm num">{m.listed ? <><b className="text-lg text-text">{m.listed.toLocaleString("en-US")}</b> <span className="text-muted">deals</span></> : <span className="text-muted">Records coming soon</span>}</div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

