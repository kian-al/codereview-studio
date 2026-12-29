# CodeReview Studio — Multi-Agent Engineering Governance (`AGENTS.md`)

This file defines mandatory architecture rules, agent role boundaries, security gates, and verification standards for all contributors and AI engineering agents working on **CodeReview Studio**.

---

## 1. Authoritative Target Architecture

CodeReview Studio is a **Windows-first, local-first native desktop application**:

- **Frontend:** React 19 + strict TypeScript + Tailwind CSS (`src/`). Preserve the accepted desktop UI design.
- **Desktop Shell:** Tauri 2 (`src-tauri/`, Rust + platform WebView). Private stdio sidecar supervision only; zero listening TCP ports in production.
- **Authoritative Backend:** `.NET 10 LTS` C# Lightweight Modular Monolith (`backend/CodeReviewStudio.sln`):
  - `ReviewStudio.Domain` — pure domain entities, value objects, invariants, policies, `Result<T>` (zero external packages).
  - `ReviewStudio.Application` — feature-based vertical slices, lightweight CQRS handlers, explicit infrastructure ports (no generic repository per table, no MediatR).
  - `ReviewStudio.Infrastructure` — SQLite + FTS5 (WAL, versioned migrations, `ISqliteTransactionScope`), OS Credential Manager (`ICredentialStore`), commit-anchored Git adapter, Tree-sitter parser, SSRF-hardened provider adapters, background job worker.
  - `ReviewStudio.Host` — DI composition root, NDJSON stdio JSON-RPC 2.0 router, startup orphan-job recovery, graceful `system.shutdown`.
- **Migration Rule:** Keep the legacy Node backend (`server.ts`, `server/*.ts`) strictly as a migration reference until 100% of `docs/architecture/BACKEND-PARITY-MATRIX.md` is verified in `.NET 10` and signed off by **AGENT-02**.

---

## 2. Multi-Agent Roles & Ownership Boundaries

| Agent Role | Primary Ownership | Write Permissions | Cannot Do |
| --- | --- | --- | --- |
| **AGENT-01 (Principal Architect & Orchestrator)** | HLD/LLD/ADRs, IPC contract, remediation roadmap, cross-layer integration, final consolidation | `docs/**`, `AGENTS.md`, integration wiring (when in authorized build phase) | Self-approve security-sensitive gates or merge without AGENT-02 review |
| **AGENT-02 (Independent Reviewer & Security Auditor)** | Independent audit verification, security gate reviews (G1–G7), PR/diff sign-off | Review reports & sign-off checklists ONLY during review gates | Rubber-stamp unverified builds or approve unverified claims |
| **AGENT-DOTNET (.NET 10 Backend Specialist)** | `backend/src/**`, `backend/tests/**` | `backend/**` ONLY | Edit `src-tauri/**` or `src/**` directly without IPC contract update |
| **AGENT-TAURI (Rust & Desktop Packaging Specialist)** | `src-tauri/**` (sidecar multiplexer, capabilities, CSP, NSIS/MSI packaging) | `src-tauri/**` ONLY | Modify C# domain logic or weaken CSP/capabilities |
| **AGENT-FRONTEND (React/TS UI Specialist)** | `src/**` (context decomposition, IPC client alignment, consent modal, lazy Demo Mode) | `src/**` ONLY | Alter accepted visual design language or bypass `rpcClient.ts` |
| **AGENT-QA (Verification & Fitness Specialist)** | Automated contract tests, `NetArchTest`, fixture E2E suites, CI workflows | `**/tests/**`, `*.test.*`, `.github/workflows/**` | Mock away security checks or weaken assertions |

**Honesty Rule:** Never fabricate subagent execution, build results, test passes, or native desktop verification. If a runtime lacks `.NET 10`, `Rust/Cargo`, `Tauri`, or Windows toolchains, explicitly mark those checks `BLOCKED`.

---

## 3. Non-Negotiable Security & Correctness Invariants

