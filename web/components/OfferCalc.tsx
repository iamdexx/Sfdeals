"use client";
import { useId, useState } from "react";
import { Card, Input, Tip } from "@/components/ui.tsx";

const n = (s: string) => Math.max(0, Number(s.replace(/[^\d.]/g, "")) || 0);
const usd = (x: number) => "$" + Math.round(x).toLocaleString("en-US");
const r1k = (x: number) => Math.round(x / 1000) * 1000;

/** Starting numbers so a first-time visitor sees an answer without typing. From a deal, the county's value is the
 *  starting sale price (it is usually below market, which keeps the offer conservative). */
export function offerDefaults(value = 0) {
  const arv = value > 0 ? value : 250_000;
  return { arv, rep: r1k(arv * 0.15), pct: 70, fee: Math.min(10_000, r1k(arv * 0.05)) };
}
/** Most you should offer = fixed-up price × your % − repairs − your fee. */
export const maxOffer = (arv: number, pct: number, rep: number, fee: number) => arv * (pct / 100) - rep - fee;

export function OfferCalc({ arv: value = 0, compact = false }: { arv?: number; compact?: boolean }) {
  const id = useId(), d0 = offerDefaults(value);
  const [arv, setArv] = useState(String(d0.arv)), [rep, setRep] = useState(String(d0.rep)), [pct, setPct] = useState(String(d0.pct)), [fee, setFee] = useState(String(d0.fee));
  const max = maxOffer(n(arv), n(pct), n(rep), n(fee));
  const field = (k: string, label: string, tip: string, help: string, v: string, set: (s: string) => void, unit: "$" | "%") => (
    <label htmlFor={id + k} className="block min-w-0">
      <span className={`flex items-center gap-1 ${compact ? "text-xs font-semibold" : "text-sm font-semibold"}`}>{label}<Tip text={tip} /></span>
      <div className="relative mt-1">
        {unit === "$" && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">$</span>}
        <Input id={id + k} data-field={k} inputMode="decimal" value={v} onChange={(e) => set(e.target.value)} className={`${unit === "$" ? "pl-7" : ""} ${compact ? "h-10 text-sm" : ""}`} />
        {unit === "%" && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">%</span>}
      </div>
      <span className="mt-1 block text-xs text-muted">{help}</span>
    </label>
  );
  const fields = (
    <>
      {field("arv", "Sale price after repairs", "Also called ARV (after-repair value): what the house should sell for once it's fixed up. Best taken from recent sales of similar houses nearby.",
        value ? "Starts at the county's value estimate. Swap in recent nearby sales if you have them." : "What it should sell for once fixed up.", arv, setArv, "$")}
      {field("rep", "Repair cost", "Your estimate of everything needed to make the house sellable: roof, kitchen, paint, etc.", "Rough guess is fine. We start at 15% of the price.", rep, setRep, "$")}
      {field("pct", "Your safety margin", "The 70% rule: many investors pay at most 70% of the fixed-up price, minus repairs. The other 30% covers holding costs, closing costs and profit.", "Most investors use 70%. Lower is safer.", pct, setPct, "%")}
      {field("fee", "Your fee", "Also called an assignment fee: what a wholesaler charges for passing the contract to a buyer. Put 0 if you're buying it yourself.", "What you keep if you pass the deal to another buyer. 0 if you buy it.", fee, setFee, "$")}
    </>
  );
  const result = (
    <div aria-live="polite" data-result-box className={compact ? "mt-3 rounded-xl bg-accent-soft px-3 py-2.5" : "text-center"}>
      <p className={`font-bold tracking-tight ${compact ? "text-xl" : "text-3xl md:text-4xl"} ${max > 0 ? "text-accent" : "text-faint"}`} data-result>
        {n(arv) ? (max > 0 ? <>Offer up to <span className="num">{usd(max)}</span></> : "This deal doesn’t work at these numbers") : "Enter a sale price to see your offer"}
      </p>
      {n(arv) > 0 && <p className={`mt-1 text-muted ${compact ? "text-xs" : "text-sm"}`}>
        {max > 0 ? <>That&apos;s {n(pct)}% of <span className="num">{usd(n(arv))}</span>, minus <span className="num">{usd(n(rep))}</span> repairs and <span className="num">{usd(n(fee))}</span> fee.</> : "Repairs and your fee eat the whole margin. Lower them or raise the sale price."}
      </p>}
    </div>
  );
  if (compact) return <div>{result}<details className="mt-2"><summary className="cursor-pointer text-xs font-medium text-accent">Change the numbers</summary><div className="mt-2 grid grid-cols-2 gap-3">{fields}</div></details></div>;
  return (
    <>
      <Card className="mt-6 p-6">{result}</Card>
      <Card className="mt-4 grid gap-5 p-5 sm:grid-cols-2">{fields}</Card>
    </>
  );
}
