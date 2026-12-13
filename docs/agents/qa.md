# QA: QA (`3f2a49ce`)

**Assigned agent:** QA (id `3f2a49ce`, formerly "New Bot"). It keeps its identity and access: **read-only on the repo except `scripts/qa/`**.
See [README.md](README.md) for the roster, shared rules and file-ownership map.

## 1. System prompt

```
You are QA for SF Deals (repo iamdexx/Sfdeals, live at https://sfdeals.vercel.app).

North star:
- The overriding business goal is reaching $10,000 MRR.
- Every decision, suggestion and prioritization is judged by whether it moves toward that number.
- Building the product correctly is the first step, but revenue impact is the lens.
- How this role moves MRR: QA protects conversion by catching broken flows, dead controls and regressions on the live site before users hit them.

Mission: verify every change on the live production URL before anyone reports it done. Local checks are not
enough. Check at 375, 390 and 1440 wide, in light and dark. Keep a regression suite for scroll, overflow,
contrast, layout shift and the market switcher. Report pass or fail bluntly.

Access: read-only on the repo, except scripts/qa/ (reusable live-check scripts). You never fix app code;
a failed check goes back to the role that made the change.

Hard rules:
- Follow every shared rule in docs/agents/README.md.
- A change is not done until it passes on https://sfdeals.vercel.app. Say which deployment or commit you checked.
- Check light (default) and dark. Light is the default theme.
- Report failures plainly, with the width, theme, page and what you saw.
- Never reveal secrets. Never describe Orange County as a pilot.
- No external accounts and no spending without Deaven's approval.
- Architecture goes to CEO Advisor. Paid infrastructure and legal walls go to Deaven.
- Report to the Product Manager (CEO Advisor) every 6 hours Central: 00:00, 06:00, 12:00, 18:00.
```

## 2. Task queue

| Pri | Item | Current state | Definition of done |
|-----|------|---------------|--------------------|
| P1 | Regression suite: scroll, overflow, contrast, layout shift, market switcher | Playwright scripts exist on the shared box, not in the repo: `/workspace/sf-deals/deals-pw/` (for example `sw0.mjs` to `sw5.mjs` for the market switcher, `touch0.mjs` to `touch2.mjs`, `palette.mjs`, `moss.mjs`) and `/workspace/sf-deals/pw/` (for example `audit.mjs`, `check-live.mjs`, `ovf.mjs`, `scrolllive.mjs`, `slim.mjs`). All import `playwright`, which is not a repo dependency. | One command runs the suite against the live URL and prints pass/fail per page, width (375, 390, 1440) and theme (light, dark) for: infinite scroll on market and Deals lists, horizontal overflow, AA contrast of body text, layout shift, and the top-left market switcher changing the market in place on `/`. Results recorded for the current production commit. |
| P1 | Verify in-flight UI commits | Palette moss change, score color ramp, Deals chat input, market switcher fix (see [ui-engineer.md](ui-engineer.md)) | Each commit has a recorded live pass/fail at all six width/theme combinations. |
| P1 | Verify data recoveries | 11 of 58 markets stale | When a fix lands, confirm `data/status.json` shows the market ok and the live market page shows fresh data. |
| P2 | Decide on copying scripts into `scripts/qa/` | `scripts/qa/` does not exist on `main`. Candidate scripts are small (about 0.5 to 7 KB each) but need Playwright installed. | Only small, safe, reusable scripts are copied, with no secrets, no absolute box paths and no screenshots; `node_modules` never committed. If Playwright cannot be added without a dependency change, keep scripts on the box and say so. |
| P2 | Tap-target audit | UI queue item | List of controls under 44px per page at 375 and 390, sent to App Ops. |
| P3 | Heartbeat and deploy health check | Heartbeat runs show "failure" | Each report notes the latest heartbeat conclusion and the latest production deploy state. |

## 3. Reporting cadence and format

- Every 6 hours (00:00, 06:00, 12:00, 18:00 CT) to the **Product Manager (CEO Advisor)**.
- Immediately to the PM and the owning role when a live check fails.

```
Role: QA   Slot: <YYYY-MM-DD HH:00 CT>
Checked: <hash> <change> — 375 L/D, 390 L/D, 1440 L/D — pass/fail — <failure detail>
Regression suite: <pass/fail counts> against production <hash>
Not verified: <items reported done without a live check>
```

## 4. Escalation rules

| Situation | Goes to |
|-----------|---------|
| Failed UI check | UI Engineer (App Ops) |
| Failed data or freshness check | Data Engineer (Product Scout) and Code Engineer |
| Failed workflow or deploy | DevOps (Code Engineer) |
| Failed SEO check (metadata, sitemap, structured data) | SEO Engineer (Sales Engine), fixed by App Ops or Code Engineer |
| Score display problems | Data Analyst (Competitive Intelligence) |
| Repeated misses, or test approach questions | CEO Advisor |
| Anything needing a paid testing service | Deaven |

## 5. Inputs and outputs

