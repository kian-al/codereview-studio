# Run the browser prototype

CodeReview Studio has no verified desktop installer. This guide runs the sample workspace from public source. Use an isolated development environment and an empty browser profile. The demo uses local fixtures.

## Prerequisites

Use Git, Node.js 24 and npm 11. The baseline was checked with Node.js 24.11.1 and npm 11.6.2. Allow space for dependencies and generated output. Use a location where your organization permits the project's development tools to run.

## Start the demo

In a fresh directory, run the following commands. Stop if a command fails.

```sh
git clone --branch codex/integrated-desktop --single-branch https://github.com/kian-al/codereview-studio.git
cd codereview-studio
npm ci --ignore-scripts
npm run build
npm run preview -- --host 127.0.0.1
```

The integrated lockfile resolves Vite 8.4.6 and esbuild 0.28.2.

Open the loopback address printed by Vite with `?mode=demo` appended. For example, use [the demo on port 4173](http://127.0.0.1:4173/?mode=demo) if Vite chose that port. Confirm the header says **Demo Mode**. Press Ctrl+C in the terminal to stop the preview.

The demo requires no credentials or repository import. Keep the query string when reloading. The default live mode expects a backend. The reference server started by `npm run dev` listens on all interfaces and lacks authentication. Use the loopback preview for this walkthrough.

Continue with the [user guide](user.md) or see [developer setup](developer.md) for verification and troubleshooting.
