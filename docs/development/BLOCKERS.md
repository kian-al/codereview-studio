# Active blockers

> **Recovery checkpoint** — [Current status, blockers and next tasks](INTEGRATION-VALIDATION.md) supersede earlier states below. The [draft PR pack](PR-DELIVERY-PACK.md) lists the published heads. Native desktop execution and security acceptance remain blocked.

- The rejected Pajamas SHA must stay local. The replacement needs independent approval before delivery. Any further code change requires review of the new SHA.
- Group Policy blocks compiler and test executables on D:. Use an approved checkout with its own lockfile installation or an authorized runner. Keep host policy intact. Confirm free storage before setup.
- Gate 0 remains conditional. AGENT-02 must review the revised ADRs, LLD, IPC, parity and remediation roadmap before Epic 1 production work.
- Rust, Cargo and Tauri CLI were unavailable on the review machine. Native smoke testing requires an authorized host with the desktop toolchain. Linux and macOS package verification requires corresponding hosts.
- Signing, notarization, redistribution rights and project license selection remain open. Owner authorization is required for paid services and release activation.

No credentials should be sent through chat or recorded in evidence. Track unresolved risks in the [findings register](../audit/FINDINGS-REGISTER.md) and [Gate 0 additions](../reviews/gate-0/ADDITIONAL-FINDINGS.md).