1. **Zero Plaintext Secrets in DB, Logs, or Outbound IPC:** All provider API keys and GitHub/GitLab PATs live exclusively in OS-backed secure credential storage (`ICredentialStore`). Write-only ingress via `providers.setSecret`; never returned to WebView.
2. **Backend-Enforced Source Transmission Consent:** No diff hunk or project memory may be transmitted to any external cloud AI provider without persisted `TransmissionConsent` validated inside `ReviewStudio.Application`.
3. **Commit-Anchored Project Memory:** Baseline indexing reads committed Git tree blobs (`git ls-tree` / `git cat-file`), never mutable working-tree files or symlinks escaping the repo root.
4. **Immutable Snapshot Evidence Validation:** Every persisted review finding must have non-empty `sourceEvidence` verified against the immutable target diff/commit snapshot.
5. **No Shell Execution or Unvalidated URLs:** All Git commands use explicit argument lists (`shell: false` / `UseShellExecute = false`). All outbound HTTP calls disable auto-redirects (`AllowAutoRedirect = false`), enforce timeouts, and validate DNS-resolved IPs against metadata/link-local blocks.
6. **Zero `stdout` Pollution in Sidecar:** `.NET 10` `stdout` is strictly NDJSON JSON-RPC 2.0 frames. All diagnostic logging goes strictly to `stderr`.

7. **Rule provenance (F-021):** Discovered rules start disabled and unapproved. Only explicit `rules.approve` for the reviewed revision grants trust. Changes invalidate approval. Keep untrusted repository text out of system instructions.
8. **Git confinement (F-022):** Use read-only allowlisted commands, disable hooks, monitors, paging, external diff, text conversion and external protocols. Disable prompts, bound both output streams and enforce deadlines. Reject root escapes and verify full commit identity.

---

## 4. Coding & Pattern Rules

- **Use where justified:** Adapter, Strategy, Pipeline, State Machine, `Result<T>`, Lightweight CQRS (direct handler injection), Aggregate Repositories, Query Objects, Unit of Work, Dependency Injection.
- **Explicitly avoid:** Generic `IRepository<T>` for every table, MediatR, event sourcing, microservices, untyped `Dictionary<string, object?>` DTOs, `Date.now()` primary keys (use `Guid.CreateVersion7()`).
- **Strict Build Settings:** `Nullable=enable`, `TreatWarningsAsErrors=true` in C#; `tsc --noEmit` clean in TypeScript; `cargo clippy -- -D warnings` clean in Rust.

---

## 5. Mandatory Verification & Review Gates

No epic in `docs/development/REMEDIATION-ROADMAP.md` is complete until:
1. All unit, integration, contract, and `NetArchTest` architecture tests pass.
2. Every touched finding ID (`F-001..F-034` and subsequent findings) has its specified regression test executed and verified.
3. **AGENT-02** completes independent review of architecture boundaries, security invariants, and verification evidence.

## 6. Program execution

Start with [the handoff](docs/development/HANDOFF.md), [task register](docs/development/TASK-REGISTER.md) and [blockers](docs/development/BLOCKERS.md). Follow the [agent workflow](docs/governance/AGENT-WORKFLOW.md), [completion criteria](docs/governance/DEFINITION-OF-DONE.md) and [architecture guardrails](docs/governance/ARCHITECTURE-GUARDRAILS.md).

The release target includes Windows, Linux and macOS. Require independent G2.5 Windows native startup, IPC, folder selection, SQLite restart and shutdown verification before Epics 3–6 (F-034). Apply the same review requirements to F-021 through F-034 and new findings. Treat the Node service as a migration reference restricted to isolated test fixtures. The approved Pajamas direction includes accessibility and responsive corrections.

Use real specialists where available. AGENT-01 integrates, AGENT-02 independently reviews immutable candidate SHAs. Keep production changes behind the relevant gates. Never self-merge, force-push, publish private history or activate a release without owner authorization.
