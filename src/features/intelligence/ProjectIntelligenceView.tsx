import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  CheckCircle2,
  Code2,
  FileText,
  Layers,
  RefreshCw,
  Search,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import type { DependencyNode, KnowledgeItem } from '../../types/models';
import {
  AlertBanner,
  Button,
  EmptyState,
  PageHeader,
  ProgressBar,
} from '../../components/ui/Primitives';
import { DependencyGraph } from './DependencyGraph';

export const ProjectIntelligenceView: React.FC = () => {
  const {
    activeProject,
    knowledge,
    dependencyNodes,
    dependencyEdges,
    triggerProjectReindex,
    indexingSimulation,
    setActiveScreen,
  } = useApp();

  const [kindFilter, setKindFilter] = useState<KnowledgeItem['kind'] | 'all'>('all');
  const [staleOnly, setStaleOnly] = useState(false);
  const [search, setSearch] = useState('');

  const projectKnowledge = useMemo(
    () => (activeProject ? knowledge.filter((k) => k.projectId === activeProject.id) : []),
    [knowledge, activeProject]
  );

  const projectNodes = useMemo(
    () => (activeProject ? dependencyNodes.filter((n) => n.projectId === activeProject.id) : []),
    [dependencyNodes, activeProject]
  );

  const projectEdges = useMemo(
    () => (activeProject ? dependencyEdges.filter((e) => e.projectId === activeProject.id) : []),
    [dependencyEdges, activeProject]
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    projectNodes[0]?.id ?? null
  );

  const selectedNode: DependencyNode | null = useMemo(
    () => projectNodes.find((n) => n.id === selectedNodeId) ?? projectNodes[0] ?? null,
    [projectNodes, selectedNodeId]
  );

  const filteredKnowledge = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projectKnowledge.filter((item) => {
      if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
      if (staleOnly && !item.stale) return false;
      if (q) {
        const hay = `${item.title} ${item.summary} ${item.sourcePath}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projectKnowledge, kindFilter, staleOnly, search]);

  if (!activeProject) {
    return (
      <div className="h-full flex items-center justify-center p-6 bg-[var(--crs-bg)]">
        <div className="max-w-md w-full">
          <EmptyState
            title="No indexed repository memory yet"
            description="Import a local Git repository to parse source symbols, dependency graphs, and architecture memory into SQLite."
            actionLabel="Import Repository"
            onAction={() => setActiveScreen('projects')}
          />
        </div>
      </div>
    );
  }

  const staleCount = projectKnowledge.filter((k) => k.stale).length;
  const isIndexing = indexingSimulation?.projectId === activeProject.id;

  const inboundEdges = selectedNode
    ? projectEdges.filter((e) => e.to === selectedNode.id)
    : [];
  const outboundEdges = selectedNode
    ? projectEdges.filter((e) => e.from === selectedNode.id)
    : [];

  return (
    <div className="h-full overflow-y-auto bg-[var(--crs-bg)]">
      <div className="max-w-[1380px] mx-auto px-6 py-5 space-y-5">
        {/* Pajamas Page Header */}
        <PageHeader
          breadcrumbs={[activeProject.name, 'Project Intelligence']}
          title="Project Intelligence"
          subtitle="Inspectable persistent memory of architecture, business invariants, code symbols, and module dependencies."
          actions={
            <>
              <div className="text-right text-[11.5px] text-[var(--crs-text-secondary)] tabular-nums mr-1">
                <div>
                  Last sync:{' '}
                  <span className="text-[var(--crs-text-primary)] font-medium">
                    {activeProject.lastIndexedAt}
                  </span>
                </div>
                <div className="font-mono-code text-[11px] text-[var(--crs-text-muted)]">
                  Commit {activeProject.lastIndexedCommit} · {activeProject.indexedFilesCount} indexed files
                </div>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => triggerProjectReindex(activeProject.id)}
                disabled={!!indexingSimulation}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isIndexing ? 'animate-spin' : ''}`} />
                <span>{isIndexing ? 'Syncing…' : 'Sync Intelligence'}</span>
              </Button>
            </>
          }
        />

        {/* Indexing Progress Banner */}
        {isIndexing && indexingSimulation && (
          <AlertBanner tone="info" title={indexingSimulation.stageLabel}>
            <div className="mt-2 space-y-1.5">
              <div className="flex items-center justify-between text-[11.5px] font-mono-code tabular-nums">
                <span>Updating repository symbol graph</span>
                <span className="text-[var(--crs-accent)] font-medium">
                  {indexingSimulation.progress}%
                </span>
              </div>
              <ProgressBar label="Indexing progress" value={indexingSimulation.progress} />
            </div>
          </AlertBanner>
        )}

        {/* Stale Knowledge Notice */}
        {staleCount > 0 && !isIndexing && (
          <AlertBanner
            tone="warning"
            actions={
              <Button
                variant="secondary"
                size="xs"
                onClick={() => triggerProjectReindex(activeProject.id)}
              >
                Refresh now
              </Button>
            }
          >
            {staleCount} knowledge record{staleCount === 1 ? '' : 's'} marked stale after recent commits. Run Sync Intelligence to refresh symbol references.
          </AlertBanner>
        )}

        {/* Dependency Graph + Node Inspector */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          <div className="xl:col-span-8">
            <DependencyGraph
              nodes={projectNodes}
              edges={projectEdges}
              selectedNodeId={selectedNode?.id ?? null}
              onSelectNode={(node) => setSelectedNodeId(node.id)}
            />
          </div>

          <aside className="xl:col-span-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-4 py-2.5 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] flex items-center justify-between">
                <span className="text-[12.5px] font-semibold text-[var(--crs-text-primary)]">
                  Module Inspector
                </span>
                {selectedNode &&
                  (selectedNode.stale ? (
                    <span className="text-[11px] font-medium text-[var(--crs-warning)]">
                      Stale
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--crs-success)]">
                      <CheckCircle2 className="w-3 h-3" />
                      Synced
                    </span>
                  ))}
              </div>

              <div className="p-4">
                {selectedNode ? (
                  <div className="space-y-3.5">
                    <div>
                      <div className="text-[11px] font-medium text-[var(--crs-text-muted)] uppercase tracking-wide">
                        {selectedNode.layer === 'api' ? 'API' : selectedNode.layer} layer
                      </div>
                      <h3 className="text-[14.5px] font-semibold font-mono-code text-[var(--crs-text-primary)] mt-0.5">
                        {selectedNode.label}
                      </h3>
                      <div className="text-[11.5px] font-mono-code text-[var(--crs-text-muted)] break-all mt-1">
                        {selectedNode.path}
                      </div>
                    </div>

                    <p className="text-[12.5px] text-[var(--crs-text-secondary)] leading-relaxed">
                      {selectedNode.summary}
                    </p>

                    <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[var(--crs-border)]">
                      <div>
                        <div className="text-[11px] font-medium text-[var(--crs-text-muted)]">
                          Inbound callers
                        </div>
                        <div className="mt-1.5 space-y-1">
                          {inboundEdges.length === 0 ? (
                            <span className="text-[11.5px] text-[var(--crs-text-muted)]">
                              Entry point
                            </span>
                          ) : (
                            inboundEdges.map((e) => {
                              const src = projectNodes.find((n) => n.id === e.from);
                              return (
                                <div
                                  key={e.id}
                                  className="text-[11.5px] font-mono-code text-[var(--crs-text-primary)]"
                                >
                                  ← {src?.label}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-[var(--crs-text-muted)]">
                          Outbound imports
                        </div>
                        <div className="mt-1.5 space-y-1">
                          {outboundEdges.length === 0 ? (
                            <span className="text-[11.5px] text-[var(--crs-text-muted)]">
                              Leaf module
                            </span>
                          ) : (
                            outboundEdges.map((e) => {
                              const dst = projectNodes.find((n) => n.id === e.to);
                              return (
                                <div
                                  key={e.id}
                                  className="text-[11.5px] font-mono-code text-[var(--crs-text-primary)]"
                                >
                                  → {dst?.label}
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-[12px] text-[var(--crs-text-muted)]">
                    No dependency modules indexed for this project yet.
                  </div>
                )}
              </div>
            </div>

            <div className="px-4 py-2.5 bg-[var(--crs-nav-bg)] border-t border-[var(--crs-border)] flex items-center justify-between text-[11.5px] text-[var(--crs-text-secondary)] tabular-nums">
              <span>Exported symbols</span>
              <span className="font-mono-code font-medium text-[var(--crs-text-primary)]">
                {selectedNode?.symbols ?? 0}
              </span>
            </div>
          </aside>
        </div>

        {/* Inspectable Knowledge Memory */}
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--crs-border)]">
            <div className="flex items-center gap-1 -mb-px overflow-x-auto" role="group" aria-label="Knowledge categories">
              {(
                [
                  { id: 'all', label: 'All Memory' },
                  { id: 'architecture', label: 'Architecture' },
                  { id: 'invariant', label: 'Business Invariants' },
                  { id: 'symbol', label: 'Code Symbols' },
                  { id: 'document', label: 'Documentation' },
                ] as const
              ).map((tab) => {
                const active = kindFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setKindFilter(tab.id)}
                    aria-pressed={active}
                    className={`h-9 px-3 text-[12.5px] border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'border-[var(--crs-accent)] text-[var(--crs-text-primary)] font-semibold'
                        : 'border-transparent text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:border-[var(--crs-border-strong)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 pb-2">
              <label className="inline-flex items-center gap-1.5 text-[12px] text-[var(--crs-text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={staleOnly}
                  onChange={(e) => setStaleOnly(e.target.checked)}
                  className="accent-[var(--crs-accent-btn)]"
                />
                <span>Stale only</span>
              </label>

              <div className="relative w-60">
                <Search className="w-3.5 h-3.5 text-[var(--crs-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search project memory…"
                  aria-label="Search project memory"
                  className="w-full h-8 pl-8 pr-2.5 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] text-[12px] text-[var(--crs-text-primary)]"
                />
              </div>
            </div>
          </div>

          {filteredKnowledge.length === 0 ? (
            <EmptyState
              title="No matching knowledge entries"
              description="Adjust your filters or run Sync Intelligence to extract architecture and invariants from the repository."
              actionLabel="Reset filters"
              onAction={() => {
                setKindFilter('all');
                setStaleOnly(false);
                setSearch('');
              }}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredKnowledge.map((item) => {
                const Icon =
                  item.kind === 'architecture'
                    ? Layers
                    : item.kind === 'invariant'
                    ? BookMarked
                    : item.kind === 'symbol'
                    ? Code2
                    : FileText;

                return (
                  <article
                    key={item.id}
                    className="p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11.5px] text-[var(--crs-text-muted)]">
                        <span className="inline-flex items-center gap-1.5 capitalize">
                          <Icon className="w-3.5 h-3.5 text-[var(--crs-accent)]" />
                          <span className="text-[var(--crs-text-secondary)] font-medium">{item.kind}</span>
                          {item.symbolKind && <span>· {item.symbolKind}</span>}
                        </span>
                        {item.stale ? (
                          <span className="text-[var(--crs-warning)] font-medium">
                            Stale knowledge
                          </span>
                        ) : (
                          <span>Synced {item.lastSyncedAt}</span>
                        )}
                      </div>

                      <h3 className="text-[14px] font-semibold text-[var(--crs-text-primary)] mt-1.5">
                        {item.title}
                      </h3>
                      <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-1 leading-relaxed">
                        {item.summary}
                      </p>
                      <p className="text-[12px] text-[var(--crs-text-muted)] mt-1.5 leading-relaxed">
                        {item.detail}
                      </p>
                      {item.stale && item.staleReason && (
                        <p className="text-[11.5px] text-[var(--crs-warning)] mt-2 font-medium">
                          {item.staleReason}
                        </p>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-[var(--crs-border)] flex items-center justify-between text-[11px] font-mono-code text-[var(--crs-text-muted)]">
                      <span className="truncate">Source: {item.sourcePath}</span>
                      {item.referencesCount !== undefined && (
                        <span className="shrink-0 tabular-nums">
                          {item.referencesCount} refs
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
