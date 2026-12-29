# CodeReview Studio — GitLab Pajamas Design System Specification

## 1. Authoritative Source Baseline

This frontend redesign was derived directly from the authoritative GitHub repository baseline without modifying backend, database, RPC contracts, or Tauri native desktop infrastructure.

- **Repository URL**: `https://github.com/kian-al/codereview-studio`
- **Source Branch**: `develop`
- **Verified Baseline Commit SHA**: `8d35761c5edd1d4fb12ea3bd1e95bd2eeb415764` (`chore: publish CodeReview Studio source baseline`)
- **Preserved Application Contracts**:
  - `src/state/AppContext.tsx` (unchanged)
  - `src/services/rpcClient.ts` (unchanged)
  - `src/types/models.ts` (unchanged)
  - `src/core/reviewLogic.ts` (unchanged)
  - `server.ts`, `server/*`, `backend/*`, `src-tauri/*`, `package.json`, `vite.config.ts`, `tsconfig.json` (unchanged)

---

## 2. Design Principles (GitLab Pajamas Alignment)

The redesign adopts the architecture, surface hierarchy, semantic tokens, and interaction ergonomics of the **GitLab Pajamas Design System** (`design.gitlab.com`), tuned for high-density desktop engineering review:

1. **Super Sidebar Navigation**: Collapsible `244px` / `52px` left rail on a subtle lavender-tinted neutral canvas (`--crs-nav-bg`), anchored by a repository monogram context header, grouped navigation (`Code Review`, `Repository Context`), unboxed tabular counters, and pinned bottom settings.
2. **Flat Single-Elevation Discipline**: Cards and panels sit on crisp `1px` borders (`--crs-border`) with `6px` radii (`rounded-[6px]`); interactive controls, form inputs, alerts, and code blocks use `4px` radii (`rounded-[4px]`); modals and command palettes use `8px` radii (`rounded-[8px]`) with calibrated popover shadows.
3. **Zero Static Pills & Zero Left Accent Bars**: Metadata uses crisp typographic hierarchy with `·` separators and paired icon + text indicators (`SeverityLabel`) for WCAG non-hue-only clarity. Alerts use full `1px` semantic borders (`AlertBanner`) instead of thick left bars.
4. **High-Contrast Light & Dark Modes**: Full semantic token parity across Pajamas Light (`#fbfafd` / `#ffffff` / `#f6f5f9`) and Pajamas Dark (`#18171d` / `#1f1e24` / `#1b1a20`), separating interactive text/icon blue (`--crs-accent`) from solid button fill blue (`--crs-accent-btn: #1f75cb`) to support readable button text in both themes.

---

## 3. Semantic Design Tokens (`src/index.css`)

### Surface & Border Hierarchy

| Token | Light Mode (`:root`) | Dark Mode (`.dark`) | Role |
| --- | --- | --- | --- |
| `--crs-bg` | `#fbfafd` | `#18171d` | Application canvas |
| `--crs-surface` | `#ffffff` | `#1f1e24` | Primary cards, tables, diff panels |
| `--crs-nav-bg` | `#f6f5f9` | `#1b1a20` | Super Sidebar, section headers, status bar, table `<thead>` |
| `--crs-elevated` | `#f6f5f9` | `#28272d` | Elevated menus, toast notifications |
| `--crs-hover` | `#ececef` | `#333238` | Subtle interactive row hover |
| `--crs-active-row` | `#e9f3fc` | `rgba(66, 143, 220, 0.14)` | Active list item / selected navigation row |
| `--crs-border` | `#dcdcde` | `#3a383f` | Default 1px structural divider |
| `--crs-border-subtle` | `#ececef` | `#2c2b32` | Inner hairlines and gutter dividers |
| `--crs-border-strong` | `#858389` | `#828087` | Form input borders, secondary buttons, keycaps |

### Typography, Brand & Interactive Accents

