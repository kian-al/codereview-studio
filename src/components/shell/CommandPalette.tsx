import { DialogSurface } from '../ui/Primitives';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Code2,
  Compass,
  FolderGit2,
  GitPullRequest,
  Keyboard,
  LayoutDashboard,
  Moon,
  Network,
  RefreshCw,
  Search,
  Settings,
  Shield,
  Sun,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';

interface PaletteAction {
  id: string;
  group: string;
  label: string;
  hint?: string;
  Icon: React.FC<{ className?: string }>;
  onSelect: () => void;
}

export const CommandPalette: React.FC = () => {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    setActiveScreen,
    projects,
    activeProject,
    setActiveProjectId,
    pullRequests,
    openPrInWorkspace,
    preferences,
    updatePreferences,
    triggerProjectReindex,
    setShortcutsOpen,
  } = useApp();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (commandPaletteOpen) {
      setQuery('');
      setSelectedIndex(0);
      inputRef.current?.focus();
    }
  }, [commandPaletteOpen]);

  const actions = useMemo<PaletteAction[]>(() => {
    const closeAnd = (fn: () => void) => () => {
      setCommandPaletteOpen(false);
      fn();
    };

    const navActions: PaletteAction[] = [
      { id: 'nav-overview', group: 'Navigate', label: 'Overview Dashboard', hint: 'Workspace', Icon: LayoutDashboard, onSelect: closeAnd(() => setActiveScreen('overview')) },
      { id: 'nav-inbox', group: 'Navigate', label: 'Review Inbox', hint: 'Pull & Merge Requests', Icon: GitPullRequest, onSelect: closeAnd(() => setActiveScreen('inbox')) },
      { id: 'nav-workspace', group: 'Navigate', label: 'Review Workspace', hint: '3-pane diff viewer', Icon: Code2, onSelect: closeAnd(() => setActiveScreen('workspace')) },
      { id: 'nav-projects', group: 'Navigate', label: 'Repositories', hint: 'Projects', Icon: FolderGit2, onSelect: closeAnd(() => setActiveScreen('projects')) },
      { id: 'nav-intelligence', group: 'Navigate', label: 'Project Intelligence', hint: 'Memory & dependency graph', Icon: Network, onSelect: closeAnd(() => setActiveScreen('intelligence')) },
      { id: 'nav-rules', group: 'Navigate', label: 'Project Rules', hint: 'Rules & prompt preview', Icon: BookOpen, onSelect: closeAnd(() => setActiveScreen('rules')) },
      { id: 'nav-security', group: 'Navigate', label: 'Security Center', hint: 'Vulnerabilities & scans', Icon: Shield, onSelect: closeAnd(() => setActiveScreen('security')) },
      { id: 'nav-settings', group: 'Navigate', label: 'AI Providers & Settings', hint: 'Models, vault & theme', Icon: Settings, onSelect: closeAnd(() => setActiveScreen('settings')) },
      { id: 'nav-onboarding', group: 'Navigate', label: 'Setup Wizard', hint: 'Guided setup', Icon: Compass, onSelect: closeAnd(() => setActiveScreen('onboarding')) },
    ];

    const prActions: PaletteAction[] = pullRequests.map((pr) => ({
      id: `pr-${pr.id}`,
      group: 'Pull & Merge Requests',
      label: `${pr.host === 'gitlab' ? '!' : '#'}${pr.number} ${pr.title}`,
      hint: `${pr.sourceBranch} -> ${pr.targetBranch}`,
      Icon: GitPullRequest,
      onSelect: closeAnd(() => openPrInWorkspace(pr.id)),
    }));

    const projectActions: PaletteAction[] = projects.map((proj) => ({
      id: `proj-${proj.id}`,
      group: 'Switch Repository',
      label: proj.name,
      hint: `${proj.language} · ${proj.targetBranch}`,
      Icon: FolderGit2,
      onSelect: closeAnd(() => setActiveProjectId(proj.id)),
    }));

    const quickActions: PaletteAction[] = [
      ...(activeProject
        ? [
            {
              id: 'act-reindex',
              group: 'Actions',
              label: `Re-index ${activeProject.name}`,
              hint: 'Incremental sync',
              Icon: RefreshCw,
              onSelect: closeAnd(() => triggerProjectReindex(activeProject.id)),
            },
          ]
        : []),
      {
        id: 'act-theme',
        group: 'Actions',
        label: `Switch to ${preferences.theme === 'dark' ? 'Light' : 'Dark'} Theme`,
        hint: 'Appearance',
        Icon: preferences.theme === 'dark' ? Sun : Moon,
        onSelect: closeAnd(() =>
          updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })
        ),
      },
      {
        id: 'act-density',
        group: 'Actions',
        label: `Switch to ${preferences.density === 'comfortable' ? 'Compact' : 'Comfortable'} Density`,
        hint: 'Layout',
        Icon: LayoutDashboard,
        onSelect: closeAnd(() =>
          updatePreferences({
            density: preferences.density === 'comfortable' ? 'compact' : 'comfortable',
          })
        ),
      },
      {
        id: 'act-shortcuts',
        group: 'Actions',
        label: 'View Keyboard Shortcuts',
        hint: '?',
        Icon: Keyboard,
        onSelect: closeAnd(() => setShortcutsOpen(true)),
      },
    ];

    return [...navActions, ...prActions, ...projectActions, ...quickActions];
  }, [
    setCommandPaletteOpen,
    setActiveScreen,
    pullRequests,
    openPrInWorkspace,
    projects,
    setActiveProjectId,
    activeProject,
    triggerProjectReindex,
    preferences.theme,
    preferences.density,
    updatePreferences,
    setShortcutsOpen,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        (a.hint ?? '').toLowerCase().includes(q)
    );
  }, [actions, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (commandPaletteOpen) {
      document.getElementById(`command-option-${selectedIndex}`)?.scrollIntoView({ block: 'nearest' });
    }
  }, [commandPaletteOpen, selectedIndex]);

  if (!commandPaletteOpen) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setCommandPaletteOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].onSelect();
    }
  };

  return (
    <DialogSurface
      label="Command palette"
      onClose={() => setCommandPaletteOpen(false)}
      className="items-start pt-[12vh] px-4"
    >
      <div
        className="w-full max-w-xl rounded-[8px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] shadow-[var(--crs-shadow-popover)] max-h-[85dvh] overflow-y-auto"
      >
        <div className="flex items-center gap-2.5 px-4 h-12 border-b border-[var(--crs-border)]">
          <Search className="w-4 h-4 text-[var(--crs-text-muted)] shrink-0" />
          <input
            ref={inputRef}
            onKeyDown={handleKeyDown}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-results"
            aria-activedescendant={filtered[selectedIndex] ? `command-option-${selectedIndex}` : undefined}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to screen, pull request, repository, or action…"
            aria-label="Command palette search"
            className="w-full bg-transparent text-[13.5px] text-[var(--crs-text-primary)] placeholder:text-[var(--crs-text-muted)] focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded-[3px] bg-[var(--crs-elevated)] border border-[var(--crs-border)] text-[10.5px] font-mono-code text-[var(--crs-text-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5" id="command-results" role="listbox" aria-label="Command results">
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-[12.5px] text-[var(--crs-text-secondary)]">
              No matching commands or pull requests for “{query}”.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.Icon;
              const active = idx === selectedIndex;
              const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
              return (
                <React.Fragment key={item.id}>
                  {item.group !== prevGroup && (
                    <div className="px-4 pt-2.5 pb-1 text-[11px] font-semibold text-[var(--crs-text-muted)]">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    role="option"
                    id={`command-option-${idx}`}
                    tabIndex={-1}
                    aria-selected={active}
                    onFocus={() => setSelectedIndex(idx)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={item.onSelect}
                    className={`w-full px-4 py-[var(--crs-row-py)] flex items-center justify-between gap-3 text-left cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--crs-active-row)] text-[var(--crs-text-primary)]'
                        : 'text-[var(--crs-text-secondary)] hover:bg-[var(--crs-hover)]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[var(--crs-accent)]' : 'text-[var(--crs-text-muted)]'
                        }`}
                      />
                      <span className="text-[13px] font-medium text-[var(--crs-text-primary)] truncate">
                        {item.label}
                      </span>
                    </span>
                    {item.hint && (
                      <span className="text-[11.5px] font-mono-code text-[var(--crs-text-muted)] shrink-0 truncate max-w-[190px]">
                        {item.hint}
                      </span>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--crs-border)] bg-[var(--crs-nav-bg)] flex items-center justify-between text-[11.5px] text-[var(--crs-text-muted)]">
          <span>Use ↑ ↓ to navigate · Enter to execute</span>
          <span className="font-mono-code tabular-nums">{filtered.length} results</span>
        </div>
      </div>
    </DialogSurface>
  );
};
