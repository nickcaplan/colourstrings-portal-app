# Colourstrings Portal

A staff and family portal for exploring school workflows with fictional records. The hosted demo does not connect to school accounts or send messages.

- [Portal](https://colourstrings-portal.pages.dev/explore/)
- [User guide](https://colourstrings-portal-staging.pages.dev/guide/)

Use Node.js 22, `npm ci`, `npm run typecheck` and `npm test` to work on the code locally. `sh scripts/check-release-candidate.sh` builds and verifies the fictional release artifact. The authenticated browser checks use a disposable local database, never school accounts.

## Release with the user guide

For a Portal change that affects what people see or do, update the [user guide](guide/) in the **same pull request**. Check the prose and screenshots against the exact Portal build. If neither changes, record what you checked. The `/guide/` pages travel inside the same release artifact as the Portal. Do not publish an unreviewed local build, a PR preview or Production outside the existing release rules.

The Staging gate checks the live screen inventory, named exceptions and screenshot variants against the bundled Guide. `release/guide.json` pins the checked Guide coverage and all served Guide HTML, images, CSS and JavaScript. Both app and guide bytes are verified at the isolated release receipt and canonical origin before the release is complete. See [editing the Guide](guide/README.md) for the regeneration steps.
