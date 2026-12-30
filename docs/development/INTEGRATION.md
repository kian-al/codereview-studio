# Integrated desktop verification

Earlier candidate [cd66ead14174fce3340a7ce56dfe3294e971ad99](https://github.com/kian-al/codereview-studio/commit/cd66ead14174fce3340a7ce56dfe3294e971ad99) against develop 8d35761c5edd1d4fb12ea3bd1e95bd2eeb415764. No integration into develop is authorized.

## Reconciliation

Start from desktop-next a8f6a7e4. This already contains Pajamas 70188ad, the pane and strict snapshots 0965ed0 and 9cf3938 via 58592ea and protocol af66c90. In ca3d6d6 restore the changed paths from each source in order, relative to its merge base with desktop-next.

| Source | Tip | Paths |
| --- | --- | --- |
| credential-policy | 230ad3a | 17 since af66c90 |
| security-boundaries | 0648b27 | 13 |
| delivery-next including governance | 83cb3c2 | 31 |
| community-readiness | 6914c72 | 10 |
| release-preparation | cff2454 | 4 |

The only shared delta was identical SidecarTests.cs (a8f6a7e and be6dcab, stable patch 8c599b10). Keep the Host reference to Infrastructure. Snapshot imports preserve source refs without adding their commits as parents. Exclude duplicate recovery ca229d3, private history and rejected f774976. d713c05 extends native push coverage. 1c047d5 adds tests/windows-picker.ps1. cd66ead corrects the keyboard fixture after two 17/18 runs. At 1280 by 720 the filtered prompt occupied 529 of 529 pixels. At 1280 by 480 the test requires overflow, keyboard movement, arrival at the end and focus exit.

## Windows 11 build 26200

Node 24.11.1, npm 11.6.2, Vite 8.4.6, .NET SDK 10.0.401, Python 3.14.7. Commands below ran on cd66ead. Set CHROME_PATH to local Chrome.

| Command | Exit | Evidence |
| --- | --- | --- |
| npm ci --ignore-scripts --no-audit --no-fund --prefer-offline | 0 | 177 packages |
| npm run lint -- --strict | 0 | no diagnostics |
| npm run build | 0 | 1688 modules |
| dotnet test backend/tests/ReviewStudio.Host.Tests -c Release -r win-x64 --no-restore | 0 | 28 passed including offline consent and process tests |
| python tests/sidecar_smoke.py backend/src/ReviewStudio.Host/bin/Release/net10.0/win-x64/codereview-backend.exe | 0 | SQLite 3.50.4 integrity OK after forced stop on launch two and restart to count three |
| npm test | 0 | 8 passed |
| node --test tests/nativeStorage.test.mjs server/*.test.mjs tests/release/verify.test.mjs | 0 | 27 passed across storage, offline security and synthetic release inventory |
| npm run test:browser | 0 | 18 passed |

Local host SHA256 65ea5ceee4b323ad48fa55ae51b475996125218741c56b2eec1916d4adadf1a2. The next backend test was being drafted during the browser run. The tested frontend and dist were unchanged. Cargo and Tauri were unavailable locally.

## Hosted evidence and limits

[First integration run](https://github.com/kian-al/codereview-studio/actions/runs/52695745192) used d713c05. [Corrected run](https://github.com/kian-al/codereview-studio/actions/runs/52696311755) used cd66ead. Previous macOS job 162778705854 recorded no runner and no steps before cancellation after about 15 minutes. No specific capacity, configuration or source cause was established. The integration could not rerun that job (HTTP 403).

AGENT-02 approved both exact pushes for diagnostic CI only. No production parity, installation or security sign-off. Use a trusted Windows 11 build with verified adjacent libraries and run tests/windows-picker.ps1 interactively with the commit and both SHA256 digests. Preserve only sanitized evidence. Keep credential adapters unregistered and network transmission disabled. Still require real OS lifecycle testing, cross-process consent enforcement, provider transport review and production migration verification.


### Hosted results for d713c05

Windows and Ubuntu passed the .NET process and policy suite, three-launch sidecar recovery, Rust 1.101.0 tests (12 passed), Clippy, Tauri compilation and two diagnostic WebView launches. The workflow retains evidence for seven days.

- [Linux job 163082999251](https://github.com/kian-al/codereview-studio/actions/runs/52695745192/job/163082999251) produced [artifact 18217968805](https://github.com/kian-al/codereview-studio/actions/runs/52695745192/artifacts/18217968805) with SHA256 c8d09a2d8e4c396c8c2a6fe1426c80f94a41dff7105476dbed24e135fd070c73.
- [Windows job 163082999353](https://github.com/kian-al/codereview-studio/actions/runs/52695745192/job/163082999353) produced [artifact 18218098687](https://github.com/kian-al/codereview-studio/actions/runs/52695745192/artifacts/18218098687) with SHA256 9010c103178f4e88a77ff69a095696d592f91c3a837a56dbc7dd74d648e997ed.

## Milestone A follow-up

82629ee32718b23b2e209c72a37f4c4178bf52ed reproduced and corrected silent counter changes on malformed, negative and exhausted SQLite values. b87c2fe21c720da75c5fb6667b8d64770c213658 aligns the maximum with nativeStorage.ts. The atomic update accepts integers from 1 to 4294967294, permits the last valid increment and rejects the next startup without rewriting the invalid counter or emitting stdout. All 34 Windows .NET tests passed using the Release win-x64 command above. This covers verification.sqlite only. No repair or deletion of user data is authorized.

The recovery revision is 51fed3d. Review the later Intel matrix addition separately. Recheck hosted results per SHA before integration. Both earlier integrated macOS jobs were queued at this checkpoint.

### Hosted results for cd66ead

Windows and Ubuntu passed the .NET process and policy suite, three-launch sidecar recovery, Rust 1.101.0 tests (12 passed), Clippy, Tauri compilation and two diagnostic WebView launches. The workflow retains evidence for seven days.

- [Linux job 163084847525](https://github.com/kian-al/codereview-studio/actions/runs/52696311755/job/163084847525) produced [artifact 18219140441](https://github.com/kian-al/codereview-studio/actions/runs/52696311755/artifacts/18219140441) with SHA256 29101e2ad0883577dad44225ae1632df677ab76728e0e22617b32d6ec6d468a4.
- [Windows job 163084847247](https://github.com/kian-al/codereview-studio/actions/runs/52696311755/job/163084847247) produced [artifact 18218418627](https://github.com/kian-al/codereview-studio/actions/runs/52696311755/artifacts/18218418627) with SHA256 29587fb6eb161d81fb2b4020f89c36a3ac5e361a01ddbd6fd8242d2656ea8483.

## Integrated recovery candidate 51fed3df6945089ae81bfd90deb6f09eab37a44e

AGENT-02 cleared this SHA for diagnostic CI. The same Windows commands above exited zero on this exact revision, including locked install, strict TypeScript, build, 8 functional, 27 contract/security/inventory, 18 Chrome and 34 .NET cases. The sidecar hash was a2bdc61ff0fdd11d3f72fc94cee9cb43a660194aad65f2ed0fc4b665f3a3515e. SQLite integrity passed after the second process was killed and launch three recovered. [Hosted run](https://github.com/kian-al/codereview-studio/actions/runs/52696941912).

### macOS runner correction

[Job 162778705854 annotations](https://api.github.com/repos/kian-al/codereview-studio/check-runs/162778705854/annotations) and [job 163082999046 annotations](https://api.github.com/repos/kian-al/codereview-studio/check-runs/163082999046/annotations) confirm repeated hosted runner acquisition failure and an ARM64 capacity advisory. This supersedes the earlier uncertainty. Neither job executed source. Verify Intel separately on macos-15-intel with osx-x64 and x86_64-apple-darwin. Keep the existing ARM64 job mandatory. Require the same compile, process, two WebView launches and restart assertions on both architectures.

### Hosted results for 51fed3d

Windows and Ubuntu passed the .NET process and policy suite, three-launch sidecar recovery, Rust 1.101.0 tests (12 passed), Clippy, Tauri compilation and two diagnostic WebView launches. The workflow retains evidence for seven days.

- [Linux job 163086898909](https://github.com/kian-al/codereview-studio/actions/runs/52696941912/job/163086898909) produced [artifact 18218927110](https://github.com/kian-al/codereview-studio/actions/runs/52696941912/artifacts/18218927110) with SHA256 0f85a0e8e8c49c520221e34d7111803033aa48b7004795c387576c3cd1bdb808.
- [Windows job 163086899317](https://github.com/kian-al/codereview-studio/actions/runs/52696941912/job/163086899317) produced [artifact 18218473839](https://github.com/kian-al/codereview-studio/actions/runs/52696941912/artifacts/18218473839) with SHA256 7a5f4599543628d8e4cf8bd97f64104421799ef51b2067f6e9cb98eb40187a95.
