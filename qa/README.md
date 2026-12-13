# Browser checks

Run `sh scripts/run-ci-checks.sh` for signed-in role, Finance, register, invoice, tour and guest journeys. Run `sh scripts/check-release-candidate.sh` to check the fictional release artifact. Use local fictional data only, including names, rooms, schedules and addresses. The real Auth and register check runs against a disposable local database.

For a hosted release, verify the signed-out chooser and approved app and guide changes by reading the canonical URLs. Do not enter real records, sign in with school credentials or send messages. Record checked app source, artifact digest, guide revision and rollback targets.
