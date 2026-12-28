import React, { useMemo, useState } from 'react';
import { Check, ExternalLink, Flag, ShieldAlert, XCircle } from 'lucide-react';
import { countFindingsBySeverity } from '../../core/reviewLogic';
import { useApp } from '../../state/AppContext';
import type { Severity } from '../../types/models';
import {
  Button,
  EmptyState,
  FindingStatusText,
  SeverityLabel,
} from '../../components/ui/Primitives';

export const SecurityCenterView: React.FC = () => {
  const {
    findings,
    projects,
    pullRequests,
    securityHistory,
    updateFindingStatus,
    navigateToFinding,
  } = useApp();

  const [severityFilter, setSeverityFilter] = useState<Severity | 'all'>('all');
  const [projectFilter, setProjectFilter] = useState<string>('all');

  const allSecurityFindings = useMemo(
    () => findings.filter((f) => f.category === 'security'),
    [findings]
  );

  const filteredFindings = useMemo(
    () =>
      allSecurityFindings.filter((f) => {
        if (severityFilter !== 'all' && f.severity !== severityFilter) return false;
        if (projectFilter !== 'all' && f.projectId !== projectFilter) return false;
        return true;
      }),
    [allSecurityFindings, severityFilter, projectFilter]
  );

  const [selectedId, setSelectedId] = useState<string>(allSecurityFindings[0]?.id ?? '');
  const selectedFinding =
    filteredFindings.find((f) => f.id === selectedId) ?? filteredFindings[0] ?? null;

  const counts = useMemo(
    () => countFindingsBySeverity(allSecurityFindings),
    [allSecurityFindings]
  );

  const vulnerabilityCategories = useMemo(() => {
    const buckets: Record<string, number> = {};
    for (const f of allSecurityFindings) {
      const key = f.owasp ?? 'General Security';
      buckets[key] = (buckets[key] ?? 0) + 1;
    }
    return Object.entries(buckets).sort((a, b) => b[1] - a[1]);
  }, [allSecurityFindings]);

  return (
    <div className="h-full overflow-y-auto bg-[var(--crs-bg)]">
      <div className="max-w-[1360px] mx-auto px-6 py-5 space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--crs-border)]">
          <div>
            <h1 className="text-[16px] font-semibold tracking-tight text-[var(--crs-text-primary)]">
              Security Center
            </h1>
            <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-0.5">
              Centralized security posture, vulnerability categories, remediation guidance, and scan history.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter security findings by project"
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="h-7 px-2 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] text-[12px] text-[var(--crs-text-primary)]"
            >
              <option value="all">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter security findings by severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value as Severity | 'all')}
              className="h-7 px-2 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] text-[12px] text-[var(--crs-text-primary)]"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>

        {/* Severity Distribution + Vulnerability Categories */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-7 p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                Severity Distribution
              </h2>
              <span className="text-[11.5px] font-mono-code tabular-nums text-[var(--crs-text-secondary)]">
                {counts.total} active security findings
              </span>
            </div>

            <div className="grid grid-cols-4 gap-3 mb-3">
              {(
                [
                  { label: 'Critical', val: counts.critical, cls: 'text-[var(--crs-error)]' },
                  { label: 'High', val: counts.high, cls: 'text-[var(--crs-error)]' },
                  { label: 'Medium', val: counts.medium, cls: 'text-[var(--crs-warning)]' },
                  { label: 'Low', val: counts.low, cls: 'text-[var(--crs-text-secondary)]' },
                ] as const
              ).map((item) => (
                <div
                  key={item.label}
                  className="p-2.5 rounded-[6px] bg-[var(--crs-bg)] border border-[var(--crs-border)]"
                >
                  <div className="text-[11px] text-[var(--crs-text-muted)]">{item.label}</div>
                  <div className={`text-[18px] font-semibold tabular-nums mt-0.5 ${item.cls}`}>
                    {item.val}
                  </div>
                </div>
              ))}
            </div>

            <div className="h-2 w-full rounded-full overflow-hidden bg-[var(--crs-border)] flex">
              {counts.total > 0 && (
                <>
                  <div
                    className="bg-[var(--crs-error)]"
                    style={{
                      width: `${((counts.critical + counts.high) / counts.total) * 100}%`,
                    }}
                  />
                  <div
                    className="bg-[var(--crs-warning)]"
                    style={{ width: `${(counts.medium / counts.total) * 100}%` }}
                  />
                  <div
                    className="bg-[var(--crs-text-muted)]"
                    style={{ width: `${(counts.low / counts.total) * 100}%` }}
                  />
                </>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)]">
            <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)] mb-2.5">
              Vulnerability Categories (OWASP)
            </h2>
            <div className="divide-y divide-[var(--crs-border)]">
              {vulnerabilityCategories.map(([cat, count]) => (
                <div
                  key={cat}
                  className="py-2 flex items-center justify-between text-[12px]"
                >
                  <span className="text-[var(--crs-text-primary)]">{cat}</span>
                  <span className="font-mono-code tabular-nums text-[var(--crs-text-secondary)]">
                    {count} finding{count === 1 ? '' : 's'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Security Findings Master-Detail */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          <div className="xl:col-span-6 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[var(--crs-border)] flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                Security Findings
              </h2>
              <span className="text-[11px] font-mono-code tabular-nums text-[var(--crs-text-muted)]">
                {filteredFindings.length} shown
              </span>
            </div>

            {filteredFindings.length === 0 ? (
              <div className="p-4">
                <EmptyState
                  title="No security findings match"
                  description="Clear active severity or project filters to inspect all detected vulnerabilities."
                  actionLabel="Reset filters"
                  onAction={() => {
                    setSeverityFilter('all');
                    setProjectFilter('all');
                  }}
                />
              </div>
            ) : (
              <div className="divide-y divide-[var(--crs-border)]">
                {filteredFindings.map((finding) => {
                  const selected = selectedFinding?.id === finding.id;
                  const proj = projects.find((p) => p.id === finding.projectId);
                  const pr = pullRequests.find((p) => p.id === finding.prId);
                  return (
                    <button
                      key={finding.id}
                      type="button"
                      onClick={() => setSelectedId(finding.id)}
                      aria-current={selected ? 'true' : undefined}
                      className={`w-full px-4 py-3 text-left transition-colors cursor-pointer ${
                        selected ? 'bg-[var(--crs-accent-muted)]' : 'hover:bg-[var(--crs-hover)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <SeverityLabel severity={finding.severity} compact />
                          {finding.cwe && (
                            <span className="text-[11px] font-mono-code text-[var(--crs-text-muted)]">
                              {finding.cwe}
                            </span>
                          )}
                        </div>
                        <FindingStatusText status={finding.status} />
                      </div>
                      <div className="text-[13px] font-medium text-[var(--crs-text-primary)] mt-1">
                        {finding.title}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11.5px] font-mono-code text-[var(--crs-text-muted)] truncate">
                        <span>{proj?.name}</span>
                        <span>·</span>
                        <span>{pr ? `#${pr.number}` : ''}</span>
                        <span>·</span>
                        <span className="truncate">
                          {finding.filePath}:{finding.lineNumber}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Inspector */}
          <div className="xl:col-span-6 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] p-4">
            {!selectedFinding ? (
              <div className="py-10 text-center text-[12px] text-[var(--crs-text-muted)]">
                Select a security finding to inspect source evidence and remediation guidance.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-[12px] text-[var(--crs-text-secondary)]">
                      <SeverityLabel severity={selectedFinding.severity} />
                      {selectedFinding.cwe && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-code">{selectedFinding.cwe}</span>
                        </>
                      )}
                      {selectedFinding.owasp && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{selectedFinding.owasp}</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-[14.5px] font-semibold text-[var(--crs-text-primary)] mt-1">
                      {selectedFinding.title}
                    </h3>
                    <div className="text-[11.5px] font-mono-code text-[var(--crs-text-muted)] mt-0.5">
                      Affected file: {selectedFinding.filePath}:{selectedFinding.lineNumber}
                    </div>
                  </div>

                  <Button
                    variant="primary"
                    size="xs"
                    onClick={() => navigateToFinding(selectedFinding)}
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Open in Diff</span>
                  </Button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => updateFindingStatus(selectedFinding.id, 'accepted')}
                  >
                    <Check className="w-3 h-3" />
                    Accept
                  </Button>
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => updateFindingStatus(selectedFinding.id, 'dismissed')}
                  >
                    <XCircle className="w-3 h-3" />
                    Dismiss
                  </Button>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => updateFindingStatus(selectedFinding.id, 'false-positive')}
                  >
                    <Flag className="w-3 h-3" />
                    False positive
                  </Button>
                </div>

                <div>
                  <div className="text-[11px] font-medium text-[var(--crs-text-muted)] mb-1">
                    Vulnerability Analysis & Impact
                  </div>
                  <p className="text-[12.5px] text-[var(--crs-text-primary)] leading-relaxed">
                    {selectedFinding.explanation}
                  </p>
                  <p className="text-[12px] text-[var(--crs-text-secondary)] mt-1.5">
                    {selectedFinding.impact}
                  </p>
                </div>

                <div>
                  <div className="text-[11px] font-medium text-[var(--crs-text-muted)] mb-1">
                    Source Evidence
                  </div>
                  <pre className="p-2.5 rounded-[6px] bg-[var(--crs-code-bg)] border border-[var(--crs-border)] font-mono-code text-[11.5px] text-[var(--crs-error)] overflow-x-auto whitespace-pre-wrap">
                    {selectedFinding.sourceEvidence}
                  </pre>
                </div>

                <div>
                  <div className="text-[11px] font-medium text-[var(--crs-text-muted)] mb-1">
                    Remediation Suggestion
                  </div>
                  <pre className="p-2.5 rounded-[6px] bg-[var(--crs-code-bg)] border border-[var(--crs-border)] font-mono-code text-[11.5px] text-[var(--crs-success)] overflow-x-auto whitespace-pre-wrap">
                    {selectedFinding.suggestedFix}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Security Review History */}
        <section className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[var(--crs-border)] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[var(--crs-text-muted)]" />
            <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
              Security Review History
            </h2>
          </div>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--crs-border)] text-[11.5px] text-[var(--crs-text-muted)]">
                <th className="py-2 px-4 font-medium">Project</th>
                <th className="py-2 px-4 font-medium">PR / Commit</th>
                <th className="py-2 px-4 font-medium">Scanned</th>
                <th className="py-2 px-4 font-medium text-right">C / H / M / L</th>
                <th className="py-2 px-4 font-medium text-right">Gate Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--crs-border)] text-[12px]">
              {securityHistory.map((row) => {
                const proj = projects.find((p) => p.id === row.projectId);
                return (
                  <tr key={row.id} className="hover:bg-[var(--crs-hover)]">
                    <td className="py-2 px-4 font-medium text-[var(--crs-text-primary)]">
                      {proj?.name ?? row.projectId}
                    </td>
                    <td className="py-2 px-4 font-mono-code text-[11.5px] text-[var(--crs-text-secondary)]">
                      {row.prNumber ? `#${row.prNumber} · ` : ''}
                      {row.commitSha}
                    </td>
                    <td className="py-2 px-4 text-[var(--crs-text-secondary)]">{row.scannedAt}</td>
                    <td className="py-2 px-4 text-right font-mono-code tabular-nums text-[var(--crs-text-secondary)]">
                      <span className={row.critical > 0 ? 'text-[var(--crs-error)] font-semibold' : ''}>
                        {row.critical}
                      </span>{' '}
                      / {row.high} / {row.medium} / {row.low}
                    </td>
                    <td className="py-2 px-4 text-right font-medium capitalize">
                      <span
                        className={
                          row.status === 'blocked'
                            ? 'text-[var(--crs-error)]'
                            : row.status === 'flagged'
                            ? 'text-[var(--crs-warning)]'
                            : 'text-[var(--crs-success)]'
                        }
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
};
