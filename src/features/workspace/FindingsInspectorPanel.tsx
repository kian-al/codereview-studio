import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Flag,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  SEVERITY_ORDER,
  filterFindings,
  groupFindingsBySeverity,
} from '../../core/reviewLogic';
import type {
  FindingCategory,
  FindingStatus,
  PullRequest,
  ReviewFinding,
} from '../../types/models';
import { Button, FindingStatusText, ProgressBar, SeverityLabel } from '../../components/ui/Primitives';

interface FindingsInspectorPanelProps {
  pr: PullRequest;
  findings: ReviewFinding[];
  selectedFindingId: string | null;
  onSelectFinding: (finding: ReviewFinding) => void;
  onUpdateFindingStatus: (findingId: string, status: FindingStatus) => void;
  onJumpToRule: () => void;
  onCopyFix: (fix: string) => void;
}

const CATEGORIES: { id: FindingCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'security', label: 'Security' },
  { id: 'business-logic', label: 'Logic' },
  { id: 'architecture', label: 'Arch' },
  { id: 'reliability', label: 'Reliability' },
];

export const FindingsInspectorPanel: React.FC<FindingsInspectorPanelProps> = ({
  pr,
  findings,
  selectedFindingId,
  onSelectFinding,
  onUpdateFindingStatus,
  onJumpToRule,
  onCopyFix,
}) => {
  const [category, setCategory] = useState<FindingCategory | 'all'>('all');
  const [showResolved, setShowResolved] = useState(true);
  const [summaryExpanded, setSummaryExpanded] = useState(false);

  const filtered = useMemo(
    () =>
      filterFindings(findings, {
        category,
        status: showResolved ? 'all' : 'active',
      }),
    [findings, category, showResolved]
  );

  const grouped = useMemo(() => groupFindingsBySeverity(filtered), [filtered]);

  const selectedFinding = useMemo(
    () => findings.find((f) => f.id === selectedFindingId) ?? filtered[0] ?? null,
    [findings, selectedFindingId, filtered]
  );

  return (
    <div className="h-full flex flex-col bg-[var(--crs-surface)] min-w-0">
      {/* Header & AI Summary */}
      <div className="p-3.5 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] shrink-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
            AI Review Inspector
          </h2>
          <label className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--crs-text-secondary)] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showResolved}
              onChange={(e) => setShowResolved(e.target.checked)}
              className="accent-[var(--crs-accent-btn)]"
            />
            <span>Show resolved</span>
          </label>
        </div>

        <p
          className={`text-[12px] text-[var(--crs-text-secondary)] mt-1.5 leading-relaxed ${
            summaryExpanded ? '' : 'line-clamp-2'
          }`}
        >
          {pr.aiSummary}
        </p>
        <button
          type="button"
          onClick={() => setSummaryExpanded((v) => !v)}
          className="mt-1 text-[11.5px] font-medium text-[var(--crs-accent)] hover:underline cursor-pointer"
        >
          {summaryExpanded ? 'Show less' : 'Read full summary'}
        </button>

        {/* Category Filter Tabs */}
        <div className="mt-2.5 flex items-center gap-1 overflow-x-auto" role="group" aria-label="Filter findings by category">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                aria-pressed={active}
                className={`h-6 px-2 rounded-[4px] text-[11.5px] whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[var(--crs-active-row)] text-[var(--crs-accent)] font-semibold'
                    : 'text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Findings List (Grouped by Severity) */}
      <div className="max-h-[30%] overflow-y-auto border-b border-[var(--crs-border)] px-2.5 py-2 shrink-0">
        {filtered.length === 0 ? (
          <div className="py-6 text-center text-[12px] text-[var(--crs-text-muted)]">
            No findings match the active filter.
          </div>
        ) : (
          SEVERITY_ORDER.map((sev) => {
            const list = grouped[sev];
            if (list.length === 0) return null;
            return (
              <div key={sev} className="mb-2.5 last:mb-0">
                <div className="px-1.5 pb-1 flex items-center justify-between text-[11px] text-[var(--crs-text-muted)]">
                  <SeverityLabel severity={sev} compact />
                  <span className="font-mono-code tabular-nums">{list.length}</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  {list.map((finding) => {
                    const selected = selectedFinding?.id === finding.id;
                    const resolved =
                      finding.status === 'dismissed' || finding.status === 'false-positive';
                    return (
                      <button
                        key={finding.id}
                        type="button"
                        onClick={() => onSelectFinding(finding)}
                        aria-current={selected ? 'true' : undefined}
                        className={`w-full px-[var(--crs-cell-px)] py-[var(--crs-row-py)] rounded-[var(--crs-radius-sm)] text-left cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[var(--crs-active-row)] text-[var(--crs-text-primary)]'
                            : 'hover:bg-[var(--crs-hover)]'
                        } ${resolved ? 'opacity-60' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-[12px] font-medium text-[var(--crs-text-primary)] leading-snug">
                            {finding.title}
                          </span>
                          <FindingStatusText status={finding.status} />
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-mono-code text-[var(--crs-text-muted)] truncate">
                          <span className="truncate">{finding.filePath.split('/').pop()}</span>
                          <span>:{finding.lineNumber}</span>
                          {finding.cwe && (
                            <>
                              <span>·</span>
                              <span>{finding.cwe}</span>
                            </>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Detailed Finding Inspector */}
      <div className="flex-1 overflow-y-auto p-3.5">
        {!selectedFinding ? (
          <div className="py-10 text-center text-[12px] text-[var(--crs-text-muted)]">
            Select a finding above to inspect evidence, violated rules, and suggested fix.
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11.5px] text-[var(--crs-text-secondary)]">
                  <SeverityLabel severity={selectedFinding.severity} />
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{selectedFinding.category.replace('-', ' ')}</span>
                  {selectedFinding.cwe && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-code">{selectedFinding.cwe}</span>
                    </>
                  )}
                </div>
                <FindingStatusText status={selectedFinding.status} />
              </div>

              <h3 className="text-[14px] font-semibold text-[var(--crs-text-primary)] mt-1.5 leading-snug">
                {selectedFinding.title}
              </h3>

              <div className="mt-1 text-[11.5px] font-mono-code text-[var(--crs-text-muted)]">
                {selectedFinding.filePath}:{selectedFinding.lineNumber}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                variant={selectedFinding.status === 'accepted' ? 'primary' : 'secondary'}
                size="xs"
                onClick={() => onUpdateFindingStatus(selectedFinding.id, 'accepted')}
              >
                <Check className="w-3 h-3" />
                Accept
              </Button>
              <Button
                variant="secondary"
                size="xs"
                onClick={() => onUpdateFindingStatus(selectedFinding.id, 'dismissed')}
              >
                <XCircle className="w-3 h-3" />
                Dismiss
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={() => onUpdateFindingStatus(selectedFinding.id, 'false-positive')}
              >
                <Flag className="w-3 h-3" />
                False positive
              </Button>
              {selectedFinding.status !== 'open' && (
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => onUpdateFindingStatus(selectedFinding.id, 'open')}
                >
                  <RotateCcw className="w-3 h-3" />
                  Reopen
                </Button>
              )}
            </div>

            {/* Confidence */}
            <div>
              <div className="flex items-center justify-between text-[11.5px] mb-1">
                <span className="text-[var(--crs-text-secondary)]">Analysis confidence</span>
                <span className="font-mono-code tabular-nums text-[var(--crs-text-primary)] font-medium">
                  {selectedFinding.confidence}%
                </span>
              </div>
              <ProgressBar label="Analysis confidence"
                value={selectedFinding.confidence}
                tone={selectedFinding.confidence >= 90 ? 'success' : 'accent'}
              />
            </div>

            {/* Problem Explanation */}
            <div>
              <div className="text-[11.5px] font-semibold text-[var(--crs-text-secondary)] mb-1">
                Problem Explanation
              </div>
              <p className="text-[12.5px] text-[var(--crs-text-primary)] leading-relaxed">
                {selectedFinding.explanation}
              </p>
            </div>

            {/* Impact */}
            <div>
              <div className="text-[11.5px] font-semibold text-[var(--crs-text-secondary)] mb-1">
                Impact
              </div>
              <p className="text-[12.5px] text-[var(--crs-text-secondary)] leading-relaxed">
                {selectedFinding.impact}
              </p>
            </div>

            {/* Source Evidence */}
            <div>
              <div className="text-[11.5px] font-semibold text-[var(--crs-text-secondary)] mb-1">
                Source Evidence
              </div>
              <pre className="p-2.5 rounded-[4px] bg-[var(--crs-code-bg)] border border-[var(--crs-border)] font-mono-code text-[11.5px] text-[var(--crs-text-primary)] overflow-x-auto whitespace-pre-wrap">
                {selectedFinding.sourceEvidence}
              </pre>
            </div>

            {/* Violated Rule */}
            {selectedFinding.violatedRuleName && (
              <div className="p-3 rounded-[4px] bg-[var(--crs-nav-bg)] border border-[var(--crs-border)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-[var(--crs-text-muted)] flex items-center gap-1">
                    <BookOpen className="w-3 h-3" />
                    <span>Violated Project Rule</span>
                  </div>
                  <div className="text-[12.5px] font-medium text-[var(--crs-text-primary)] truncate mt-0.5">
                    {selectedFinding.violatedRuleName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onJumpToRule}
                  aria-label="Inspect rule in Project Rules"
                  className="p-1.5 rounded-[4px] text-[var(--crs-text-secondary)] hover:text-[var(--crs-accent)] hover:bg-[var(--crs-hover)] cursor-pointer shrink-0 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Suggested Fix */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-[11.5px] font-semibold text-[var(--crs-text-secondary)]">
                  Suggested Fix
                </span>
                <button
                  type="button"
                  onClick={() => onCopyFix(selectedFinding.suggestedFix)}
                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--crs-accent)] hover:underline cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy patch
                </button>
              </div>
              <pre className="p-2.5 rounded-[4px] bg-[var(--crs-code-bg)] border border-[var(--crs-border)] font-mono-code text-[11.5px] text-[var(--crs-success)] overflow-x-auto whitespace-pre-wrap">
                {selectedFinding.suggestedFix}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
