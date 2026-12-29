# Desktop threat model

This is a design input for independent security review. The [baseline security audit](../audit/SECURITY-AUDIT.md) and [Gate 0 findings](../reviews/gate-0/ADDITIONAL-FINDINGS.md) track open risks. Reassess at every IPC, storage, Git or provider change.

The protected assets are repository source, credentials, consent records, review evidence, private memory, local paths and the integrity of installed code. Treat the WebView, imported repositories, remote review data, provider responses and network as untrusted. Trust the OS credential broker and authenticated installation only within their platform boundaries.

| Boundary | Threat | Required control and verification |
| --- | --- | --- |
| WebView to native host | Unauthorized access, oversized frames, stale responses | Capability allowlist, typed input, bounded NDJSON and cancellation. Verify malformed frames, privileges, concurrency, restart and clean shutdown. |
| Repository to Git adapter | External execution, unexpected writes, traversal and links | Read-only explicit operations, process isolation, deadlines, canonical handle checks and confined roots. Test synthetic worktrees, links, names and cancellation. |
| Git to trusted memory | Poisoned rules, stale provenance, partial index | Pin full commit and blob IDs. Require approval for discovered rules. Stage and atomically activate only complete snapshots. Verify crash recovery and rollback. |
| Prompt to model | Instruction injection, excessive context and sensitive egress | Keep untrusted content in bounded data blocks. Redact and minimize. Enforce consent per endpoint, scope and content immediately before each dispatch. Verify revocation and zero transmission on denial. |
| Network to provider | Unsafe endpoint, redirect and unbounded response | Validate destination and connected address, reject redirects, cap streams and timeouts. Test through controlled fixture transports. |
| Provider to findings | Fabricated or stale evidence | Validate typed output and immutable hunk evidence before persistence. Distinguish hypotheses from confirmed defects. Test malformed responses, duplicate and superseded findings. |
| Local persistence and diagnostics | Secret theft, corruption, stale jobs | OS-backed credentials, sanitized logging, protected backups, explicit migrations and recovery. Verify no raw secrets in RPC output, logs or SQLite. |
| Build and update path | Dependency compromise and unauthorized distribution | Locked dependencies, pinned actions, least privilege, SBOM, signed artifacts and explicit update decisions. Verify artifact identity and installer integrity before activation. |

An external provider receives only the explicitly authorized data class. Local operation and external AI review have different privacy properties. The baseline prototype is unsuitable for sensitive repositories. Record residual risks, required tests, reviewer and SHA before accepting a control.
