# Developer setup

Follow the [installation guide](installation.md) for a clean checkout and build. Run commands from the repository root. Read the [engineering rules](../../AGENTS.md), [architecture](../architecture/HLD.md) and [review gates](../reviews/gate-0/GATE-0-VERDICT.md) before changing contracts.

## Verify the checkout

```sh
git status --short --branch
git rev-parse HEAD
node --version
npm --version
npm ci --ignore-scripts
npm ls --depth=0
npm run lint -- --strict
npm run build
npm test
node --test tests/nativeStorage.test.mjs server/*.test.mjs tests/release/verify.test.mjs
npm run test:browser
```

The lint script runs TypeScript with `--noEmit`. The build creates the browser bundle in `dist`. The test script runs the review logic suite and Node integration tests. Integration tests need a writable temporary directory, Git and loopback networking for a controlled provider. They create synthetic repositories and SQLite data. Use a clean environment without real credentials.

Set CHROME_PATH to an approved Chrome executable before the browser tests. Native credential stores remain unregistered. If Windows blocks a compiler or test transform, record the executable, error and exit code. Use an approved runner with the same commit and lockfile. Do not copy tools from another checkout or change security policy.

## Choose a verification path

- **Frontend** — Use the [demo](user.md) to check navigation, keyboard focus, both themes, narrow windows and the review workflow. Record screenshots with synthetic data.
- **Reference backend** — The Express server in `server.ts` serves the prototype and JSON-RPC endpoint. Its unauthenticated listener binds to `0.0.0.0`. Keep any reference integration work in a disposable, isolated environment.
- **Desktop** — The Tauri shell in `src-tauri/` and .NET sidecar in `backend/` are incomplete. Native development requires .NET 10, Rust, Cargo, Tauri 2 CLI and platform tools. Windows also needs C++ build tools and WebView2. Packaging requires NSIS or WiX. Consult the [parity matrix](../architecture/BACKEND-PARITY-MATRIX.md) before relying on native RPC behavior.

## Record evidence

Report the commit, operating system, tool versions, actual commands, exit codes, test counts and known gaps. Separate browser, backend and native results. Review the [security policy](../../SECURITY.md) before sharing logs.
