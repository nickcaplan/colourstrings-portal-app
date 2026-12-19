# AGENTS.md — working rules for this repo

Read `README.md` first, then `docs/decisions.md`.

## Non-negotiables

- Edit page content in `scripts/build.py` and regenerate (`python3 scripts/build.py`). Never hand-edit the generated root HTML files; the next build overwrites them.
- Every fact on a page must be verified against the current portal test build before publishing. Walk the screen, then write the steps.
- Screenshots come only from the portal test build (invented demo data). Never show real names, real contact details, internal access details, or QA/test wording. Reject any screenshot showing test entries.
- Capture real Portal screenshots at phone and desktop widths in both themes. Keep variants from the same Portal release; never simulate dark mode with a filter. Remove any sample sign-in details or internal labels before committing.
- Unreleased portal features go on `not-yet-live.html` as a bullet, with no instructions.
- Keep the footer version line honest: bump `VERSION` in `scripts/build.py` when re-verifying against a new portal build.
- Update `docs/SCREEN-MAP.md` with every page change.

## Checks before saying done

- `npm test` (route coverage, guide anchors, screenshot variants and named exceptions) is green.
- Update `guide-coverage.json` alongside the Portal candidate. The Portal pipeline checks the signed-off source digest, actual rendered inventory, exact guide files and screenshot surface signatures. Recapture a changed surface or explicitly document a valid exception in `docs/GUIDE-EXCEPTIONS.md`; do not bypass the gate.
- `npm run test:browser` is green (Playwright: real touch swipe through the mobile menu, theme toggle icons both modes, desktop layout). CI runs the same suite; install once with `npm install && npx playwright install chromium`.
- Open the changed pages at desktop (1440px) and phone (360px) widths, in light AND dark mode, and look at them.
- CSS/JS changes must ride the asset stamp (`?v=` in `scripts/build.py`); never reference `assets/styles.css` or `assets/app.js` without it, or phones can mix a new page with an old stylesheet.
- After pushing, verify the live Pages site, not just the local files. Verify again with the browser suite against the live URL: `BASE_URL=https://colourstrings-portal-staging.pages.dev/guide/ npm run test:browser`.

## Deploy

Serve `/guide/` from the same checked bundle and origin as the Portal. The Portal PR is the guide PR: hold the whole release if either side is not ready. Use the root regeneration command from the Guide README to refresh `release/guide.json` before candidate checks. Verify both surfaces and the exact bundled files after the normal Staging release. These rules do not permit a Production release or PR preview outside the Portal's separate release controls.
