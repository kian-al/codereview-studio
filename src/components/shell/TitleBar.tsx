import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Command,
  Compass,
  Moon,
  PanelLeft,
  Search,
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
    dropdownRef.current?.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]')?.focus();
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDocClick);
    return () => window.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  return (
    <header className="h-11 px-2 sm:px-3 flex items-center justify-between gap-1 sm:gap-4 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] shrink-0 select-none">
      {/* Zone 1: Navigation toggle, Brand mark & Project Context Breadcrumb */}
      <div className="flex items-center gap-2 min-w-0">
        <button
          type="button"
          onClick={() => updatePreferences({ sidebarCollapsed: !preferences.sidebarCollapsed })}
          aria-label={preferences.sidebarCollapsed ? 'Expand navigation sidebar' : 'Collapse navigation sidebar'}
          title="Toggle sidebar ([)"
          className="h-8 w-8 inline-flex items-center justify-center rounded-[4px] text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)] cursor-pointer shrink-0 transition-colors"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          aria-label="CodeReview Studio overview"
          onClick={() => setActiveScreen('overview')}
          className="inline-flex items-center gap-2 pr-1 text-[13.5px] font-semibold font-display tracking-[-0.01em] text-[var(--crs-text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <svg
            className="w-5 h-5 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path d="M12 2L3.5 7.2L7 19.5L12 22L17 19.5L20.5 7.2L12 2Z" fill="var(--crs-brand)" />
            <path d="M12 2L20.5 7.2L17 19.5L12 22V2Z" fill="var(--crs-brand-warm)" fillOpacity="0.55" />
            <path
              d="M9.6 9.5L7.4 12L9.6 14.5M14.4 9.5L16.6 12L14.4 14.5"
              stroke="var(--crs-on-brand)"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="hidden sm:inline">CodeReview Studio</span>
        </button>

        <span className="text-[var(--crs-border-strong)] text-[14px]" aria-hidden="true">
          /
        </span>

        {/* Project Switcher Dropdown */}
        <div
          className="relative min-w-0"
          ref={dropdownRef}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && menuOpen) {
              setMenuOpen(false);
              dropdownRef.current?.querySelector('button')?.focus();
              return;
            }
            if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
            const options = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="option"]'));
            if (!options.length) return;
            event.preventDefault();
            const current = options.findIndex(item => item === event.target);
            const next = event.key === 'Home' ? 0
              : event.key === 'End' ? options.length - 1
              : event.key === 'ArrowDown' ? Math.min(options.length - 1, current + 1)
              : Math.max(0, current - 1);
            options[next].focus();
          }}
        >
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            onKeyDown={(event) => {
              if (!menuOpen && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
                event.preventDefault();
                setMenuOpen(true);
              }
            }}
            aria-haspopup="listbox"
            aria-expanded={menuOpen}
            title="Select active repository"
            className="h-8 max-w-full px-2.5 inline-flex items-center gap-2 rounded-[4px] text-[12.5px] text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)] border border-transparent hover:border-[var(--crs-border)] whitespace-nowrap cursor-pointer transition-colors"
          >
            <span className="sr-only">Select active repository</span>
            {activeProject ? (
              <>
                <GitHostBadge host={activeProject.host} showLabel={false} />
                <span className="font-medium truncate max-w-[120px] sm:max-w-[190px]">
                  {activeProject.name}
                </span>
                <span className="hidden lg:inline text-[11.5px] font-mono-code text-[var(--crs-text-muted)]">
                  {activeProject.targetBranch}
                </span>
              </>
            ) : (
              <span className="text-[var(--crs-text-secondary)]">No project connected</span>
            )}
            <ChevronDown className="w-3.5 h-3.5 text-[var(--crs-text-muted)] shrink-0" />
          </button>

          {menuOpen && (
            <div
              className="absolute left-0 top-full mt-1.5 w-80 max-w-[calc(100vw-6rem)] rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] shadow-[var(--crs-shadow-popover)] py-1 z-50"
            >
              <div className="px-3 py-2 text-[11.5px] font-semibold text-[var(--crs-text-secondary)] border-b border-[var(--crs-border)]">
                Switch workspace project
              </div>
              {projects.length === 0 ? (
                <div className="px-3 py-4 text-[12.5px] text-[var(--crs-text-muted)]">
                  No local repositories imported yet.
                </div>
              ) : (
                <div className="py-1 max-h-64 overflow-y-auto" role="listbox" aria-label="Connected repositories">
                  {projects.map((project) => {
                    const selected = project.id === activeProject?.id;
                    return (
                      <button
                        key={project.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => {
                          dropdownRef.current?.querySelector('button')?.focus();
                          setActiveProjectId(project.id);
                          setMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                          selected ? 'bg-[var(--crs-active-row)]' : 'hover:bg-[var(--crs-hover)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <GitHostBadge host={project.host} showLabel={false} />
                            <span className="text-[12.5px] font-medium text-[var(--crs-text-primary)] truncate">
                              {project.name}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[var(--crs-text-secondary)] truncate mt-0.5 tabular-nums">
                            {project.language} · {project.targetBranch} · {project.indexedFilesCount} files
                          </div>
                        </div>
                        {selected && <Check className="w-4 h-4 text-[var(--crs-accent)] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="border-t border-[var(--crs-border)] pt-1 px-1.5 pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setActiveScreen('projects');
                  }}
                  className="w-full px-2.5 py-1.5 text-left text-[12.5px] font-medium text-[var(--crs-accent)] hover:bg-[var(--crs-hover)] rounded-[4px] cursor-pointer"
                >
                  View all repositories…
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Zone 2: Pajamas Quick Search / Command Palette Trigger */}
      <button
        type="button"
        onClick={() => setCommandPaletteOpen(true)}
        title="Open global search and command palette"
        className="h-8 w-8 lg:w-full lg:max-w-md px-0 lg:px-3 flex items-center justify-center lg:justify-between gap-2 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] hover:border-[var(--crs-accent)] text-[12.5px] text-[var(--crs-text-secondary)] cursor-pointer shrink-0 lg:shrink transition-colors"
      >
        <span className="sr-only">Open command palette</span>
        <span className="inline-flex items-center gap-2 truncate">
          <Search className="w-3.5 h-3.5 text-[var(--crs-text-muted)] shrink-0" />
          <span className="hidden lg:inline truncate">Search or jump to PRs, files, rules…</span>
        </span>
        <kbd className="hidden lg:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[3px] bg-[var(--crs-elevated)] border border-[var(--crs-border)] text-[10.5px] font-mono-code text-[var(--crs-text-secondary)] shrink-0">
          <Command className="w-2.5 h-2.5" />K
        </kbd>
      </button>

      {/* Zone 3: Runtime mode switch, Setup Wizard & Theme toggle */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => setWorkspaceMode(workspaceMode === 'live' ? 'demo' : 'live')}
          title={
            workspaceMode === 'demo'
              ? 'Demo Mode active (simulated sample data). Click to switch back to Live SQLite Backend.'
              : `Connected to ${backendRuntime.backend}. Click to explore Demo Mode.`
          }
          className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-[4px] text-[12px] font-medium whitespace-nowrap cursor-pointer border transition-colors ${
            workspaceMode === 'demo'
              ? 'bg-[var(--crs-warning-bg)] text-[var(--crs-warning)] border-[var(--crs-warning-border)]'
              : 'bg-[var(--crs-surface)] text-[var(--crs-text-secondary)] border-[var(--crs-border)] hover:border-[var(--crs-border-strong)] hover:text-[var(--crs-text-primary)]'
          }`}
        >
          <span>{workspaceMode === 'demo' ? 'Demo Mode' : backendRuntime.isTauri ? 'Desktop RPC' : 'SQLite Local'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveScreen(activeScreen === 'onboarding' ? 'overview' : 'onboarding')}
          aria-label="Setup Wizard"
          className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-[4px] text-[12.5px] whitespace-nowrap cursor-pointer border transition-colors ${
            activeScreen === 'onboarding'
              ? 'bg-[var(--crs-active-row)] text-[var(--crs-accent)] border-[var(--crs-accent-border)] font-medium'
              : 'text-[var(--crs-text-secondary)] border-transparent hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)]'
          }`}
        >
          <Compass className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden md:inline">Setup</span>
        </button>

        <button
          type="button"
          onClick={() =>
            updatePreferences({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })
          }
          aria-label={`Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} theme`}
          title={`Switch to ${preferences.theme === 'dark' ? 'light' : 'dark'} theme`}
          className="h-8 w-8 inline-flex items-center justify-center rounded-[4px] text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)] cursor-pointer transition-colors"
        >
          {preferences.theme === 'dark' ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
};
