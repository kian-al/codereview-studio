# Release preparation

Status is pre-candidate. The current desktop manifest declares 0.1.0. Assign a release version only after source, package and independent review gates. No installers, signing results or supported-platform claims are recorded here.

| Target | Intended artifact | Installation evidence required |
| --- | --- | --- |
| Windows x64 | NSIS EXE and MSI where supported | WebView2 prerequisite, matching .NET sidecar, current-user install, launch and removal |
| Linux x64 | AppImage and DEB | Record verified distribution versions and WebKitGTK dependencies, execute both formats and check removal |
| macOS Intel | App bundle and DMG | Intel sidecar, native launch, signing and notarization verification |
| macOS Apple Silicon | App bundle and DMG | ARM64 sidecar, native launch, signing and notarization verification |

A universal macOS package requires both architectures and validated sidecar selection. Each target must use an appropriate self-contained .NET runtime and packaged parser resources. Validate installation without developer SDKs, Node, Rust, Cargo or Docker. Confirm applications can select a repository, run a fixture review, persist settings, reopen, cancel work and exit without orphan processes. Verify upgrades with a preserved database and documented recovery route.

## Artifact and release record

Prepare an unpublished GitHub Releases draft only after the required reviews. Record version, source commit, runner, lockfile digests, build commands, platform, architecture, filename, byte count, SHA-256, SBOM reference, installed smoke evidence and signature status for every artifact. Generate checksums from final signed bytes. Keep unsigned test builds clearly labeled and separate from distribution packages.

Use approved signing credentials through the release environment. Verify Windows signatures and timestamps, macOS signing and notarization with stapled tickets, and Linux package integrity using the approved distribution procedure. Record each result independently. No automatic release activation or silent updates. Obtain owner approval before publication.

## Release notes checklist

Include tested platforms, installation prerequisites, sample workflows, privacy boundaries, known limitations, migration steps, security review, license notices and uninstall instructions. Keep private repository details and sensitive diagnostics out of public evidence. Link checksums and the complete distribution SBOM. The [npm inventory](DEPENDENCY-LICENSES.md) is a preliminary source inventory.
