# Release program

Use the [remediation roadmap](REMEDIATION-ROADMAP.md) for detailed stories and technical gates. Independent work may proceed in parallel when dependencies are satisfied. Security and testing accompany every phase.

| Phase | Package | Acceptance and dependencies |
| --- | --- | --- |
| 01 | Pajamas corrections | PDS-01–14 checked, candidate reviewed and integrated |
| 02 | Governance | Durable registers, ownership, review and recovery instructions |
| 03 | Build stabilization | Clean lockfile, strict type checks, tests and least-privilege CI |
| 04 | Architecture recovery | Gate 0 closure before production code. Domain, application, infrastructure and host boundaries with legacy upgrade tests |
| 05 | Desktop foundation | Bounded IPC, startup and restart, folder selection, SQLite and shutdown. Windows G2.5 precedes feature epics |
| 06 | Backend migration | Typed RPC slices and a parity ledger. Complete cutover after phases 07–12 and independent sign-off |
| 07 | Git | Read-only local and remote fixtures, full SHAs, rename, deletion, binary, large diff and path safety |
| 08 | Providers | OS secrets, explicit consent, bounded requests, discovery and contract suites for all five provider families |
| 09 | Intelligence | Trusted snapshots, incremental parsing, evidence provenance, FTS5 ranking and recovery |
| 10 | Review | Deterministic checks, bounded AI context, evidence validation, deduplication and durable results |
| 11 | Security | Threat model, abuse-case tests, dependency scans and independent security closure |
| 12 | Integration | Real screen flows, error and cancellation UX, demo isolation and full parity |
| 13 | Performance | Measure startup, CPU, memory, large diffs, storage and job latency against documented budgets |
| 14 | QA | Cross-platform architecture, integration, browser, accessibility and installed smoke tests |
| 15 | Packaging | Windows EXE/MSI, Linux AppImage/DEB and macOS Intel/Apple Silicon DMG with matching sidecars |
| 16 | Release | Verified SHA, version, manifests, checksums, SBOM, notices, signing status, release notes, independent verdict and owner approval |
