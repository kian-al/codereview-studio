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
    <footer className="h-7 px-3 flex items-center justify-between gap-4 bg-[var(--crs-surface)] border-t border-[var(--crs-border)] text-[11px] text-[var(--crs-text-secondary)] shrink-0 select-none">
      {/* Left: Project, branch, indexing/review status */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => setActiveScreen('projects')}
          className="inline-flex items-center gap-1.5 hover:text-[var(--crs-text-primary)] whitespace-nowrap cursor-pointer"
        >
          <GitBranch className="w-3 h-3 text-[var(--crs-text-muted)]" />
          <span className="font-mono-code">{activeProject ? activeProject.name : 'No repository'}</span>
          {activeProject && (
            <>
              <span className="text-[var(--crs-text-muted)]">·</span>
              <span className="font-mono-code text-[var(--crs-text-muted)]">
                {activeProject.targetBranch}
              </span>
            </>
          )}
        </button>

        <span className="text-[var(--crs-border-strong)]" aria-hidden="true">
          |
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
            className="hover:text-[var(--crs-text-primary)] whitespace-nowrap truncate cursor-pointer"
          >
            Index:{' '}
            {activeProject.indexingStatus === 'stale' || activeProject.staleFilesCount > 0 ? (
              <span className="text-[var(--crs-warning)]">
                {activeProject.staleFilesCount} stale{' '}
                {activeProject.staleFilesCount === 1 ? 'file' : 'files'}
              </span>
            ) : (
              <span className="text-[var(--crs-success)]">Synced</span>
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

      {/* Right: Findings count, active AI model, density toggle, shortcuts */}
      <div className="flex items-center gap-3 shrink-0">
        <button
          type="button"
          onClick={() => setActiveScreen('workspace')}
          className="hover:text-[var(--crs-text-primary)] tabular-nums whitespace-nowrap cursor-pointer"
        >
          Open findings:{' '}
          <span className="text-[var(--crs-text-primary)] font-medium">
            {projectFindings.total}
          </span>
          {projectFindings.critical > 0 && (
            <span className="text-[var(--crs-error)]">
              {' '}({projectFindings.critical} critical)
            </span>
          )}
        </button>

        <span className="hidden md:inline text-[var(--crs-border-strong)]" aria-hidden="true">
          |
        </span>

        <button
          type="button"
          onClick={() => setActiveScreen('settings')}
          className="hidden md:inline-flex items-center gap-1.5 hover:text-[var(--crs-text-primary)] whitespace-nowrap cursor-pointer"
        >
          <Cpu className="w-3 h-3 text-[var(--crs-text-muted)]" />
          <span>{activeProvider.name}</span>
          <span className="text-[var(--crs-text-muted)]">·</span>
          <span className="font-mono-code">{activeProvider.selectedModel}</span>
          <span className="text-[var(--crs-text-muted)]">·</span>
          <span className="capitalize">{settings.reviewMode}</span>
        </button>

        <span className="hidden sm:inline text-[var(--crs-border-strong)]" aria-hidden="true">
          |
        </span>

        <button
          type="button"
          onClick={() =>
            updatePreferences({
              density: preferences.density === 'comfortable' ? 'compact' : 'comfortable',
            })
          }
          title="Toggle interface density"
          className="hidden sm:inline hover:text-[var(--crs-text-primary)] whitespace-nowrap cursor-pointer capitalize"
        >
          {preferences.density}
        </button>

        <button
          type="button"
          onClick={() => setShortcutsOpen(true)}
          aria-label="Open keyboard shortcuts"
          title="Keyboard shortcuts (?)"
          className="inline-flex items-center gap-1 hover:text-[var(--crs-text-primary)] whitespace-nowrap cursor-pointer"
        >
          <Keyboard className="w-3 h-3" />
          <span className="font-mono-code">?</span>
        </button>
      </div>
    </footer>
  );
};
