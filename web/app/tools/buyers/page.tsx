import type { Metadata } from "next";
import { BuyersList } from "@/components/Tools.tsx";
import { getMarkets } from "@/lib/data.ts";

export const metadata: Metadata = { title: "Buyers list" };
export default function Buyers() {
  return <BuyersList markets={getMarkets().map((m) => ({ key: m.key, name: m.name, st: m.st }))} />;
}