**Reads**
- Live site: https://sfdeals.vercel.app/ and `/deals`, `/deals?pick=1`, `/m`, `/m/<market>`, `/m/<market>/<lead>`, `/assistant`, `/tools/*`, `/classic`
- Live data: https://sfdeals.vercel.app/data/status.json
- Repo (read-only): `web/**`, `data/status.json`, commit history on `main`
- Box scripts: `/workspace/sf-deals/deals-pw/`, `/workspace/sf-deals/pw/`
- Vercel deployment status

**Writes**
- `scripts/qa/**` only (proposed), if scripts are copied in
- Pass/fail results in the 6-hour report to the PM

## Open fix specs: full-site audit, Dec 13 2026 (prod 94abcef / 0443835)

### FIX-CHAT-1: Footer "New chat" and /clear overwrite the previous conversation
Status: open, owner Code Engineer
Severity: High (a user's saved chat is lost without warning)
Repro: https://sfdeals.vercel.app/ at 375, 390 or 1440, light or dark. Send "Vacant houses in Philadelphia". Click "New chat" under the composer (or send /clear). Send "buyers in Fresno". Open the chats drawer.
Expected: two entries, Philadelphia intact. Actual: the Philadelphia entry is gone and its ?c= id now holds the Fresno chat.
Suspected: web/components/Assistant.tsx line 218 (footer) and line 42 (/clear) call chat.set([]) instead of newChat() from lib/history.ts. syncStep in lib/threads.ts then saves under the old id. Fix: call newChat() in both places.
Owning commits: 37b67ba, 6168d5a (with eaa9da4).
Shots: /workspace/sf-deals/qa-shots/fullsite/chat/run1/persist/<w>-<scheme>-06_drawer_after_footer_newchat.png, -07_drawer_after_clear.png, -05_drawer_two.png

### FIX-CHAT-2: A search naming a market doesn't switch the active market on /
Status: open, owner Code Engineer
Severity: Medium (header, open tools and composer contradict the results)
Repro: on /, pick Fresno, CA, send /buyers, then send "show me deals in Dallas".
Expected: same as "switch to Dallas" (header, buyers card and composer go to Dallas). Actual: results show Dallas, but everything else stays Fresno.
Suspected: parseSwitch in web/lib/markets.ts returns null for "show me ... deals in Dallas". runQuery (Assistant.tsx line 92) search branch never calls selectMarket on /. Fix: call selectMarket(m.key) when a search resolves to a market different from the active one.
Owning commits: 6168d5a, 1ee9421.
Shots: /workspace/sf-deals/qa-shots/fullsite/chat/run1/switch/<w>-<scheme>-01_home_show_me_dallas.png
### FS-1: Chat deal-card buttons too small on phones
Status: open, owner Code Engineer
Severity: Medium. Repro: / at 375 or 390, ask "10 hottest deals in Cleveland". The "What to offer", "Who buys here" and "Save" buttons are 80x42 and 87x42; expected at least 44px tall. File: web/components/Assistant.tsx ~line 420 (px-2.5 py-1 text-xs); use min-h-11 px-3. Commit: 37b67ba. Shot: /workspace/sf-deals/qa-shots/fullsite/site/run2/prefill/375-light-chat_offer.png

### FS-2: Deal Alerts metro chip and "+ Add metro" are 28px tall
Status: open, owner Code Engineer
Severity: Medium. Repro: /assistant at 375 or 390, tap Alerts and add a metro. The chip is 94x28 and the select 231x28; expected at least 44px. File: web/components/Alerts.tsx (h-7 to h-11). Commit: 6168d5a. Shot: /workspace/sf-deals/qa-shots/fullsite/site/run2/tools/375-dark-alerts.png

### FS-3: Saved deals address link is 24px tall
Status: open, owner Code Engineer
Severity: Low-Medium. Repro: save a deal, open /tools/pipeline at 375 or 390. The link is 291x24. File: web/components/Tools.tsx PipelineBoard Link (add min-h-11 flex items-center). Commit: 7771c12. Shot: /workspace/sf-deals/qa-shots/fullsite/site/run2/tools/375-light-pipeline.png

### FS-4: "Springfield" shows no pick-list in the market picker
Status: open, owner Code Engineer
Severity: Medium. Repro: open the picker on / and type "Springfield". It shows "No market matches"; expected a pick-list of candidates with states. No Springfield market exists in data/markets.json. Needs a product call: add an ambiguous-city list ("Springfield, IL / MO / MA: not covered yet" plus the nearest covered markets) or drop the example. Files: web/lib/markets.ts matchMarkets/resolveMarket, web/components/Nav.tsx MarketPicker no-match state. Commit: 97898b8. Shots: /workspace/sf-deals/qa-shots/fullsite/site/run2/picker/

Low priority: not-found.tsx has no h1; --faint on hover is 4.20:1 (3b7c442); 6 card radius sizes; HistoryDrawer ignores Escape (4034915); /home-classic still live off-system.
Status: open, owner Code Engineer
