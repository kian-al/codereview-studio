import React, { useMemo, useState } from 'react';
import type { DependencyEdge, DependencyNode } from '../../types/models';

interface DependencyGraphProps {
  nodes: DependencyNode[];
  edges: DependencyEdge[];
  selectedNodeId: string | null;
  onSelectNode: (node: DependencyNode) => void;
}

const LAYER_COLORS: Record<DependencyNode['layer'], { stroke: string; label: string }> = {
  api: { stroke: 'var(--crs-accent)', label: 'API' },
  security: { stroke: 'var(--crs-error)', label: 'Security' },
  domain: { stroke: 'var(--crs-success)', label: 'Domain' },
  data: { stroke: 'var(--crs-warning)', label: 'Data' },
  shared: { stroke: 'var(--crs-text-secondary)', label: 'Shared' },
};

export const DependencyGraph: React.FC<DependencyGraphProps> = ({
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [layerFilter, setLayerFilter] = useState<DependencyNode['layer'] | 'all'>('all');

  const nodeMap = useMemo(() => {
    const map = new Map<string, DependencyNode>();
    nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [nodes]);

  const activeFocusId = hoveredId ?? selectedNodeId;

  const connectedNodeIds = useMemo(() => {
    if (!activeFocusId) return new Set<string>();
    const set = new Set<string>([activeFocusId]);
    for (const e of edges) {
      if (e.from === activeFocusId) set.add(e.to);
      if (e.to === activeFocusId) set.add(e.from);
    }
    return set;
  }, [activeFocusId, edges]);

  return (
    <div className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
      <div className="px-4 py-2.5 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
            Module Dependency Graph
          </h2>
          <p className="text-[11.5px] text-[var(--crs-text-secondary)]">
            Click any module to inspect inbound/outbound references and architectural boundaries.
          </p>
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Filter graph layers">
          {(['all', 'api', 'security', 'domain', 'data', 'shared'] as const).map((layer) => (
            <button
              key={layer}
              type="button"
              onClick={() => setLayerFilter(layer)}
              aria-pressed={layerFilter === layer}
              className={`h-6 px-2 rounded-[4px] text-[11px] capitalize cursor-pointer transition-colors ${
                layerFilter === layer
                  ? 'bg-[var(--crs-active-row)] text-[var(--crs-accent)] font-medium border border-[var(--crs-accent-border)]'
                  : 'text-[var(--crs-text-secondary)] hover:bg-[var(--crs-hover)] border border-transparent'
              }`}
            >
              {layer === 'api' ? 'API' : layer}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-[var(--crs-code-bg)] p-2 overflow-x-auto">
        <svg
          viewBox="0 0 780 400"
          className="w-full h-[320px] min-w-[640px]"
          role="group"
          aria-label="Interactive module dependency graph"
        >
          <defs>
            <marker
              id="dep-arrow"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--crs-border-strong)" />
            </marker>
            <marker
              id="dep-arrow-active"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--crs-accent)" />
            </marker>
          </defs>

          {/* Edges */}
          {edges.map((edge) => {
            const from = nodeMap.get(edge.from);
            const to = nodeMap.get(edge.to);
            if (!from || !to) return null;

            const isHighlighted =
              activeFocusId != null &&
              (edge.from === activeFocusId || edge.to === activeFocusId);
            const isViolation = from.layer === 'api' && to.layer === 'data';

            const sameColumn = Math.abs(from.x - to.x) < 60;
            let pathD: string;
            if (sameColumn) {
              const fromAbove = from.y < to.y;
              const x = from.x + 74;
              const y1 = fromAbove ? from.y + 48 : from.y;
              const y2 = fromAbove ? to.y : to.y + 48;
              pathD = `M ${x} ${y1} L ${x} ${y2}`;
            } else {
              const x1 = from.x + 148;
              const y1 = from.y + 24;
              const x2 = to.x;
              const y2 = to.y + 24;
              const midX = (x1 + x2) / 2;
              pathD = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
            }

            return (
              <path
                key={edge.id}
                d={pathD}
                fill="none"
                stroke={
                  isViolation
                    ? 'var(--crs-error)'
                    : isHighlighted
                    ? 'var(--crs-accent)'
                    : 'var(--crs-border-strong)'
                }
                strokeWidth={isHighlighted || isViolation ? 1.8 : 1.15}
                strokeDasharray={isViolation ? '5 4' : undefined}
                opacity={activeFocusId && !isHighlighted ? 0.28 : 0.92}
                markerEnd={isHighlighted ? 'url(#dep-arrow-active)' : 'url(#dep-arrow)'}
              />
            );
          })}

          {/* Nodes */}
          {nodes.map((node) => {
            const isSelected = node.id === selectedNodeId;
            const matchesLayer = layerFilter === 'all' || node.layer === layerFilter;
            const isConnected = !activeFocusId || connectedNodeIds.has(node.id);
            const dimmed = !matchesLayer || !isConnected;
            const layerStyle = LAYER_COLORS[node.layer];

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId(node.id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => onSelectNode(node)}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectNode(node);
                  }
                }}
              >
                <rect
                  width="148"
                  height="48"
                  rx="4"
                  fill={isSelected ? 'var(--crs-elevated)' : 'var(--crs-surface)'}
                  stroke={isSelected ? 'var(--crs-accent)' : dimmed ? 'var(--crs-border-strong)' : layerStyle.stroke}
                  strokeWidth={isSelected ? 1.8 : 1.15}
                />
                <text
                  x="10"
                  y="19"
                  fill="var(--crs-text-primary)"
                  fontSize="11.5"
                  fontWeight="600"
                  fontFamily="var(--crs-font-mono)"
                >
                  {node.label}{' '}
                </text>
                <text
                  x="10"
                  y="36"
                  fill="var(--crs-text-secondary)"
                  fontSize="10"
                  fontFamily="var(--crs-font-sans)"
                >
                  {layerStyle.label} · {node.symbols} sym{node.stale ? ' · Stale' : ''}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="px-4 py-2 bg-[var(--crs-nav-bg)] border-t border-[var(--crs-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--crs-text-muted)]">
        <div className="flex items-center gap-3">
          <span>Solid edge: expected dependency</span>
          <span aria-hidden="true">·</span>
          <span className="text-[var(--crs-error)] font-medium">
            Dashed red edge: layer boundary violation
          </span>
        </div>
        <span className="font-mono-code tabular-nums">
          {nodes.length} modules · {edges.length} edges
        </span>
      </div>
    </div>
  );
};