| Token | Light Mode (`:root`) | Dark Mode (`.dark`) | Role |
| --- | --- | --- | --- |
| `--crs-text-primary` | `#28272d` | `#ececef` | Primary headings, labels, body copy |
| `--crs-text-secondary` | `#535158` | `#a4a3a8` | Subtitles, metadata, secondary actions |
| `--crs-text-muted` | `#636168` | `#a4a3a8` | Breadcrumbs, timestamps, tertiary hints |
| `--crs-accent` | `#185fa9` | `#63a6e9` | Links, active icons, focus/tab underline |
| `--crs-accent-btn` | `#1f75cb` | `#1f75cb` | Solid `confirm` button fill, checkboxes, active toggles (white text) |
| `--crs-accent-btn-hover` | `#1068bf` | `#1068bf` | Solid button hover fill |
| `--crs-brand` | `#e24329` | `#fc6d26` | Faceted desktop workspace emblem |

### Semantic Status & GitLab Diff Palette

- **Success / Addition**: Light `#08743b` / Dark `#68c68c`, Diff add background `#ecfdf0` (Light) / `rgba(45, 161, 96, 0.14)` (Dark).
- **Warning**: Light `#8c5100` / Dark `#e9be74`.
- **Error / Deletion**: Light `#c1260d` / Dark `#ff8a78`, Diff del background `#fbe9eb` (Light) / `rgba(221, 43, 14, 0.16)` (Dark).
- **Info**: Light `#185fa9` / Dark `#63a6e9`.

---

## 4. Typography System (`index.html` & `src/index.css`)

- **Display / Headings (`--crs-font-display`)**: `Plus Jakarta Sans` (`-0.015em` tracking on H1/H2/H3, crisp `20px` page titles).
- **UI Body (`--crs-font-sans`)**: `Public Sans` (`13.5px` base desktop density, `1.48` line-height).
- **Code & Tabular Metrics (`--crs-font-mono`)**: `JetBrains Mono` with `font-variant-numeric: tabular-nums` enforced across counters, line numbers, token budgets, commit SHAs, and diff stats.

---

## 5. Core UI Primitives (`src/components/ui/Primitives.tsx`)

- **`Button`**: Implements Pajamas `primary` (confirm blue), `secondary` (default bordered surface), `ghost` (tertiary), and `danger` variants in `xs`/`sm`/`md` sizes (`4px` radius).
- **`PageHeader`**: Consistent Pajamas breadcrumb trail, `20px` display `H1`, subtitle, and right-aligned action cluster.
- **`AlertBanner`**: Full `1px` semantic border (`info`, `success`, `warning`, `error`) with paired Lucide icon and optional right-aligned action buttons.
- **`SeverityLabel`**: Unboxed icon + label pairing (`ShieldAlert`, `AlertCircle`, `AlertTriangle`, `Info`) so severity is conveyed through text and shape.
- **`Modal` / `ToastStack` / `EmptyState` / `ProgressBar`**: Standardized radii, keyboard `Escape` handling, and ARIA roles (`dialog`, `alert`, `status`, `progressbar`).

---

## 6. Accessibility & Keyboard Ergonomics

- **Keyboard focus**: `:focus-visible` renders a crisp `2px` blue focus outline with `1px` offset on keyboard-focused controls and SVG dependency nodes.
- **Preserved Global Keyboard Shortcuts**: `⌘K / Ctrl+K` (Command Palette), `[` (Toggle Super Sidebar), `]` (Toggle Findings Inspector), `U` / `S` (Inline vs. Side-by-side Diff), `?` (Shortcuts Dialog).

---

## 7. Original redesign inventory

