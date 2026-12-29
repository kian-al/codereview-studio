# CodeReview Studio

AI-powered, project-aware desktop code review application.

CodeReview Studio is a Windows-first desktop prototype for reviewing Git diffs, applying project rules and inspecting AI and security findings with project context.

**This baseline is not production-ready.** The React 19, TypeScript and Tailwind frontend lives in `src/`. The Node.js and Express proof of concept in `server.ts` and `server/` supports browser development and serves as the migration reference. The Tauri 2 shell and single .NET 10 sidecar are incomplete. The [target architecture](docs/architecture/HLD.md) calls for private stdio JSON-RPC, a modular C# backend, SQLite with FTS5 and OS credential storage.

The [findings register](docs/audit/FINDINGS-REGISTER.md) and [Gate 0 review](docs/reviews/gate-0/GATE-0-VERDICT.md) cover IPC incompatibilities, unauthenticated network exposure, local vault key storage, missing transmission consent, unsafe provider endpoints and mutable review evidence. Use isolated fixtures without real credentials or private source.

## Development

Use Git, Node.js 24 and npm 11. The lockfile resolves the shared Vite and tsx esbuild dependency. Use a fresh checkout on a drive approved for Node native executables.

```sh
npm ci --ignore-scripts
npm run lint
npm run build
npm test
```

For browser regression tests, set `CHROME_PATH` to an installed Chrome or Chromium executable and run `npm run test:browser` after the build. The suite uses a loopback preview, demo fixtures and a synthetic RPC error.

`npm run dev` starts the browser prototype. Run it only on an isolated network because the server binds to all interfaces.

Native development requires the .NET 10 SDK, Rust and Cargo, Tauri 2 CLI, Windows C++ build tools, WebView2 and NSIS or WiX for packaging. Cargo is unavailable on the baseline workstation. Rust, Tauri, packaging and native desktop checks are **BLOCKED**. The .NET SDK is installed and the sidecar remains unverified.

## Phase 0 verification

Windows, 2026-12-28. Git 2.55.0, Node 24.11.1, npm 11.6.2 and .NET SDK 10.0.401.

| Command | Exit | Result |
| --- | --- | --- |
| `npm install --ignore-scripts --no-audit --no-fund --fetch-retries=1` | 1 | ERESOLVE on esbuild |
| `npm install --legacy-peer-deps --ignore-scripts --no-audit --no-fund --fetch-retries=1` | 0 | 177 packages installed |
| `npm run lint` | 0 | TypeScript passed |
| `npm run build` | 0 | Vite built the frontend with a future config loader warning about __dirname |
| `npm test` | 0 | Eight passed, including two integration tests |

The three npm checks initially failed before dependency installation. The inventory included 23 generated AI Studio images excluded from version control. The credential inspection used ripgrep patterns for token prefixes, private keys, embedded URL credentials and sensitive assignments, with configuration and example value checks. No live credential was identified. Pattern matching can miss custom secrets.

## Open-source repository policy

The owner has approved public development of CodeReview Studio. Before publication, confirm the rights to release all source and assets, review the full Git history for personal information and secrets, and resolve any conflicting remote history.

Apache License 2.0 is a candidate for owner review because it permits commercial reuse and provides an express patent grant. License selection requires explicit owner approval.

### Future governance requirements

- Add `LICENSE` after approval and document applicable third-party notices and attribution.
- Use `CONTRIBUTING.md` for setup, tests, contribution rights and review expectations.
- Use `SECURITY.md` for supported versions, private vulnerability reporting and coordinated disclosure.
- Define community expectations, reporting and enforcement in `CODE_OF_CONDUCT.md`.
- Provide issue templates for bugs and feature requests with guidance on redacting sensitive data. Use pull request templates for scope, verification evidence and security impact.
- Run automated CI for TypeScript, builds and tests. Add native and architecture checks as the toolchains and suites become available.
- Scan dependencies for vulnerabilities and license obligations. Scan commits and pull requests for secrets.
- Establish release management with versioned tags, reviewed changelogs, verified artifacts and a rollback procedure.

### Proposed branch protection

Keep `main` as the default branch and integrate work through `develop`. Protect both against force pushes and deletion. Require reviewed pull requests, resolved discussions and independent AGENT-02 review for security gates. Require CI checks once the corresponding workflows exist.

## Existing source notice

The SPDX notice in `src/App.tsx` identifies Apache 2.0. The [license text](docs/third-party/Apache-2.0.txt) accompanies that file. A project-wide license awaits owner approval.
