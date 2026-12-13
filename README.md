# Colourstrings Portal

A staff and family portal for exploring school workflows with fictional records. The hosted demo does not connect to school accounts or send messages.

- [Portal](https://colourstrings-portal.pages.dev/explore/)
- [User guide](https://nickcaplan.github.io/colourstrings-portal-guide/)

Use Node.js 22, `npm ci`, `npm run typecheck` and `npm test` to work on the code locally. `sh scripts/check-release-candidate.sh` builds and verifies the fictional release artifact. The authenticated browser checks use a disposable local database, never school accounts.

Open a pull request for changes. Code and the matching guide should go out together when a screen or workflow changes. Do not publish a local build.
