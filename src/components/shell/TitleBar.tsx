import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Command,
  Moon,
  PanelLeft,
  Search,
  Sparkles,
  Sun,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import { GitHostBadge } from '../ui/Primitives';

export const TitleBar: React.FC = () => {
  const {
    workspaceMode,
    setWorkspaceMode,
    backendRuntime,
    projects,
    activeProject,
    setActiveProjectId,
    preferences,
    updatePreferences,
    setCommandPaletteOpen,
    setActiveScreen,
    activeScreen,
  } = useApp();

  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  return (
    <header className="h-10 px-3 flex items-center justify-between gap-4 bg-[var(--crs-surface)] border-b border-[var(--crs-border)] shrink-0 select-none">
      {/* Left: Sidebar toggle, Wordmark & Project Selector */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={() => updatePreferences({ sidebarCollapsed: !preferences.sidebarCollapsed })}
          aria-label={preferences.sidebarCollapsed ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'}
          title="Toggle sidebar ([)"
          className="h-7 w-7 inline-flex items-center justify-center rounded-[6px] text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)] cursor-pointer shrink-0"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen('overview')}
          className="inline-flex items-center gap-2 pr-2 text-[13px] font-semibold tracking-tight text-[var(--crs-text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span
            className="w-5 h-5 rounded-[5px] bg-[var(--crs-accent)] text-white inline-flex items-center justify-center text-[11px] font-bold font-mono-code"
            aria-hidden="true"
          >
            CR
          </span>
          <span className="hidden sm:inline">CodeReview Studio</span>
        </button>

        <span className="text-[var(--crs-border-strong)]" aria-hidden="true">
          /
        </span>

        {/* Project Switcher Dropdown */}
        <div className="relative" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-haspopup="listbox"
            aria-expanded={menuOpen}
            aria-label="Select active repository"
            className="h-7 px-2 inline-flex items-center gap-2 rounded-[6px] text-[12px] text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)] border border-transparent hover:border-[var(--crs-border)] whitespace-nowrap cursor-pointer"
          >
            {activeProject ? (
              <>
                <GitHostBadge host={activeProject.host} showLabel={false} />
                <span className="font-medium truncate max-w-[120px] sm:max-w-[180px]">
                  {activeProject.name}
                </span>
                <span className="hidden sm:inline text-[11px] font-mono-code text-[var(--crs-text-muted)]">
                  {activeProject.targetBranch}
                </span>
              </>
            ) : (
              <span className="text-[var(--crs-text-secondary)]">No project connected</span>
            )}
            <ChevronDown className="w-3.5 h-3.5 text-[var(--crs-text-muted)]" />
          </button>

          {menuOpen && (
            <div
              role="listbox"
              aria-label="Connected repositories"
              className="absolute left-0 top-full mt-1 w-72 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] py-1 z-50"
            >
              <div className="px-2.5 py-1.5 text-[11px] font-medium text-[var(--crs-text-muted)] border-b border-[var(--crs-border)]">
                Switch workspace project
              </div>
              {projects.length === 0 ? (
                <div className="px-2.5 py-3 text-[12px] text-[var(--crs-text-muted)]">
                  No local repositories imported yet.
                </div>
              ) : (
                projects.map((project) => {
                  const selected = project.id === activeProject?.id;
                  return (
                    <button
                      key={project.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setActiveProjectId(project.id);
                        setMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--crs-hover)] cursor-pointer ${
                        selected ? 'bg-[var(--crs-accent-muted)]' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <GitHostBadge host={project.host} showLabel={false} />
                          <span className="text-[12px] font-medium text-[var(--crs-text-primary)] truncate">
                            {project.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--crs-text-secondary)] truncate mt-0.5">
                          {project.language} · {project.targetBranch} · {project.indexedFilesCount} files
                        </div>
                      </div>
                      {selected && <Check className="w-3.5 h-3.5 text-[var(--crs-accent)] shrink-0" />}
                    </button>
                  );
                })
              )}
              <div className="border-t border-[var(--crs-border)] mt-1 pt-1 px-1">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setActiveScreen('projects');
                  }}
                  className="w-full px-2 py-1.5 text-left text-[12px] text-[var(--crs-accent)] hover:bg-[var(--crs-hover)] rounded-[4px] cursor-pointer"
                >
                  Manage repositories…
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center: Global Search / Command Palette Trigger */}
      <button
        type="button"
        onClick={() => setCommandPaletteOpen(true)}
        aria-label="Open global search and command palette"
        className="h-7 w-7 sm:w-full sm:max-w-sm px-0 sm:px-2.5 flex items-center justify-center sm:justify-between gap-2 rounded-[6px] bg-[var(--crs-bg)] border border-[var(--crs-border)] hover:border-[var(--crs-border-strong)] text-[12px] text-[var(--crs-text-secondary)] cursor-pointer shrink-0 sm:shrink"
      >
        <span className="inline-flex items-center gap-2 truncate">
          <Search className="w-3.5 h-3.5 text-[var(--crs-text-muted)] shrink-0" />
          <span className="hidden sm:inline truncate">Search PRs, files, rules, or commands…</span>
        </span>
        <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[4px] bg-[var(--crs-elevated)] border border-[var(--crs-border)] text-[10px] font-mono-code text-[var(--crs-text-secondary)] shrink-0">
          <Command className="w-2.5 h-2.5" />K
        </kbd>
      </button>

      {/* Right: Runtime mode toggle, Onboarding trigger + Theme toggle */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setWorkspaceMode(workspaceMode === 'live' ? 'demo' : 'live')}
          title={
            workspaceMode === 'demo'
              ? 'Demo Mode active (simulated sample data). Click to switch back to Live SQLite Backend.'
              : `Connected to ${backendRuntime.backend}. Click to explore Demo Mode.`
          }
          className={`h-7 px-2 inline-flex items-center gap-1.5 rounded-[6px] text-[11.5px] font-mono-code whitespace-nowrap cursor-pointer border transition-colors ${
            workspaceMode === 'demo'
              ? 'bg-[var(--crs-warning-bg)] text-[var(--crs-warning)] border-[var(--crs-warning)]/40'
              : 'bg-[var(--crs-bg)] text-[var(--crs-text-secondary)] border-[var(--crs-border)] hover:text-[var(--crs-text-primary)]'
          }`}
        >
          <span>{workspaceMode === 'demo' ? 'Demo Mode' : backendRuntime.isTauri ? 'Desktop RPC' : 'SQLite Local'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen(activeScreen === 'onboarding' ? 'overview' : 'onboarding')}
          aria-label="Setup Wizard"
          className={`h-7 px-2 sm:px-2.5 inline-flex items-center gap-1.5 rounded-[6px] text-[12px] whitespace-nowrap cursor-pointer border transition-colors ${
            activeScreen === 'onboarding'
              ? 'bg-[var(--crs-accent-muted)] text-[var(--crs-accent)] border-[var(--crs-accent-border)]'
              : 'text-[var(--crs-text-secondary)] border-transparent hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Setup Wizard</span>
        </button>

        <button
          type="button"
          onClick={() =>
            updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })
          }
          aria-label={`Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} theme`}
          title={`Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} theme`}
          className="h-7 w-7 inline-flex items-center justify-center rounded-[6px] text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)] cursor-pointer"
        >
          {preferences.theme === 'dark' ? (
            <Sun className="w-3.5 h-3.5" />
          ) : (
            <Moon className="w-3.5 h-3.5" />
          )}
        </button>
      </div>
    </header>
  );
};
