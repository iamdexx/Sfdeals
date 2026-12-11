// Login gate for the Vercel-hosted CRM app and its data. index.html, /pilot/ and /data/*.json carry owner
// names and street addresses, so they are never served without a login.
//
// FAILS CLOSED: if APP_BASIC_AUTH is not set, gated paths return 401 instead of the data.
//   Vercel project > Settings > Environment Variables > APP_BASIC_AUTH = "username:password"
//   (Production and Preview), then redeploy. The browser asks for that login once per session.
//
// Public without login: the PWA manifest, icons and service worker (no property data), and the marketing,
// SEO and seller pages (/sell/, /metros/) if they are ever served from Vercel. Everything else is gated.
export const config = { matcher: "/:path*" };

const PUBLIC = [
  /^\/manifest\.json$/, /^\/pilot\/manifest\.json$/, /^\/icon-\d+\.png$/, /^\/sw\.js$/,
  /^\/favicon\.ico$/, /^\/robots\.txt$/, /^\/sell(\/|$)/, /^\/metros(\/|$)/, /^\/api\/inbound$/,
];

function denied(msg) {
  return new Response(msg, {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="SF Deals", charset="UTF-8"',
      "Cache-Control": "no-store",
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
}

function same(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export default function middleware(request) {
  const path = new URL(request.url).pathname;
  if (PUBLIC.some((re) => re.test(path))) return; // continue to the static file
  const want = process.env.APP_BASIC_AUTH || "";
  if (!want.includes(":")) return denied("Login required. The app login is not configured yet.");
  const got = request.headers.get("authorization") || "";
  if (!got.startsWith("Basic ")) return denied("Login required.");
  let pair = "";
  try { pair = atob(got.slice(6).trim()); } catch (e) { return denied("Login required."); }
  if (!same(pair, want)) return denied("Login required.");
  // authenticated: fall through to the static file (and keep authenticated data out of shared caches)
}
