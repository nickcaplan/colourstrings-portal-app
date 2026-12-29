# Design rules register

Every piece of Nick's design feedback becomes a row here. New feedback is not finished until it has a row, and the row says where the rule is enforced and what proves it: a named automated check, an existing gate, or review only with the rubric.

The feedback is recorded as a paraphrase with its date and screen, not as a quotation: these repositories are public and the conversations are private.

## How to use this

- Builders read the rule before building. Reviewers check every row against the changed screens, and say which rows they checked.
- **Test** means an automated check fails when the rule is broken. The check name is the `--check` name in `screen-rules.mjs`.
- **Review** means a person looks at the rendered page. The rubric is given, so two reviewers reach the same verdict.
- A row with neither a test nor a rubric is a gap. Add one before claiming the rule.
- The "Enforced" column describes the scope of the rule, not the coverage of this repository's gate. What the gate actually covers today is stated under "Running the checks" below.
- Where a row and a product overlay disagree, the stricter applicable rule wins. If two cannot both be followed, hold the work and settle it (see the shared QA checklist).
- These rules add to the existing gates (stable controls, wrapping, Slopstrap, stale dates, PR screenshots). They do not replace them.

## Register

| # | Rule | Where it came from | Enforced | Check |
|---|------|--------------------|----------|-------|
| 1 | One fact once per screen: a date, title, summary card or name appears once. Expanding shows only what was hidden. | 27 Dec 2026, a dated list screen: the date repeated in the header and again on every row. 19 Nov 2026: a name repeated next to its logo. 23 Dec 2026: expanding repeated the line it expanded. | Every screen | `duplicate-fact` + review |
| 2 | One freshness line: "Last updated", and it is the last thing on the page. No real time, no line. | 27 Dec 2026: a "last checked" label was rejected, and had been raised before. 22 Dec 2026: no warning banner for stale data, just "last updated" at the bottom. | Every screen | `last-updated` |
| 3 | Nothing to show, nothing rendered: no empty panel, no expand control for content that does not exist. | 23 Dec 2026: an expand control with nothing behind it. 24 Dec 2026: an empty section should take little space. | Every screen | `empty-panel` (advisory) + review |
| 4 | UI dates use ordinals: 27th Dec, not 27 December. | 12 Dec 2026: dates read "1 December", which he reads as an American convention; he asked for 1st, 8th. | Every screen | `ordinal-dates` |
| 5 | No control alone on a row; filters sit with the title; opening a menu or filter never moves the content. | 27 Dec 2026: a lone "Filter: All events" control. 22 Dec 2026: filters pushed the content down. 24 Dec 2026: opening a filter must not shift the page. | Every screen | `single-control-row` (advisory), `filter-shift`, + review |
| 6 | One dominant element per screen, and the hierarchy is consistent below it. | 27 Dec 2026: hierarchy again, the screen did not read well. 18 Dec 2026: hierarchy is a basic rule he expects every time. | Every screen | Review only: hierarchy rubric |
| 7 | One style and position per control type, across pages and sites. | 18 Dec 2026: apps should share the same principles rather than one having fat cards and another sleek ones. 24 Dec 2026: filter icons and drop-downs identical everywhere. | Every screen | Review only: consistency rubric |
| 8 | Phone density: more content, less card. No fat cards, no outlined boxes round quiet controls. | 18 Dec 2026: cards too fat with white space; on a phone he wants to see as much as possible. 21 Dec 2026: the page read as cramped. 23 Dec 2026: too boxed. | Every screen | Review only: density rubric |
| 9 | Desktop is its own layout and uses the width. | 22 Dec 2026: desktop had not been thought through. 24 Nov 2026: always check desktop. 24 Dec 2026: do a desktop pass. | Every screen | Review only: desktop rubric |
| 10 | Focus ring for keyboard navigation only, never after a pointer click. | 23 Dec 2026: a product-specific exception was recorded; product-specific exceptions live in that product's overlay, not here. | Public sites; product-specific exceptions belong in the product overlay | `focus-pointer` |
| 11 | External links open in a new tab. | 19 Dec 2026 and 22 Dec 2026: a site-wide rule, raised twice. | Every screen | `external-new-tab` |
| 12 | A favicon on every site. | 16 Dec 2026: standing rule. | Every site | `favicon` |
| 13 | One-word CTAs. | 21 Dec 2026: keep CTAs to one word, as with Status or Maps. | Every screen | `cta-word-count` (advisory) |
| 14 | No underlined text links; use an icon, an arrow or a proper CTA. | 21 Dec 2026: an icon, an arrow or a proper CTA. 20 Dec 2026: underlined words read as old-fashioned. | Every screen | `underlined-links` (advisory) |
| 15 | X, not "Close". | 23 Dec 2026: X rather than Close, the same on every site. | Every screen | `close-label` |
| 16 | One filter icon, no "Filters" label; the chosen value says what is filtered. | 23 Dec 2026: one standard filter icon everywhere, and never label a filter as a filter. | Every screen | `filter-label` |
| 17 | No "demo" or "test" wording in any UI, outside a product's own staging build. | 11 Dec 2026: no app should say test or demo in its interface. | Every screen; a product's staging build is exempt | `demo-wording` |
| 18 | No decorative pulsing, blinking or status dots; a countdown or status is stated in words. | 29 Dec 2026: a pulsing dot beside a countdown, which reads as decoration rather than information. | Every screen | Review only: decoration rubric |

