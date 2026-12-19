# Portal and Guide release checklist

Run this whenever a user-facing change alters a screen, a label or a task. Prepare the guide update for the same release and have both changes ready for review in the same Portal PR. If either is not ready, hold the release.

1. **Walk the changed screen** on the deployed portal build (desktop and phone widths). Note exactly what changed: labels, steps, buttons, routes.
2. **Update the guide page** in `scripts/build.py`:
   - steps match what the screen does now;
   - new or changed screenshots from the deployed build (demo data only, no QA/test wording);
   - if a feature moved from "not live" to live, remove its bullet from `not-yet-live.html` content and write its page.
3. **Update `docs/SCREEN-MAP.md`**: verified date for the affected rows; add rows for new screens.
4. **Update `docs/portal-routes.txt`** if routes were added or renamed.
5. **Bump `VERSION`** in `scripts/build.py` to the portal build you verified against.
6. **Regenerate and check**: `python3 scripts/build.py && npm test`.
7. **Look at the pages** at desktop and phone widths before pushing.
8. **Review both surfaces in the same PR.** From the Portal root, refresh `release/guide.json` with `node scripts/make-guide-proof.mjs > release/guide.json`. The checked artifact serves `/guide/`; no separate publication. This does not approve Production or a PR preview.
9. **Check both same-origin surfaces after release**: replay the changed task from the guide link and record the verified Portal revision. Do not report the release complete before both match.

Keep the guide and portal on the same user-facing release. If the guide falls behind, say so on the guide home page status note until it catches up.
