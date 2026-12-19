# Colourstrings Portal user guide

The staff and parent guide is a static site served at `/guide/` by the same release as the Portal. Use the Guide on the same origin as the Portal you are viewing. The old GitHub Pages site is a legacy address, not a release input.

## Edit and check

1. From the Portal repo root, edit `guide/scripts/build.py`, then run `python3 guide/scripts/build.py`. Do not edit the generated HTML directly.
2. Update `guide/docs/SCREEN-MAP.md` and use fictional data only. Take the matching Portal screenshot in both themes and sizes; downscale to 1200px wide max.
3. Update `guide/guide-coverage.json` for the checked Portal source. Get the exact UI digest with `node release/contract/guide-source-digest.mjs`; confirm any changed screenshot surface against a new real capture. Deliberate coverage exceptions belong in `guide/docs/GUIDE-EXCEPTIONS.md`.
4. Run `(cd guide && npm test && npm run test:browser && npm run test:reflow)` after installing the Portal's Node dependencies, and `node scripts/make-guide-proof.mjs > release/guide.json`.
5. Review the portal and guide in one PR. The release artifact includes only generated pages, their checked assets and the coverage contract. Verify the live Portal screen and Guide page on the same origin after shipping.

See [working rules](AGENTS.md) and the [release checklist](docs/RELEASE-CHECKLIST.md). No new credentials, ports, or deploy permissions are needed to edit the Guide.
