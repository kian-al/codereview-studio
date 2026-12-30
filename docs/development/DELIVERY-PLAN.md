# Candidate delivery and evidence

The eight additional authorized branches are published. The owner authorized disclosure of the reviewed histories. Use the register for the current graph, reviews, published references, exact draft comparisons and proposed descriptions. The older evidence below applies to its named revisions only.

[Delivery register](DELIVERY-REGISTER.md) · [Hosted results](HOSTED-EVIDENCE.md) · [Credential limits](CREDENTIAL-STATUS.md)

## Earlier checkpoint

## Integration order

The public base for this comparison is `8d35761c5edd1d4fb12ea3bd1e95bd2eeb415764`. All listed candidates descend from it. Check the current base and head again before delivery. No branch in this plan is approved for automatic integration.

| Branch | Exact head | Delivery dependency |
| --- | --- | --- |
| docs/engineering-governance | 7bc5e8ca495755db1386cbbd3c242a3fc72bf230 | Approved design. The later records branch includes this history. |
| codex/gate-progress | 9716d41a9f74f8f0a3e7587425356fbbcf22a26d | Builds on governance. Five tracking files changed again. Prefer current records when reconciling. |
| fix/pajamas-review | 70188ad1aaeec150728bb402971e85a0315807e2 | Approved frontend base. Use the pane descendant for the corrected regression. |
| codex/recover-pane | 0965ed0d13ac65936fd0f801fb137306f722c8e4 | Includes the 29 Pajamas paths. Only tests/pajamas.test.mjs differs from its parent. |
| codex/strict-typescript | 9cf3938ef0f00c63d35363f7e8c9e994461d2f6e | Independent tsconfig change. Recheck strict mode after every combination. |
| codex/security-boundaries | 0648b277a5c5a2d8d7bc3e9d5d1d1f108303ac1e | Separate 13-path reference patch. No path overlap with the original five or either native candidate. Validate behavior under the eventual lockfile. |
| docs/community-readiness | 6914c72501c9fe5b15f7a70296817999b16be812 | No overlapping files. Refresh installation, local fonts, browser tests and credential limitations before delivery. |
| docs/release-preparation | cff245480a8124433f03c0657663cdcd4df745ec | Reconcile dependency inventory after native locks and actual package builds. |
| codex/native-validation | 58592ea49f4da653148fec7fd0d7069d303bc0ac | Original owner draft head. Keep fixed for initial hosted evidence. No integration approval. |
| codex/native-protocol | af66c902b44813174aae240962330dde8076a790 | Descends from validation. Isolated testing only. The diagnostic UI is not a production replacement. |
| codex/desktop-next | 3cc703642964d4259a365d6e48f1f23625330296 | Adds folder selection on the protocol parent. Six frontend, Tauri and test paths. |
| codex/consent-next | b879c5c3a0917ea113107a9e472dc78c620d66d0 | Initial consent foundation. Use the credential descendant for later corrections. |
| codex/credential-policy | 0d1279f6f825f9f4327d0258c9cd99c9063b469e | Descends from consent. Twelve backend paths relative to protocol. No overlap with desktop-next at this base. |

To reproduce, compare merge bases and intersect the path sets returned by `git diff --name-only <public-base> <tip>`. Check differences on common paths with `git diff --name-only <a> <b> -- <paths>`. Native validation and native protocol contain the exact 29 pane files and strict configuration as snapshots. Their common ancestor with pane is 70188ad and with strict is 8d35761. Avoid applying either snapshot twice. Of 44 paths shared between validation and protocol, seven differ (native workflow, Program.cs, SidecarTests.cs, lib.rs, sidecar.rs, NativeVerification.tsx and rpcClient.ts). A clean path comparison does not imply runtime compatibility. Before integration require a fresh combined build, new independent head review and human approval.

## Prepared security draft

**Title** — Harden reference provider transport, repository confinement and rule authority

