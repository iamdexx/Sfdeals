# SF Deals web app

Next.js (App Router, TypeScript, Tailwind 4). Production (sfdeals.vercel.app) builds this folder: Vercel project
root directory `web`, framework Next.js, "include files outside the root directory" on.

- `npm run build` runs `scripts/prepare-data.mjs` (reads `../data` read-only, writes compact per-market lists to
  `public/d/`, deal records to `generated/`, copies `../data` to `/data/...` unchanged, and the previous static app to
  `/classic`) then `next build`.
- `npm run check`: typecheck, lint, tests (tests need `npm run data` first).
- Routes: `/` home, `/m` markets, `/m/[market]`, `/m/[market]/[lead]`, `/deals`, `/assistant`, `/tools/offer`,
  `/tools/buyers`, `/tools/pipeline`, `/tools/call-script`, `/classic` (old app), `/data/...` (raw pipeline files).
- Theme default: one constant in `lib/theme.ts` (`light`). `?theme=dark|light` overrides.
- Assistant: a preview chat panel. It calls no model and no server. Plain-English deal searches are parsed by keywords
  in the browser (`lib/assistant.ts`) into removable filter chips applied to our real market lists; other questions get
  a labelled placeholder reply. Credits are shown from browser storage (100 free) and are not deducted yet.
- No logins, no secrets in the repo.
