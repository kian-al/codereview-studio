import React from 'react';
import { Cpu, GitBranch, Keyboard, RefreshCw } from 'lucide-react';
import { countFindingsBySeverity } from '../../core/reviewLogic';
import { useApp } from '../../state/AppContext';

export const StatusBar: React.FC = () => {
  const {
    activeProject,
    providers,
    settings,
    findings,
    preferences,
    updatePreferences,
    indexingSimulation,
    reviewSimulation,
    setActiveScreen,
    setShortcutsOpen,
  } = useApp();

  const activeProvider =
    providers.find((p) => p.id === settings.activeProvider) ?? providers[0];
  const projectFindings = countFindingsBySeverity(
    activeProject ? findings.filter((f) => f.projectId === activeProject.id) : []
  );

  return (
    <footer className="h-7 px-3 flex items-center justify-between gap-4 bg-[var(--crs-nav-bg)] border-t border-[var(--crs-border)] text-[11.5px] text-[var(--crs-text-secondary)] shrink-0 select-none">
      {/* Left: Project, branch, real indexing/review progress */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={() => setActiveScreen('projects')}
          className="inline-flex items-center gap-1.5 hover:text-[var(--crs-text-primary)] whitespace-nowrap cursor-pointer transition-colors"
        >
          <GitBranch className="w-3 h-3 text-[var(--crs-text-muted)]" />
          <span className="font-mono-code text-[var(--crs-text-primary)]">
            {activeProject ? activeProject.name : 'No repository'}
          </span>
          {activeProject && (
            <>
              <span className="text-[var(--crs-text-muted)]" aria-hidden="true">·</span>
              <span className="font-mono-code text-[var(--crs-text-muted)]">
                {activeProject.targetBranch}
              </span>
            </>
          )}
        </button>

        <span className="text-[var(--crs-border-strong)]" aria-hidden="true">
          /
        </span>

        {indexingSimulation ? (
          <span className="inline-flex items-center gap-1.5 text-[var(--crs-accent)] whitespace-nowrap truncate">
            <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
            <span className="truncate">
              Indexing ({indexingSimulation.progress}%): {indexingSimulation.stageLabel}
            </span>
          </span>
        ) : reviewSimulation ? (
          <span className="inline-flex items-center gap-1.5 text-[var(--crs-accent)] whitespace-nowrap truncate">
            <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
            <span className="truncate">
              Reviewing ({reviewSimulation.progress}%): {reviewSimulation.stageLabel}
            </span>
          </span>
        ) : activeProject ? (
          <button
            type="button"
            onClick={() => setActiveScreen('intelligence')}
            className="hover:text-[var(--crs-text-primary)] whitespace-nowrap truncate cursor-pointer transition-colors"
          >
            Index:{' '}
            {activeProject.indexingStatus === 'stale' || activeProject.staleFilesCount > 0 ? (
              <span className="text-[var(--crs-warning)] font-medium">
                {activeProject.staleFilesCount} stale{' '}
                {activeProject.staleFilesCount === 1 ? 'file' : 'files'}
              </span>
            ) : (
              <span className="text-[var(--crs-success)] font-medium">Synced</span>
            )}{' '}
            <span className="hidden sm:inline text-[var(--crs-text-muted)] font-mono-code">
              ({activeProject.lastIndexedCommit})
            </span>
          </button>
        ) : (
          <span className="text-[var(--crs-text-muted)] truncate">
            SQLite ready — import a Git repository
          </span>
        )}
      </div>

      {/* Right: Findings count, active AI provider, density toggle, shortcuts */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={() => setActiveScreen('workspace')}
          className="hover:text-[var(--crs-text-primary)] tabular-nums whitespace-nowrap cursor-pointer transition-colors"
        >
          Open findings:{' '}
          <span className="text-[var(--crs-text-primary)] font-semibold">
            {projectFindings.total}
          </span>
          {projectFindings.critical > 0 && (
            <span className="text-[var(--crs-error)] font-medium">
              {' '}({projectFindings.critical} critical)
            </span>
          )}
        </button>

        <span className="hidden md:inline text-[var(--crs-border-strong)]" aria-hidden="true">
          /
        </span>

        <button
          type="button"
          onClick={() => setActiveScreen('settings')}
          className="hidden md:inline-flex items-center gap-1.5 hover:text-[var(--crs-text-primary)] whitespace-nowrap cursor-pointer transition-colors"
        >
          <Cpu className="w-3 h-3 text-[var(--crs-text-muted)]" />
          <span>{activeProvider.name}</span>
          <span className="text-[var(--crs-text-muted)]" aria-hidden="true">·</span>
          <span className="font-mono-code">{activeProvider.selectedModel}</span>
          <span className="text-[var(--crs-text-muted)]" aria-hidden="true">·</span>
          <span className="capitalize">{settings.reviewMode}</span>
        </button>

        <span className="hidden sm:inline text-[var(--crs-border-strong)]" aria-hidden="true">
          /
        </span>

        <button
          type="button"
          onClick={() =>
            updatePreferences({
              density: preferences.density === 'comfortable' ? 'compact' : 'comfortable',
            })
          }
          title="Toggle interface density"
          className="hidden sm:inline hover:text-[var(--crs-text-primary)] whitespace-nowrap cursor-pointer capitalize transition-colors"
        >
          {preferences.density}
        </button>

        <button
          type="button"
          onClick={() => setShortcutsOpen(true)}
          aria-label="Open keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          className="inline-flex items-center gap-1 hover:text-[var(--crs-text-primary)] whitespace-nowrap cursor-pointer transition-colors"
        >
          <Keyboard className="w-3 h-3" />
          <span className="font-mono-code">?</span>
        </button>
      </div>
    </footer>
  );
};
