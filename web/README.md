# SF Deals web app

Next.js (App Router, TypeScript, Tailwind 4). Production (sfdeals.vercel.app) builds this folder: Vercel project
root directory `web`, framework Next.js, "include files outside the root directory" on.

- `npm run build` runs `scripts/prepare-data.mjs` (reads `../data` read-only, writes compact per-market lists to
  `public/d/`, deal records to `generated/`, copies `../data` to `/data/...` unchanged, and the previous static app to
  `/classic`) then `next build`.
- `npm run check`: typecheck, lint, tests (tests need `npm run data` first).
- Routes: `/` chat home (ChatGPT-style, see `docs/specs/chat-home.md`), `/home-classic` (previous homepage), `/m` markets, `/m/[market]`, `/m/[market]/[lead]`, `/deals`, `/assistant`, `/tools/offer`,
  `/tools/buyers`, `/tools/pipeline`, `/classic` (old app), `/data/...` (raw pipeline files).
- Theme default: one constant in `lib/theme.ts` (`light`). `?theme=dark|light` overrides.
- Assistant (the centre of the app, preview, no model, no server): a resizable right panel at 1280px+ and a bottom
  sheet below that (`components/AssistPanel.tsx`), open by default on market and deal pages. Plain-English searches are
  parsed by keywords (`lib/assistant.ts`) into removable chips that filter the real market list; tools (offer calculator
  prefilled from the deal, buyers, pipeline, top deals, markets) open inline in the chat; `/` lists commands; Cmd-K
  sends queries to it. Every reply is labelled "Preview: the assistant isn't connected yet".
- Deal Alerts (Alerts tab in the panel, `lib/alerts.ts`): preferences in localStorage; while the app is open it checks
  on open and every minute, and when due (daily/weekly) posts new real hot leads as alert cards, 1 browser credit per
  deal, max 10 per run, ledger kept. Stops at 0 credits. Beta preview only; no backend or push.
- No logins, no secrets in the repo.
