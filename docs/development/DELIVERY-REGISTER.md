# Delivery register

> [Current integration evidence](../development/IMPORT-GATE.md) for fac003089755358ca3b84b155c969892a830dc8d supersedes prior queue and import status. All four platforms passed on e2c93fc. Nine of 33 production RPC routes respond. Windows 11 owner QA remains open.


## [Milestone A gates and Milestone B audit](BACKEND-AUDIT.md)

The reviewed head is codex/project-shell 5033803. The audit is local on codex/backend-parity-audit. Do not include audit commits in the Milestone A draft.

Earlier records follow.

## [Project shell](PROJECT-SHELL.md)

Review codex/project-shell against integrated-desktop 481c7ca. Keep the integrated candidate intact.

## [Integrated desktop checkpoint](INTEGRATION.md)

Review the integrated branch as one change against develop. The individual publication rows below are historical. Avoid replaying their snapshots.

Earlier checkpoints follow.

This is a pre-publication snapshot. The delivery branch row identifies the parent of the register update itself. [Hosted evidence](HOSTED-EVIDENCE.md) tracks actual runner outcomes. No listed feature has been merged. All published tips received independent review limited to their described scope.

Both integration branches remain at `8d35761c5edd1d4fb12ea3bd1e95bd2eeb415764`. No PR was found at this checkpoint. Each compare link targets develop. The proposed descriptions are for draft review, not merge instructions. Earlier approvals apply only to their exact trees.

## Published feature heads

