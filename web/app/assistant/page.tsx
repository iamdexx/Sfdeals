import type { Metadata } from "next";
import { AssistantPage } from "@/components/AssistPanel.tsx";
import { getMarkets } from "@/lib/data.ts";

export const metadata: Metadata = { title: "Assistant" };

export default function Page() {
  const markets = getMarkets().map((m) => ({ key: m.key, name: m.name, st: m.st, listed: m.listed, sigs: m.sigs.map((s) => s.label), val: m.hasValue }));
  return <AssistantPage markets={markets} />;
}
