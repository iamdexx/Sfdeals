"use client";
import { useId, useState } from "react";
import { Card, Input } from "@/components/ui.tsx";

const n = (s: string) => Math.max(0, Number(s.replace(/[^\d.]/g, "")) || 0);
const usd = (x: number) => "$" + Math.round(x).toLocaleString("en-US");

/** Max offer = ARV × % − repairs − fee. `arv` prefills from a deal's assessed value when the assistant opens it. */
export function OfferCalc({ arv: arv0 = 0, compact = false }: { arv?: number; compact?: boolean }) {
  const id = useId();
  const [arv, setArv] = useState(arv0 ? String(arv0) : ""), [rep, setRep] = useState(""), [pct, setPct] = useState("70"), [fee, setFee] = useState("");
  const max = n(arv) * (n(pct) / 100) - n(rep) - n(fee);
  const field = (k: string, label: string, v: string, set: (s: string) => void, hint: string, suffix = "") => (
    <label htmlFor={id + k} className="block min-w-0">
      <span className={compact ? "text-xs font-medium text-muted" : "text-sm font-medium"}>{label}</span>
      <div className="relative mt-1"><Input id={id + k} data-field={k} inputMode="decimal" value={v} onChange={(e) => set(e.target.value)} placeholder={hint} className={compact ? "h-10 px-3 text-sm" : ""} />{suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-muted">{suffix}</span>}</div>
    </label>
  );
  const result = (
    <div aria-live="polite" className={compact ? "mt-3 flex items-baseline justify-between rounded-xl bg-accent-soft px-3 py-2" : ""}>
      <div className="text-sm text-muted">Maximum offer</div>
      <div data-result className={`font-bold num ${compact ? "text-2xl" : "mt-1 text-4xl"} ${max > 0 ? "text-accent" : "text-faint"}`}>{n(arv) ? (max > 0 ? usd(max) : "$0") : "—"}</div>
    </div>
  );
  if (compact) return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        {field("arv", "After-repair value", arv, setArv, "e.g. 320000")}{field("rep", "Repairs", rep, setRep, "e.g. 45000")}
        {field("pct", "% of ARV", pct, setPct, "70", "%")}{field("fee", "Your fee", fee, setFee, "optional")}
      </div>
      {result}
    </div>
  );
  return (
    <>
      <Card className="mt-6 grid gap-4 p-5 sm:grid-cols-2">
        {field("arv", "After-repair value (ARV)", arv, setArv, "e.g. 320000")}{field("rep", "Repair estimate", rep, setRep, "e.g. 45000")}
        {field("pct", "Percentage of ARV", pct, setPct, "70", "%")}{field("fee", "Your fee (optional)", fee, setFee, "e.g. 10000")}
      </Card>
      <Card className="mt-4 p-6 text-center">{result}{n(arv) > 0 && max <= 0 && <p className="mt-2 text-sm text-muted">Repairs and fee exceed the margin at this percentage.</p>}</Card>
    </>
  );
}