| Compare | Exact published commit | Nearest listed ancestor | Review scope and proposed draft description |
| --- | --- | --- | --- |
| [fix/pajamas-review](https://github.com/kian-al/codereview-studio/compare/develop...fix/pajamas-review?expand=1) | `70188ad1aaeec150728bb402971e85a0315807e2` | develop | Introduce responsive pane layouts and keyboard coverage. Superseded for integration by recover-pane. Original 8 functional and 18 browser cases passed. |
| [codex/recover-pane](https://github.com/kian-al/codereview-studio/compare/develop...codex/recover-pane?expand=1) | `0965ed0d13ac65936fd0f801fb137306f722c8e4` | fix/pajamas-review | Use synchronized geometry and ARIA assertions. Includes the original Pajamas changes. Four targeted and 18 full browser cases passed. |
| [codex/strict-typescript](https://github.com/kian-al/codereview-studio/compare/develop...codex/strict-typescript?expand=1) | `9cf3938ef0f00c63d35363f7e8c9e994461d2f6e` | develop | Require strict type checks. Verify with the pane lockfile. Already captured in native snapshots. |
| [docs/community-readiness](https://github.com/kian-al/codereview-studio/compare/develop...docs/community-readiness?expand=1) | `6914c72501c9fe5b15f7a70296817999b16be812` | develop | Review community policy and templates. Hold integration until install guidance matches the corrected lockfile. |
| [docs/release-preparation](https://github.com/kian-al/codereview-studio/compare/develop...docs/release-preparation?expand=1) | `cff245480a8124433f03c0657663cdcd4df745ec` | develop | Review performance budgets, release checklist and preliminary license inventory. Reconcile native dependencies before packaging. |
| [docs/engineering-governance](https://github.com/kian-al/codereview-studio/compare/develop...docs/engineering-governance?expand=1) | `7bc5e8ca495755db1386cbbd3c242a3fc72bf230` | develop | Review design corrections and exact parity across 33 methods. Design approval only. |
| [codex/recover-recovery](https://github.com/kian-al/codereview-studio/compare/develop...codex/recover-recovery?expand=1) | `5304cb523a1c0fb9fc72dc841f0a64c847d6276c` | docs/engineering-governance | Archive original recovery evidence as a descendant of governance. Later status supersedes this checkpoint. |
| [codex/gate-progress](https://github.com/kian-al/codereview-studio/compare/develop...codex/gate-progress?expand=1) | `9716d41a9f74f8f0a3e7587425356fbbcf22a26d` | codex/recover-recovery | Record initial protocol and reference gates. Use delivery-next for the newest status. |
| [codex/delivery-next](https://github.com/kian-al/codereview-studio/compare/develop...codex/delivery-next?expand=1) | `1dca522950ca936b7b522392725b08482bd224fd` | codex/gate-progress | Review the consolidated evidence ledger and 13 synthetic inventory checks. Supersedes earlier documentation tips. |
| [codex/security-boundaries](https://github.com/kian-al/codereview-studio/compare/develop...codex/security-boundaries?expand=1) | `0648b277a5c5a2d8d7bc3e9d5d1d1f108303ac1e` | develop | Harden the isolated migration reference. Run all ten boundary and eight functional cases. Retain the disabled credential and Gemini paths. |
| [codex/native-validation](https://github.com/kian-al/codereview-studio/compare/develop...codex/native-validation?expand=1) | `58592ea49f4da653148fec7fd0d7069d303bc0ac` | codex/recover-pipeline | Owner draft only. Verify initial health diagnostic, correlated sidecar and SQLite restart. Do not integrate the diagnostic UI. |
| [codex/native-protocol](https://github.com/kian-al/codereview-studio/compare/develop...codex/native-protocol?expand=1) | `af66c902b44813174aae240962330dde8076a790` | codex/native-validation | Review bounded concurrent routing and checkpoint ordering. Seven host and three client cases. Requires native execution. |
| [codex/desktop-next](https://github.com/kian-al/codereview-studio/compare/develop...codex/desktop-next?expand=1) | `a8f6a7e4a19c7d0ee94cc0eaf1753e93b9a5e6ec` | codex/native-protocol | Test the native chooser and private sidecar under real runners. Four bridge cases are synthetic. Record failures separately from installed smoke tests. |
| [codex/consent-next](https://github.com/kian-al/codereview-studio/compare/develop...codex/consent-next?expand=1) | `b879c5c3a0917ea113107a9e472dc78c620d66d0` | codex/native-protocol | Initial endpoint consent and precedence tests. Superseded by credential-policy. Do not enable provider dispatch. |
| [codex/credential-policy](https://github.com/kian-al/codereview-studio/compare/develop...codex/credential-policy?expand=1) | `230ad3a8ef5b03cf969732d6ced4002e65620e63` | codex/consent-next | Review grant expiry, revocation serialization and fixture-only rotation. 28 Windows .NET cases passed. Internal OS adapters remain disabled. |

## Local references and duplicate work

Only codex/recover-native has unique public-base engineering commits absent as commits from the remote (six). All 13 changed files match the original validation snapshot. A separate public branch would duplicate that content. Keep the approved historical diagnostic checkout as evidence. The two other unpublished commits reside on private main and the rejected redesign and must never be published. The original candidate graph had no matching stable patch IDs. The Windows timeout cleanup change a8f6a7e deliberately repeats be6dcab on the independent desktop line.

- codex/recover-native at `ca229d3883117407167519b8e57cd923becdd5e7`. Isolated verification only. Exact files in native-validation.
- codex/recover-pipeline at `500afa2705775e2240346eb5860e1211a0c7f295`. Static workflow review only. Ancestor of native-validation via fix/pajamas-review. Never run this incomplete tree alone.
- codex/recover-security at `c0a652cc7b16deeb7dc13f5bafb3dc21d6a6f389`. Original failing diagnostic evidence only. Ancestor of security-boundaries.
- codex/credential-lifecycle at `af66c902b44813174aae240962330dde8076a790`. Unused alias for native-protocol. No independent delta.
- workspace/public-development at `8d35761c5edd1d4fb12ea3bd1e95bd2eeb415764`. Public baseline checkout. No independent delta.

## Shared changes relative to develop

Intersections below compare exact filenames and blob content at the published heads. Empty intersections are omitted. An identical snapshot does not imply shared commit ancestry. Distinct paths within an ancestor chain show subsequent edits, not necessarily conflicts.

| Pair | Shared | Differing paths |
| --- | ---: | --- |
| fix/pajamas-review / codex/recover-pane | 29 | tests/pajamas.test.mjs |
| fix/pajamas-review / codex/native-validation | 29 | tests/pajamas.test.mjs |
| fix/pajamas-review / codex/native-protocol | 29 | tests/pajamas.test.mjs |
| fix/pajamas-review / codex/desktop-next | 29 | tests/pajamas.test.mjs |
| fix/pajamas-review / codex/consent-next | 29 | tests/pajamas.test.mjs |
| fix/pajamas-review / codex/credential-policy | 29 | tests/pajamas.test.mjs |
| codex/recover-pane / codex/native-validation | 29 | Identical |
| codex/recover-pane / codex/native-protocol | 29 | Identical |
| codex/recover-pane / codex/desktop-next | 29 | Identical |
| codex/recover-pane / codex/consent-next | 29 | Identical |
| codex/recover-pane / codex/credential-policy | 29 | Identical |
| codex/strict-typescript / codex/native-validation | 1 | Identical |
| codex/strict-typescript / codex/native-protocol | 1 | Identical |
| codex/strict-typescript / codex/desktop-next | 1 | Identical |
| codex/strict-typescript / codex/consent-next | 1 | Identical |
| codex/strict-typescript / codex/credential-policy | 1 | Identical |
| docs/engineering-governance / codex/recover-recovery | 22 | docs/development/BLOCKERS.md, docs/development/HANDOFF.md, docs/development/PROJECT-STATUS.md, docs/development/TASK-REGISTER.md |
| docs/engineering-governance / codex/gate-progress | 22 | docs/development/BLOCKERS.md, docs/development/HANDOFF.md, docs/development/PROJECT-STATUS.md, docs/development/ROADMAP.md, docs/development/TASK-REGISTER.md |
| docs/engineering-governance / codex/delivery-next | 22 | docs/development/BLOCKERS.md, docs/development/HANDOFF.md, docs/development/PROJECT-STATUS.md, docs/development/ROADMAP.md, docs/development/TASK-REGISTER.md |
| codex/recover-recovery / codex/gate-progress | 24 | docs/development/BLOCKERS.md, docs/development/HANDOFF.md, docs/development/PROJECT-STATUS.md, docs/development/ROADMAP.md, docs/development/TASK-REGISTER.md |
| codex/recover-recovery / codex/delivery-next | 24 | docs/development/BLOCKERS.md, docs/development/HANDOFF.md, docs/development/PROJECT-STATUS.md, docs/development/ROADMAP.md, docs/development/TASK-REGISTER.md |
| codex/gate-progress / codex/delivery-next | 25 | docs/development/BLOCKERS.md, docs/development/HANDOFF.md, docs/development/PROJECT-STATUS.md, docs/development/ROADMAP.md, docs/development/TASK-REGISTER.md |
| codex/native-validation / codex/native-protocol | 44 | .github/workflows/native-desktop.yml, backend/src/ReviewStudio.Host/Program.cs, backend/tests/ReviewStudio.Host.Tests/SidecarTests.cs, src-tauri/src/lib.rs, src-tauri/src/sidecar.rs, src/NativeVerification.tsx, src/services/rpcClient.ts |
| codex/native-validation / codex/desktop-next | 44 | .github/workflows/native-desktop.yml, backend/src/ReviewStudio.Host/Program.cs, backend/tests/ReviewStudio.Host.Tests/SidecarTests.cs, src-tauri/Cargo.toml, src-tauri/src/lib.rs, src-tauri/src/sidecar.rs, src/NativeVerification.tsx, src/services/rpcClient.ts |
| codex/native-validation / codex/consent-next | 44 | .github/workflows/native-desktop.yml, backend/src/ReviewStudio.Host/Program.cs, backend/src/ReviewStudio.Host/ReviewStudio.Host.csproj, backend/tests/ReviewStudio.Host.Tests/SidecarTests.cs, src-tauri/src/lib.rs, src-tauri/src/sidecar.rs, src/NativeVerification.tsx, src/services/rpcClient.ts |
| codex/native-validation / codex/credential-policy | 44 | .github/workflows/native-desktop.yml, backend/src/ReviewStudio.Host/Program.cs, backend/src/ReviewStudio.Host/ReviewStudio.Host.csproj, backend/tests/ReviewStudio.Host.Tests/SidecarTests.cs, src-tauri/src/lib.rs, src-tauri/src/sidecar.rs, src/NativeVerification.tsx, src/services/rpcClient.ts |
| codex/native-protocol / codex/desktop-next | 46 | .github/workflows/native-desktop.yml, backend/tests/ReviewStudio.Host.Tests/SidecarTests.cs, src-tauri/Cargo.toml, src-tauri/src/lib.rs, src/NativeVerification.tsx, src/services/rpcClient.ts, tests/nativeStorage.test.mjs |
| codex/native-protocol / codex/consent-next | 46 | backend/src/ReviewStudio.Host/ReviewStudio.Host.csproj |
| codex/native-protocol / codex/credential-policy | 46 | backend/src/ReviewStudio.Host/ReviewStudio.Host.csproj, backend/tests/ReviewStudio.Host.Tests/SidecarTests.cs |
| codex/desktop-next / codex/consent-next | 46 | .github/workflows/native-desktop.yml, backend/src/ReviewStudio.Host/ReviewStudio.Host.csproj, backend/tests/ReviewStudio.Host.Tests/SidecarTests.cs, src-tauri/Cargo.toml, src-tauri/src/lib.rs, src/NativeVerification.tsx, src/services/rpcClient.ts, tests/nativeStorage.test.mjs |
| codex/desktop-next / codex/credential-policy | 46 | .github/workflows/native-desktop.yml, backend/src/ReviewStudio.Host/ReviewStudio.Host.csproj, src-tauri/Cargo.toml, src-tauri/src/lib.rs, src/NativeVerification.tsx, src/services/rpcClient.ts, tests/nativeStorage.test.mjs |
| codex/consent-next / codex/credential-policy | 54 | backend/src/ReviewStudio.Application/TransmissionPolicy.cs, backend/src/ReviewStudio.Infrastructure/SqliteConsentLedger.cs, backend/tests/ReviewStudio.Host.Tests/ConsentTests.cs, backend/tests/ReviewStudio.Host.Tests/SidecarTests.cs |

## Review order

1. Preserve the owner’s original validation draft base. Use the subsequent desktop run for the actual desktop fixes. Do not mix their evidence.
2. Review governance through delivery-next as one chain. Prefer recover-pane over the original UI branch. Verify strict mode once on the selected tree. Native snapshots already include the pane and strict files.
3. Review security-boundaries separately. The legacy backend remains isolated. Refresh community install instructions and license data for the final dependency graph.
4. Native-protocol precedes desktop-next and credential-policy. The latter already includes consent-next. Their additional changes overlap only in SidecarTests.cs, which is byte-identical after the cleanup correction. Neither child contains the other. The IPC capability surface, application wiring and runtime tests still require joint review. No automatic combination or release is approved.
5. Re-run all affected tests and obtain independent sign-off on a fresh integration SHA before human integration. Treat historical status language in ancestor PR packs as superseded by this register.
