# CodeReview Studio — Engineering Takeover Baseline Report (Phase R0)

**Document Owner:** AGENT-01 (Principal Software Architect & Lead Developer)  
**Audit Date:** 2026-12-28  
**Phase:** R0 — Environment and Repository Audit  
**Execution Gate Status:** Read-only inspection and verification only. Zero production source files were modified. No system-wide dependencies were installed.  
**Subagent Disclosure:** Subagent delegation tooling is not available in this execution runtime. AGENT-01 executed all 7 audit workstreams (Architecture & Dependencies, .NET Backend, Tauri & IPC, React Frontend, AI & Memory, Security, Testing & Build) directly and sequentially. No subagent execution was fabricated.

---

## 1. Executive Baseline Verdict

CodeReview Studio is currently in a **split-architecture state**:

1. **Accepted React + TypeScript Frontend (`src/`)** compiles and type-checks cleanly (`vite build`, `tsc --noEmit`), but bundles 1,445 lines of mock data into a single 801.25 kB chunk and relies on a monolithic 1,245-line `AppContext.tsx`.
2. **Executable Node.js + SQLite Reference Backend (`server.ts`, `server/*.ts`)** passes 8/8 automated `node:test` tests, providing a working migration reference for 23 JSON-RPC methods, but violates the target architecture (unauthenticated Express bound to `0.0.0.0`, file-backed `.vault.key`, working-tree memory contamination, regex parsing, no FTS5).
3. **Incomplete & Unverified Native Desktop Shell (`src-tauri/`) and `.NET 10` Backend (`backend/CodeReviewStudio.Backend/`)** cannot be compiled, executed, or packaged in this Linux gVisor container because `.NET 10 SDK`, `Rust/Cargo`, `Tauri CLI`, `WebView2`, and Windows packaging toolchains (`NSIS`/`WiX`) are not installed. Static code inspection also revealed **breaking IPC contract mismatches** that guarantee runtime failure even on a properly provisioned Windows host until remediated.

---

## 2. Execution Environment Verification (Exact Commands, Versions, Exit Codes)

All commands were executed directly in `/app/applet` without installing system-wide dependencies or modifying OS settings.

| Check | Exact Command | Observed Output / Version | Exit Code | Status |
| --- | --- | --- | --- | --- |
| Host OS & Kernel | `uname -a` | `Linux localhost 4.19.0-gvisor #1 SMP Sun Jan 10 15:06:54 PST 2016 x86_64 GNU/Linux` | `0` | Headless Linux container (not Windows) |
| Git CLI | `git --version` | `git version 2.34.1` | `0` | Available |
| Git Repository Status | `git status --short` | `fatal: not a git repository (or any of the parent directories): .git` | `128` | **DEFECT (No `.git` repo in workspace)** |
| Git History | `git log -n 5 --oneline` | `fatal: not a git repository (or any of the parent directories): .git` | `128` | **DEFECT (No `.git` repo in workspace)** |
| Node.js Runtime | `node -v` | `v22.24.0` | `0` | Available |
| npm CLI | `npm -v` | `10.9.9` | `0` | Available |
| .NET 10 SDK | `dotnet --info` | `bash: line 1: dotnet: command not found` | `127` | **BLOCKED** |
| Rust Compiler | `rustc --version` | `bash: line 1: rustc: command not found` | `127` | **BLOCKED** |
| Cargo Package Manager | `cargo --version` | `bash: line 1: cargo: command not found` | `127` | **BLOCKED** |
| Tauri CLI (Cargo) | `cargo tauri --version` | `command not found` | `127` | **BLOCKED** |
| Tauri CLI (npm local) | `npx --no-install tauri --version` | Not installed locally | `1` | **BLOCKED** |
| Windows Packaging (NSIS / WiX) | `which makensis candle light wix` | None found | `1` | **BLOCKED** |
| Windows WebView2 | Headless Linux container check | Unavailable on Linux gVisor | N/A | **BLOCKED** |

---

## 3. Build, Lint, Test, and Dependency Audit Baseline

### 3.1 Fresh Container State vs. Post-Local-Dependency-Install State

