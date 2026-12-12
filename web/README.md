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
- Assistant: `app/api/assistant/route.ts` calls Qwen (Alibaba Model Studio, OpenAI-compatible) server-side with
  `QWEN_API_KEY`. The model only returns a filter spec or a short answer; deals always come from our data
  (`lib/assistant.ts`). Credits live in the browser (100 free; 1 credit = 1 US cent of model list price).
  Guards: 350 output tokens, 8 questions/min and 120/day per IP, daily spend cap `ASSISTANT_DAILY_CAP_USD` (default $1),
  all in instance memory (best effort).
- No logins, no secrets in the repo.
