# Active blockers

> [Current integration evidence](../development/IMPORT-GATE.md) for fac003089755358ca3b84b155c969892a830dc8d supersedes prior queue and import status. All four platforms passed on e2c93fc. Nine of 33 production RPC routes respond. Windows 11 owner QA remains open.


## [Milestone A gates and Milestone B audit](BACKEND-AUDIT.md)

ARM64 requires an Actions writer. Windows 11 requires owner QA with a trusted normal build. F-025 fails all three unknown-schema nonmutation checks.

Earlier records follow.

## [Project shell](PROJECT-SHELL.md)

Windows 11 interactive picker sign-off and independent full-workflow verification remain open. Desktop QA owns evidence.

## [Integrated desktop checkpoint](INTEGRATION.md)

Windows QA needs a trusted interactive Windows 11 build and operator. Hosted runner results cannot establish picker interaction. Local Cargo and Tauri are unavailable. Keep providers inactive pending store, consent and egress verification.

Earlier checkpoints follow.

The owner can rerun macOS job 162778705854 in run 52604522145 (integration rerun denied with HTTP 403) and create the original validation draft. No failure cause is inferred from cancellation. No automatic integration. A separate disposable OS test environment and signed Keychain identity are needed before credential activation.

[Delivery register](DELIVERY-REGISTER.md) · [Hosted results](HOSTED-EVIDENCE.md) · [Credential limits](CREDENTIAL-STATUS.md)

## Earlier checkpoint

Owner action remains the original native draft. AGENT-TAURI needs authorized Rust runners. AGENT-DOTNET needs isolated OS vault fixtures and an approved grant lifetime. Low C drive space restricts fresh frontend builds. AGENT-02 must review execution before any integration.

[Current branch dependencies, draft and evidence](DELIVERY-PLAN.md) supersede earlier checkpoints below.

---

## Current blockers and owners

- Owner must create the draft on 58592ea. No failed step can be identified without a run.
- AGENT-TAURI needs authorized runners with Rust, Cargo and Tauri. Local Windows execution is unavailable. Preserve Group Policy and limit local installs due to low free space.
- AGENT-DOTNET must prove OS secret storage, migration, consent and immutable repository handling. The Node fixes cannot satisfy these gates.
- AGENT-02 must review exact follow-up commits and execution evidence before integration. Reference hardening and hosted-test eligibility are the only new approvals.

See [exact candidate evidence](GATE-EVIDENCE.md) for reproduction and limitations. Earlier records below are historical.

---

> **Recovery checkpoint** — [Current status, blockers and next tasks](INTEGRATION-VALIDATION.md) supersede earlier states below. The [draft PR pack](PR-DELIVERY-PACK.md) lists the published heads. Native desktop execution and security acceptance remain blocked.

- The rejected Pajamas SHA must stay local. The replacement needs independent approval before delivery. Any further code change requires review of the new SHA.
- Group Policy blocks compiler and test executables on D:. Use an approved checkout with its own lockfile installation or an authorized runner. Keep host policy intact. Confirm free storage before setup.
- Gate 0 remains conditional. AGENT-02 must review the revised ADRs, LLD, IPC, parity and remediation roadmap before Epic 1 production work.
- Rust, Cargo and Tauri CLI were unavailable on the review machine. Native smoke testing requires an authorized host with the desktop toolchain. Linux and macOS package verification requires corresponding hosts.
- Signing, notarization, redistribution rights and project license selection remain open. Owner authorization is required for paid services and release activation.

No credentials should be sent through chat or recorded in evidence. Track unresolved risks in the [findings register](../audit/FINDINGS-REGISTER.md) and [Gate 0 additions](../reviews/gate-0/ADDITIONAL-FINDINGS.md).
