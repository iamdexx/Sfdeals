# Navigation (spec + what shipped, 2026-12-12)

Deaven: "the side menu is bad". The old 256px left sidebar stacked a New chat button, chat history, 10 markets,
6 tools, credits and a theme toggle on every page. It read like a SaaS admin panel and made every page look like a
dashboard.

## What the references do
These are from public fetches only, with no bot-check workarounds. chatgpt.com's logged-out page returns the landing
("What are you working on?", suggested actions, "Continue recent chat"). dealmachine.com returns its marketing page.
- **ChatGPT.** The conversation owns the screen. Navigation is one collapsible thin left sidebar with New chat at the
  top and the history list. It collapses to icons, and on phones it's a drawer behind a ☰ button. The landing is
  always a fresh chat; old chats are one click away in history, each at its own URL.
- **DealMachine.** A minimal top bar: logo, a few product destinations, and a small cluster of icon actions on the
  right. No permanent sidebar on the front of the product; depth comes from the page, not the chrome.

## Patterns considered
**A. Slim ink top bar + Tools menu + history drawer + phone tab bar (SHIPPED)**
- What's in it:
  - Desktop: logo, a market switcher, 4 primary destinations (Deals, Ask AI, Saved, Cash buyers), and a **Tools ▾**
    menu (Offer calculator, Markets). Each menu item shows its one-line plain-English description.
  - On the right: a search/ask icon (⌘K), the credits pill and the theme toggle.
  - Chat history is a drawer that only exists on the chat pages (/ and /assistant), opened by ☰, with New chat on top.
  - Phones: the top bar keeps the logo, search and New chat; a bottom tab bar has Home, Deals, Ask AI, Saved and
    More. More opens a sheet with Cash buyers, Offer calculator, Markets, the market switcher and the theme.
- Pros: reads like a product, not an admin panel. Gives the content the full width. Everything stays one click (two on
  phones) away. Thumb-reachable on phones. Takes the hero's ink-green look, so the chrome and the art match.
- Cons: only 4 destinations fit on the bar, so the rest go in Tools or More. The 10-market quick list is gone (the
  market switcher and ⌘K replace it).

**B. ChatGPT-style collapsible icon rail**
- What's in it: a 56px rail with icons that expands to 260px with labels and history. It's collapsed by default
  everywhere except the chat pages.
- Pros: familiar to ChatGPT users; history is always visible on the chat page.
- Cons: still a sidebar, which is exactly what Deaven disliked. Icons alone don't pass the three-second test (labels
  only show when expanded). Phones still need a drawer.

**C. Command-first launcher**
- What's in it: the logo plus one big "Search or ask anything" bar (⌘K) in the header. Everything else opens in a
  launcher grid of tool tiles with their descriptions.
- Pros: the most minimal look; very AI-forward.
- Cons: hides destinations behind a click, so it fails "everything one click away". First-time visitors don't know
  what's inside.

A won: least admin-like, keeps one-click access, and works on phones.

## Chats (ChatGPT behaviour)
- The bare `/` is always a fresh new-chat landing (hero, greeting, example prompts). It never restores an old chat and
  never sends anything by itself.
- Every conversation is saved to history in this browser (localStorage), titled from its first prompt. Once it starts,
  the URL becomes `/?c=<id>`; reloading that URL restores the exact conversation and the scroll position.
- Clicking a history item opens that conversation at its URL. New chat and the logo go back to the clean `/`. An
  unknown `?c=` falls back to the landing.
- The hero CTA starts a NEW chat (its own URL) showing today's top deals; it never reuses an old one.
- **The bug that caused the "stuck" chat:** on reload, the first render sees an empty chat before localStorage is read.
  The old sync treated that as "chat cleared", dropped the active id, and then saved the restored messages as a brand-new
  duplicate thread. Fixed in `lib/threads.ts` (syncStep, pickThread) and `lib/history.ts`. Tested in
  `tests/threads.test.ts`.

## Image credits (homepage "How it works")
All three photos are from Wikimedia Commons. They're self-hosted under `web/public/img/` as webp wrapped in SVG (the
GitHub connector only pushes text). They're shown with the brand duotone, a grid overlay and step pins.
- `boarded-gary.svg`: "Boarded up house in Gary Indiana" by Milwaukee3181 at English Wikipedia. **Public domain.**
  https://commons.wikimedia.org/wiki/File:Boarded_up_house_in_Gary_Indiana.jpg
- `abandoned-mosca.svg`: "Abandoned house outside Mosca Colorado" by JoannaPoe. **CC BY-SA 4.0.** We crop and colour-tint it.
  https://commons.wikimedia.org/wiki/File:Abandoned_house_outside_Mosca_Colorado.jpg
- `hero-porch.svg`: "House with a lit porch at night, Quebec City" by Wilfredo Rodríguez (Wilfredor). **CC0.**
  https://commons.wikimedia.org/wiki/File:House_with_a_lit_porch_at_night,_Quebec_City.jpg

None shows identifiable people. Unsplash wasn't used: its search pages returned 401 to our fetches, so I couldn't find
or credit specific photos. I didn't work around that.
