import React, { useMemo, useState } from 'react';
import { GitBranch, Play, RefreshCw, Search, X } from 'lucide-react';
import {
  countFindingsBySeverity,
  filterPullRequests,
  formatTokenCount,
} from '../../core/reviewLogic';
import { useApp } from '../../state/AppContext';
import type { GitHost, ReviewStatus, Severity } from '../../types/models';
import {
  Button,
  handleTabKeyDown,
  EmptyState,
  GitHostBadge,
  PageHeader,
  ProgressBar,
  ReviewStatusText,
} from '../../components/ui/Primitives';

export const ReviewInboxView: React.FC = () => {
  const {
    projects,
    pullRequests,
    findings,
    openPrInWorkspace,
    startReviewSimulation,
    reviewSimulation,
  } = useApp();

  const [tab, setTab] = useState<'queue' | 'history'>('queue');
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [hostFilter, setHostFilter] = useState<GitHost | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | 'all'>('all');
  const [severityFilter, setSeverityFilter] = useState<Severity | 'all'>('all');

  const filteredPrs = useMemo(
    () =>
      filterPullRequests(pullRequests, findings, {
        projectId: projectFilter,
        host: hostFilter,
        status: statusFilter,
        severity: severityFilter,
        search,
      }),
    [pullRequests, findings, projectFilter, hostFilter, statusFilter, severityFilter, search]
  );

  const historyRuns = useMemo(
    () =>
      pullRequests.flatMap((pr) =>
        pr.reviewHistory.map((run) => ({
          ...run,
          prTitle: pr.title,
          prNumber: pr.number,
          host: pr.host,
          projectName: projects.find((p) => p.id === pr.projectId)?.name ?? pr.projectId,
        }))
      ),
    [pullRequests, projects]
  );

  const hasActiveFilters =
    search.trim().length > 0 ||
    projectFilter !== 'all' ||
    hostFilter !== 'all' ||
    statusFilter !== 'all' ||
    severityFilter !== 'all';

  const clearFilters = () => {
    setSearch('');
    setProjectFilter('all');
    setHostFilter('all');
    setStatusFilter('all');
    setSeverityFilter('all');
  };

  return (
    <div className="h-full flex flex-col bg-[var(--crs-bg)] overflow-hidden">
      {/* Pajamas Header + Underline Tabs */}
      <div className="px-6 pt-5 bg-[var(--crs-surface)] border-b border-[var(--crs-border)] shrink-0">
        <PageHeader
          breadcrumbs={['CodeReview Studio', 'Review Inbox']}
          title="Review Inbox"
          subtitle="Triage GitHub Pull Requests and GitLab Merge Requests across connected repositories."
          bordered={false}
        />

        <div className="mt-4 flex items-center gap-5 overflow-x-auto" role="tablist" onKeyDown={handleTabKeyDown} aria-label="Inbox sections">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'queue'}
            tabIndex={tab === 'queue' ? 0 : -1}
            onClick={() => setTab('queue')}
            className={`pb-2.5 inline-flex items-center gap-1.5 text-[13px] border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'queue'
                ? 'border-[var(--crs-accent)] text-[var(--crs-text-primary)] font-semibold'
                : 'border-transparent text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)]'
            }`}
          >
            <span>Pull & Merge Requests</span>
            <span className="text-[11.5px] font-mono-code tabular-nums text-[var(--crs-text-muted)]">
              {pullRequests.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            tabIndex={tab === 'history' ? 0 : -1}
            onClick={() => setTab('history')}
            className={`pb-2.5 inline-flex items-center gap-1.5 text-[13px] border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'history'
                ? 'border-[var(--crs-accent)] text-[var(--crs-text-primary)] font-semibold'
                : 'border-transparent text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)]'
            }`}
          >
            <span>Review History</span>
            <span className="text-[11.5px] font-mono-code tabular-nums text-[var(--crs-text-muted)]">
              {historyRuns.length}
            </span>
          </button>
        </div>
      </div>

      {tab === 'queue' ? (
        <>
          {/* Pajamas Filtered Search Bar */}
          <div className="px-6 py-3 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-3.5 h-3.5 text-[var(--crs-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, #number, author, or branch…"
                aria-label="Search pull requests"
                className="w-full h-8 pl-8 pr-2.5 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] text-[12.5px] text-[var(--crs-text-primary)] placeholder:text-[var(--crs-text-muted)]"
              />
            </div>

            <select
              aria-label="Filter by project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="h-8 px-2.5 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] text-[12.5px] text-[var(--crs-text-primary)]"
            >
              <option value="all">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Git provider"
              value={hostFilter}
              onChange={(e) => setHostFilter(e.target.value as GitHost | 'all')}
              className="h-8 px-2.5 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] text-[12.5px] text-[var(--crs-text-primary)]"
            >
              <option value="all">GitHub & GitLab</option>
              <option value="github">GitHub PRs</option>
              <option value="gitlab">GitLab MRs</option>
            </select>

            <select
              aria-label="Filter by review status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ReviewStatus | 'all')}
              className="h-8 px-2.5 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] text-[12.5px] text-[var(--crs-text-primary)]"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending review</option>
              <option value="in-review">Reviewing</option>
              <option value="changes-requested">Changes requested</option>
              <option value="reviewed">Reviewed</option>
            </select>

            <select
              aria-label="Filter by finding severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as Severity | 'all')}
              className="h-8 px-2.5 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] text-[12.5px] text-[var(--crs-text-primary)]"
            >
              <option value="all">Any Severity</option>
              <option value="critical">Has Critical</option>
              <option value="high">Has High</option>
              <option value="medium">Has Medium</option>
              <option value="low">Has Low</option>
            </select>

            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="w-3.5 h-3.5" />
                <span>Reset</span>
              </Button>
            )}
          </div>

          {/* MR / PR List */}
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {filteredPrs.length === 0 ? (
              <EmptyState
                title="No matching pull requests"
                description="No pull requests or merge requests match your current search and filter criteria."
                actionLabel="Clear filters"
                onAction={clearFilters}
              />
            ) : (
              <div className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] divide-y divide-[var(--crs-border)]">
                {filteredPrs.map((pr) => {
                  const project = projects.find((p) => p.id === pr.projectId);
                  const counts = countFindingsBySeverity(
                    findings.filter((f) => f.prId === pr.id)
                  );
                  const isRunning = reviewSimulation?.prId === pr.id;

                  return (
                    <div
                      key={pr.id}
                      className="px-[var(--crs-cell-px)] py-[var(--crs-row-py)] hover:bg-[var(--crs-hover)] transition-colors"
                    >
                      <div className="flex flex-col items-start justify-between gap-3 md:flex-row md:gap-4">
                        <div className="min-w-0 max-w-full flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <GitHostBadge host={pr.host} showLabel={false} />
                            <span className="font-mono-code text-[12px] text-[var(--crs-text-muted)] shrink-0">
                              {pr.host === 'gitlab' ? `!${pr.number}` : `#${pr.number}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => openPrInWorkspace(pr.id)}
                              className="text-[14px] font-semibold text-[var(--crs-text-primary)] hover:text-[var(--crs-accent)] truncate text-left cursor-pointer"
                            >
                              {pr.title}
                            </button>
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-[var(--crs-text-secondary)]">
                            <span className="font-medium text-[var(--crs-text-primary)]">
                              {project?.name}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {pr.author} ({pr.authorHandle})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono-code text-[11.5px]">
                              <GitBranch className="w-3 h-3 text-[var(--crs-text-muted)]" />
                              {pr.sourceBranch} → {pr.targetBranch}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-code tabular-nums text-[11.5px]">
                              {pr.changedFilesCount} files (
                              <span className="text-[var(--crs-success)]">+{pr.additions}</span>{' '}
                              <span className="text-[var(--crs-error)]">-{pr.deletions}</span>)
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Updated {pr.updatedAt}</span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 md:gap-4 md:shrink-0">
                          <div className="text-right">
                            <ReviewStatusText status={pr.status} />
                            <div className="text-[11.5px] font-mono-code tabular-nums text-[var(--crs-text-secondary)] mt-0.5">
                              {counts.total === 0 ? (
                                <span className="text-[var(--crs-text-muted)]">No open findings</span>
                              ) : (
                                <>
                                  {counts.critical > 0 && (
                                    <span className="text-[var(--crs-error)] font-semibold mr-1.5">
                                      {counts.critical} Crit
                                    </span>
                                  )}
                                  {counts.high > 0 && (
                                    <span className="text-[var(--crs-error)] mr-1.5">
                                      {counts.high} High
                                    </span>
                                  )}
                                  {counts.medium > 0 && (
                                    <span className="text-[var(--crs-warning)] mr-1.5">
                                      {counts.medium} Med
                                    </span>
                                  )}
                                  {counts.low > 0 && <span>{counts.low} Low</span>}
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="xs"
                              onClick={() => startReviewSimulation(pr.id)}
                              disabled={!!reviewSimulation}
                            >
                              {isRunning ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : (
                                <Play className="w-3 h-3" />
                              )}
                              <span>{isRunning ? 'Reviewing…' : 'Start review'}</span>
                            </Button>
                            <Button
                              variant="primary"
                              size="xs"
                              onClick={() => openPrInWorkspace(pr.id)}
                            >
                              Open
                            </Button>
                          </div>
                        </div>
                      </div>

                      {isRunning && reviewSimulation && (
                        <div className="mt-3 pt-3 border-t border-[var(--crs-border)] flex items-center gap-3">
                          <span className="text-[12px] text-[var(--crs-accent)] font-medium whitespace-nowrap">
                            {reviewSimulation.stageLabel}
                          </span>
                          <ProgressBar label="Review progress" value={reviewSimulation.progress} className="max-w-xs" />
                          <span className="text-[11.5px] font-mono-code tabular-nums text-[var(--crs-text-secondary)]">
                            {reviewSimulation.progress}%
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : (
        /* Review History Table */
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-x-auto" role="region" aria-label="Review history table" tabIndex={0}>
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] text-[12px] text-[var(--crs-text-secondary)]">
                  <th className="py-2.5 px-4 font-semibold">Pull / Merge Request</th>
                  <th className="py-2.5 px-4 font-semibold">Model & Mode</th>
                  <th className="py-2.5 px-4 font-semibold">Commit</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Findings</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Tokens / Cost</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--crs-border)] text-[13px]">
                {historyRuns.map((run) => (
                  <tr key={run.id} className="hover:bg-[var(--crs-hover)] transition-colors">
                    <td className="py-[var(--crs-row-py)] px-[var(--crs-cell-px)]">
                      <button
                        type="button"
                        onClick={() => openPrInWorkspace(run.prId, { tab: 'history' })}
                        className="font-medium text-[var(--crs-text-primary)] hover:text-[var(--crs-accent)] text-left cursor-pointer"
                      >
                        {run.host === 'gitlab' ? `!${run.prNumber}` : `#${run.prNumber}`}{' '}
                        {run.prTitle}
                      </button>
                      <div className="text-[12px] text-[var(--crs-text-muted)]">
                        {run.projectName}
                      </div>
                    </td>
                    <td className="py-[var(--crs-row-py)] px-[var(--crs-cell-px)] font-mono-code text-[12px] text-[var(--crs-text-secondary)]">
                      {run.model} · <span className="capitalize">{run.mode}</span>
                    </td>
                    <td className="py-[var(--crs-row-py)] px-[var(--crs-cell-px)] font-mono-code text-[12px] text-[var(--crs-text-secondary)]">
                      {run.commitSha}
                    </td>
                    <td className="py-[var(--crs-row-py)] px-[var(--crs-cell-px)] text-right font-mono-code tabular-nums">
                      {run.findingsCount}
                    </td>
                    <td className="py-[var(--crs-row-py)] px-[var(--crs-cell-px)] text-right font-mono-code tabular-nums text-[var(--crs-text-secondary)]">
                      {formatTokenCount(run.tokensUsed)} · ${run.estimatedCostUsd.toFixed(2)}
                    </td>
                    <td className="py-[var(--crs-row-py)] px-[var(--crs-cell-px)] text-right text-[12px] text-[var(--crs-text-muted)] tabular-nums">
                      {run.startedAt} ({run.durationSec}s)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
