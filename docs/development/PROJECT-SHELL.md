# Milestone A — native project workflow

Base 481c7caa6ede960a4c01290a3f266a4b417f19f5. Worktree crs-shell on codex/project-shell. Use git rev-parse HEAD to identify the current candidate. Only compare with the baseline for this milestone. Integration into develop remains human controlled.

## User workflow

Launch the installed-layout Tauri executable with its adjacent .NET host and native libraries. No development server is needed. The native Projects entry uses the shared Pajamas header and controls. Choose a local Git root with at least one commit. Confirm the displayed name, path and commit, enter an optional one-line description and confirm import. Close the window, restart and inspect the saved project and description. Reimport updates the saved reference and description. No source indexing or provider call occurs.

Ordinary local repositories only. Bare repositories, linked worktrees with a .git file, redirected paths, uncommitted-only repositories and repositories without a valid local HEAD are outside this first workflow. The stored SHA is the last confirmed import, not a live claim about the current working tree. Project settings currently cover the description. The catalog limit is 100 projects.

## Reproduction and limits

- Run npm ci --ignore-scripts --no-audit --no-fund, npm run lint -- --strict, npm run build, npm test and node --test tests/nativeStorage.test.mjs server/*.test.mjs tests/release/verify.test.mjs.
- Set CHROME_PATH to an approved Chrome executable. Run npm run test:browser. Set CRS_HOST to the Release sidecar executable and run node --test tests/project-browser.test.mjs. This test simulates the native transport and picker but uses real React, Git, SQLite and two independent .NET processes. It verifies cancellation before import and stable project identity after restart.
- Run dotnet test backend/tests/ReviewStudio.Host.Tests -c Release -r win-x64 on Windows. Set the RID appropriately on other systems. Run python tests/sidecar_smoke.py with the executable path for crash recovery.
- Hosted tests exercise the packaged frontend in an unbundled Tauri executable with the ci-webview feature. A test-only script drives React and waits for the restored project. Windows Server targets the native dialog buttons in the test process to cancel and then select the CI initial directory. The regular build does not set a fixture directory. Unix passes a temporary fixture to the same validation path. The final read-only database check verifies integrity, schema version, two launches, commit and description.
- Independently verify the normal build on a trusted Windows 11 interactive profile with tests/windows-picker.ps1. Check both cancellation and confirmation. Supply the exact commit and trusted executable hashes. Do not equate the hosted fixture run with this manual check, an installed package or security sign-off.

## Continuity

The first run [52708916420](https://github.com/kian-al/codereview-studio/actions/runs/52708916420) used eb249996b4e0c21a020b6594100b0444ffa59e36. The Windows .NET fixture could not delete a read-only Git object. Use only a disposable test directory for cleanup. The browser test requires long canonical Windows paths. The original short temp alias was rejected by the backend.

Desktop QA owns interactive evidence. AGENT-02 owns the exact revision decision. Keep indexing and cloud transmission disabled. After the native gate, reconcile the production parity matrix and canonical migrations before connecting providers or review workflows.