On initial container mount, `node_modules/` was absent, causing `npm run lint` (`tsc: not found`, exit `127`), `npm run build` (`vite: not found`, exit `127`), and `npm test` (missing `@google/genai`, exit `1`) to fail. Workspace-local dependencies were populated via `install_applet_dependencies` (generating workspace-local `node_modules/` and `bun.lock` of 67,709 bytes; no system packages installed, no production source edited).

### 3.2 Post-Install Verification Results

| Verification Check | Exact Command | Exit Code | Observed Result & Warnings |
| --- | --- | --- | --- |
| TypeScript Type-Check | `npm run lint` (`tsc --noEmit`) | `0` | **PASS** — Zero TypeScript diagnostics. |
| Frontend Production Build | `npm run build` (`vite build`) | `0` | **PASS WITH WARNINGS** — Built `dist/assets/index-CSfMwsG_.js` (**801.25 kB** raw / **201.83 kB** gzip). Warnings: (1) Vite 8.4.6 `__dirname` CJS-style usage warning at `vite.config.ts:22:40`; (2) Single chunk exceeds 500 kB threshold (includes 1,445-line `mockData.ts` and eagerly loaded screens). |
| Automated Test Suite (Node + Core) | `npm test` (`tsx --test src/core/reviewLogic.test.ts server/e2e.test.ts`) | `0` | **PASS** — **8/8 tests passed**, 0 failed (`1427 ms`). Emits Node 22 `ExperimentalWarning: SQLite is an experimental feature`. |
| Dependency Vulnerability Audit | `bun audit` | `0` | **PASS** — `bun audit v1.4.5: No vulnerabilities found (checked 258 packages) [81.00ms]`. |
| C# Backend Compilation | `dotnet build backend/CodeReviewStudio.Backend/CodeReviewStudio.Backend.csproj` | `127` | **BLOCKED** — `.NET 10 SDK` not installed in container. |
| C# Automated Tests | None present | N/A | **NOT IMPLEMENTED & BLOCKED** — Zero `.NET` test projects exist. |
| Rust / Tauri Compilation | `cargo check --manifest-path src-tauri/Cargo.toml` | `127` | **BLOCKED** — `rustc`/`cargo` not installed in container. |
| Rust Automated Tests | None present | N/A | **NOT IMPLEMENTED & BLOCKED** — Zero Rust tests exist. |

---

## 4. Repository Source Inventory & Size Metrics

Measured directly across the workspace (excluding `node_modules/` and `dist/`):

### 4.1 Node.js Reference Backend (`server.ts` + `server/`) — 4,544 LOC

| File Path | Lines | Role |
| --- | ---: | --- |
| `server.ts` | 70 | Express server + Vite middleware + `/api/health` + `POST /api/rpc` |
| `server/rpcHandler.ts` | 1,069 | Monolithic 23-method JSON-RPC dispatcher, raw SQL, fixture repo generator |
| `server/indexer.ts` | 694 | Regex source parser, rule discovery, SHA-256 incremental index, stale detection |
| `server/reviewOrchestrator.ts` | 516 | Review pipeline, static + AI orchestration, evidence validator, DB writes |
| `server/e2e.test.ts` | 486 | 2 integration test suites (18-step vertical slice + security guardrails) |
| `server/gitService.ts` | 426 | `git` CLI wrapper (`execFile`), unified diff parser, path resolution |
| `server/db.ts` | 416 | `node:sqlite` WAL DB, 16-table migration v1, hardcoded provider/settings seeds |
| `server/providerGateway.ts` | 362 | Gemini (`@google/genai`), Anthropic, OpenAI, Ollama, OpenAI-compatible HTTP |
| `server/remoteGitService.ts` | 216 | GitHub v3 & GitLab v4 REST PR/MR clients |
| `server/securityAnalyzer.ts` | 187 | 6 regex SAST rules + prompt secret redactor |
| `server/vault.ts` | 113 | AES-256-GCM SQLite vault backed by `.vault.key` file on disk |

### 4.2 Incomplete .NET 10 Backend (`backend/CodeReviewStudio.Backend/`) — 557 LOC

