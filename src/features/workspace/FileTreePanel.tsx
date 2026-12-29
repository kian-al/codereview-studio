import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FileCode2, Folder, Search } from 'lucide-react';
import type { DiffFile, ReviewFinding } from '../../types/models';

interface FileTreePanelProps {
  files: DiffFile[];
  findings: ReviewFinding[];
  selectedFilePath: string;
  onSelectFile: (path: string) => void;
}

export const FileTreePanel: React.FC<FileTreePanelProps> = ({
  files,
  findings,
  selectedFilePath,
  onSelectFile,
}) => {
  const [search, setSearch] = useState('');
  const [collapsedDirs, setCollapsedDirs] = useState<Record<string, boolean>>({});

  const findingsCountByFile = useMemo(() => {
    const map: Record<string, { open: number; criticalHigh: number }> = {};
    for (const f of findings) {
      if (f.status === 'dismissed' || f.status === 'false-positive') continue;
      if (!map[f.filePath]) map[f.filePath] = { open: 0, criticalHigh: 0 };
      map[f.filePath].open += 1;
      if (f.severity === 'critical' || f.severity === 'high') {
        map[f.filePath].criticalHigh += 1;
      }
    }
    return map;
  }, [findings]);

  const groupedByDir = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? files.filter((f) => f.path.toLowerCase().includes(q))
      : files;

    const groups: Record<string, DiffFile[]> = {};
    for (const file of filtered) {
      const idx = file.path.lastIndexOf('/');
      const dir = idx > 0 ? file.path.slice(0, idx) : '(root)';
      if (!groups[dir]) groups[dir] = [];
      groups[dir].push(file);
    }
    return Object.entries(groups);
  }, [files, search]);

  const toggleDir = (dir: string) => {
    setCollapsedDirs((prev) => ({ ...prev, [dir]: !prev[dir] }));
  };

  return (
    <div className="h-full flex flex-col bg-[var(--crs-nav-bg)] min-w-0">
      <div className="px-3 py-2.5 border-b border-[var(--crs-border)] flex items-center justify-between gap-2 shrink-0">
        <span className="text-[12px] font-semibold text-[var(--crs-text-primary)]">
          Changed Files
        </span>
        <span className="text-[11.5px] font-mono-code tabular-nums text-[var(--crs-text-muted)]">
          {files.length}
        </span>
      </div>

      <div className="p-2 border-b border-[var(--crs-border)] shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--crs-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter changed files…"
            aria-label="Filter changed files"
            className="w-full h-7 pl-7 pr-2 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] text-[12px] text-[var(--crs-text-primary)] placeholder:text-[var(--crs-text-muted)]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-1.5 px-1.5">
        {groupedByDir.length === 0 ? (
          <div className="px-2 py-6 text-center text-[12px] text-[var(--crs-text-muted)]">
            No files match “{search}”.
          </div>
        ) : (
          groupedByDir.map(([dir, dirFiles]) => {
            const isCollapsed = !!collapsedDirs[dir];
            return (
              <div key={dir} className="mb-1">
                <button
                  type="button"
                  onClick={() => toggleDir(dir)}
                  aria-expanded={!isCollapsed}
                  className="w-full px-1.5 py-1 flex items-center gap-1.5 text-[11.5px] text-[var(--crs-text-muted)] hover:text-[var(--crs-text-primary)] rounded-[4px] cursor-pointer"
                >
                  {isCollapsed ? (
                    <ChevronRight className="w-3 h-3 shrink-0" />
                  ) : (
                    <ChevronDown className="w-3 h-3 shrink-0" />
                  )}
                  <Folder className="w-3 h-3 shrink-0" />
                  <span className="font-mono-code truncate">{dir}</span>
                </button>

                {!isCollapsed && (
                  <div className="mt-0.5 flex flex-col gap-0.5 pl-2">
                    {dirFiles.map((file) => {
                      const fileName = file.path.slice(file.path.lastIndexOf('/') + 1);
                      const isSelected = file.path === selectedFilePath;
                      const counts = findingsCountByFile[file.path];
                      const statusMeta =
                        file.status === 'added'
                          ? { letter: 'A', cls: 'text-[var(--crs-success)]', title: 'Added' }
                          : file.status === 'deleted'
                          ? { letter: 'D', cls: 'text-[var(--crs-error)]', title: 'Deleted' }
                          : { letter: 'M', cls: 'text-[var(--crs-warning)]', title: 'Modified' };

                      return (
                        <button
                          key={file.id}
                          type="button"
                          onClick={() => onSelectFile(file.path)}
                          aria-current={isSelected ? 'true' : undefined}
                          title={file.path}
                          className={`w-full px-2 py-1.5 rounded-[4px] flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[var(--crs-active-row)] text-[var(--crs-text-primary)] font-medium'
                              : 'text-[var(--crs-text-secondary)] hover:bg-[var(--crs-hover)] hover:text-[var(--crs-text-primary)]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 min-w-0">
                            <span
                              className={`text-[10.5px] font-mono-code font-semibold w-3 text-center shrink-0 ${statusMeta.cls}`}
                              title={statusMeta.title}
                            >
                              {statusMeta.letter}
                            </span>
                            <FileCode2 className="w-3.5 h-3.5 text-[var(--crs-text-muted)] shrink-0" />
                            <span className="text-[12px] font-mono-code truncate">{fileName}</span>
                          </span>

                          <span className="inline-flex items-center gap-1.5 shrink-0 tabular-nums font-mono-code text-[10.5px]">
                            {counts && counts.open > 0 && (
                              <span
                                className={`font-semibold ${
                                  counts.criticalHigh > 0
                                    ? 'text-[var(--crs-error)]'
                                    : 'text-[var(--crs-warning)]'
                                }`}
                                title={`${counts.open} open finding(s)`}
                              >
                                {counts.open}
                              </span>
                            )}
                            <span className="text-[var(--crs-success)]">+{file.additions}</span>
                            {file.deletions > 0 && (
                              <span className="text-[var(--crs-error)]">-{file.deletions}</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
