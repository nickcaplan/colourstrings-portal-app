# Design rules register

Every piece of Nick's design feedback becomes a row here. New feedback is not finished until it has a row, and the row says where the rule is enforced and what proves it: a named automated check, an existing gate, or review only with the rubric.

Nick, 27 December 2026: "Every time I give this sort of feedback I want you to be thinking about how we embed this so it doesn't happen again."

## How to use this

- Builders read the rule before building. Reviewers check every row against the changed screens, and say which rows they checked.
- **Test** means an automated check fails when the rule is broken. The check name is the `--check` name in `screen-rules.mjs`.
- **Review** means a person looks at the rendered page. The rubric is given, so two reviewers reach the same verdict.
- A row with neither a test nor a rubric is a gap. Add one before claiming the rule.
- Scope is per row. Where a row and a product overlay disagree, the stricter applicable rule wins. If two cannot both be followed, hold the work and settle it (see [README](README.md)).
- These rules add to the existing gates (stable controls, wrapping, Slopstrap, stale dates, PR screenshots). They do not replace them.

## Register

| # | Rule | Nick's words | Enforced | Check |
|---|------|--------------|----------|-------|
| 1 | One fact once per screen: a date, title, summary card or name appears once. Expanding shows only what was hidden. | "It's just a lot of repetition of the date. We see it in the top then we see 21st, 27th." (27 Dec 2026, Coming up). "You don't need to repeat Martin Flashman after his logo" (19 Nov 2026). "expanding must not repeat the line" (23 Dec 2026). | Every site, every screen | `duplicate-fact` + review |
| 2 | One freshness line: "Last updated", and it is the last thing on the page. No real time, no line. | "I don't like this 'last checked' thing. I mentioned that a few times." (27 Dec 2026). "No warning banners for stale data; just 'last updated' at the bottom" (22 Dec 2026). | Every site | `last-updated` |
| 3 | Nothing to show, nothing rendered: no empty panel, no expand control for content that does not exist. | "no expand control when there is nothing more to show ('This is pointless')" (23 Dec 2026). "a section with nothing to show takes little space" (24 Dec 2026). | Every site | `empty-panel` (advisory) + review |
| 4 | UI dates use ordinals: 27th Dec, not 27 December. | "use ordinal... 8th... 1st. At the moment it just says like 1 December, which I think is a bit American" (12 Dec 2026). | Every site | `ordinal-dates` |
| 5 | No control alone on a row; filters sit with the title; opening a menu or filter never moves the content. | "'Filter: All events' is just sort of hanging there" (27 Dec 2026). "I don't like all these filters like this... breaks my rule about pushing all the content down" (22 Dec 2026). "Opening a filter must not shift the page" (24 Dec 2026). | Every site | `single-control-row` (advisory), `filter-shift`, + review |
| 6 | One dominant element per screen, and the hierarchy is consistent below it. | "It's the hierarchy thing again. Just doesn't look good" (27 Dec 2026). "one of the most important parts of like good UX is the hierarchy... that should be like a very built-in basic rule that you always follow" (18 Dec 2026). | Every site | Review only: hierarchy rubric |
| 7 | One style and position per control type, across pages and sites. | "I don't want like one app to have really fat cards and another app to be really sleek... they should all have the same principles behind them" (18 Dec 2026). "filter icons and drop-downs identical everywhere" (24 Dec 2026). | Every site | Review only: consistency rubric |
| 8 | Phone density: more content, less card. No fat cards, no outlined boxes round quiet controls. | "all the cards are really fat and have loads of white space... on mobile, you want to be able to see as much as possible" (18 Dec 2026). "It all looks really squished" (21 Dec 2026). "It's all too boxey" (23 Dec 2026). | Every site | Review only: density rubric |
| 9 | Desktop is its own layout and uses the width. | "Feels like you haven't given desktop enough thought" (22 Dec 2026). "Always check Desktop" (24 Nov 2026). "Do a pass over the desktop site" (24 Dec 2026). | Every site | Review only: desktop rubric |
| 10 | Focus ring for keyboard navigation only, never after a pointer click. | "I don't want any keyboard focus" (23 Dec 2026, private Dashboard filters; see scope note). Public sites keep the keyboard ring and lose it after a pointer, as the FOA gallery fix did (27 Dec 2026). | Public sites; Dashboard has no keyboard focus at all | `focus-pointer` |
| 11 | External links open in a new tab. | "These should open new tabs" (19 Dec 2026). "This is a rule that applies across all websites" (22 Dec 2026). | Every site | `external-new-tab` |
| 12 | A favicon on every site. | "Standing rule - always include a favicon" (16 Dec 2026). | Every site | `favicon` |
| 13 | One-word CTAs. | "Let's try and keep all CTAs to one word. Status / Maps / Etc." (21 Dec 2026). | Every site | `cta-word-count` (advisory) |
| 14 | No underlined text links; use an icon, an arrow or a proper CTA. | "I want an icon or an arrow or a proper CTA" (21 Dec 2026). "I don't really like lots of words that are underlined as links. It just looks really old to me" (20 Dec 2026). | Every site | `underlined-links` (advisory) |
| 15 | X, not "Close". | "I want X, not close. Same across all sites." (23 Dec 2026). | Every site | `close-label` |
| 16 | One filter icon, no "Filters" label; the chosen value says what is filtered. | "pick a standard filter icon and stick to it everywhere"; "You never need to specify filter on a filter - just indicate what is the filter" (23 Dec 2026). | Every site | `filter-label` |
| 17 | No "demo" or "test" wording in any UI, outside the portal's staging build. | "I don't want any app I make with you to say things like 'test' or 'demo'" (11 Dec 2026). | Every site; portal staging exempt | `demo-wording` |

