import React, { useMemo } from 'react';
import {
  ArrowUpRight,
  Cpu,
  FolderPlus,
  GitBranch,
  Play,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  calculateTokenMetrics,
  countFindingsBySeverity,
  formatTokenCount,
} from '../../core/reviewLogic';
import { useApp } from '../../state/AppContext';
import {
  Button,
  GitHostBadge,
  ProgressBar,
  ReviewStatusText,
  SeverityLabel,
} from '../../components/ui/Primitives';

export const OverviewView: React.FC = () => {
  const {
    workspaceMode,
    setWorkspaceMode,
    backendRuntime,
    backendError,
    refreshWorkspace,
    createAndImportFixtureRepo,
    projects,
    activeProject,
    setActiveProjectId,
    pullRequests,
    findings,
    activities,
    providers,
    settings,
    openPrInWorkspace,
    startReviewSimulation,
    triggerProjectReindex,
    indexingSimulation,
    reviewSimulation,
    setActiveScreen,
    pushToast,
  } = useApp();

  const severityCounts = useMemo(() => countFindingsBySeverity(findings), [findings]);
  const tokenMetrics = useMemo(() => calculateTokenMetrics(pullRequests), [pullRequests]);
  const activeProvider =
    providers.find((p) => p.id === settings.activeProvider) ?? providers[0];

  const pendingOrActivePrs = useMemo(
    () =>
      pullRequests.filter(
        (pr) =>
          pr.status === 'pending' ||
          pr.status === 'changes-requested' ||
          pr.status === 'in-review'
      ),
    [pullRequests]
  );

  const tokenRuns = useMemo(
    () =>
      pullRequests
        .flatMap((pr) =>
          pr.reviewHistory.map((run) => ({
            id: run.id,
            label: `${pr.host === 'gitlab' ? '!' : '#'}${pr.number}`,
            tokens: run.tokensUsed,
            cost: run.estimatedCostUsd,
            model: run.model,
          }))
        )
        .slice(0, 6),
    [pullRequests]
  );
  const maxRunTokens = Math.max(1, ...tokenRuns.map((r) => r.tokens));

  return (
    <div className="h-full overflow-y-auto bg-[var(--crs-bg)]">
      <div className="max-w-[1360px] mx-auto px-6 py-5 space-y-5">
        {backendError && workspaceMode === 'live' && (
          <div className="px-4 py-3 rounded-[6px] bg-[var(--crs-error-bg)] border border-[var(--crs-error)]/40 flex flex-wrap items-center justify-between gap-3 text-[12px] text-[var(--crs-error)]">
            <span>Local backend connection error: {backendError}</span>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="xs" onClick={() => void refreshWorkspace()}>
                Retry SQLite Backend
              </Button>
              <Button variant="ghost" size="xs" onClick={() => setWorkspaceMode('demo')}>
                Open Demo Mode
              </Button>
            </div>
          </div>
        )}

        {/* Compact Header & Quick Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--crs-border)]">
          <div>
            <h1 className="text-[16px] font-semibold tracking-tight text-[var(--crs-text-primary)]">
              Workspace Overview
            </h1>
            <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-0.5">
              {projects.length} connected repositories · {pendingOrActivePrs.length} pull requests requiring attention · {severityCounts.total} open findings
            </p>
          </div>

          <div className="flex items-center gap-2">
            {activeProject && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => triggerProjectReindex(activeProject.id)}
                disabled={!!indexingSimulation}
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${indexingSimulation ? 'animate-spin' : ''}`}
                />
                <span>Re-index {activeProject.name}</span>
              </Button>
            )}
            <Button variant="secondary" size="sm" onClick={() => setActiveScreen('projects')}>
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Add Project</span>
            </Button>
            {pullRequests.length > 0 && (
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  openPrInWorkspace(pendingOrActivePrs[0]?.id ?? pullRequests[0].id)
                }
              >
                <Play className="w-3.5 h-3.5" />
                <span>Open Review Workspace</span>
              </Button>
            )}
          </div>
        </div>

        {/* Empty Live SQLite Workspace Prompt */}
        {projects.length === 0 && workspaceMode === 'live' && (
          <section className="p-6 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] space-y-3">
            <h2 className="text-[15px] font-semibold text-[var(--crs-text-primary)]">
              SQLite workspace ready — connect a local Git repository
            </h2>
            <p className="text-[12.5px] text-[var(--crs-text-secondary)] max-w-2xl leading-relaxed">
              Connected to local backend (<span className="font-mono-code">{backendRuntime.backend}</span>, {backendRuntime.migrationsApplied} SQLite migrations applied). Import an existing local Git checkout on disk, initialize a real local fixture Git repository to test indexing and security scanning, or switch to Demo Mode to explore sample data.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button variant="primary" size="sm" onClick={() => setActiveScreen('projects')}>
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Import Local Git Repository</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={!!indexingSimulation}
                onClick={() => {
                  void createAndImportFixtureRepo().catch((err) =>
                    pushToast(err instanceof Error ? err.message : String(err), 'error')
                  );
                }}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${indexingSimulation ? 'animate-spin' : ''}`} />
                <span>Create & Index Local Fixture Git Repo</span>
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setWorkspaceMode('demo')}>
                Explore Demo Mode
              </Button>
            </div>
          </section>
        )}

        {/* Top Metric Strip (Single-Elevation 4-column summary) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Open Findings by Severity */}
          <div className="p-3.5 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
            <div className="flex items-center justify-between text-[11.5px] text-[var(--crs-text-secondary)]">
              <span>Open Findings</span>
              <button
                type="button"
                onClick={() => setActiveScreen('security')}
                className="text-[11px] text-[var(--crs-accent)] hover:underline cursor-pointer"
              >
                Security
              </button>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-[22px] font-semibold tabular-nums text-[var(--crs-text-primary)]">
                {severityCounts.total}
              </span>
              <span className="text-[11.5px] text-[var(--crs-error)] tabular-nums">
                {severityCounts.critical} critical · {severityCounts.high} high
              </span>
            </div>
            <div className="mt-2.5 flex h-1.5 w-full rounded-full overflow-hidden bg-[var(--crs-border)]">
              {severityCounts.total > 0 && (
                <>
                  <div
                    className="bg-[var(--crs-error)]"
                    style={{
                      width: `${((severityCounts.critical + severityCounts.high) / severityCounts.total) * 100}%`,
                    }}
                  />
                  <div
                    className="bg-[var(--crs-warning)]"
                    style={{ width: `${(severityCounts.medium / severityCounts.total) * 100}%` }}
                  />
                  <div
                    className="bg-[var(--crs-text-muted)]"
                    style={{ width: `${(severityCounts.low / severityCounts.total) * 100}%` }}
                  />
                </>
              )}
            </div>
          </div>

          {/* Pending Reviews */}
          <div className="p-3.5 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
            <div className="flex items-center justify-between text-[11.5px] text-[var(--crs-text-secondary)]">
              <span>Review Queue</span>
              <button
                type="button"
                onClick={() => setActiveScreen('inbox')}
                className="text-[11px] text-[var(--crs-accent)] hover:underline cursor-pointer"
              >
                Inbox
              </button>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-[22px] font-semibold tabular-nums text-[var(--crs-text-primary)]">
                {pendingOrActivePrs.length}
              </span>
              <span className="text-[11.5px] text-[var(--crs-text-secondary)]">
                of {pullRequests.length} active PRs/MRs
              </span>
            </div>
            <div className="mt-2.5 text-[11.5px] text-[var(--crs-text-muted)] tabular-nums">
              Avg analysis duration: {tokenMetrics.avgDurationSec}s
            </div>
          </div>

          {/* Project Intelligence Status */}
          <div className="p-3.5 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
            <div className="flex items-center justify-between text-[11.5px] text-[var(--crs-text-secondary)]">
              <span>Project Intelligence</span>
              <button
                type="button"
                onClick={() => setActiveScreen('intelligence')}
                className="text-[11px] text-[var(--crs-accent)] hover:underline cursor-pointer"
              >
                Inspect
              </button>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-[22px] font-semibold tabular-nums text-[var(--crs-text-primary)]">
                {(activeProject?.symbolsCount ?? 0).toLocaleString()}
              </span>
              <span className="text-[11.5px] text-[var(--crs-text-secondary)]">
                symbols indexed
              </span>
            </div>
            <div className="mt-2.5 text-[11.5px] text-[var(--crs-text-muted)]">
              {!activeProject ? (
                <span>No repository indexed yet</span>
              ) : activeProject.staleFilesCount > 0 ? (
                <span className="text-[var(--crs-warning)]">
                  {activeProject.staleFilesCount} stale files in {activeProject.name}
                </span>
              ) : (
                <span className="text-[var(--crs-success)]">
                  Memory synced · {activeProject.lastIndexedCommit}
                </span>
              )}
            </div>
          </div>

          {/* AI Provider & Token Usage */}
          <div className="p-3.5 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
            <div className="flex items-center justify-between text-[11.5px] text-[var(--crs-text-secondary)]">
              <span>Token Usage & Cost</span>
              <button
                type="button"
                onClick={() => setActiveScreen('settings')}
                className="text-[11px] text-[var(--crs-accent)] hover:underline cursor-pointer"
              >
                Providers
              </button>
            </div>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="text-[22px] font-semibold tabular-nums text-[var(--crs-text-primary)]">
                ${tokenMetrics.totalCostUsd.toFixed(2)}
              </span>
              <span className="text-[11.5px] font-mono-code tabular-nums text-[var(--crs-text-secondary)]">
                {formatTokenCount(tokenMetrics.totalTokens)} tok
              </span>
            </div>
            <div className="mt-2.5 text-[11.5px] text-[var(--crs-text-muted)] truncate">
              {activeProvider.name} · <span className="font-mono-code">{activeProvider.selectedModel}</span>
            </div>
          </div>
        </div>

        {/* Main 2-Column Operational Layout */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left 8 Columns: Pending Reviews + Connected Projects */}
          <div className="xl:col-span-8 space-y-5">
            {/* Pending Reviews Table */}
            <section className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[var(--crs-border)] flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                  Pending & Active Reviews
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveScreen('inbox')}
                  className="inline-flex items-center gap-1 text-[12px] text-[var(--crs-accent)] hover:underline cursor-pointer"
                >
                  <span>View all</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="divide-y divide-[var(--crs-border)]">
                {pendingOrActivePrs.map((pr) => {
                  const prProject = projects.find((p) => p.id === pr.projectId);
                  const prCounts = countFindingsBySeverity(
                    findings.filter((f) => f.prId === pr.id)
                  );
                  const isRunning = reviewSimulation?.prId === pr.id;
                  return (
                    <div
                      key={pr.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-4 hover:bg-[var(--crs-hover)] transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <GitHostBadge host={pr.host} showLabel={false} />
                          <button
                            type="button"
                            onClick={() => openPrInWorkspace(pr.id)}
                            className="text-[13px] font-medium text-[var(--crs-text-primary)] hover:text-[var(--crs-accent)] truncate text-left cursor-pointer"
                          >
                            {pr.title}
                          </button>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-[var(--crs-text-secondary)] flex-wrap">
                          <span className="font-mono-code">
                            {prProject?.name} {pr.host === 'gitlab' ? `!${pr.number}` : `#${pr.number}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{pr.author}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-code text-[11px]">
                            {pr.changedFilesCount} files (+{pr.additions} -{pr.deletions})
                          </span>
                          <span aria-hidden="true">·</span>
                          <ReviewStatusText status={pr.status} />
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        {prCounts.total > 0 && (
                          <div className="hidden sm:flex items-center gap-2 text-[11.5px] font-mono-code tabular-nums">
                            {prCounts.critical > 0 && (
                              <span className="text-[var(--crs-error)]">{prCounts.critical}C</span>
                            )}
                            {prCounts.high > 0 && (
                              <span className="text-[var(--crs-error)]">{prCounts.high}H</span>
                            )}
                            {prCounts.medium > 0 && (
                              <span className="text-[var(--crs-warning)]">{prCounts.medium}M</span>
                            )}
                          </div>
                        )}

                        {pr.status === 'pending' ? (
                          <Button
                            variant="secondary"
                            size="xs"
                            onClick={() => startReviewSimulation(pr.id)}
                            disabled={!!reviewSimulation}
                          >
                            {isRunning ? 'Reviewing…' : 'Start review'}
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => openPrInWorkspace(pr.id)}
                          >
                            Inspect
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Connected Projects */}
            <section className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[var(--crs-border)] flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                  Connected Projects
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveScreen('projects')}
                  className="text-[12px] text-[var(--crs-accent)] hover:underline cursor-pointer"
                >
                  Manage projects
                </button>
              </div>

              <div className="divide-y divide-[var(--crs-border)]">
                {projects.map((project) => {
                  const isActive = project.id === activeProject?.id;
                  const projCounts = countFindingsBySeverity(
                    findings.filter((f) => f.projectId === project.id)
                  );
                  return (
                    <div
                      key={project.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-4 hover:bg-[var(--crs-hover)]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <GitHostBadge host={project.host} showLabel={false} />
                          <button
                            type="button"
                            onClick={() => {
                              setActiveProjectId(project.id);
                              setActiveScreen('projects');
                            }}
                            className="text-[13px] font-medium text-[var(--crs-text-primary)] hover:text-[var(--crs-accent)] cursor-pointer truncate"
                          >
                            {project.fullName}
                          </button>
                          {isActive && (
                            <span className="text-[11px] text-[var(--crs-accent)] font-medium">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11.5px] text-[var(--crs-text-secondary)]">
                          <span>{project.language}</span>
                          <span aria-hidden="true">·</span>
                          <span>{project.framework}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono-code text-[11px]">
                            <GitBranch className="w-3 h-3" />
                            {project.targetBranch}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-code text-[11px] tabular-nums">
                            {project.indexedFilesCount} files ({project.lastIndexedCommit})
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 text-[12px]">
                        <span
                          className={
                            project.indexingStatus === 'indexing'
                              ? 'text-[var(--crs-accent)]'
                              : project.staleFilesCount > 0 || project.indexingStatus === 'stale'
                              ? 'text-[var(--crs-warning)]'
                              : 'text-[var(--crs-success)]'
                          }
                        >
                          {project.indexingStatus === 'indexing'
                            ? `${project.indexingProgress}%`
                            : project.staleFilesCount > 0 || project.indexingStatus === 'stale'
                            ? `${project.staleFilesCount} stale`
                            : 'Synced'}
                        </span>
                        <span className="font-mono-code tabular-nums text-[var(--crs-text-secondary)]">
                          {projCounts.total} open
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right 4 Columns: Token Spend Chart, Provider Health, Activity Feed */}
          <div className="xl:col-span-4 space-y-5">
            {/* Token Usage Breakdown */}
            <section className="p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                  Token Usage by Review
                </h2>
                <span className="text-[11px] font-mono-code tabular-nums text-[var(--crs-text-muted)]">
                  Budget: {formatTokenCount(settings.tokenBudget)}
                </span>
              </div>

              <div className="space-y-2.5">
                {tokenRuns.map((run) => (
                  <div key={run.id} className="space-y-1">
                    <div className="flex items-center justify-between text-[11.5px]">
                      <span className="font-mono-code text-[var(--crs-text-primary)]">
                        {run.label}{' '}
                        <span className="text-[var(--crs-text-muted)]">· {run.model}</span>
                      </span>
                      <span className="font-mono-code tabular-nums text-[var(--crs-text-secondary)]">
                        {formatTokenCount(run.tokens)} · ${run.cost.toFixed(2)}
                      </span>
                    </div>
                    <ProgressBar value={Math.round((run.tokens / maxRunTokens) * 100)} />
                  </div>
                ))}
              </div>
            </section>

            {/* AI Provider Status */}
            <section className="p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                  AI Provider Status
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveScreen('settings')}
                  className="text-[11.5px] text-[var(--crs-accent)] hover:underline cursor-pointer"
                >
                  Configure
                </button>
              </div>

              <div className="divide-y divide-[var(--crs-border)]">
                {providers.slice(0, 4).map((p) => {
                  const isCurrent = p.id === settings.activeProvider;
                  return (
                    <div
                      key={p.id}
                      className="py-2 flex items-center justify-between gap-2 text-[12px]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5 text-[var(--crs-text-muted)] shrink-0" />
                          <span className="font-medium text-[var(--crs-text-primary)] truncate">
                            {p.name}
                          </span>
                          {isCurrent && (
                            <span className="text-[11px] text-[var(--crs-accent)]">Primary</span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono-code text-[var(--crs-text-muted)] truncate pl-5">
                          {p.selectedModel}
                        </div>
                      </div>
                      <span
                        className={`text-[11.5px] shrink-0 ${
                          p.connectionStatus === 'connected'
                            ? 'text-[var(--crs-success)]'
                            : p.connectionStatus === 'error'
                            ? 'text-[var(--crs-error)]'
                            : 'text-[var(--crs-text-muted)]'
                        }`}
                      >
                        {p.connectionStatus === 'connected'
                          ? 'Connected'
                          : p.connectionStatus === 'error'
                          ? 'Error'
                          : 'Not configured'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Recent Review Activity */}
            <section className="p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
              <div className="flex items-center justify-between mb-2.5">
                <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                  Recent Activity
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveScreen('onboarding')}
                  className="inline-flex items-center gap-1 text-[11.5px] text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Setup wizard</span>
                </button>
              </div>
              <div className="divide-y divide-[var(--crs-border)]">
                {activities.slice(0, 5).map((item) => (
                  <div key={item.id} className="py-2 first:pt-0 last:pb-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-[var(--crs-text-primary)]">
                        {item.title}
                      </span>
                      <span className="text-[11px] text-[var(--crs-text-muted)] shrink-0">
                        {item.timestamp}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-[var(--crs-text-secondary)] mt-0.5">
                      {item.detail}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
