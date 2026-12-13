import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site.ts";

// Deal pages are not disallowed: they carry a noindex tag, which crawlers can only see if they may fetch the page.
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/data/", "/classic", "/home-classic", "/tools/", "/assistant"] }], sitemap: SITE + "/sitemap.xml" };
}
