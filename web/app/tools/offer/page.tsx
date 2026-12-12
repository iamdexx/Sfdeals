import type { Metadata } from "next";
import { OfferCalc } from "@/components/OfferCalc.tsx";

export const metadata: Metadata = { title: "Offer calculator" };

export default function OfferCalculator() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold tracking-tight">Offer calculator</h1>
      <p className="mt-1 text-muted">Maximum offer = after-repair value × your percentage − repairs − your fee.</p>
      <OfferCalc />
      <p className="mt-4 text-sm text-muted">Assessed values on deal pages are tax values, not market value. Use recent nearby sales for ARV.</p>
    </div>
  );
}
