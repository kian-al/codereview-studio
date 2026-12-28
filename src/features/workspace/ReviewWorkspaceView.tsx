import React, { useMemo, useRef } from 'react';
import {
  CheckCircle2,
  GitBranch,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Play,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { countFindingsBySeverity, formatTokenCount } from '../../core/reviewLogic';
import { useApp } from '../../state/AppContext';
import type { WorkspaceTab } from '../../types/models';
import {
  Button,
  EmptyState,
  FindingStatusText,
  GitHostBadge,
  ProgressBar,
  ReviewStatusText,
  SeverityLabel,
} from '../../components/ui/Primitives';
import { FileTreePanel } from './FileTreePanel';
import { DiffViewer } from './DiffViewer';
import { FindingsInspectorPanel } from './FindingsInspectorPanel';

const TABS: { id: WorkspaceTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'files', label: 'Files Changed' },
  { id: 'findings', label: 'Findings' },
  { id: 'security', label: 'Security' },
  { id: 'history', label: 'Review History' },
];

export const ReviewWorkspaceView: React.FC = () => {
  const {
    pullRequests,
    activePr,
    openPrInWorkspace,
    findings,
    workspaceTab,
    setWorkspaceTab,
    selectedFilePath,
    setSelectedFilePath,
    highlightedLine,
    setHighlightedLine,
    selectedFindingId,
    setSelectedFindingId,
    navigateToFinding,
    updateFindingStatus,
    addInlineComment,
    startReviewSimulation,
    reviewSimulation,
    preferences,
    updatePreferences,
    setActiveScreen,
    pushToast,
  } = useApp();

  const containerRef = useRef<HTMLDivElement>(null);

  const prFindings = useMemo(
    () => (activePr ? findings.filter((f) => f.prId === activePr.id) : []),
    [findings, activePr]
  );

  const securityFindings = useMemo(
    () => prFindings.filter((f) => f.category === 'security'),
    [prFindings]
  );

  const activeCounts = useMemo(() => countFindingsBySeverity(prFindings), [prFindings]);

  const activeFile = useMemo(
    () =>
      activePr
        ? activePr.files.find((f) => f.path === selectedFilePath) ?? activePr.files[0]
        : undefined,
    [activePr, selectedFilePath]
  );

  if (!activePr) {
    return (
      <div className="h-full flex items-center justify-center p-6 bg-[var(--crs-bg)]">
        <div className="max-w-md w-full">
          <EmptyState
            title="No pull request or local diff loaded"
            description="Import a local Git repository in Projects (or create the local fixture Git repo from Overview) to inspect real diffs and run evidence-based reviews."
            actionLabel="Go to Projects"
            onAction={() => setActiveScreen('projects')}
          />
        </div>
      </div>
    );
  }

  const isRunningThisPr = reviewSimulation?.prId === activePr.id;

  const startDrag = (side: 'left' | 'right') => (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startLeft = preferences.leftPanelWidth;
    const startRight = preferences.rightPanelWidth;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      if (side === 'left') {
        const next = Math.max(190, Math.min(360, startLeft + dx));
        updatePreferences({ leftPanelWidth: next });
      } else {
        const next = Math.max(300, Math.min(540, startRight - dx));
        updatePreferences({ rightPanelWidth: next });
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleCopyFix = (fix: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(fix).catch(() => {});
    }
    pushToast('Suggested fix copied to clipboard.', 'success');
  };

  return (
    <div className="h-full flex flex-col min-w-0 bg-[var(--crs-bg)]">
      {/* PR Context Header */}
      <div className="px-4 py-2.5 bg-[var(--crs-surface)] border-b border-[var(--crs-border)] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <select
            aria-label="Switch active pull request"
            value={activePr.id}
            onChange={(e) => openPrInWorkspace(e.target.value)}
            className="h-7 px-2 rounded-[6px] bg-[var(--crs-elevated)] border border-[var(--crs-border)] text-[12px] font-mono-code text-[var(--crs-text-primary)] max-w-[230px] shrink-0 cursor-pointer"
          >
            {pullRequests.map((pr) => {
              const prefix = pr.host === 'gitlab' ? `!${pr.number}` : `#${pr.number}`;
              const shortTitle =
                pr.title.length > 34 ? `${pr.title.slice(0, 33).trimEnd()}…` : pr.title;
              return (
                <option key={pr.id} value={pr.id}>
                  {prefix} {shortTitle}
                </option>
              );
            })}
          </select>

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <GitHostBadge host={activePr.host} showLabel={false} />
              <h1 className="text-[13.5px] font-semibold text-[var(--crs-text-primary)] truncate">
                {activePr.title}
              </h1>
            </div>
            <div className="flex items-center gap-2 text-[11.5px] text-[var(--crs-text-secondary)] mt-0.5 flex-wrap">
              <span>{activePr.author}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono-code text-[11px]">
                <GitBranch className="w-3 h-3 text-[var(--crs-text-muted)]" />
                {activePr.sourceBranch} → {activePr.targetBranch}
              </span>
              <span aria-hidden="true">·</span>
              <ReviewStatusText status={activePr.status} />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden xl:flex items-center gap-2 text-[11.5px] font-mono-code tabular-nums text-[var(--crs-text-secondary)] pr-2">
            <span className="text-[var(--crs-success)]">+{activePr.additions}</span>
            <span className="text-[var(--crs-error)]">-{activePr.deletions}</span>
            <span aria-hidden="true">·</span>
            <span>{activeCounts.total} open</span>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => startReviewSimulation(activePr.id)}
            disabled={!!reviewSimulation}
          >
            {isRunningThisPr ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            <span>{isRunningThisPr ? 'Running Review…' : 'Run AI Review'}</span>
          </Button>
        </div>
      </div>

      {/* Live Review Progress Banner */}
      {isRunningThisPr && reviewSimulation && (
        <div className="px-4 py-2 bg-[var(--crs-accent-muted)] border-b border-[var(--crs-accent-border)] flex items-center gap-4 shrink-0">
          <span className="text-[12px] font-medium text-[var(--crs-text-primary)] whitespace-nowrap">
            {reviewSimulation.stageLabel}
          </span>
          <ProgressBar value={reviewSimulation.progress} className="max-w-xs" />
          <span className="text-[11px] font-mono-code tabular-nums text-[var(--crs-accent)]">
            {reviewSimulation.progress}%
          </span>
        </div>
      )}

      {/* Workspace Tabs + Panel Collapse Controls */}
      <div className="h-9 px-4 bg-[var(--crs-surface)] border-b border-[var(--crs-border)] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-1 h-full" role="tablist" aria-label="Review workspace views">
          {TABS.map((tab) => {
            const active = workspaceTab === tab.id;
            const badgeCount =
              tab.id === 'files'
                ? activePr.files.length
                : tab.id === 'findings'
                ? activeCounts.total
                : tab.id === 'security'
                ? securityFindings.length
                : tab.id === 'history'
                ? activePr.reviewHistory.length
                : undefined;

            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setWorkspaceTab(tab.id)}
                className={`h-full px-2.5 inline-flex items-center gap-1.5 text-[12px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-[var(--crs-accent)] text-[var(--crs-text-primary)] font-medium'
                    : 'border-transparent text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)]'
                }`}
              >
                <span>{tab.label}</span>
                {badgeCount !== undefined && (
                  <span className="text-[11px] font-mono-code tabular-nums text-[var(--crs-text-muted)]">
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {workspaceTab === 'files' && (
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() =>
                updatePreferences({ leftPanelCollapsed: !preferences.leftPanelCollapsed })
              }
              aria-label={preferences.leftPanelCollapsed ? 'Show file tree panel' : 'Hide file tree panel'}
              title="Toggle file tree"
              className="h-6 px-1.5 inline-flex items-center gap-1 rounded-[5px] text-[11px] text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)] cursor-pointer"
            >
              {preferences.leftPanelCollapsed ? (
                <PanelLeftOpen className="w-3.5 h-3.5" />
              ) : (
                <PanelLeftClose className="w-3.5 h-3.5" />
              )}
              <span className="hidden md:inline">Files</span>
            </button>
            <button
              type="button"
              onClick={() =>
                updatePreferences({ rightPanelCollapsed: !preferences.rightPanelCollapsed })
              }
              aria-label={preferences.rightPanelCollapsed ? 'Show inspector panel' : 'Hide inspector panel'}
              title="Toggle findings inspector (])"
              className="h-6 px-1.5 inline-flex items-center gap-1 rounded-[5px] text-[11px] text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)] cursor-pointer"
            >
              {preferences.rightPanelCollapsed ? (
                <PanelRightOpen className="w-3.5 h-3.5" />
              ) : (
                <PanelRightClose className="w-3.5 h-3.5" />
              )}
              <span className="hidden md:inline">Inspector</span>
            </button>
          </div>
        )}
      </div>

      {/* Main Workspace Body */}
      <div className="flex-1 min-h-0 overflow-hidden" ref={containerRef}>
        {workspaceTab === 'files' && (
          <div className="h-full flex min-w-0">
            {/* Left Resizable Panel: File Tree */}
            {!preferences.leftPanelCollapsed && (
              <>
                <div
                  style={{ width: `${preferences.leftPanelWidth}px` }}
                  className="shrink-0 h-full overflow-hidden border-r border-[var(--crs-border)]"
                >
                  <FileTreePanel
                    files={activePr.files}
                    findings={prFindings}
                    selectedFilePath={activeFile?.path ?? ''}
                    onSelectFile={(path) => {
                      setSelectedFilePath(path);
                      const firstInFile = prFindings.find((f) => f.filePath === path);
                      setHighlightedLine(firstInFile?.lineNumber ?? null);
                      if (firstInFile) setSelectedFindingId(firstInFile.id);
                    }}
                  />
                </div>

                {/* Left Resize Handle */}
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize file tree panel"
                  tabIndex={0}
                  onPointerDown={startDrag('left')}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft')
                      updatePreferences({ leftPanelWidth: Math.max(190, preferences.leftPanelWidth - 16) });
                    if (e.key === 'ArrowRight')
                      updatePreferences({ leftPanelWidth: Math.min(360, preferences.leftPanelWidth + 16) });
                  }}
                  className="w-1 bg-transparent hover:bg-[var(--crs-accent)]/60 cursor-col-resize shrink-0 transition-colors"
                />
              </>
            )}

            {/* Center Flexible Panel: Diff Viewer */}
            <div className="flex-1 min-w-0 h-full overflow-hidden">
              <DiffViewer
                files={activePr.files}
                activeFile={activeFile}
                diffMode={preferences.diffViewMode}
                onDiffModeChange={(mode) => updatePreferences({ diffViewMode: mode })}
                findings={prFindings}
                inlineComments={activePr.inlineComments}
                highlightedLine={highlightedLine}
                selectedFindingId={selectedFindingId}
                onSelectFinding={(finding) => {
                  setSelectedFindingId(finding.id);
                  setSelectedFilePath(finding.filePath);
                  setHighlightedLine(finding.lineNumber);
                  if (preferences.rightPanelCollapsed) {
                    updatePreferences({ rightPanelCollapsed: false });
                  }
                }}
                onSelectFile={(path) => {
                  setSelectedFilePath(path);
                  setHighlightedLine(null);
                }}
                onAddComment={(filePath, lineNo, body) =>
                  addInlineComment(activePr.id, filePath, lineNo, body)
                }
              />
            </div>

            {/* Right Resizable Panel: Findings Inspector */}
            {!preferences.rightPanelCollapsed && (
              <>
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize inspector panel"
                  tabIndex={0}
                  onPointerDown={startDrag('right')}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft')
                      updatePreferences({ rightPanelWidth: Math.min(540, preferences.rightPanelWidth + 16) });
                    if (e.key === 'ArrowRight')
                      updatePreferences({ rightPanelWidth: Math.max(300, preferences.rightPanelWidth - 16) });
                  }}
                  className="w-1 bg-transparent hover:bg-[var(--crs-accent)]/60 cursor-col-resize shrink-0 transition-colors"
                />

                <div
                  style={{ width: `${preferences.rightPanelWidth}px` }}
                  className="shrink-0 h-full overflow-hidden border-l border-[var(--crs-border)]"
                >
                  <FindingsInspectorPanel
                    pr={activePr}
                    findings={prFindings}
                    selectedFindingId={selectedFindingId}
                    onSelectFinding={(finding) => {
                      setSelectedFindingId(finding.id);
                      setSelectedFilePath(finding.filePath);
                      setHighlightedLine(finding.lineNumber);
                    }}
                    onUpdateFindingStatus={updateFindingStatus}
                    onJumpToRule={() => setActiveScreen('rules')}
                    onCopyFix={handleCopyFix}
                  />
                </div>
              </>
            )}
          </div>
        )}

        {workspaceTab === 'overview' && (
          <div className="h-full overflow-y-auto p-6 max-w-4xl">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pb-5 border-b border-[var(--crs-border)]">
              <div className="p-3.5 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
                <div className="text-[11px] text-[var(--crs-text-muted)]">Risk Assessment</div>
                <div className="text-[15px] font-semibold capitalize text-[var(--crs-text-primary)] mt-1">
                  {activePr.riskAssessment}
                </div>
                <div className="text-[11.5px] text-[var(--crs-text-secondary)] mt-0.5">
                  Commit <span className="font-mono-code">{activePr.commitSha}</span>
                </div>
              </div>
              <div className="p-3.5 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
                <div className="text-[11px] text-[var(--crs-text-muted)]">Active Findings</div>
                <div className="text-[15px] font-semibold tabular-nums text-[var(--crs-text-primary)] mt-1">
                  {activeCounts.total} open
                </div>
                <div className="text-[11.5px] text-[var(--crs-text-secondary)] tabular-nums mt-0.5">
                  {activeCounts.critical} critical · {activeCounts.high} high · {activeCounts.medium} medium
                </div>
              </div>
              <div className="p-3.5 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
                <div className="text-[11px] text-[var(--crs-text-muted)]">Diff Footprint</div>
                <div className="text-[15px] font-semibold tabular-nums text-[var(--crs-text-primary)] mt-1">
                  {activePr.files.length} changed files
                </div>
                <div className="text-[11.5px] font-mono-code tabular-nums mt-0.5">
                  <span className="text-[var(--crs-success)]">+{activePr.additions}</span>{' '}
                  <span className="text-[var(--crs-error)]">-{activePr.deletions}</span>
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-5">
              <section>
                <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                  Pull Request Description
                </h2>
                <p className="text-[13px] text-[var(--crs-text-secondary)] mt-1.5 leading-relaxed">
                  {activePr.description}
                </p>
              </section>

              <section>
                <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                  AI Review Summary
                </h2>
                <p className="text-[13px] text-[var(--crs-text-secondary)] mt-1.5 leading-relaxed">
                  {activePr.aiSummary}
                </p>
              </section>

              <section>
                <div className="flex items-center justify-between mb-2">
                  <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                    Priority Findings
                  </h2>
                  <Button variant="ghost" size="xs" onClick={() => setWorkspaceTab('files')}>
                    Open diff workspace
                  </Button>
                </div>
                <div className="divide-y divide-[var(--crs-border)] border border-[var(--crs-border)] rounded-[6px] bg-[var(--crs-surface)]">
                  {prFindings.length === 0 ? (
                    <div className="p-4 text-[12px] text-[var(--crs-text-secondary)] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[var(--crs-success)]" />
                      No findings reported yet. Click “Run AI Review” to analyze this change.
                    </div>
                  ) : (
                    prFindings.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => navigateToFinding(f)}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-4 text-left hover:bg-[var(--crs-hover)] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <SeverityLabel severity={f.severity} compact />
                            <span className="text-[12.5px] font-medium text-[var(--crs-text-primary)] truncate">
                              {f.title}
                            </span>
                          </div>
                          <div className="text-[11.5px] font-mono-code text-[var(--crs-text-muted)] mt-0.5">
                            {f.filePath}:{f.lineNumber}
                          </div>
                        </div>
                        <FindingStatusText status={f.status} />
                      </button>
                    ))
                  )}
                </div>
              </section>
            </div>
          </div>
        )}

        {workspaceTab === 'findings' && (
          <div className="h-full overflow-y-auto p-5">
            {prFindings.length === 0 ? (
              <EmptyState
                title="No findings on this pull request"
                description="Run an AI review to evaluate changed hunks against project intelligence and repository rules."
                actionLabel="Run AI Review"
                onAction={() => startReviewSimulation(activePr.id)}
              />
            ) : (
              <div className="border border-[var(--crs-border)] rounded-[6px] bg-[var(--crs-surface)] overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--crs-border)] text-[11.5px] text-[var(--crs-text-muted)]">
                      <th className="py-2 px-3 font-medium">Severity</th>
                      <th className="py-2 px-3 font-medium">Finding</th>
                      <th className="py-2 px-3 font-medium">Location</th>
                      <th className="py-2 px-3 font-medium">Confidence</th>
                      <th className="py-2 px-3 font-medium">Status</th>
                      <th className="py-2 px-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--crs-border)]">
                    {prFindings.map((finding) => (
                      <tr key={finding.id} className="hover:bg-[var(--crs-hover)]">
                        <td className="py-2.5 px-3">
                          <SeverityLabel severity={finding.severity} />
                        </td>
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => navigateToFinding(finding)}
                            className="text-left text-[12.5px] font-medium text-[var(--crs-text-primary)] hover:text-[var(--crs-accent)] cursor-pointer"
                          >
                            {finding.title}
                          </button>
                          <div className="text-[11.5px] text-[var(--crs-text-secondary)] truncate max-w-md">
                            {finding.violatedRuleName ?? finding.category}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono-code text-[11.5px] text-[var(--crs-text-secondary)]">
                          {finding.filePath}:{finding.lineNumber}
                        </td>
                        <td className="py-2.5 px-3 font-mono-code tabular-nums text-[12px] text-[var(--crs-text-primary)]">
                          {finding.confidence}%
                        </td>
                        <td className="py-2.5 px-3">
                          <FindingStatusText status={finding.status} />
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => updateFindingStatus(finding.id, 'accepted')}
                            >
                              Accept
                            </Button>
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => updateFindingStatus(finding.id, 'dismissed')}
                            >
                              Dismiss
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {workspaceTab === 'security' && (
          <div className="h-full overflow-y-auto p-5 max-w-4xl">
            {securityFindings.length === 0 ? (
              <EmptyState
                title="No security vulnerabilities flagged on this PR"
                description="All static taint patterns, HMAC verification checks, and tenant isolation rules passed for this diff."
                actionLabel="Open Security Center"
                onAction={() => setActiveScreen('security')}
              />
            ) : (
              <div className="space-y-3">
                {securityFindings.map((f) => (
                  <div
                    key={f.id}
                    className="p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-[12px] text-[var(--crs-text-secondary)]">
                          <SeverityLabel severity={f.severity} />
                          {f.cwe && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-code">{f.cwe}</span>
                            </>
                          )}
                          {f.owasp && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{f.owasp}</span>
                            </>
                          )}
                        </div>
                        <h3 className="text-[13.5px] font-semibold text-[var(--crs-text-primary)] mt-1">
                          {f.title}
                        </h3>
                      </div>
                      <Button variant="secondary" size="xs" onClick={() => navigateToFinding(f)}>
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Inspect in diff
                      </Button>
                    </div>
                    <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-2 leading-relaxed">
                      {f.explanation}
                    </p>
                    <pre className="mt-2.5 p-2.5 rounded-[6px] bg-[var(--crs-code-bg)] border border-[var(--crs-border)] font-mono-code text-[11.5px] text-[var(--crs-success)] overflow-x-auto">
                      {f.suggestedFix}
                    </pre>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {workspaceTab === 'history' && (
          <div className="h-full overflow-y-auto p-5 max-w-4xl">
            {activePr.reviewHistory.length === 0 ? (
              <EmptyState
                title="No review runs recorded yet"
                description="Start an AI review to generate an auditable run record with model, token usage, and findings."
                actionLabel="Start Review"
                onAction={() => startReviewSimulation(activePr.id)}
              />
            ) : (
              <div className="border border-[var(--crs-border)] rounded-[6px] bg-[var(--crs-surface)] divide-y divide-[var(--crs-border)]">
                {activePr.reviewHistory.map((run) => (
                  <div key={run.id} className="p-3.5 flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-[12.5px] font-medium text-[var(--crs-text-primary)]">
                        <span className="font-mono-code">{run.model}</span>
                        <span className="text-[var(--crs-text-muted)]">·</span>
                        <span className="capitalize">{run.mode} mode</span>
                        <span className="text-[var(--crs-text-muted)]">·</span>
                        <span className="font-mono-code text-[var(--crs-text-secondary)]">
                          {run.commitSha}
                        </span>
                      </div>
                      <p className="text-[12px] text-[var(--crs-text-secondary)] mt-1">
                        {run.summary}
                      </p>
                    </div>
                    <div className="text-right shrink-0 font-mono-code tabular-nums text-[11.5px] text-[var(--crs-text-secondary)]">
                      <div>
                        {formatTokenCount(run.tokensUsed)} tok · ${run.estimatedCostUsd.toFixed(2)}
                      </div>
                      <div className="text-[var(--crs-text-muted)] mt-0.5">
                        {run.durationSec}s · {run.startedAt}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
