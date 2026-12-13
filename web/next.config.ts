import type { NextConfig } from "next";

// Lead data is generated at build time from the repo's ../data (scripts/prepare-data.mjs). Deal pages that were not
// pre-rendered read generated/ on the server, so it is traced into that function.
const config: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: { "/m/[market]/[lead]": ["./generated/**"] },
  async headers() {
    return [
      { source: "/d/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=300, stale-while-revalidate=86400" }] },
      // Raw lead files and the old classic pages stay public but out of search results.
      { source: "/data/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }, { key: "Cache-Control", value: "no-cache" }] },
      { source: "/classic", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/home-classic", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
  async redirects() {
    // Old app links: /?m=<market> opens that market's page. The call script tool was removed; old links go to markets.
    return [
      { source: "/", has: [{ type: "query", key: "m", value: "(?<mk>[a-z_]+)" }], destination: "/m/:mk", permanent: false },
      { source: "/tools/call-script", destination: "/m", permanent: false },
    ];
  },
  async rewrites() {
    return [{ source: "/classic", destination: "/classic/index.html" }];
  },
};

export default config;