Already covered by existing gates, so not repeated here: stable controls between states, wrapping and mid-word breaks, no em dashes, the 17-item Slopstrap checklist, past events shown as upcoming, and before-and-after PR screenshots. See [checks.md](checks.md), [slopstrap.md](slopstrap.md) and each product overlay.

## Rule detail

### 1. One fact once
Pass: each visible date, content title and summary appears once at the tested width. The page header's date counts as the one date; a day heading under it says "Today" rather than repeating it. A summary card that repeats rows already on the screen is removed, with its badge. A badge carries state the row does not otherwise say ("Happening now"), never a copy of the row's own label.
Named exceptions, kept narrow and in the site overlay: a sticky header repeating the page title, a legend key, a sponsor logo whose name is not repeated as text.

### 2. One freshness line
Pass: the only freshness wording on the page is "Last updated <time>", it is the final content element, and it is not in the header. "Last checked", "Checked at", "As of", "Updated" and similar are findings. With no real timestamp, show nothing: "time unavailable" is a finding.
A trailing copyright or charity line after it is allowed.

### 3. Nothing to show, nothing rendered
Pass: no visible panel, card or section with no content; no expand control where there is nothing more to show; an empty state is a short line, not a bordered box.

### 4. Ordinal dates
Pass: UI dates read "27th Dec", "Sunday 27th December", "1st January". "27 December" and "December 27" are findings. Machine-readable `<time datetime>` values are unaffected.

### 5. Controls and rows
Pass: every button, filter or search control shares its row with the group it belongs to. A filter sits with the title or with the other tools. When the group genuinely does not fit, the whole group wraps together, never one orphan. Opening a filter, menu or disclosure does not move the content below it by more than 1px; menus overlay, they do not push.
A control may be alone only where it is the row's whole purpose: a form's single submit, a dialog's single action.

### 6. Hierarchy rubric (review at 390 and 1440)
- Name the one element that dominates the screen. It must be the page's subject, not a section label.
- Every other element is at least one step below it in size, weight or colour. Two elements at the same level must not be styled differently.
- No secondary label is larger or heavier than the element it labels.
- The first screen at 390 shows the page's subject and the first real content, with no more than one heading level above the content.

### 7. Consistency rubric
- The same control type has the same size, icon, weight and position on every page of the site, and across sites where the shared pattern applies.
- Compare the changed control with the same control on two other pages before passing.
- A quiet control is not boxed, outlined or filled differently from its siblings.

### 8. Density rubric (review at 390)
- The primary list shows at least three items on first load, or the page's documented minimum.
- No card spends more than about a third of its height on empty space.
- No bordered or filled box around a quiet label or a single short value.
- Enlarged text may reduce the item count; it may not clip, overlap or hide a control.

### 9. Desktop rubric (review at 1440)
- The desktop layout is designed, not the phone layout stretched: it uses the width for more information (columns, side-by-side detail, visible metadata), not wider empty margins.
- Body text stays within a readable measure (about 75 characters).
- Compare the first screen at 1440 with the first screen at 390: desktop shows more, not the same list wider.

### 10. Focus rings
Public sites: the ring appears when a control is reached by keyboard and not after a pointer click. The private Dashboard has no keyboard focus by Nick's 21 and 23 December instructions; do not apply that to public sites.

## Running the checks

`screen-rules.mjs` reads the rendered page in a real browser. It needs Playwright, so copy it into a repository that already has `playwright` or `@playwright/test`, or set `NODE_PATH`.

```
node qa/screen-rules.mjs --base http://127.0.0.1:8000 --routes /,/coming-up/ --width 390 --width 1440
node qa/screen-rules.mjs --base https://www.example.org --routes / --json --fail-on advisory
```

- Exit code 0 when nothing at or above `--fail-on` was found, 1 when something was, 2 when the run could not happen.
- `--check` runs one check; `--allow` names text that may legitimately repeat.
- `filter-shift` and `focus-pointer` interact with the page (click, Tab) and restore it afterwards.
- Its own test is `screen-rules.test.mjs`: a faulty fixture must trip every check, and a clean fixture must produce none.

## Adding a row

1. Add the row with Nick's words, the date and the scope. Quote him; do not paraphrase into something stronger or weaker.
2. Write the test first where the rule can be checked mechanically. Prove it fails on the faulty fixture and passes on the clean one.
3. Where it cannot, write the rubric so the verdict does not depend on taste.
4. Name the row in the PR or review that introduces it, and say which rows the change was checked against.
