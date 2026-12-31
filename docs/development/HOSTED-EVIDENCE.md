# Hosted native verification evidence

> [Current integration evidence](../development/IMPORT-GATE.md) for fac003089755358ca3b84b155c969892a830dc8d supersedes prior queue and import status. All four platforms passed on e2c93fc. Nine of 33 production RPC routes respond. Windows 11 owner QA remains open.

All four runs were pushes to codex/desktop-next. No workflow result is attributed to the owner's separate native-validation draft. Runner success here covers an unbundled diagnostic. It does not cover installed packages, actual folder interaction or production workflows. AGENT-02 independently checked the Windows and Linux runtime results for a8f6a7e and the earlier cross-platform build at ed05f76.

## Local diagnostic

Windows 11 build 26200, .NET SDK 10.0.401. The first direct Windows executable recorded here came from 0d1279f (SHA-256 d35beb1d30763bc5959ef181e6d7e684e54de27ba8b09c1c7c47bd884aec49f4). A fresh win-x64 Release build at 8291df9 produced codereview-backend.exe (SHA-256 7d10a044662eda89b834fdf9d422053266040eb3ef38689988f6ab06e07ef653). Both ran three times in a disposable directory. Health and storage responses correlated by ID. Exits were 0, forced termination 1, then 0. SQLite 3.50.4 persisted three launches and passed integrity_check. These were framework-dependent host runs.

Reproduce with `dotnet test backend/tests/ReviewStudio.Host.Tests -c Release -r win-x64` and `python tests/sidecar_smoke.py backend/src/ReviewStudio.Host/bin/Release/net10.0/win-x64/codereview-backend.exe` on the desktop branch. For hosted builds the workflow runs this script against self-contained output.

## Hosted ledger

The following excerpts are selected from GitHub job logs. Exit codes on forced termination are expected. Artifact digests are GitHub-reported ZIP hashes, not installer checksums. The workflow retains evidence for seven days.

### [Run 52602286123](https://github.com/kian-al/codereview-studio/actions/runs/52602286123)

Head `567f797466069842f661093446e6600f6bcd2aa2`

All three passed the .NET tests, then Rust exited 101. cargo-platform 0.3.5 required Rust 1.97 while CI used 1.94. Corrected by pinning 1.101.0.

