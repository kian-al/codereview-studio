import React from 'react';
import {
  BookOpen,
  Code2,
  FolderGit2,
  GitPullRequest,
  LayoutDashboard,
  Network,
  Settings,
  Shield,
} from 'lucide-react';
import { countFindingsBySeverity } from '../../core/reviewLogic';
import { useApp } from '../../state/AppContext';
import type { ScreenId } from '../../types/models';

interface NavItem {
  id: ScreenId;
  label: string;
  Icon: React.FC<{ className?: string }>;
  count?: number;
  emphasis?: 'error' | 'default';
}

export const Sidebar: React.FC = () => {
  const {
    activeScreen,
    setActiveScreen,
    preferences,
    pullRequests,
    findings,
    projects,
    rules,
    activeProject,
  } = useApp();

  const collapsed = preferences.sidebarCollapsed;

  const pendingPrCount = pullRequests.filter(
    (pr) => pr.status === 'pending' || pr.status === 'changes-requested' || pr.status === 'in-review'
  ).length;
  const openFindings = countFindingsBySeverity(findings);
  const securityCriticalHigh = findings.filter(
    (f) =>
      f.category === 'security' &&
      (f.severity === 'critical' || f.severity === 'high') &&
      f.status !== 'dismissed' &&
      f.status !== 'false-positive'
  ).length;
  const activeRulesCount = activeProject
    ? rules.filter((r) => r.projectId === activeProject.id && r.enabled).length
    : 0;

  const reviewItems: NavItem[] = [
    { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
    { id: 'inbox', label: 'Review Inbox', Icon: GitPullRequest, count: pendingPrCount },
    { id: 'workspace', label: 'Review Workspace', Icon: Code2, count: openFindings.total },
  ];

  const contextItems: NavItem[] = [
    { id: 'projects', label: 'Repositories', Icon: FolderGit2, count: projects.length },
    {
      id: 'intelligence',
      label: 'Project Intelligence',
      Icon: Network,
      count: activeProject && activeProject.staleFilesCount > 0 ? activeProject.staleFilesCount : undefined,
    },
    { id: 'rules', label: 'Project Rules', Icon: BookOpen, count: activeRulesCount },
    {
      id: 'security',
      label: 'Security Center',
      Icon: Shield,
      count: securityCriticalHigh,
      emphasis: securityCriticalHigh > 0 ? 'error' : 'default',
    },
  ];

  const projectInitial = activeProject ? activeProject.name.slice(0, 1).toUpperCase() : 'C';

  const renderNavButton = (item: NavItem) => {
    const active = activeScreen === item.id;
    const Icon = item.Icon;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setActiveScreen(item.id)}
        aria-current={active ? 'page' : undefined}
        title={item.label}
        className={`w-full h-8 px-2.5 flex items-center justify-between gap-2 rounded-[4px] text-[13px] transition-colors duration-150 cursor-pointer ${
          active
            ? 'bg-[var(--crs-active-row)] text-[var(--crs-text-primary)] font-semibold'
            : 'text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)]'
        }`}
      >
        <span className="inline-flex items-center gap-2.5 min-w-0">
          <Icon
            className={`w-4 h-4 shrink-0 ${
              active ? 'text-[var(--crs-accent)]' : 'text-[var(--crs-text-muted)]'
            }`}
          />
          <span className={collapsed ? 'sr-only' : 'sr-only md:not-sr-only md:truncate'}>{item.label}</span>
        </span>
        {!collapsed && item.count !== undefined && item.count > 0 && (
          <span
            className={`hidden md:inline text-[11.5px] font-mono-code tabular-nums shrink-0 ${
              item.emphasis === 'error'
                ? 'text-[var(--crs-error)] font-semibold'
                : active
                ? 'text-[var(--crs-accent)] font-medium'
                : 'text-[var(--crs-text-muted)]'
            }`}
          >
            {item.count}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside
      aria-label="Primary navigation"
      className={`${
        collapsed ? 'w-[52px]' : 'w-[52px] md:w-[244px]'
      } shrink-0 bg-[var(--crs-nav-bg)] border-r border-[var(--crs-border)] flex flex-col justify-between py-2.5 px-2 select-none transition-[width] duration-150`}
    >
      <div className="flex flex-col gap-3 min-h-0 overflow-y-auto">
        {/* Pajamas Super Sidebar Context Header */}
        <button
          type="button"
          onClick={() => setActiveScreen('projects')}
          title={activeProject ? `${activeProject.fullName} (${activeProject.targetBranch})` : 'Connect repository'}
          className="w-full p-1.5 rounded-[4px] flex items-center gap-2.5 text-left hover:bg-[var(--crs-hover)] transition-colors cursor-pointer"
        >
          <span
            aria-hidden="true"
            className="w-7 h-7 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] text-[var(--crs-text-primary)] font-display font-bold text-[12.5px] inline-flex items-center justify-center shrink-0"
          >
            {projectInitial}
          </span>
          <span className={collapsed ? 'sr-only' : 'sr-only md:hidden'}>
            {activeProject ? activeProject.name : 'Connect repository'}
          </span>
          {!collapsed && (
            <div className="hidden md:block min-w-0 flex-1">
              <div className="text-[12.5px] font-semibold text-[var(--crs-text-primary)] truncate leading-tight">
                {activeProject ? activeProject.name : 'Workspace'}
              </div>
              <div className="text-[11px] font-mono-code text-[var(--crs-text-muted)] truncate mt-0.5">
                {activeProject ? activeProject.targetBranch : 'No repo connected'}
              </div>
            </div>
          )}
        </button>

        <div className="border-t border-[var(--crs-border)]" />

        <nav className="flex flex-col gap-4">
          <div className="flex flex-col gap-0.5">
            {!collapsed && (
              <div className="hidden md:block px-2.5 pb-1 text-[11px] font-semibold text-[var(--crs-text-muted)]">
                Code Review
              </div>
            )}
            {reviewItems.map(renderNavButton)}
          </div>

          <div className="flex flex-col gap-0.5">
            {!collapsed && (
              <div className="hidden md:block px-2.5 pb-1 text-[11px] font-semibold text-[var(--crs-text-muted)]">
                Repository Context
              </div>
            )}
            {contextItems.map(renderNavButton)}
          </div>
        </nav>
      </div>

      <div className="pt-2.5 border-t border-[var(--crs-border)] flex flex-col gap-0.5">
        {renderNavButton({ id: 'settings', label: 'Providers & Settings', Icon: Settings })}
      </div>
    </aside>
  );
};
