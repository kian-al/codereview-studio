# Draft PR to develop — Validate saved Git targets and import offline local projects

Review codex/offline-import at fac003089755358ca3b84b155c969892a830dc8d as one cumulative candidate. Its ancestry includes the earlier storage, services, revision and evidence branches. Keep integration human-controlled. The agent cannot open the Draft PR with the existing GitHub permissions.

## Final hosted evidence for the earlier candidates

| Candidate | Exact SHA | Native matrix |
| --- | --- | --- |
| Storage preflight | dbd886bd5090da09258c13095ab46eb9fdd0f528 | [4/4 passed](https://github.com/kian-al/codereview-studio/actions/runs/52839471670) |
| Workspace services | 1ae606e51d955d646a7a7f90c3d71e5047f94596 | [4/4 passed](https://github.com/kian-al/codereview-studio/actions/runs/52840882461) |
| Workspace revisions | e2c93fceadfc9bae524ee895a4c35146fbdf7759 | [4/4 passed](https://github.com/kian-al/codereview-studio/actions/runs/52845263818) |

All 12 jobs succeeded on attempt one. Earlier queues required no source correction. AGENT-02 verified the [successor ARM64 job](https://github.com/kian-al/codereview-studio/actions/runs/52845263818/job/163588841419) used a native Apple Silicon toolchain and passed the real WebView restart and persistence checks. The original [5033803 ARM64 job](https://github.com/kian-al/codereview-studio/actions/runs/52743420969/job/163242082579) remains cancelled without execution.

## Offline import CI

[First import run](https://github.com/kian-al/codereview-studio/actions/runs/52983049910) tested 16358a7109555aac2bea6973bb3eff10d6126db1. Windows and Linux passed. [Intel macOS](https://github.com/kian-al/codereview-studio/actions/runs/52983049910/job/164046671840) ran the sidecar and failed both positive historical imports. Refusals passed. These were executable test failures, distinct from waiting for ARM64 capacity.

A synthetic macOS path reproduced the refusal locally. The generic credential screen counted multiple Unix directories as one high-entropy token. Correction fac003089755358ca3b84b155c969892a830dc8d keeps whole-path credential indicators, separates directory components for the local path entropy check, and leaves general content screening unchanged. The new path test failed before correction. All six cases passed afterward and AGENT-02 independently repeated them. [Correction run](https://github.com/kian-al/codereview-studio/actions/runs/52984135636) records platform execution.

## Milestone B evidence

- [Offline import](OFFLINE-IMPORT.md) at 254c4253dbcbc0068a8220ddf9e0ff1adf75fc74 stages a new local-only profile. Release acceptance covers two historical schema fingerprints, corruption and companion refusal, backup integrity, credential exclusion from the active catalog and refusal to overwrite a profile. A trusted destination parent and closed legacy writers are required. The private backup retains legacy data.
- The existing git.inspect response now adds nullable targetBranch and targetSha. Both null means no target. A saved target with null SHA indicates it could not be verified. Never infer a valid target from checkout HEAD. Read the tip again at review time. Browser and process cases cover changed HEAD, moved or missing targets and no checkout mutation.
- The process probe reports 9/33 reachable, 24 missing and the fixture method rejected. The offline command adds no RPC. The [previous contract](REVISION-GATE.md) describes persisted revision and branch handling.
- Windows Release launcher SHA256 a4402c10f12449f3d455dfd2f337c69bbe92c9fd04c017ad964c455354284f33. The .NET runner reported 53 passes including two Unix-specific early returns. All five offline acceptance tests, three F-025 cases, 17 storage tests, three-launch forced-crash recovery and parity checks passed. AGENT-02 independently ran the five import tests on Debug and cleared the code SHA for fixture CI.
- Additional tests at 170a06751fb794701a133d02c60dbf5d05e55e54 brought the local import suite to 8/8 on the correction. They verify all-or-nothing batch activation, invalid headers and refusal of repository destinations. The evidence branch at 01b7ab16aafa6629eca6e64af408f76391e1474a differs from the correction only in these tests and the browser suite.
- Strict TypeScript, build, 8 unit, 27 offline checks and 18 Pajamas tests passed. Expanded Chrome test 5a8277590c7669c39ea3315b43b609b21a02922e passed all three scenarios against the reviewed build, including both closed WAL imports, project settings and restart. Chrome uses a test bridge to a real sidecar. Hosted native automation exercises the platform bridge on a fresh project.

## Remaining gates

Milestone A remains open. Windows 11 is OWNER QA REQUIRED. Use tests/windows-picker.ps1 with independently recorded hashes of a trusted regular build. Preserve sanitized evidence of cancel, select and restart. No matching regular desktop executable was available locally. AGENT-02 must evaluate the evidence before closure.

Milestone B continues with explicit profile selection, canonical storage cutover, migration of other approved records and Git branch inventory. Do not activate credentials, network dispatch, source indexing or automatic integration. The owner controls releases.
