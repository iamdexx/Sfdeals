import type { MetadataRoute } from "next";
import { getMarkets } from "@/lib/data.ts";
import { SITE } from "@/lib/site.ts";

// Home, /m, /deals and one page per market that has listed leads. No deal pages, tools, assistant or classic pages.
// Markets with 0 leads are noindexed, so they stay out until they list leads.
export default function sitemap(): MetadataRoute.Sitemap {
  const built = new Date();
  const markets = getMarkets().filter((m) => m.listed > 0);
  return [
    { url: SITE + "/", lastModified: built, changeFrequency: "daily", priority: 1 },
    { url: SITE + "/m", lastModified: built, changeFrequency: "daily", priority: 0.8 },
    { url: SITE + "/deals", lastModified: built, changeFrequency: "daily", priority: 0.5 },
    ...markets.map((m) => ({ url: SITE + "/m/" + m.key, lastModified: Date.parse(m.updated) ? new Date(m.updated) : built, changeFrequency: "daily" as const, priority: 0.8 })),
  ];
}
