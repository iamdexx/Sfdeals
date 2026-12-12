import type { Metadata } from "next";
import { Assistant } from "@/components/Assistant.tsx";
import { getMarkets } from "@/lib/data.ts";

export const metadata: Metadata = { title: "Assistant" };

export default function AssistantPage() {
  const markets = getMarkets().map((m) => ({ key: m.key, name: m.name, st: m.st, listed: m.listed, sigs: m.sigs.map((s) => s.label) }));
  return <Assistant markets={markets} />;
}