| File Path | Lines | Role |
| --- | ---: | --- |
| `backend/CodeReviewStudio.Backend/CodeReviewStudio.Backend.csproj` | 17 | `net10.0` single-file console project (`Microsoft.Data.Sqlite 9.0.4`) |
| `backend/CodeReviewStudio.Backend/Program.cs` | 48 | Stdio JSON-RPC line loop & manual composition |
| `backend/CodeReviewStudio.Backend/Protocol/JsonRpcRouter.cs` | 118 | 6-method JSON-RPC router (missing 17+ production methods) |
| `backend/CodeReviewStudio.Backend/Storage/SqliteStore.cs` | 251 | Partial 7-table SQLite schema & dictionary queries |
| `backend/CodeReviewStudio.Backend/Services/GitCliService.cs` | 52 | Minimal `git rev-parse` repo inspector |
| `backend/CodeReviewStudio.Backend/Services/ProviderGateway.cs` | 73 | Minimal HTTP `GET /v1/models` or `/api/tags` connection test |

### 4.3 Tauri 2 Desktop Shell (`src-tauri/`) — 318 LOC

| File Path | Lines | Role |
| --- | ---: | --- |
| `src-tauri/Cargo.toml` | 23 | Tauri 2, dialog, shell, keyring 3, tokio, serde |
| `src-tauri/tauri.conf.json` | 43 | Window config, CSP, `externalBin`, Windows NSIS/MSI targets |
| `src-tauri/build.rs` | 3 | Standard `tauri_build::build()` |
| `src-tauri/src/main.rs` | 5 | Windows subsystem entrypoint calling `lib::run()` |
| `src-tauri/src/lib.rs` | 248 | Sidecar spawn, stdio RPC bridge, keyring commands, folder picker |
| `src-tauri/capabilities/` | Missing | **DEFECT** — Required Tauri 2 capability ACL files absent |
| `src-tauri/icons/` | Missing | **DEFECT** — Required application icon assets absent |

### 4.4 React + TypeScript Frontend (`src/`) — Key Files

| File Path | Lines | Role |
| --- | ---: | --- |
| `src/services/mockData.ts` | 1,445 | Hardcoded Demo Mode dataset (statically bundled in production chunk) |
| `src/state/AppContext.tsx` | 1,245 | Monolithic global state context (54+ properties, RPC + Demo Mode + UI state) |
| `src/features/settings/SettingsView.tsx` | 763 | Settings UI (Providers, Engine, Privacy & Storage, Appearance, Shortcuts) |
| `src/core/reviewLogic.ts` | 282 | Pure domain helpers (severity counting, filtering, prompt preview, mock validator) |
| `src/types/models.ts` | 277 | Shared TypeScript domain interfaces |
| `src/core/reviewLogic.test.ts` | 269 | 6 unit tests for `reviewLogic.ts` |
| `src/core/syntaxHighlighter.ts` | 261 | Client-side syntax highlighting tokens |
| `src/services/mockServices.ts` | 209 | Simulated timers & Demo Mode services + `localStorage` preferences |
| `src/App.tsx` | 76 | Shell router eagerly importing all 9 screens |
| `src/services/rpcClient.ts` | 75 | Dual Tauri/HTTP JSON-RPC client (broken Tauri payload contract) |

---

## 5. Summary of Environment Blockers for Native Verification

The following activities are **blocked in this container** and require a Windows 11 developer workstation or Windows GitHub Actions runner with `.NET 10 SDK`, `Rust/Cargo`, `Tauri 2 CLI`, `WebView2`, `NSIS`, and `WiX Toolset v3/v4`:

1. Compiling and unit/integration testing `ReviewStudio.*` `.NET 10` assemblies (`dotnet build`, `dotnet test`, `dotnet publish -r win-x64`).
2. Compiling and testing `src-tauri/` (`cargo check`, `cargo test`, `cargo clippy`).
3. Launching the native Tauri 2 desktop window with live `.NET 10` stdio sidecar, native OS folder picker, and Windows Credential Manager round-trip verification.
4. Building and verifying Windows `.msi` and NSIS `.exe` desktop installers (`tauri build --bundles nsis,msi`).
