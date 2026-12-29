import React, { useState } from 'react';
import {
  CheckCircle2,
  FolderOpen,
  FolderPlus,
  GitBranch,
  GitCommitHorizontal,
  RefreshCw,
} from 'lucide-react';
import { countFindingsBySeverity } from '../../core/reviewLogic';
import { isTauriRuntime, pickNativeFolder } from '../../services/rpcClient';
import { useApp } from '../../state/AppContext';
import type { GitHost } from '../../types/models';
import {
  AlertBanner,
  Button,
  EmptyState,
  GitHostBadge,
  Modal,
  PageHeader,
  ProgressBar,
} from '../../components/ui/Primitives';

export const ProjectsView: React.FC = () => {
  const {
    workspaceMode,
    projects,
    activeProject,
    setActiveProjectId,
    findings,
    pullRequests,
    addProject,
    importLocalProject,
    createAndImportFixtureRepo,
    refreshProjectDiff,
    syncRemoteProject,
    updateProjectBranch,
    triggerProjectReindex,
    indexingSimulation,
    setActiveScreen,
    pushToast,
  } = useApp();

  const [selectedId, setSelectedId] = useState<string>(activeProject?.id ?? '');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [syncingRemote, setSyncingRemote] = useState(false);

  // Add project form state
  const [localRepoPath, setLocalRepoPath] = useState('');
  const [repoName, setRepoName] = useState('');
  const [orgName, setOrgName] = useState('meridian-fin');
  const [host, setHost] = useState<GitHost>('local');
  const [repoUrl, setRepoUrl] = useState('');
  const [language, setLanguage] = useState('TypeScript');
  const [framework, setFramework] = useState('Node.js / Fastify');
  const [targetBranch, setTargetBranch] = useState('main');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  const selectedProject =
    projects.find((p) => p.id === selectedId) ?? activeProject ?? projects[0] ?? null;

  const projectFindings = countFindingsBySeverity(
    selectedProject ? findings.filter((f) => f.projectId === selectedProject.id) : []
  );
  const projectPrCount = selectedProject
    ? pullRequests.filter((pr) => pr.projectId === selectedProject.id).length
    : 0;
  const isIndexingSelected = selectedProject
    ? indexingSimulation?.projectId === selectedProject.id
    : false;

  const handleBrowseFolder = async () => {
    const picked = await pickNativeFolder();
    if (picked) {
      setLocalRepoPath(picked);
      setFormError('');
    }
  };

  const handleAddProject = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (workspaceMode === 'live') {
      const targetPath = localRepoPath.trim();
      if (!targetPath) {
        setFormError('Enter an absolute local path to a Git repository on disk.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await importLocalProject(targetPath, description.trim() || undefined);
        setSelectedId(res.projectId);
        setAddModalOpen(false);
        setLocalRepoPath('');
        setDescription('');
      } catch (err) {
        setFormError(err instanceof Error ? err.message : String(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const trimmedName = repoName.trim();
    if (trimmedName.length < 2) {
      setFormError('Repository name must be at least 2 characters.');
      return;
    }
    const cleanUrl =
      repoUrl.trim() ||
      (host === 'local'
        ? `/Users/dev/repos/${trimmedName}`
        : `https://${host}.com/${orgName.trim() || 'workspace'}/${trimmedName}`);

    const created = await addProject({
      name: trimmedName,
      fullName: `${orgName.trim() || 'workspace'}/${trimmedName}`,
      host,
      repoUrl: cleanUrl,
      language,
      framework,
      targetBranch: targetBranch.trim() || 'main',
      description: description.trim(),
    });
    if (created) {
      setSelectedId(created.id);
      pushToast(`Added project ${created.fullName} (Demo Mode).`, 'success');
    }
    setAddModalOpen(false);
    setRepoName('');
    setRepoUrl('');
    setDescription('');
  };

  const handleCreateFixture = async () => {
    try {
      const res = await createAndImportFixtureRepo();
      setSelectedId(res.projectId);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : String(err), 'error');
    }
  };

  return (
    <div className="h-full flex flex-col bg-[var(--crs-bg)] overflow-hidden">
      {/* Pajamas Page Header */}
      <div className="px-6 py-4 bg-[var(--crs-surface)] border-b border-[var(--crs-border)] shrink-0">
        <PageHeader
          breadcrumbs={['Workspace', 'Projects']}
          title="Projects"
          subtitle="Manage connected GitHub, GitLab, and local Git repositories, target branches, and SQLite index state."
          bordered={false}
          actions={
            <>
              {workspaceMode === 'live' && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!!indexingSimulation}
                  onClick={() => void handleCreateFixture()}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${indexingSimulation ? 'animate-spin' : ''}`} />
                  <span>Create Local Fixture Repo</span>
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={() => setAddModalOpen(true)}>
                <FolderPlus className="w-3.5 h-3.5" />
                <span>{workspaceMode === 'live' ? 'Import Local Repo' : 'Add Project'}</span>
              </Button>
            </>
          }
        />
      </div>

      {/* Empty State or Split Master-Detail */}
      {!selectedProject ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-lg w-full space-y-4">
            <EmptyState
              title="No Git repositories connected in SQLite"
              description="Import an existing local Git checkout on disk, or create the real on-disk local fixture Git repository to test incremental indexing, rule discovery, and security analysis."
              actionLabel="Import Local Git Repository"
              onAction={() => setAddModalOpen(true)}
            />
            {workspaceMode === 'live' && (
              <div className="flex justify-center">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!!indexingSimulation}
                  onClick={() => void handleCreateFixture()}
                >
                  Create & Index Local Fixture Git Repo
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Project List */}
          <div className="lg:col-span-5 border-r border-[var(--crs-border)] overflow-y-auto bg-[var(--crs-nav-bg)] divide-y divide-[var(--crs-border)]">
            {projects.map((proj) => {
              const isSelected = proj.id === selectedProject.id;
              const isActive = proj.id === activeProject?.id;
              return (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => setSelectedId(proj.id)}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`w-full px-4 py-3.5 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--crs-active-row)] shadow-[inset_2px_0_0_var(--crs-accent)]'
                      : 'hover:bg-[var(--crs-hover)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <GitHostBadge host={proj.host} showLabel={false} />
                      <span className="text-[13px] font-semibold text-[var(--crs-text-primary)] truncate">
                        {proj.name}
                      </span>
                      {isActive && (
                        <span className="text-[11px] text-[var(--crs-accent)] font-medium shrink-0">
                          · Active
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-[11.5px] font-medium shrink-0 ${
                        proj.indexingStatus === 'stale' || proj.staleFilesCount > 0
                          ? 'text-[var(--crs-warning)]'
                          : proj.indexingStatus === 'indexing'
                          ? 'text-[var(--crs-accent)]'
                          : 'text-[var(--crs-success)]'
                      }`}
                    >
                      {proj.indexingStatus === 'stale' || proj.staleFilesCount > 0
                        ? `${proj.staleFilesCount} stale`
                        : proj.indexingStatus === 'indexing'
                        ? `Indexing ${proj.indexingProgress}%`
                        : 'Indexed'}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center gap-2 text-[11.5px] text-[var(--crs-text-secondary)]">
                    <span>{proj.language}</span>
                    <span aria-hidden="true">·</span>
                    <span>{proj.framework}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-code text-[11px]">{proj.targetBranch}</span>
                  </div>

                  <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--crs-text-muted)] font-mono-code tabular-nums">
                    <span>Commit {proj.lastIndexedCommit}</span>
                    <span>Synced {proj.lastIndexedAt}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Project Configuration & Details */}
          <div className="lg:col-span-7 overflow-y-auto p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--crs-border)]">
              <div className="flex-1 min-w-[220px]">
                <div className="flex items-center gap-2 text-[12px]">
                  <GitHostBadge host={selectedProject.host} />
                  <span className="text-[var(--crs-text-muted)]">/</span>
                  <span className="font-mono-code text-[var(--crs-text-secondary)] truncate">
                    {selectedProject.fullName}
                  </span>
                </div>
                <h2 className="text-[18px] font-semibold text-[var(--crs-text-primary)] mt-1">
                  {selectedProject.name}
                </h2>
                <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-1 leading-relaxed">
                  {selectedProject.description}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {selectedProject.id !== activeProject?.id && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setActiveProjectId(selectedProject.id);
                      pushToast(`Switched active project to ${selectedProject.name}.`, 'info');
                    }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Set active</span>
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => triggerProjectReindex(selectedProject.id)}
                  disabled={!!indexingSimulation}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isIndexingSelected ? 'animate-spin' : ''}`}
                  />
                  <span>Incremental Re-index</span>
                </Button>
              </div>
            </div>

            {isIndexingSelected && indexingSimulation && (
              <AlertBanner tone="info" title={indexingSimulation.stageLabel}>
                <div className="mt-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[11.5px] font-mono-code tabular-nums">
                    <span>Indexing repository into SQLite</span>
                    <span className="text-[var(--crs-accent)] font-medium">
                      {indexingSimulation.progress}%
                    </span>
                  </div>
                  <ProgressBar label="Indexing progress" value={indexingSimulation.progress} />
                </div>
              </AlertBanner>
            )}

            {/* Key Stats Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--crs-border)] overflow-hidden">
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--crs-text-secondary)]">Indexed Files</div>
                <div className="text-[19px] font-semibold font-display tabular-nums text-[var(--crs-text-primary)] mt-1">
                  {selectedProject.indexedFilesCount}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--crs-text-secondary)]">Code Symbols</div>
                <div className="text-[19px] font-semibold font-display tabular-nums text-[var(--crs-text-primary)] mt-1">
                  {selectedProject.symbolsCount.toLocaleString()}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--crs-text-secondary)]">Active PRs / MRs</div>
                <div className="text-[19px] font-semibold font-display tabular-nums text-[var(--crs-text-primary)] mt-1">
                  {projectPrCount}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-[11.5px] text-[var(--crs-text-secondary)]">Open Findings</div>
                <div className="text-[19px] font-semibold font-display tabular-nums text-[var(--crs-text-primary)] mt-1">
                  {projectFindings.total}
                </div>
              </div>
            </div>

            {/* Repository Configuration */}
            <section className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
              <div className="px-4 py-2.5 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)]">
                <h3 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                  Repository Configuration
                </h3>
              </div>

              <div className="p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="target-branch-select"
                      className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                    >
                      Target Base Branch
                    </label>
                    <div className="flex items-center gap-2">
                      <GitBranch className="w-3.5 h-3.5 text-[var(--crs-text-muted)] shrink-0" />
                      <select
                        id="target-branch-select"
                        value={selectedProject.targetBranch}
                        onChange={(e) => updateProjectBranch(selectedProject.id, e.target.value)}
                        className="h-8 flex-1 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12.5px] font-mono-code text-[var(--crs-text-primary)]"
                      >
                        {selectedProject.availableBranches.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <div className="text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1">
                      Last Indexed Commit
                    </div>
                    <div className="h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border)] flex items-center justify-between text-[12px] font-mono-code">
                      <span className="inline-flex items-center gap-1.5 text-[var(--crs-text-primary)]">
                        <GitCommitHorizontal className="w-3.5 h-3.5 text-[var(--crs-text-muted)]" />
                        {selectedProject.lastIndexedCommit}
                      </span>
                      <span className="text-[var(--crs-text-muted)] truncate max-w-[140px]">
                        {selectedProject.lastIndexedAt}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1">
                      {selectedProject.localPath ? 'Local Git Path' : 'Repository Location'}
                    </div>
                    <div className="h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border)] flex items-center text-[12px] font-mono-code text-[var(--crs-text-secondary)] truncate">
                      {selectedProject.localPath ?? selectedProject.repoUrl}
                    </div>
                  </div>

                  <div>
                    <div className="text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1">
                      Detected Stack
                    </div>
                    <div className="h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border)] flex items-center text-[12px] text-[var(--crs-text-primary)]">
                      {selectedProject.language} · {selectedProject.framework}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--crs-border)] flex flex-wrap items-center gap-2">
                  {workspaceMode === 'live' && selectedProject.localPath && (
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        void refreshProjectDiff(selectedProject.id).catch((err) =>
                          pushToast(err instanceof Error ? err.message : String(err), 'error')
                        );
                      }}
                    >
                      Refresh Local Git Diff
                    </Button>
                  )}
                  {workspaceMode === 'live' && selectedProject.host !== 'local' && (
                    <Button
                      variant="secondary"
                      size="xs"
                      disabled={syncingRemote}
                      onClick={() => {
                        setSyncingRemote(true);
                        void syncRemoteProject(selectedProject.id)
                          .catch((err) =>
                            pushToast(err instanceof Error ? err.message : String(err), 'error')
                          )
                          .finally(() => setSyncingRemote(false));
                      }}
                    >
                      {syncingRemote ? 'Syncing Remote…' : 'Sync Remote PRs/MRs'}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => {
                      setActiveProjectId(selectedProject.id);
                      setActiveScreen('intelligence');
                    }}
                  >
                    Inspect Project Intelligence
                  </Button>
                  <Button
                    variant="secondary"
                    size="xs"
                    onClick={() => {
                      setActiveProjectId(selectedProject.id);
                      setActiveScreen('rules');
                    }}
                  >
                    Manage Project Rules
                  </Button>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Add / Import Project Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title={workspaceMode === 'live' ? 'Import Local Git Repository' : 'Add Repository Project (Demo Mode)'}
        subtitle={
          workspaceMode === 'live'
            ? 'Provide an existing local Git checkout directory. CodeReview Studio will inspect Git metadata, discover repository rules, and build a SQLite symbol & dependency index.'
            : 'Configure a simulated repository in Demo Mode.'
        }
      >
        <form onSubmit={(e) => void handleAddProject(e)} className="space-y-3.5">
          {formError && <AlertBanner tone="error">{formError}</AlertBanner>}

          {workspaceMode === 'live' ? (
            <>
              <div>
                <label
                  htmlFor="import-local-path"
                  className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                >
                  Local Git Repository Path
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="import-local-path"
                    type="text"
                    value={localRepoPath}
                    onChange={(e) => {
                      setLocalRepoPath(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="/path/to/your/git-repository"
                    className="flex-1 h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12.5px] font-mono-code text-[var(--crs-text-primary)]"
                  />
                  {isTauriRuntime() && (
                    <Button variant="secondary" size="sm" onClick={() => void handleBrowseFolder()}>
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Browse…</span>
                    </Button>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="add-proj-desc"
                  className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                >
                  Description (optional)
                </label>
                <input
                  id="add-proj-desc"
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief architectural purpose of this repository"
                  className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12.5px] text-[var(--crs-text-primary)]"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <span className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1.5">
                  Repository Source
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['github', 'gitlab', 'local'] as GitHost[]).map((h) => (
                    <button
                      key={h}
                      type="button"
                      onClick={() => setHost(h)}
                      className={`h-8 px-2.5 rounded-[4px] border flex items-center justify-center cursor-pointer transition-colors ${
                        host === h
                          ? 'bg-[var(--crs-active-row)] border-[var(--crs-accent-border)]'
                          : 'bg-[var(--crs-bg)] border-[var(--crs-border-strong)] hover:bg-[var(--crs-hover)]'
                      }`}
                    >
                      <GitHostBadge host={h} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="add-proj-org"
                    className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                  >
                    Organization / Namespace
                  </label>
                  <input
                    id="add-proj-org"
                    type="text"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12.5px] text-[var(--crs-text-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="add-proj-name"
                    className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                  >
                    Repository Name
                  </label>
                  <input
                    id="add-proj-name"
                    type="text"
                    value={repoName}
                    onChange={(e) => {
                      setRepoName(e.target.value);
                      if (formError) setFormError('');
                    }}
                    placeholder="billing-ledger-core"
                    className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12.5px] text-[var(--crs-text-primary)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="add-proj-url"
                  className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                >
                  {host === 'local' ? 'Local Directory Path' : 'Repository URL (optional)'}
                </label>
                <input
                  id="add-proj-url"
                  type="text"
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12.5px] font-mono-code text-[var(--crs-text-primary)]"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="add-proj-lang"
                    className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                  >
                    Language
                  </label>
                  <select
                    id="add-proj-lang"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="w-full h-8 px-2 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12px] text-[var(--crs-text-primary)]"
                  >
                    <option value="TypeScript">TypeScript</option>
                    <option value="Go">Go</option>
                    <option value="Python">Python</option>
                    <option value="Rust">Rust</option>
                    <option value="Java">Java</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="add-proj-fw"
                    className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                  >
                    Framework
                  </label>
                  <input
                    id="add-proj-fw"
                    type="text"
                    value={framework}
                    onChange={(e) => setFramework(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12px] text-[var(--crs-text-primary)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="add-proj-branch"
                    className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                  >
                    Target Branch
                  </label>
                  <input
                    id="add-proj-branch"
                    type="text"
                    value={targetBranch}
                    onChange={(e) => setTargetBranch(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12px] font-mono-code text-[var(--crs-text-primary)]"
                  />
                </div>
              </div>
            </>
          )}

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-[var(--crs-border)]">
            <Button variant="ghost" size="sm" onClick={() => setAddModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" disabled={submitting}>
              {submitting ? 'Indexing Repository…' : 'Connect & Index Project'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
