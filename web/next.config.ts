import type { NextConfig } from "next";

// Lead data is generated at build time from the repo's ../data (scripts/prepare-data.mjs). Deal pages that were not
// pre-rendered read generated/ on the server, so it must be traced into the function bundle.
const config: NextConfig = {
  poweredByHeader: false,
  outputFileTracingIncludes: { "/m/[market]/[lead]": ["./generated/**"] },
  async headers() {
    return [{ source: "/d/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=300, stale-while-revalidate=86400" }] }];
  },
};

export default config;
