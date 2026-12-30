# Draft pull request delivery

## [Milestone A gates and Milestone B audit](BACKEND-AUDIT.md)

Use the [project-shell draft](DRAFT-PROJECT-SHELL.md) for the current develop comparison. Earlier branch packs are historical.

Earlier records follow.

Use the GitHub compare pages below. Confirm develop at 8d35761c5edd1d4fb12ea3bd1e95bd2eeb415764 and check the head SHA before creating a draft. Check for an existing PR first. No automatic merge. The GitHub integration previously returned 403 for PR creation. Git pushes succeeded. No further API creation attempt was made.

## Validate isolated Tauri and SQLite desktop probe

[Compare codex/native-validation with develop](https://github.com/kian-al/codereview-studio/compare/develop...codex/native-validation?expand=1)

Head `58592ea49f4da653148fec7fd0d7069d303bc0ac`

Draft for hosted testing only. Do not merge. Builds the health-only probe with matching sidecars. Require successful native jobs, Windows process exit and two successive SQLite counts. No production parity or installer claims. Review the first failure if a runner cannot launch its WebView.

## Synchronize pane resize assertions with rendered geometry

[Compare codex/recover-pane with develop](https://github.com/kian-al/codereview-studio/compare/develop...codex/recover-pane?expand=1)

Head `0965ed0d13ac65936fd0f801fb137306f722c8e4`

Includes the Pajamas base. Verify ARIA and width together, keyboard bounds, visibility and pointer behavior. Four targeted cases passed independently. Avoid duplicate integration with the original Pajamas PR.

## Require strict TypeScript

[Compare codex/strict-typescript with develop](https://github.com/kian-al/codereview-studio/compare/develop...codex/strict-typescript?expand=1)

Head `9cf3938ef0f00c63d35363f7e8c9e994461d2f6e`

Reviewed strict configuration. Existing tests and build passed on the baseline.

## Prepare release and licensing checks

[Compare docs/release-preparation with develop](https://github.com/kian-al/codereview-studio/compare/develop...docs/release-preparation?expand=1)

Head `cff245480a8124433f03c0657663cdcd4df745ec`

Preliminary inventory only. Reconcile native artifacts and licenses before distribution.

## Add contribution and security guidance

[Compare docs/community-readiness with develop](https://github.com/kian-al/codereview-studio/compare/develop...docs/community-readiness?expand=1)

Head `6914c72501c9fe5b15f7a70296817999b16be812`

Reviewed against develop. Refresh installation and browser instructions for the Pajamas lockfile before combined integration.

## Align design gates and exact RPC parity

[Compare docs/engineering-governance with develop](https://github.com/kian-al/codereview-studio/compare/develop...docs/engineering-governance?expand=1)

Head `7bc5e8ca495755db1386cbbd3c242a3fc72bf230`

All 12 design corrections reviewed. Native execution remains a separate requirement.

## Improve responsive workspace accessibility and locked installation

[Compare fix/pajamas-review with develop](https://github.com/kian-al/codereview-studio/compare/develop...fix/pajamas-review?expand=1)

Head `70188ad1aaeec150728bb402971e85a0315807e2`

Reviewed frontend base. Original 8 tests and 18 browser cases passed. Include the follow-up pane regression before integration.

Do not integrate the diagnostic snapshot. It intentionally replaces the native interface with a health probe. The standalone workflow branch lacks native inputs. Use only the combined snapshot to request hosted validation. Review [verification evidence](INTEGRATION-VALIDATION.md) before acting.