| # | File Path | Summary of Changes |
| --- | --- | --- |
| 1 | `index.html` | Uses local fonts and semantic selection colors. |
| 2 | `src/index.css` | Implemented full GitLab Pajamas Light & Dark semantic tokens, diff palette, syntax colors, focus rings, and scrollbars. |
| 3 | `src/components/ui/Primitives.tsx` | Added `PageHeader` & `AlertBanner`; updated `Button`, `SeverityLabel`, `Modal`, `EmptyState`, `ProgressBar`, and `ToastStack`. |
| 4 | `src/components/shell/TitleBar.tsx` | Built 44px Pajamas top bar with custom vermilion-orange brand emblem, breadcrumb project switcher, search trigger, mode toggle, and theme switcher. |
| 5 | `src/components/shell/Sidebar.tsx` | Redesigned as GitLab Pajamas Super Sidebar (`244px`/`52px`) on `--crs-nav-bg` with repository monogram header and grouped sections. |
| 6 | `src/components/shell/StatusBar.tsx` | Styled 28px quiet desktop footer on `--crs-nav-bg` with `/` separators and live workspace indicators. |
| 7 | `src/components/shell/CommandPalette.tsx` | Updated to Pajamas `8px` popover modal with `--crs-active-row` focus styling. |
| 8 | `src/components/shell/ShortcutsModal.tsx` | Aligned shortcut keycaps and list rows to Pajamas borders and tokens. |
| 9 | `src/features/overview/OverviewView.tsx` | Applied Pajamas `PageHeader`, `AlertBanner`, single-elevation 4-column metric strip, and 8/4 operational grid. |
| 10 | `src/features/inbox/ReviewInboxView.tsx` | Redesigned with GitLab Merge Requests list aesthetic, underline tabs, filtered search bar, and review history table. |
| 11 | `src/features/workspace/ReviewWorkspaceView.tsx` | Updated MR header, Pajamas underline tabs (`Overview`, `Changes`, `Findings`, `Security`, `Review History`), and 3-pane workspace framing. |
| 12 | `src/features/workspace/FileTreePanel.tsx` | Applied `--crs-nav-bg` tree surface, `4px` filter input, and `--crs-active-row` file selection. |
| 13 | `src/features/workspace/DiffViewer.tsx` | Styled with GitLab diff green/red palette, `Inline`/`Side-by-side` switch, inline finding cards, and review comment threads. |
| 14 | `src/features/workspace/FindingsInspectorPanel.tsx` | Updated header bar, category filter controls, severity grouping, confidence meter, and evidence/fix blocks. |
| 15 | `src/features/projects/ProjectsView.tsx` | Applied `PageHeader`, `--crs-nav-bg` repository rail, single-elevation stats strip, configuration panel, and import modal. |
| 16 | `src/features/intelligence/ProjectIntelligenceView.tsx` | Added `PageHeader`, `AlertBanner` stale/indexing notices, Pajamas underline category tabs, and module inspector card. |
| 17 | `src/features/intelligence/DependencyGraph.tsx` | Updated SVG canvas header/footer surfaces, `4px` node rectangles, layer filters, and violation legend. |
| 18 | `src/features/rules/ProjectRulesView.tsx` | Added `PageHeader`, `AlertBanner` discovery drawer, rule catalog rows, underline prompt/instructions tabs, and rule editor modal. |
| 19 | `src/features/security/SecurityCenterView.tsx` | Redesigned with GitLab Vulnerability Report structure, severity strip, OWASP breakdown, master-detail inspector, and scan history table. |
| 20 | `src/features/settings/SettingsView.tsx` | Updated settings sub-nav rail, `PageHeader`, provider tiles, `AlertBanner` vault notes, and high-contrast segmented controls. |
| 21 | `src/features/onboarding/OnboardingView.tsx` | Updated 5-step onboarding card with `--crs-nav-bg` stepper header, `AlertBanner` status cards, and Pajamas form controls. |
| 22 | `docs/design/PAJAMAS-DESIGN-SYSTEM.md` | Authored design system specification, token reference, accessibility guide, and file inventory. |

## 8. Original integration and review history

The 22 files above match the original redesign inventory. The ZIP also changed README.md and .gitignore, omitted package-lock.json and docs/third-party/Apache-2.0.txt, and contained 36 AI Studio artifacts. The integration retained the repository versions of those four files and excluded the artifacts. The initial integration retained the package and build files. The original candidate requested Google Fonts. The replacement uses installed fonts and system fallbacks. No font files or GitLab UI package were bundled.

