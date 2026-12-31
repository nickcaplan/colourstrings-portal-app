# PR review checklist

Write findings on the PR, marked serious or minor. Say what was not checked.

1. Bugs and regressions: does it do what was asked? Check each requirement as present, missing or unchecked.
2. Rules in `AGENTS.md`: register flow, edit window, cancel scope, email never sent, "individual" wording.
3. Data and security: no real data, no secrets, nothing that widens who can see or edit a register.
4. Layout: phone, tablet and desktop. Sideways scroll, wrapping, uneven spacing, whitespace, consistency of repeated elements. For a list change, compare the same populated view at the top at 320px and 390px and report complete records visible before and after. Do not trade legibility, necessary status or amounts, focus visibility or 44px touch targets for a higher count. Check both themes and 200% text.
5. States: empty, partly filled, full, error, loading. Buttons do not change size.
6. Accessibility: contrast, labels, keyboard use, tap targets.
7. Tests: new behaviour is covered. No fixed waits.
8. Docs: decisions and brief updated. For user-facing changes, follow the [user guide release gate](../CONTRIBUTING.md#user-guide-release-gate) against the exact app candidate. No em dashes. No tool or assistant references.
9. Clashes with other open PRs.

## Before a merge (the merger checks this, not the author)

Nick asked for the QA plus code-review gate on every site. A private project cannot hard-block a merge on the free plan, so the agent doing the merge carries the gate itself: read this pull request's comments and confirm both a `Verdict: QA PASS` and a separate `Verdict: CODE REVIEW PASS`, each naming the full 40-character head SHA of the current head. A verdict for an older head, a HOLD posted after a PASS, or a missing verdict refuses the merge; report it and stop instead of merging. `verdict-gate.yml` runs as a required check where the repository can have one, but the read still happens, because a check that reports without a saved required-check rule blocks nothing.
