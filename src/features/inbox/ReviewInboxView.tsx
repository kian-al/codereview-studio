import React, { useMemo, useState } from 'react';
import { GitBranch, Play, RefreshCw, Search } from 'lucide-react';
import {
  countFindingsBySeverity,
  filterPullRequests,
  formatTokenCount,
} from '../../core/reviewLogic';
import { useApp } from '../../state/AppContext';
import type { GitHost, ReviewStatus, Severity } from '../../types/models';
import {
  Button,
  EmptyState,
  GitHostBadge,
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
      pullRequests
        .flatMap((pr) =>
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

  const clearFilters = () => {
    setSearch('');
    setProjectFilter('all');
    setHostFilter('all');
    setStatusFilter('all');
    setSeverityFilter('all');
  };

  return (
    <div className="h-full flex flex-col bg-[var(--crs-bg)] overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 bg-[var(--crs-surface)] border-b border-[var(--crs-border)] flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-[16px] font-semibold tracking-tight text-[var(--crs-text-primary)]">
            Review Inbox
          </h1>
          <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-0.5">
            Triage GitHub Pull Requests and GitLab Merge Requests across connected repositories.
          </p>
        </div>

        <div
          className="inline-flex items-center p-0.5 rounded-[6px] bg-[var(--crs-bg)] border border-[var(--crs-border)]"
          role="tablist"
          aria-label="Inbox sections"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'queue'}
            onClick={() => setTab('queue')}
            className={`h-7 px-3 rounded-[5px] text-[12px] cursor-pointer whitespace-nowrap ${
              tab === 'queue'
                ? 'bg-[var(--crs-elevated)] text-[var(--crs-text-primary)] font-medium'
                : 'text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)]'
            }`}
          >
            Pull & Merge Requests ({pullRequests.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'history'}
            onClick={() => setTab('history')}
            className={`h-7 px-3 rounded-[5px] text-[12px] cursor-pointer whitespace-nowrap ${
              tab === 'history'
                ? 'bg-[var(--crs-elevated)] text-[var(--crs-text-primary)] font-medium'
                : 'text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)]'
            }`}
          >
            Review History ({historyRuns.length})
          </button>
        </div>
      </div>

      {tab === 'queue' ? (
        <>
          {/* Filter Bar */}
          <div className="px-6 py-2.5 bg-[var(--crs-surface)] border-b border-[var(--crs-border)] flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-[var(--crs-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, #number, author, or branch…"
                aria-label="Search pull requests"
                className="w-full h-7 pl-8 pr-2.5 rounded-[6px] bg-[var(--crs-bg)] border border-[var(--crs-border)] text-[12px] text-[var(--crs-text-primary)] placeholder:text-[var(--crs-text-muted)]"
              />
            </div>

            <select
              aria-label="Filter by project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="h-7 px-2 rounded-[6px] bg-[var(--crs-bg)] border border-[var(--crs-border)] text-[12px] text-[var(--crs-text-primary)]"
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
              className="h-7 px-2 rounded-[6px] bg-[var(--crs-bg)] border border-[var(--crs-border)] text-[12px] text-[var(--crs-text-primary)]"
            >
              <option value="all">GitHub & GitLab</option>
              <option value="github">GitHub PRs</option>
              <option value="gitlab">GitLab MRs</option>
            </select>

            <select
              aria-label="Filter by review status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ReviewStatus | 'all')}
              className="h-7 px-2 rounded-[6px] bg-[var(--crs-bg)] border border-[var(--crs-border)] text-[12px] text-[var(--crs-text-primary)]"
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
              className="h-7 px-2 rounded-[6px] bg-[var(--crs-bg)] border border-[var(--crs-border)] text-[12px] text-[var(--crs-text-primary)]"
            >
              <option value="all">Any Severity</option>
              <option value="critical">Has Critical</option>
              <option value="high">Has High</option>
              <option value="medium">Has Medium</option>
              <option value="low">Has Low</option>
            </select>
          </div>

          {/* PR List */}
          <div className="flex-1 overflow-y-auto px-6 py-4">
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
                      className="px-4 py-3 hover:bg-[var(--crs-hover)] transition-colors"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 min-w-0">
                            <GitHostBadge host={pr.host} showLabel={false} />
                            <span className="font-mono-code text-[12px] text-[var(--crs-text-muted)] shrink-0">
                              {pr.host === 'gitlab' ? `!${pr.number}` : `#${pr.number}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => openPrInWorkspace(pr.id)}
                              className="text-[13.5px] font-medium text-[var(--crs-text-primary)] hover:text-[var(--crs-accent)] truncate text-left cursor-pointer"
                            >
                              {pr.title}
                            </button>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-[var(--crs-text-secondary)]">
                            <span className="font-medium text-[var(--crs-text-primary)]">
                              {project?.name}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {pr.author} ({pr.authorHandle})
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-mono-code text-[11px]">
                              <GitBranch className="w-3 h-3 text-[var(--crs-text-muted)]" />
                              {pr.sourceBranch} → {pr.targetBranch}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-code tabular-nums text-[11px]">
                              {pr.changedFilesCount} files (
                              <span className="text-[var(--crs-success)]">+{pr.additions}</span>{' '}
                              <span className="text-[var(--crs-error)]">-{pr.deletions}</span>)
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Updated {pr.updatedAt}</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <div className="text-right">
                            <ReviewStatusText status={pr.status} />
                            <div className="text-[11px] font-mono-code tabular-nums text-[var(--crs-text-secondary)] mt-0.5">
                              {counts.total === 0 ? (
                                <span className="text-[var(--crs-text-muted)]">No open findings</span>
                              ) : (
                                <>
                                  {counts.critical > 0 && (
                                    <span className="text-[var(--crs-error)] mr-1.5">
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
                        <div className="mt-2.5 pt-2.5 border-t border-[var(--crs-border)] flex items-center gap-3">
                          <span className="text-[11.5px] text-[var(--crs-accent)] whitespace-nowrap">
                            {reviewSimulation.stageLabel}
                          </span>
                          <ProgressBar value={reviewSimulation.progress} className="max-w-xs" />
                          <span className="text-[11px] font-mono-code tabular-nums text-[var(--crs-text-secondary)]">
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
        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--crs-border)] text-[11.5px] text-[var(--crs-text-muted)]">
                  <th className="py-2.5 px-4 font-medium">Pull / Merge Request</th>
                  <th className="py-2.5 px-4 font-medium">Model & Mode</th>
                  <th className="py-2.5 px-4 font-medium">Commit</th>
                  <th className="py-2.5 px-4 font-medium text-right">Findings</th>
                  <th className="py-2.5 px-4 font-medium text-right">Tokens / Cost</th>
                  <th className="py-2.5 px-4 font-medium text-right">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--crs-border)] text-[12.5px]">
                {historyRuns.map((run) => (
                  <tr key={run.id} className="hover:bg-[var(--crs-hover)]">
                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => openPrInWorkspace(run.prId, { tab: 'history' })}
                        className="font-medium text-[var(--crs-text-primary)] hover:text-[var(--crs-accent)] text-left cursor-pointer"
                      >
                        {run.host === 'gitlab' ? `!${run.prNumber}` : `#${run.prNumber}`}{' '}
                        {run.prTitle}
                      </button>
                      <div className="text-[11.5px] text-[var(--crs-text-muted)]">
                        {run.projectName}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono-code text-[11.5px] text-[var(--crs-text-secondary)]">
                      {run.model} · <span className="capitalize">{run.mode}</span>
                    </td>
                    <td className="py-2.5 px-4 font-mono-code text-[11.5px] text-[var(--crs-text-secondary)]">
                      {run.commitSha}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-code tabular-nums">
                      {run.findingsCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-code tabular-nums text-[var(--crs-text-secondary)]">
                      {formatTokenCount(run.tokensUsed)} · ${run.estimatedCostUsd.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-[11.5px] text-[var(--crs-text-muted)]">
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
