# Contributing

Release rules live in [docs/shared-release-contract.md](docs/shared-release-contract.md), [docs/production-release.md](docs/production-release.md), [docs/staging-release.md](docs/staging-release.md) and [guide/AGENTS.md](guide/AGENTS.md). This file records the merge gate that applies to every pull request.

## Sign-ins (every agent, every site)

No sign-in to Nick's accounts, no app or extension authorisation, and no access change without his own yes, in a message from him, for that account and occasion. Cite it before signing in: channel, date and time, and his words. No citation, no sign-in: stop at the login screen, leave the session alone, and ask through the main agent with the site, the account, what it would do there and why. A yes for a task never covers the login it triggers; each Authorise / Allow / Continue with screen and each app permission is its own ask. Standing sign-in exceptions, with sources, are only these: read-only GitHub and Cloudflare sign-ins (31 Dec 2026), read-only Colourstrings admin sign-ins (18 Dec 2026) and Formspree (7 Nov 2026). Anything that changes something still needs his own yes, and so does any Google sign-in screen or phone prompt. Two location exceptions are recorded: GitHub and Cloudflare sign-ins may come from a non-UK connection, only if it causes no problems, and the Colourstrings admin site may be signed in to from the US (8 Nov 2026). A location exception is about where the connection comes from, never permission to sign in for anything that changes something. Report every sign-in with the cited yes; a sign-in with no citation is a miss and is said at the time.

## Merging: QA and code review verdicts

A pull request merges only when the current commit carries a QA pass and an independent code review pass. Each is a pull request comment whose first two lines are exactly (no quoting, list marker or indentation):

    Verdict: QA PASS
    Head: <the full 40-character commit SHA>

Use a verdict line of CODE REVIEW PASS for the review. Write HOLD instead of PASS to block. The SHA must be the current head of the pull request, so any new commit needs both verdicts again. Only the newest verdict for each role counts, so post a fresh comment rather than editing an old one, and a later HOLD blocks again. Verdicts from any account other than the repository owner are ignored. Post each verdict as its own comment. A comment carrying both a QA line and a CODE REVIEW line registers only the QA one.


The gate catches a skipped, stale or missing verdict. It cannot prove who wrote one: verdicts post through the repository owner's account, and a commit date can be backdated.

Whoever wrote the change never posts its verdicts. The person or agent that made any commit on a pull request does not post its QA PASS or CODE REVIEW PASS; both come from reviewers that did not write the change. A verdict posts through the repository owner's account, so a PASS comment on its own does not show who wrote it: whoever merges confirms with the review and QA agents that they posted the verdicts for this exact head.

The workflow .github/workflows/verdict-gate.yml reports this as the QA + code review status, which branch protection requires. Never merge past it, and never weaken it without Nick's explicit instruction.