Already covered by existing gates, so not repeated here: stable controls between states, wrapping and mid-word breaks, no em dashes, the 17-item Slopstrap checklist, past events shown as upcoming, and before-and-after PR screenshots.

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

### 11. No decorative motion
Pass: nothing on the screen pulses, blinks or carries a status dot to draw the eye. A countdown, an open or closed state and a live status are written in words or shown with a static marker; motion is reserved for something the reader caused, such as a transition after a tap.
A dot that only repeats a word already beside it is a finding; so is a pulse used to make a quiet element look alive.

### 10. Focus rings
Public sites: the ring appears when a control is reached by keyboard and not after a pointer click. A product that needs an exception records it in its own overlay; the exception is not applied to public sites.

## Running the checks

`screen-rules.mjs` reads the rendered page in a real browser. It needs Playwright, so copy it into a repository that already has `playwright` or `@playwright/test`, or set `NODE_PATH`.

```
node qa/screen-rules.mjs --base http://127.0.0.1:8000 --routes /,/coming-up/ --width 390 --width 1440
node qa/screen-rules.mjs --base https://www.example.org --routes / --json --fail-on advisory
```

- Exit code 0 when nothing at or above `--fail-on` was found, 1 when something was, 2 when the run could not happen.
- `--check` runs one check; `--allow` names text that may legitimately repeat.
- `--same-site` names this site's own public origin, so a link to it is not treated as external when the page is served from a local origin.
- `filter-shift` and `focus-pointer` interact with the page (click, Tab) and restore it afterwards.
- Its own test is `screen-rules.test.mjs`: a faulty fixture must trip every check, and a clean fixture must produce none.

## What this repository's gate covers

The routes listed in `qa/screen-rules-site.mjs` (`ROUTES`), at 390 and 1440, run against the built site on every pull request. Screens behind a sign-in or an in-page state are not covered yet; widening the route list is follow-up work, and needs a decision about how those states are produced.

## Adding a row

1. Add the row with a paraphrase of the feedback, its date and the screen. Keep the rule's strength; do not make it stricter or weaker than what was said, and do not quote the conversation.
2. Write the test first where the rule can be checked mechanically. Prove it fails on the faulty fixture and passes on the clean one.
3. Where it cannot, write the rubric so the verdict does not depend on taste.
4. Name the row in the PR or review that introduces it, and say which rows the change was checked against.
