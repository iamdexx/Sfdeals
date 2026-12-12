import type { NextConfig } from "next";

// Lead data is generated at build time from the repo's ../data (scripts/prepare-data.mjs). Deal pages that were not
// pre-rendered and the assistant route read generated/ on the server, so it is traced into those functions.
const config: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: { "/m/[market]/[lead]": ["./generated/**"], "/api/assistant": ["./generated/markets.json"] },
  async headers() {
    return [
      { source: "/d/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=300, stale-while-revalidate=86400" }] },
      { source: "/data/:path*", headers: [{ key: "Cache-Control", value: "no-cache" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
  async redirects() {
    // Old app links: /?m=<market> opens that market's page.
    return [{ source: "/", has: [{ type: "query", key: "m", value: "(?<mk>[a-z_]+)" }], destination: "/m/:mk", permanent: false }];
  },
  async rewrites() {
    return [{ source: "/classic", destination: "/classic/index.html" }];
  },
};

export default config;