- [verify (macos-15, osx-arm64, aarch64-apple-darwin) • 162770981528](https://github.com/kian-al/codereview-studio/actions/runs/52602286123/job/162770981528) — failure

```text
2026-12-29T20:06:33.9452990Z Passed!  - Failed:     0, Passed:     7, Skipped:     0, Total:     7, Duration: 983 ms - ReviewStudio.Host.Tests.dll (net10.0)
2026-12-29T20:06:42.2453730Z error: rustc 1.94.0 is not supported by the following package:
2026-12-29T20:06:42.2455580Z   cargo-platform@0.3.5 requires rustc 1.97
2026-12-29T20:06:42.2500000Z ##[error]Process completed with exit code 101.
```

- [verify (windows-2025, win-x64, x86_64-pc-windows-msvc, .exe) • 162770982172](https://github.com/kian-al/codereview-studio/actions/runs/52602286123/job/162770982172) — failure

```text
2026-12-29T20:02:34.0364053Z Passed!  - Failed:     0, Passed:     7, Skipped:     0, Total:     7, Duration: 2 s - ReviewStudio.Host.Tests.dll (net10.0)
2026-12-29T20:02:54.1483655Z error: rustc 1.94.0 is not supported by the following package:
2026-12-29T20:02:54.1484225Z   cargo-platform@0.3.5 requires rustc 1.97
2026-12-29T20:02:54.1602845Z ##[error]Process completed with exit code 101.
```

- [verify (ubuntu-24.04, linux-x64, x86_64-unknown-linux-gnu) • 162770982302](https://github.com/kian-al/codereview-studio/actions/runs/52602286123/job/162770982302) — failure

```text
2026-12-29T20:02:18.7585821Z Passed!  - Failed:     0, Passed:     7, Skipped:     0, Total:     7, Duration: 904 ms - ReviewStudio.Host.Tests.dll (net10.0)
2026-12-29T20:02:24.5564368Z error: rustc 1.94.0 is not supported by the following package:
2026-12-29T20:02:24.5565128Z   cargo-platform@0.3.5 requires rustc 1.97
2026-12-29T20:02:24.5640579Z ##[error]Process completed with exit code 101.
```

- [native-evidence-win-x64 • 18180025488](https://github.com/kian-al/codereview-studio/actions/runs/52602286123/artifacts/18180025488) `sha256:19f0e8bb40ec40d4904faade5504c1e3e78feb9fc4a534ada5b78d89b309fc25`

- [native-evidence-linux-x64 • 18178487606](https://github.com/kian-al/codereview-studio/actions/runs/52602286123/artifacts/18178487606) `sha256:1465559317f586b7c5c99dffb61fcfee1d9e79fe85d0a57ddb337c05cfb1bb10`

- [native-evidence-osx-arm64 • 18177729976](https://github.com/kian-al/codereview-studio/actions/runs/52602286123/artifacts/18177729976) `sha256:02656ede1b2c59bfa982b7796a83d0ac300308b57fd75a422512234c60f572e2`

### [Run 52603116979](https://github.com/kian-al/codereview-studio/actions/runs/52603116979)

Head `ed05f7642e8c9041a6674feeeee3b0f7b1e21aa3`

All three compiled and passed the direct self-contained sidecar checks. Windows passed its WebView restart checks. Linux and macOS did not exercise the UI at this revision. macOS ran 11 Rust tests.

- [verify (macos-15, osx-arm64, aarch64-apple-darwin) • 162773857324](https://github.com/kian-al/codereview-studio/actions/runs/52603116979/job/162773857324) — success

```text
2026-12-29T20:16:37.8877320Z Passed!  - Failed:     0, Passed:     7, Skipped:     0, Total:     7, Duration: 1 s - ReviewStudio.Host.Tests.dll (net10.0)
2026-12-29T20:16:45.2023260Z OS macOS-15.8.3-arm64-arm-64bit-Mach-O binary codereview-backend e0a0bf676f02eed3ad1640876c57b6a2b3fe0fae8c2c20f3e38ed3cb2177e887
2026-12-29T20:16:45.2032320Z workflow source ed05f7642e8c9041a6674feeeee3b0f7b1e21aa3
2026-12-29T20:16:45.2033050Z launch 1 correlated [3, 2] sqlite 3.50.4 forced False exit 0
2026-12-29T20:16:45.2033660Z launch 2 correlated [3, 2] sqlite 3.50.4 forced True exit -9
2026-12-29T20:16:45.2034310Z launch 3 correlated [3, 2] sqlite 3.50.4 forced False exit 0
2026-12-29T20:16:45.2044070Z SQLite integrity ok, persisted launches 3
```

- [verify (ubuntu-24.04, linux-x64, x86_64-unknown-linux-gnu) • 162773857741](https://github.com/kian-al/codereview-studio/actions/runs/52603116979/job/162773857741) — success

```text
2026-12-29T20:06:36.0382526Z Passed!  - Failed:     0, Passed:     7, Skipped:     0, Total:     7, Duration: 1 s - ReviewStudio.Host.Tests.dll (net10.0)
2026-12-29T20:06:39.8587169Z OS Linux-7.0.0-1020-azure-x86_64-with-glibc2.39 binary codereview-backend 5d127d91c8e27c7037cd1c3f4ca1814a9ef5bdc1b3e55db6338e119d1ea9e18d
2026-12-29T20:06:39.8588280Z workflow source ed05f7642e8c9041a6674feeeee3b0f7b1e21aa3
2026-12-29T20:06:39.8588776Z launch 1 correlated [3, 2] sqlite 3.50.4 forced False exit 0
2026-12-29T20:06:39.8589268Z launch 2 correlated [3, 2] sqlite 3.50.4 forced True exit -9
2026-12-29T20:06:39.8589717Z launch 3 correlated [3, 2] sqlite 3.50.4 forced False exit 0
2026-12-29T20:06:39.8590119Z SQLite integrity ok, persisted launches 3
2026-12-29T20:07:34.5130943Z test result: ok. 12 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

- [verify (windows-2025, win-x64, x86_64-pc-windows-msvc, .exe) • 162773857971](https://github.com/kian-al/codereview-studio/actions/runs/52603116979/job/162773857971) — success

```text
2026-12-29T20:07:19.6187543Z Passed!  - Failed:     0, Passed:     7, Skipped:     0, Total:     7, Duration: 2 s - ReviewStudio.Host.Tests.dll (net10.0)
2026-12-29T20:07:31.8597048Z OS Windows-2025Server-10.0.26100-SP0 binary codereview-backend.exe b1b267869a2cb55b4fe1d94bfcdcf6f8f57bc411e997294a14c0c07c05f0dbca
2026-12-29T20:07:31.8599209Z workflow source ed05f7642e8c9041a6674feeeee3b0f7b1e21aa3
2026-12-29T20:07:31.8600057Z launch 1 correlated [3, 2] sqlite 3.50.4 forced False exit 0
2026-12-29T20:07:31.8600756Z launch 2 correlated [3, 2] sqlite 3.50.4 forced True exit 1
2026-12-29T20:07:31.8601449Z launch 3 correlated [3, 2] sqlite 3.50.4 forced False exit 0
2026-12-29T20:07:31.8602087Z SQLite integrity ok, persisted launches 3
2026-12-29T20:10:19.3582189Z test result: ok. 12 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

- [native-evidence-osx-arm64 • 18181066242](https://github.com/kian-al/codereview-studio/actions/runs/52603116979/artifacts/18181066242) `sha256:706c0d86a12c7ae213d7d96c7a407ab7d4597f3dceba16d0defbee0e2cc5af3f`

- [native-evidence-linux-x64 • 18179327483](https://github.com/kian-al/codereview-studio/actions/runs/52603116979/artifacts/18179327483) `sha256:4575ee695d516fb7d9820683db846251e05bb0705eb379e41aabbc8adfb880e8`

- [native-evidence-win-x64 • 18178569635](https://github.com/kian-al/codereview-studio/actions/runs/52603116979/artifacts/18178569635) `sha256:d94e88855ece46f44fc6b9985663fca41e6067e2110bede309850f03c2f9cc44`

### [Run 52603911274](https://github.com/kian-al/codereview-studio/actions/runs/52603911274)

Head `8291df96ccfeffc006d593b9f58f081d648d14f1`

Linux launched the actual diagnostic under Xvfb twice. Windows failed in StorageStatusAndTimeoutAreCorrelated cleanup because verification.sqlite was locked. The test now waits for checkpoint acknowledgment and exit. macOS was cancelled before a recorded step.

- [verify (ubuntu-24.04, linux-x64, x86_64-unknown-linux-gnu) • 162776626295](https://github.com/kian-al/codereview-studio/actions/runs/52603911274/job/162776626295) — success

```text
2026-12-29T20:11:34.5817626Z Passed!  - Failed:     0, Passed:     7, Skipped:     0, Total:     7, Duration: 937 ms - ReviewStudio.Host.Tests.dll (net10.0)
2026-12-29T20:11:37.9500973Z OS Linux-7.0.0-1018-aws-x86_64-with-glibc2.39 binary codereview-backend 70f47691960d5efef1a9113b105a172915fedda3cd17eee75f029d1bf5a247b8
2026-12-29T20:11:37.9502228Z workflow source 8291df96ccfeffc006d593b9f58f081d648d14f1
2026-12-29T20:11:37.9503074Z launch 1 correlated [3, 2] sqlite 3.50.4 forced False exit 0
2026-12-29T20:11:37.9503713Z launch 2 correlated [2, 3] sqlite 3.50.4 forced True exit -9
2026-12-29T20:11:37.9504342Z launch 3 correlated [3, 2] sqlite 3.50.4 forced False exit 0
2026-12-29T20:11:37.9504905Z SQLite integrity ok, persisted launches 3
2026-12-29T20:12:39.6140390Z test result: ok. 12 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
2026-12-29T20:15:16.3936873Z Native shell exit 0, launch counter 1
2026-12-29T20:15:17.2871249Z Native shell exit 0, launch counter 2
2026-12-29T20:15:17.2871659Z Native restart and launch counter verified
```

- [verify (windows-2025, win-x64, x86_64-pc-windows-msvc, .exe) • 162776626730](https://github.com/kian-al/codereview-studio/actions/runs/52603911274/job/162776626730) — failure

```text
2026-12-29T20:11:37.1922146Z    System.IO.IOException : The process cannot access the file 'verification.sqlite' because it is being used by another process.
2026-12-29T20:11:37.2671975Z ##[error]Process completed with exit code 1.
```

- [verify (macos-15, osx-arm64, aarch64-apple-darwin) • 162776626858](https://github.com/kian-al/codereview-studio/actions/runs/52603911274/job/162776626858) — cancelled

- [native-evidence-win-x64 • 18180410828](https://github.com/kian-al/codereview-studio/actions/runs/52603911274/artifacts/18180410828) `sha256:15a0f1327c45bca91fc99307c390627bd12694ca15f3b4519fd6900fd8def3d5`

- [native-evidence-linux-x64 • 18177974832](https://github.com/kian-al/codereview-studio/actions/runs/52603911274/artifacts/18177974832) `sha256:ab88e62a52a3759b667dabe769d2ca06dbd5c2892b060d35f764efd37dce2a17`

### [Run 52604522145](https://github.com/kian-al/codereview-studio/actions/runs/52604522145)

Head `a8f6a7e4a19c7d0ee94cc0eaf1753e93b9a5e6ec`

Windows and Linux passed the builds, 4 Node, 7 .NET and 12 Rust tests, direct sidecar recovery and two WebView launches. The Windows job checks the title, supervised child and clean process exit. Linux checks the feature-gated exit signal. macOS was cancelled without a recorded step. Rerun access was denied by GitHub (403).

- [verify (ubuntu-24.04, linux-x64, x86_64-unknown-linux-gnu) • 162778704960](https://github.com/kian-al/codereview-studio/actions/runs/52604522145/job/162778704960) — success

```text
2026-12-29T20:14:51.0485978Z Passed!  - Failed:     0, Passed:     7, Skipped:     0, Total:     7, Duration: 1 s - ReviewStudio.Host.Tests.dll (net10.0)
2026-12-29T20:14:54.5621011Z OS Linux-7.0.0-1018-aws-x86_64-with-glibc2.39 binary codereview-backend 7f41d7289b37420cb8ab17e4b402e7d91ead60a2918ac1e82db9e4fc1c3e7953
2026-12-29T20:14:54.5622155Z workflow source a8f6a7e4a19c7d0ee94cc0eaf1753e93b9a5e6ec
2026-12-29T20:14:54.5622944Z launch 1 correlated [3, 2] sqlite 3.50.4 forced False exit 0
2026-12-29T20:14:54.5623508Z launch 2 correlated [3, 2] sqlite 3.50.4 forced True exit -9
2026-12-29T20:14:54.5624180Z launch 3 correlated [3, 2] sqlite 3.50.4 forced False exit 0
2026-12-29T20:14:54.5625049Z SQLite integrity ok, persisted launches 3
2026-12-29T20:16:00.2480534Z test result: ok. 12 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
2026-12-29T20:18:39.6324998Z Native shell exit 0, launch counter 1
2026-12-29T20:18:40.5282626Z Native shell exit 0, launch counter 2
2026-12-29T20:18:40.5282974Z Native restart and launch counter verified
```

- [verify (windows-2025, win-x64, x86_64-pc-windows-msvc, .exe) • 162778705713](https://github.com/kian-al/codereview-studio/actions/runs/52604522145/job/162778705713) — success

```text
2026-12-29T20:15:00.9096376Z Passed!  - Failed:     0, Passed:     7, Skipped:     0, Total:     7, Duration: 2 s - ReviewStudio.Host.Tests.dll (net10.0)
2026-12-29T20:15:12.5195429Z OS Windows-2025Server-10.0.26100-SP0 binary codereview-backend.exe c867911d6a9146f5dc94fdae8a61dc0dd9beadf3dbcdf44763476551ec67366e
2026-12-29T20:15:12.5196279Z workflow source a8f6a7e4a19c7d0ee94cc0eaf1753e93b9a5e6ec
2026-12-29T20:15:12.5196789Z launch 1 correlated [3, 2] sqlite 3.50.4 forced False exit 0
2026-12-29T20:15:12.5197252Z launch 2 correlated [3, 2] sqlite 3.50.4 forced True exit 1
2026-12-29T20:15:12.5197688Z launch 3 correlated [3, 2] sqlite 3.50.4 forced False exit 0
2026-12-29T20:15:12.5198079Z SQLite integrity ok, persisted launches 3
2026-12-29T20:16:51.5578821Z test result: ok. 12 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
```

- [verify (macos-15, osx-arm64, aarch64-apple-darwin) • 162778705854](https://github.com/kian-al/codereview-studio/actions/runs/52604522145/job/162778705854) — cancelled

- [native-evidence-win-x64 • 18180591749](https://github.com/kian-al/codereview-studio/actions/runs/52604522145/artifacts/18180591749) `sha256:f6e2fba980a90ee2ace1d4518fc344e1cb77cdcc8868e3760050861432efe32c`

- [native-evidence-linux-x64 • 18180427914](https://github.com/kian-al/codereview-studio/actions/runs/52604522145/artifacts/18180427914) `sha256:c186c460aa88f6f3f31de2b5a617906d8fb9fd77ede1fa2800149e98077c3e82`
