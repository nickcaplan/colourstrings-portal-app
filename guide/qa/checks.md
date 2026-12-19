# What to test before publishing a guide change

Agent instructions (no test scripts to maintain; generate checks from this list):

1. `npm test` green (route coverage, broken links, missing images).
2. Open every changed page at 1440px and 360px widths and look at it: no overflow, images sharp, steps readable, menu highlight on the right page.
3. Every fact on a changed page was re-verified against the current portal test build this round (walk the screen, do not trust memory).
4. Screenshots: invented demo data only, no QA/test wording, no real names or contact details, cookie-free, 1200px wide max.
5. The footer version line matches the portal build you verified against.
6. After push: check the live Pages site (home page plus every changed page), desktop and phone widths.
