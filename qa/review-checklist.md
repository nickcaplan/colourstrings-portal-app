# PR review checklist

Write findings on the PR, marked serious or minor. Say what was not checked.

1. Bugs and regressions: does it do what was asked? Check each requirement as present, missing or unchecked.
2. Rules in `AGENTS.md`: register flow, edit window, cancel scope, email never sent, "individual" wording.
3. Data and security: no real data, no secrets, nothing that widens who can see or edit a register.
4. Layout: phone, tablet and desktop. Sideways scroll, wrapping, uneven spacing, whitespace, consistency of repeated elements.
5. States: empty, partly filled, full, error, loading. Buttons do not change size.
6. Accessibility: contrast, labels, keyboard use, tap targets.
7. Tests: new behaviour is covered. No fixed waits.
8. Docs: decisions and brief updated. For user-facing changes, follow the [user guide release gate](../CONTRIBUTING.md#user-guide-release-gate) against the exact app candidate. No em dashes. No tool or assistant references.
9. Clashes with other open PRs.