**Base** — develop. **Head** — codex/security-boundaries. [Compare published branch](https://github.com/kian-al/codereview-studio/compare/develop...codex/security-boundaries?expand=1). This branch is published. No PR was created.

**Description** — Reject repository links and unapproved rule promotion, require HTTPS and validated IPv4 connections for supported cloud providers, deny redirects, mask upstream errors and disable credential persistence by default. Preserve old vault files. Gemini and unverified custom hosts remain disabled. Only synthetic loopback fixtures may use HTTP. Do not send live data through this reference backend. Include the initial failing tests and the public-first mixed DNS case.

**Checks** — All ten offline checks passed again on Node 24.11.1 at 0648b27. See [prior exact-SHA functional and review evidence](GATE-EVIDENCE.md) for the unchanged runtime at 6e68509. The baseline uses legacy peer installation. Do not carry that workaround into the corrected Pajamas lockfile. Run the normal locked install, strict check, build, eight functional tests, explicit boundary tests and browser regressions on the intended integration head. Protect the sensitive finding details until owner-authorized disclosure.

## Follow-up verification

Windows, Node 24.11.1 and .NET SDK 10.0.401. Each checkout is a sibling of the original public workspace. Never reuse the private main.

- crs-desktop at 3cc7036. `node --test tests/nativeStorage.test.mjs` passed 4/4 independently. User-triggered selection validates paths and discards the reply after a status update. No import or persistent permission. The Rust plugin, mounted drives, OS dialogs, click behavior and responsiveness still require hosted verification. No new frontend build was run on this branch due to low disk space.
- crs-consent at b879c5c. 11/11 Release tests independently passed. Disconnected policy and real in-memory SQLite. No live provider. Later corrections are in the descendant.
- crs-credentials at 0d1279f. `dotnet test backend/tests/ReviewStudio.Host.Tests -c Release -r win-x64` covers the seven host tests, seven consent tests and three synthetic credential tests. A Windows fixture intermittently retained a database lock after forced exit. Commit be6dcab now requests a correlated checkpoint and waits for successful exit. The separate forced-exit test remains. Three consecutive 14-test runs passed before the final policy expansion. AGENT-02 independently passed the final 17-test suite and approved only offline fixture testing. Foreign keys are mandatory. The caller must supply a finite grant lifetime. Ten minutes is a test value only. Revocation and synchronous dispatch start share an in-process lock. Cross-process races, actual redaction and network-bound enforcement remain open.
- No adapter was registered. No key was persisted or migrated. The write-only lifecycle clears mutable input and fails closed without an adapter. Test doubles do not prove OS guarantees. Require platform-specific independent tests for Windows Credential Manager, macOS Keychain and Linux Secret Service including unavailable or locked vaults, replacement failure and deletion. The approved migration requires re-entry and separate authorization for cleanup. Keep legacy records intact.
- crs-delivery at e160c85b01ca056949f204b49e0c924dca9a8730. `node --test tests/release/verify.test.mjs` passed all 13 in-memory cases independently. For a future release use `node tests/release/verify.mjs <manifest.json> <full-commit>` against a trusted local artifact directory. The inventory requires a commit and an artifacts array with target, filename, bytes, sha256 and evidence filename. Each evidence JSON binds commit, target, filename, sha256, osVersion and named checks. It only checks consistency of submitted records. A person must verify their provenance, installer execution, actual architecture, dependency contents, signatures and uninstall behavior. No release artifact exists from these tests.

## Hosted handoff

At the earlier recovery checkpoint the original draft had no matching run. The owner should open the [original draft](https://github.com/kian-al/codereview-studio/compare/develop...codex/native-validation?expand=1). Preserve 58592ea for the first run. AGENT-01 must record its head and runner logs, first failed step, artifact hashes and exact platform information. Linux and macOS compilation alone will not cover application smoke tests. Require AGENT-02 review on every corrected SHA. No monitor runs after the session.
