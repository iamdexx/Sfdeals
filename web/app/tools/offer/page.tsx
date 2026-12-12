import type { Metadata } from "next";
import { OfferCalc } from "@/components/OfferCalc.tsx";

export const metadata: Metadata = { title: "Offer calculator" };

export default function OfferCalculator() {
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold tracking-tight">How much should I offer?</h1>
      <p className="mt-1 text-muted">The most you can pay for a house and still make money after fixing it up. The numbers below are examples; change any of them.</p>
      <OfferCalc />
      <p className="mt-4 text-sm text-muted">Open any deal and tap “What to offer” to start from that property&apos;s numbers.</p>
    </div>
  );
}
