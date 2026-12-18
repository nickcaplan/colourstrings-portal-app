# Colourstrings Portal

A staff and family portal for exploring school workflows with fictional records. The hosted demo does not connect to school accounts or send messages.

- [Portal](https://colourstrings-portal.pages.dev/explore/)
- [User guide](https://nickcaplan.github.io/colourstrings-portal-guide/)

Use Node.js 22, `npm ci`, `npm run typecheck` and `npm test` to work on the code locally. `sh scripts/check-release-candidate.sh` builds and verifies the fictional release artifact. The authenticated browser checks use a disposable local database, never school accounts.

## Release with the user guide

Open a pull request and run the normal checks and review. For every Portal change that affects what people see or do, check the [guide](https://github.com/nickcaplan/colourstrings-portal-guide), prepare the matching update in a companion pull request, and link the two. The app and its matching guide always go out together as one release. If neither guide text nor screenshots change, record what you checked in the app PR.

Once both are checked and ready, publish the matching guide update as part of the release without asking for a separate approval while the Portal is pre-launch. If either is not ready, hold both. Verify the changed app screen and its guide page at their canonical addresses before calling the release complete. This does not approve a Production Portal release or a PR preview. Do not publish a local build.

The Staging release gate runs the Portal browser inventory against the companion guide contract, including named exceptions and screenshot variants. A missing, changed or unverified item stops the release. Proof is read from the exact guide revision in `release/guide.json` for PR checks, then confirmed against the published guide before upload and against both hosted surfaces after upload. A route or screenshot signature is not a substitute for reviewing the prose and actual captures.
