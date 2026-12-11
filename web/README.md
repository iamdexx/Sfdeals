# SF Deals web (phase 1 rebuild)

Next.js (App Router, TypeScript, Tailwind 4). Reads the pipeline output in `../data` at build time and never writes to it.

- `npm run build` runs `scripts/prepare-data.mjs` (markets.json, status.json, every `<market>/leads.json`) then `next build`.
- `npm run check` runs typecheck, lint and tests (tests need `npm run data` first).
- Routes: `/` home, `/m` all markets, `/m/[market]` market list, `/m/[market]/[lead]` deal page, `/assistant` (phase 2 slot).
- Every market comes from `data/markets.json`; labels go through `lib/labels.ts` (`human()`), never raw keys.
- No logins, no secrets, no model calls.
