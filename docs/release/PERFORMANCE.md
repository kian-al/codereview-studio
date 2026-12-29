# Performance verification plan

The first measurements cover the browser bundle only. On Windows with Node 24.11.1 and npm 11.6.2, the production build of 70188ad1aaeec150728bb402971e85a0315807e2 produced a 476.06 kB main JavaScript chunk (128.07 kB gzip), 21.95 kB Settings and 12.49 kB Onboarding chunks. The recorded build took 12.02 seconds. This is a build measurement, not a startup benchmark.

Use the same hardware, power mode, platform, toolchain, fixture SHA and settings for every comparison. Record cold and warm runs separately. Measure at least ten iterations and report median and p95 alongside fixture size. Separate local processing from network and provider latency.

| Metric | Proposed initial budget | Method |
| --- | --- | --- |
| Main JS chunk | 500 kB minified | Production build output and gzip size |
| Native startup | 3 seconds cold, 1.5 seconds warm | Launch to usable review screen |
| Idle resource use | 350 MiB combined working set, under 2% average CPU | Sample the shell, WebView and sidecar after 60 seconds idle |
| Incremental indexing | Under 25% of full-index time for a 1% file change | Compare pinned fixtures and count reused blobs |
| Context retrieval | 250 ms p95 | Fixed query corpus and snapshot with 10,000 indexed records |
| Diff rendering | 250 ms to first visible lines for 10,000 changed lines | Measure initial paint, scroll and selection latency separately |
| Review latency | 2 seconds local overhead before provider time | Measure retrieval, deterministic analysis and persistence separately |
| Database growth | No duplicate active snapshots after identical runs | Measure SQLite, WAL and retained snapshot sizes |
| Job scheduling | Enforce configured maximum and one active job per target | Record queue depth, cancellation and recovery under controlled load |

Budgets are hypotheses until representative native baselines are available. Confirm limits with the owner and reviewers before making them release gates.