The React primitives own shared controls and feedback. The theme maps primitive blues to semantic text, button and hover roles. Status and diff colors retain paired labels, icons or line markers. Existing preferences control the root theme and density. The command palette, inbox, findings table and inspector use the density row spacing. DialogSurface provides native modal behavior, keyboard focus containment and focus restoration. The command input exposes the active option to assistive technology. Progress indicators have contextual names and resize handles report their values.

At workspace widths of 778px and above, the file tree and inspector reserve at least 280px for the diff. The separators expose effective widths and become static when less than 16px of adjustment remains. Below that width, panes scroll horizontally with the diff initially in view. Reopening a panel brings it into view. Tabs may scroll horizontally. Split diffs have a minimum width of 780px and wrap long code within each column. The desktop layout remains the primary target.

### Original candidate verification

- Installed the locked dependencies with `npm ci --legacy-peer-deps --ignore-scripts --no-audit --no-fund`. Vite 8.4.6 declares optional esbuild peers ^0.27.0 or ^0.28.0. The lockfile uses 0.25.12. Legacy peer resolution is temporary.
- TypeScript 7.1.2 passed `--noEmit`. After the C: drive filled, the feature dependencies moved to D: through a local junction. Windows failed to start the relocated compiler with spawnSync UNKNOWN. The same compiler version from the public workspace checked the feature files successfully.
- `npm run build` passed with a 504.52 kB JavaScript chunk and warnings about chunk size and future native config loading of __dirname. `npm test` passed all eight existing tests, including two integration tests. Node reported experimental SQLite.
- Chrome with Playwright used the production build in demo mode. External requests were blocked, so screenshots show fallback fonts. Checked navigation, theme persistence after reload, Ctrl+K, arrow navigation, Tab, Escape, ?, [, ], U and S. Verified file filtering and selection, accepting a finding, and opening the file tree and inspector at narrow widths.
- Inspected overview and workspace screenshots in both themes, the inbox and split diff in light mode, and workspace layouts at 1440, 1024, 768 and 390px. The compact header uses an icon-only search trigger below the large breakpoint.
- Automated axe checks for WCAG 2.0 and 2.1 A/AA reported zero violations on sampled overview, palette, inbox, settings, workspace and diff states after contrast and accessible-name fixes. This is a sampled browser check. Screen reader behavior, installed fonts, native Tauri rendering and live provider interactions remain unverified.

AGENT-02 should independently review keyboard interactions, narrow layouts, diff readability and the existing desktop integration gates. The baseline IPC and source transmission findings remain open.

References [Pajamas](https://design.gitlab.com/) · [Keyboard-only interaction](https://design.gitlab.com/accessibility/keyboard-only/) · [GitLab UI](https://gitlab-org.gitlab.io/gitlab-ui/)

## 9. Review remediation

The Findings and history tables provide named horizontal scroll regions. Pane dimensions and keyboard bounds reflect the available space. The narrow settings selector and wrapping actions preserve access to controls. Graph nodes expose their rendered labels and selection, and the repository listbox contains only options. Tabs support arrow keys, Home and End. The prompt preview is keyboard-scrollable. Comment buttons use 24px targets. Notifications reserve space above the footer to avoid covering actions.

The empty SQLite state waits for a successful bootstrap. Reduced motion applies to finding jumps. The settings and onboarding screens load on demand. The application uses local font stacks without external requests. The Vite configuration uses import.meta.dirname. The lockfile resolves a compatible shared esbuild for Vite and tsx.

Run the production build and then the browser regression suite with CHROME_PATH set. See tests/pajamas.test.mjs for the desktop, narrow, keyboard, contrast, theme, density and synthetic RPC failure checks. The browser fixtures use demo mode and block external traffic. Native, screen reader and real-provider verification remain separate gates.
