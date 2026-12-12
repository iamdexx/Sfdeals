# Homepage hook: pitch, live proof and plain English (spec + what shipped)

Status: shipped to main on 2026-12-12. It replaces the chat-first home (7adcf99), which Deaven rejected because it had
"no hook" and looked like "a very basic app". The old pre-chat home is still at `/home-classic`.

## 1. What DealMachine's homepage does (studied live on 2026-12-12, dealmachine.com)
I fetched the public page as text only, with no bot-check workarounds. I couldn't see their motion or exact layout, so
the notes below cover the structure and copy, not the visuals.
- **The headline is an outcome**, "The Property Data You Need to Close Deals.", followed by one line that names the
  pain: find off-market properties and motivated sellers, and reach owners before anyone else.
- **Proof numbers sit right under the hero.** These are huge, round counts (240M+ people, 50M+ companies). The
  scale itself is the argument.
- **A live-looking strip runs above the fold.** It shows a row of real-looking addresses ("Owner details for 918
  Briar Creek Ct …"), so the product looks busy and real before you read anything.
- **The pain section names the status quo** ("Too much searching, not enough closing.") and lists three concrete
  frustrations: scattered data, slow manual workflows, stale data.
- **The product is shown working, not described.** There's a plain-English search example ("Vacant homes in Atlanta
  with 50%+ equity, owned 10+ years"), a results table with real-looking rows, and an export screen that shows the
  credit cost.
- **Each persona gets a section** (investors, agents, teams) with an example query and three result stats, followed by
  a testimonial with a concrete outcome ("1 to 2 flips a month").
- **The takeaway for SF Deals:** lead with the outcome, back it with big real numbers, show real records moving, show the
  product answering a plain-English question, and give one clear next step.

We didn't copy their copy, layout or assets.

## 2. What shipped above the fold
- **The pitch** comes from `web/lib/pitch.ts`. The headline, a subhead and one CTA. Headline A has a visible **Coming soon**
  tag because the Workstation isn't built (see `docs/specs/custom-workstation.md`).
- **Proof numbers count up from 0** (server HTML has the real numbers; the count-up is skipped under reduced motion):
  - metros covered (markets with leads)
  - ranked seller leads
  - properties scanned (sum of `count` across markets)
  - public-record feeds (entries in `data/<market>/sources.json` with status ok)
- **The live feed is a "Live from public records" card.** It shows how many leads had a public-record event (a code
  case opened, a tax notice, a filing) in the last 7 days. Under that, a rotating list of the most recent real events:
  signal, address, city and seller score, linked to the deal page. Up to 3 per market, newest first.
- **The pill at the top** says how many metros refreshed in the last 24 hours and the time of the newest refresh.
- **The one CTA is "Show me today's hottest deals".** It asks the assistant for top deals, so 4 real deal cards appear
  in the chat, then scrolls to the chat. Without JavaScript it jumps to the top-deals section.
- **Visuals.** A deep green ink panel with layered radial gradients, a faint grid, and an SVG street of older and
  boarded-up houses. A scan line sweeps across it, and score pins float above some of the houses. The headline uses
  Bricolage Grotesque (next/font) and the body uses Inter.
- **Motion:** a rise-in on load, the scan line, the pins and the feed rotation. All of it stops under
  `prefers-reduced-motion`.
- **Photography:** none. The GitHub connector we deploy through can only push text files, so a binary webp couldn't be
  committed. The illustration is inline SVG, so there are no image requests, no license questions and no layout shift.
  If we want real photos later (Unsplash or Pexels, free for commercial use), they need a push path that takes binaries.
- **Where the numbers come from:** `web/scripts/prepare-data.mjs` writes `generated/pulse.json` at build time. Every
  heartbeat data push rebuilds the site, so the numbers refresh with the data. `tests/pulse.test.ts` checks that the
  totals match the market files and that every feed item is a real listed deal.

Below the hook come the assistant (heading "Ask for deals the way you'd ask a partner", an example placeholder and
4 example prompts, with "Preview: the assistant isn't connected yet" kept), then today's top deals, the markets and
the tools. The sidebar, history, credits and theme toggle are unchanged. Light is still the default theme.

## 3. Pitch copy options (Deaven picks; swap with one line in `web/lib/pitch.ts`)
Each option has to work in three seconds, mention AI deal finding across the real market count (54 today, filled in
from the data), and present the AI-built workstation only as coming soon.

**Headlines**
- **A (shipped):** "The AI that finds off-market deals in 54 markets, and soon builds your whole workspace around them." + Coming soon tag
- **B:** "Ask for deals in plain English. Get ranked off-market leads from 54 markets in seconds."
- **C:** "Other tools hand you a database. SF Deals hands you the deal, in plain English, across 54 markets."

**Subheads**
- **1 (shipped):** "SF Deals scans 3.5 million properties in public records across 54 metros, scores every owner on how likely they are to sell, and answers in plain English. Coming soon: an AI-built workstation with your own numbers, layout and pinned tools."
- **2:** "Type what you want, like “vacant houses in Dallas with back taxes”, and get real, ranked leads in three seconds. 93,021 leads from 465 public-record feeds today. Your own AI-built workstation is next."

**CTA:** "Show me today's hottest deals". **Note under it:** "Free. No sign-up. Real addresses and owners."

**Honesty notes:**
- The scoring is automated rules over public records, and the chat is a keyword preview. "AI" in the headline is
  Deaven's positioning, so the assistant keeps its preview label.
- No copy promises profit or talks down to owners.

## 4. Plain-English label audit (before → after)
| Where | Before | After |
| --- | --- | --- |
| Sidebar / tools | Deals | Top deals (+ "The best-scoring properties in every city, on one page. Start here if you're new.") |
| Sidebar / tools | Assistant | Ask AI (+ "Type what you want in plain English and get matching properties back.") |
| Sidebar / tools | Offer calculator | Offer calculator (+ "Tells you the most you should offer on a house so there's still profit after repairs.") |
| Sidebar / tools | Buyers list | Cash buyers (+ "Investors who bought the most houses in a city, so wholesalers know who to sell to.") |
| Sidebar / tools | Pipeline | Saved deals (+ "Properties you saved, sorted by where you are with each one.") |
| Sidebar / tools | Markets | Markets (+ "Pick a city and see every property there, ranked by how likely the owner is to sell.") |
| Sidebar | Assistant credits | Free AI credits (hover explains only Deal Alerts use them) |
| Deal cards | Assessed $X | County value $X (hover: tax assessor's estimate, often below market) |
| Deal cards | Owed $X | Owes $X (hover: unpaid taxes or liens on public record) |
| Deal cards / deal page | Add to pipeline / In pipeline | Save deal / Saved |
| Score badge | (no explanation) | hover: what the seller score means |
| Chat deal buttons | ＄ Offer · ☰ Buyers · ▤ Pipeline | ＄ What to offer · ☰ Who buys here · ▤ Save |
| Chat suggestions | Run offer calculator / Add to pipeline / Show buyers / Open pipeline / Most owed | What should I offer? / Save this deal / Who buys here? / My saved deals / Owe the most |
| Market page sort | Best score / Most owed / Highest value | Most likely to sell / Owes the most / Highest county value |
| Deal page | Assessed value | County value estimate |
| Deal page | Signals | The public records behind the score |
| Offer page title | Offer calculator, "Maximum offer = after-repair value × your percentage − repairs − your fee." | How much should I offer? "The most you can pay for a house and still make money after fixing it up." |
| Offer fields | After-repair value (ARV) | Sale price after repairs (ⓘ ARV) + one-line help |
| Offer fields | Repair estimate | Repair cost (ⓘ) + help, default 15% of price |
| Offer fields | Percentage of ARV | Your safety margin (ⓘ the 70% rule) + help, default 70% |
| Offer fields | Your fee (optional) | Your fee (ⓘ assignment fee) + help, default $10,000 or 5% |
| Offer result | Maximum offer $X | "Offer up to $X" + "That's 70% of $P, minus $R repairs and $F fee." |
| Inline offer card | 4 empty-ish fields | the result first; fields under "Change the numbers" |
| Buyers page | Buyers list | Cash buyers, plus who it's for |
| Pipeline page | Pipeline / Your pipeline is empty | Saved deals / No saved deals yet |
| Home composer | Ask SF Deals AI about deals, markets or tools… | Try: vacant houses in Dallas with back taxes |
| Home prompts | Cash buyers in X / Top deals everywhere | Who buys houses in X? / What should I offer on a house? |

The offer calculator now shows a result with no typing. On a deal it starts from that property's county value, and
otherwise from a typical $250,000 house.

## 5. Open items
- Real photography needs a binary-capable push path (or a hosted image). The SVG ships today.
- Most of the feed today is low-score Kansas City nuisance cases and Dallas code complaints, because those are the
  sources that publish dated events. Filtering the feed to scores of 50+ would look stronger but show fewer, older items.
- The Workstation is a parked spec: `docs/specs/custom-workstation.md`. The hero says "soon" and shows a Coming soon tag
  until it exists.
