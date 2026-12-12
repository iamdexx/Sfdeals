# Deal chat (a chat scoped to one property)

Status: implementing. Requested by Deaven 2026-12-12 (t81u). Builds on the homepage chat window (fixed height, thread
scrolls inside, composer pinned) and the "Preview: the assistant isn't connected yet" label. No model calls.

## Where it lives
- Every deal page `/m/[market]/[lead]`.
- Desktop (lg and up): a fixed-height panel beside the dossier, sticky under the top bar
  (`height: calc(100dvh - 7rem)`), next to the page's own Save / What to offer / Who buys here buttons.
- Phones and narrow screens: a bottom sheet above the tab bar. Collapsed it is a one-line bar ("Ask about this deal");
  open it takes ~80% of the dynamic viewport height. The thread scrolls inside; page scroll is not trapped
  (`overscroll-behavior: contain`).
- The general assistant side panel is hidden on deal pages so there is only one chat on screen. The page's
  "What to offer" / "Who buys here" buttons, and Cmd-K questions asked on a deal page, go to the deal chat.

## What it opens with
A dossier card built only from fields that exist in the lead's data (`lib/dealchat.ts dossierRows`): owner,
address, seller score, county value estimate, amount owed on record, occupancy, property type, year built, living
area, last sale, and each public-record signal with its date when the record has one (liens, permits, code cases,
tax defaults, etc. appear as signals when the feed has them). Missing fields are left out, never invented.

## Suggested questions and answers (keyword-routed, `routeDeal`)
| Question | Answer card |
| --- | --- |
| What's a fair offer here? | The inline offer calculator, prefilled from this deal's county value. |
| Who else bought nearby? | The cash-buyers card for this market (from deed records). Our buyer data has no purchase ZIPs, so "nearest by ZIP" is not possible yet; the reply says it's market-wide. Markets without a buyer list say so. |
| What's the owner's situation? | A plain-English summary of the PUBLIC signals only (`situation`). |
Anything else gets a short help reply listing the three questions. "dossier"/"details" re-posts the dossier card.

## Compliance
- Situation answers describe records, not the person: "Here is what public records show… may already be resolved."
- No guesses about health, death, divorce or finances beyond the records. Obituary-, probate- or estate-derived
  signals are only ever worded "possible estate", with "not confirmation of anything about the owner; verify with
  the county". Amounts owed say "may have been paid since". Tested in `tests/dealchat.test.ts`.

## Saving
- Each deal's chat is its own thread, stored in this browser under `sfd_deal_chats` keyed by `<market>/<lead>`,
  tagged with the address. Reopening or refreshing the deal restores it. It is separate from homepage chats
  (`sfd_threads`) and never shows up on `/`.
- "New chat" in the panel clears that deal's thread only.

## Not in scope / open
- Real model answers (Phase 2, needs Deaven: model wiring and cost).
- Nearby buyers by ZIP needs purchase-location data in buyers.json.
