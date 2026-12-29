import React, { useMemo } from 'react';
import {
  ArrowUpRight,
  Compass,
  Cpu,
  FolderPlus,
  GitBranch,
  Play,
  RefreshCw,
} from 'lucide-react';
import {
  calculateTokenMetrics,
  countFindingsBySeverity,
  formatTokenCount,
} from '../../core/reviewLogic';
import { useApp } from '../../state/AppContext';
import {
  AlertBanner,
  Button,
  GitHostBadge,
  PageHeader,
  ProgressBar,
  ReviewStatusText,
} from '../../components/ui/Primitives';

export const OverviewView: React.FC = () => {
  const {
    workspaceMode,
    setWorkspaceMode,
    backendRuntime,
    backendError,
    isLoadingWorkspace,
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
      <div className="max-w-[1380px] mx-auto px-3 sm:px-6 py-6 space-y-6">
        {isLoadingWorkspace && workspaceMode === 'live' && (
          <AlertBanner tone="info">Loading local workspace…</AlertBanner>
        )}
        {!isLoadingWorkspace && backendError && workspaceMode === 'live' && (
          <AlertBanner
            tone="error"
            title="Local backend connection error"
            actions={
              <>
                <Button variant="secondary" size="xs" onClick={() => void refreshWorkspace()}>
                  Retry SQLite Backend
                </Button>
                <Button variant="ghost" size="xs" onClick={() => setWorkspaceMode('demo')}>
                  Open Demo Mode
                </Button>
              </>
            }
          >
            {backendError}
          </AlertBanner>
        )}

        {/* Pajamas Page Header */}
        <PageHeader
          breadcrumbs={['CodeReview Studio', activeProject?.name ?? 'Workspace', 'Overview']}
          title="Workspace Overview"
          subtitle={`${projects.length} connected repositories · ${pendingOrActivePrs.length} pull requests requiring attention · ${severityCounts.total} open findings`}
          actions={
            <>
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
            </>
          }
        />

        {/* Empty Live SQLite Workspace Prompt */}
        {projects.length === 0 && workspaceMode === 'live' && !backendError && !isLoadingWorkspace && (
          <AlertBanner
            tone="info"
            title="SQLite workspace ready — connect a local Git repository"
            actions={
              <>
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
              </>
            }
          >
            Connected to local backend (<span className="font-mono-code">{backendRuntime.backend}</span>, {backendRuntime.migrationsApplied} SQLite migrations applied). Import an existing local Git checkout on disk, initialize a real local fixture Git repository, or explore Demo Mode.
          </AlertBanner>
        )}

        {/* Single-Elevation 4-Column Metric Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
            <div className="flex items-center justify-between text-[12px] text-[var(--crs-text-secondary)]">
              <span className="font-medium">Open Findings</span>
              <button
                type="button"
                onClick={() => setActiveScreen('security')}
                className="text-[12px] text-[var(--crs-accent)] hover:underline cursor-pointer"
              >
                Security
              </button>
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-[24px] font-semibold font-display tabular-nums text-[var(--crs-text-primary)] leading-none">
                {severityCounts.total}
              </span>
              <span className="text-[12px] text-[var(--crs-error)] tabular-nums">
                {severityCounts.critical} critical · {severityCounts.high} high
              </span>
            </div>
            <div className="mt-3 flex h-1.5 w-full rounded-[2px] overflow-hidden bg-[var(--crs-border)]">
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

          <div className="p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
            <div className="flex items-center justify-between text-[12px] text-[var(--crs-text-secondary)]">
              <span className="font-medium">Review Queue</span>
              <button
                type="button"
                onClick={() => setActiveScreen('inbox')}
                className="text-[12px] text-[var(--crs-accent)] hover:underline cursor-pointer"
              >
                Inbox
              </button>
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-[24px] font-semibold font-display tabular-nums text-[var(--crs-text-primary)] leading-none">
                {pendingOrActivePrs.length}
              </span>
              <span className="text-[12px] text-[var(--crs-text-secondary)]">
                of {pullRequests.length} active PRs/MRs
              </span>
            </div>
            <div className="mt-3 text-[12px] text-[var(--crs-text-muted)] tabular-nums">
              Avg analysis duration: {tokenMetrics.avgDurationSec}s
            </div>
          </div>

          <div className="p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
            <div className="flex items-center justify-between text-[12px] text-[var(--crs-text-secondary)]">
              <span className="font-medium">Project Intelligence</span>
              <button
                type="button"
                onClick={() => setActiveScreen('intelligence')}
                className="text-[12px] text-[var(--crs-accent)] hover:underline cursor-pointer"
              >
                Inspect
              </button>
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-[24px] font-semibold font-display tabular-nums text-[var(--crs-text-primary)] leading-none">
                {(activeProject?.symbolsCount ?? 0).toLocaleString()}
              </span>
              <span className="text-[12px] text-[var(--crs-text-secondary)]">
                symbols indexed
              </span>
            </div>
            <div className="mt-3 text-[12px] text-[var(--crs-text-muted)] truncate">
              {!activeProject ? (
                <span>No repository indexed yet</span>
              ) : activeProject.staleFilesCount > 0 ? (
                <span className="text-[var(--crs-warning)] font-medium">
                  {activeProject.staleFilesCount} stale files in {activeProject.name}
                </span>
              ) : (
                <span className="text-[var(--crs-success)] font-medium">
                  Memory synced · <span className="font-mono-code font-normal">{activeProject.lastIndexedCommit}</span>
                </span>
              )}
            </div>
          </div>

          <div className="p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
            <div className="flex items-center justify-between text-[12px] text-[var(--crs-text-secondary)]">
              <span className="font-medium">Token Usage & Cost</span>
              <button
                type="button"
                onClick={() => setActiveScreen('settings')}
                className="text-[12px] text-[var(--crs-accent)] hover:underline cursor-pointer"
              >
                Providers
              </button>
            </div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="text-[24px] font-semibold font-display tabular-nums text-[var(--crs-text-primary)] leading-none">
                ${tokenMetrics.totalCostUsd.toFixed(2)}
              </span>
              <span className="text-[12px] font-mono-code tabular-nums text-[var(--crs-text-secondary)]">
                {formatTokenCount(tokenMetrics.totalTokens)} tok
              </span>
            </div>
            <div className="mt-3 text-[12px] text-[var(--crs-text-muted)] truncate">
              {activeProvider.name} · <span className="font-mono-code">{activeProvider.selectedModel}</span>
            </div>
          </div>
        </div>

        {/* Main 8/4 Pajamas Operational Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left 8 Columns */}
          <div className="xl:col-span-8 space-y-5">
            {/* Pending Reviews */}
            <section className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
              <div className="px-4 py-3 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] flex items-center justify-between">
                <h2 className="text-[13.5px] font-semibold text-[var(--crs-text-primary)]">
                  Pending & Active Reviews
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveScreen('inbox')}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--crs-accent)] hover:underline cursor-pointer"
                >
                  <span>View all</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="divide-y divide-[var(--crs-border)]">
                {pendingOrActivePrs.length === 0 ? (
                  <div className="px-4 py-6 text-[12.5px] text-[var(--crs-text-secondary)]">
                    No pull requests or merge requests currently waiting for review.
                  </div>
                ) : (
                  pendingOrActivePrs.map((pr) => {
                    const prProject = projects.find((p) => p.id === pr.projectId);
                    const prCounts = countFindingsBySeverity(
                      findings.filter((f) => f.prId === pr.id)
                    );
                    const isRunning = reviewSimulation?.prId === pr.id;
                    return (
                      <div
                        key={pr.id}
                        className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--crs-hover)] transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <GitHostBadge host={pr.host} showLabel={false} />
                            <button
                              type="button"
                              onClick={() => openPrInWorkspace(pr.id)}
                              className="text-[13.5px] font-medium text-[var(--crs-text-primary)] hover:text-[var(--crs-accent)] truncate text-left cursor-pointer"
                            >
                              {pr.title}
                            </button>
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-[12px] text-[var(--crs-text-secondary)] flex-wrap">
                            <span className="font-mono-code">
                              {prProject?.name} {pr.host === 'gitlab' ? `!${pr.number}` : `#${pr.number}`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{pr.author}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-code text-[11.5px] tabular-nums">
                              {pr.changedFilesCount} files (
                              <span className="text-[var(--crs-success)]">+{pr.additions}</span>{' '}
                              <span className="text-[var(--crs-error)]">-{pr.deletions}</span>)
                            </span>
                            <span aria-hidden="true">·</span>
                            <ReviewStatusText status={pr.status} />
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          {prCounts.total > 0 && (
                            <div className="hidden sm:flex items-center gap-2 text-[11.5px] font-mono-code tabular-nums">
                              {prCounts.critical > 0 && (
                                <span className="text-[var(--crs-error)] font-semibold">{prCounts.critical}C</span>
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
                  })
                )}
              </div>
            </section>

            {/* Connected Repositories */}
            <section className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
              <div className="px-4 py-3 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] flex items-center justify-between">
                <h2 className="text-[13.5px] font-semibold text-[var(--crs-text-primary)]">
                  Connected Repositories
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveScreen('projects')}
                  className="text-[12px] font-medium text-[var(--crs-accent)] hover:underline cursor-pointer"
                >
                  Manage repositories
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
                      className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-[var(--crs-hover)] transition-colors"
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
                            className="text-[13.5px] font-medium text-[var(--crs-text-primary)] hover:text-[var(--crs-accent)] cursor-pointer truncate"
                          >
                            {project.fullName}
                          </button>
                          {isActive && (
                            <span className="text-[11.5px] text-[var(--crs-accent)] font-medium">
                              Active
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-[12px] text-[var(--crs-text-secondary)] flex-wrap">
                          <span>{project.language}</span>
                          <span aria-hidden="true">·</span>
                          <span>{project.framework}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono-code text-[11.5px]">
                            <GitBranch className="w-3 h-3" />
                            {project.targetBranch}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-code text-[11.5px] tabular-nums">
                            {project.indexedFilesCount} files ({project.lastIndexedCommit})
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 text-[12px]">
                        <span
                          className={
                            project.indexingStatus === 'indexing'
                              ? 'text-[var(--crs-accent)] font-medium'
                              : project.staleFilesCount > 0 || project.indexingStatus === 'stale'
                              ? 'text-[var(--crs-warning)] font-medium'
                              : 'text-[var(--crs-success)] font-medium'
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

          {/* Right 4 Columns */}
          <div className="xl:col-span-4 space-y-5">
            {/* Token Usage Breakdown */}
            <section className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
              <div className="px-4 py-3 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] flex items-center justify-between">
                <h2 className="text-[13.5px] font-semibold text-[var(--crs-text-primary)]">
                  Token Usage by Review
                </h2>
                <span className="text-[11.5px] font-mono-code tabular-nums text-[var(--crs-text-muted)]">
                  Budget: {formatTokenCount(settings.tokenBudget)}
                </span>
              </div>

              <div className="p-4 space-y-3">
                {tokenRuns.length === 0 ? (
                  <p className="text-[12px] text-[var(--crs-text-muted)]">
                    No AI review runs recorded yet.
                  </p>
                ) : (
                  tokenRuns.map((run) => (
                    <div key={run.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="font-mono-code text-[var(--crs-text-primary)] truncate">
                          {run.label}{' '}
                          <span className="text-[var(--crs-text-muted)]">· {run.model}</span>
                        </span>
                        <span className="font-mono-code tabular-nums text-[var(--crs-text-secondary)] shrink-0 ml-2">
                          {formatTokenCount(run.tokens)} · ${run.cost.toFixed(2)}
                        </span>
                      </div>
                      <ProgressBar label="Token usage relative to the largest review" value={Math.round((run.tokens / maxRunTokens) * 100)} />
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* AI Provider Status */}
            <section className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
              <div className="px-4 py-3 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] flex items-center justify-between">
                <h2 className="text-[13.5px] font-semibold text-[var(--crs-text-primary)]">
                  AI Provider Status
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveScreen('settings')}
                  className="text-[12px] font-medium text-[var(--crs-accent)] hover:underline cursor-pointer"
                >
                  Configure
                </button>
              </div>

              <div className="divide-y divide-[var(--crs-border)] px-4">
                {providers.slice(0, 4).map((p) => {
                  const isCurrent = p.id === settings.activeProvider;
                  return (
                    <div
                      key={p.id}
                      className="py-2.5 flex items-center justify-between gap-2 text-[12.5px]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5 text-[var(--crs-text-muted)] shrink-0" />
                          <span className="font-medium text-[var(--crs-text-primary)] truncate">
                            {p.name}
                          </span>
                          {isCurrent && (
                            <span className="text-[11px] text-[var(--crs-accent)] font-medium">
                              Primary
                            </span>
                          )}
                        </div>
                        <div className="text-[11.5px] font-mono-code text-[var(--crs-text-muted)] truncate pl-5">
                          {p.selectedModel}
                        </div>
                      </div>
                      <span
                        className={`text-[12px] font-medium shrink-0 ${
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
            <section className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
              <div className="px-4 py-3 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] flex items-center justify-between">
                <h2 className="text-[13.5px] font-semibold text-[var(--crs-text-primary)]">
                  Recent Activity
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveScreen('onboarding')}
                  className="inline-flex items-center gap-1 text-[12px] text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] cursor-pointer"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Setup wizard</span>
                </button>
              </div>
              <div className="divide-y divide-[var(--crs-border)] px-4">
                {activities.slice(0, 5).map((item) => (
                  <div key={item.id} className="py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-medium text-[var(--crs-text-primary)]">
                        {item.title}
                      </span>
                      <span className="text-[11px] text-[var(--crs-text-muted)] shrink-0">
                        {item.timestamp}
                      </span>
                    </div>
                    <p className="text-[12px] text-[var(--crs-text-secondary)] mt-0.5 leading-snug">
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
