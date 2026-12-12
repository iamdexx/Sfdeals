"use client";
import { useState } from "react";
import { Card, Input } from "@/components/ui.tsx";

const n = (s: string) => Math.max(0, Number(s.replace(/[^\d.]/g, "")) || 0);
const usd = (x: number) => "$" + Math.round(x).toLocaleString("en-US");

export default function OfferCalculator() {
  const [arv, setArv] = useState(""), [rep, setRep] = useState(""), [pct, setPct] = useState("70"), [fee, setFee] = useState("");
  const max = n(arv) * (n(pct) / 100) - n(rep) - n(fee);
  const field = (id: string, label: string, v: string, set: (s: string) => void, hint: string, suffix = "") => (
    <label htmlFor={id} className="block">
      <span className="text-sm font-medium">{label}</span>
      <div className="relative mt-1.5"><Input id={id} inputMode="decimal" value={v} onChange={(e) => set(e.target.value)} placeholder={hint} />{suffix && <span className="absolute right-4 top-1/2 -translate-y-1/2 text-muted">{suffix}</span>}</div>
    </label>
  );
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold tracking-tight">Offer calculator</h1>
      <p className="mt-1 text-muted">Maximum offer = after-repair value × your percentage − repairs − your fee.</p>
      <Card className="mt-6 grid gap-4 p-5 sm:grid-cols-2">
        {field("arv", "After-repair value (ARV)", arv, setArv, "e.g. 320000")}
        {field("rep", "Repair estimate", rep, setRep, "e.g. 45000")}
        {field("pct", "Percentage of ARV", pct, setPct, "70", "%")}
        {field("fee", "Your fee (optional)", fee, setFee, "e.g. 10000")}
      </Card>
      <Card className="mt-4 p-6 text-center" aria-live="polite">
        <div className="text-sm text-muted">Maximum offer</div>
        <div className={`mt-1 text-4xl font-bold num ${max > 0 ? "text-accent" : "text-faint"}`}>{n(arv) ? (max > 0 ? usd(max) : "$0") : "—"}</div>
        {n(arv) > 0 && max <= 0 && <p className="mt-2 text-sm text-muted">Repairs and fee exceed the margin at this percentage.</p>}
      </Card>
      <p className="mt-4 text-sm text-muted">Assessed values on deal pages are tax values, not market value. Use recent nearby sales for ARV.</p>
    </div>
  );
}
