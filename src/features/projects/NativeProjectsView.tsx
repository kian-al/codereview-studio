import { useEffect, useState } from 'react';
import { FolderPlus } from 'lucide-react';
import { Button, EmptyState, GitHostBadge, Modal } from '../../components/ui/Primitives';
import { inspectNativeStorage } from '../../services/nativeStorage';
import {
  discardRepositorySelection, inspectRepository, bootstrapWorkspace, updateInstructions, updateLimits, pickNativeFolder, registerRepository, signalStorageReady,
  updateBranch, checkRepository, type RepositoryHealth, type ReviewLimits, type WorkspaceProject, type RepositoryPreview,
} from '../../services/rpcClient';
import { ProjectsHeader } from './ProjectsHeader';

type Pending = RepositoryPreview & { repoPath: string };

export default function NativeProjectsView() {
  const [projects, setProjects] = useState<WorkspaceProject[]>([]);
  const [branchTip, setBranchTip] = useState<{projectId: string; headSha: string}>();
  const [health, setHealth] = useState<RepositoryHealth>();
  const [limits, setLimits] = useState<ReviewLimits>();
  const [editing, setEditing] = useState(false);
  const [limitsError, setLimitsError] = useState(false);
  const [git, setGit] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [selectedId, select] = useState('');
  const [pending, setPending] = useState<Pending>();
  const [description, describe] = useState('');
  const [cancelFailed, setCancelFailed] = useState(false);
  const [busy, setBusy] = useState(true);
  const [status, report] = useState('Loading local projects…');
  const [launch, setLaunch] = useState<number>();
  const [attempt, retry] = useState(0);
  const selected = projects.find(p => p.projectId === selectedId) ?? projects[0];

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const storage = await inspectNativeStorage();
        const workspace = await bootstrapWorkspace();
        if (!active) return;
        setProjects(workspace.summaries);
        setLimits(workspace.settings);
        setGit(workspace.git);
        setLaunch(storage.launchCount);
        report('Local workspace ready.');
      } catch {
        if (active) report('Unable to open the local workspace. Check the sidecar installation.');
      } finally {
        if (active) setBusy(false);
      }
    }
    void restore();
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    if (launch) void signalStorageReady(launch).catch(() => report('Could not signal desktop readiness.'));
  }, [launch]);

  async function choose() {
    setBusy(true);
    report('Waiting for selection…');
    try {
      const repoPath = await pickNativeFolder();
      if (!repoPath) return report('Selection cancelled.');
      report('Validating repository…');
      const preview = await inspectRepository(repoPath);
      describe('');
      setPending({name: preview.name, headSha: preview.headSha, repoPath});
      report('Review the repository before importing.');
    } catch {
      report('Choose the root of a local Git repository with a committed HEAD.');
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!pending || busy || cancelFailed) return;
    setBusy(true);
    try {
      const saved = await registerRepository(pending.repoPath, pending.headSha, description.trim());
      setProjects(rows => [
        {...saved, targetBranch: rows.find(p => p.projectId === saved.projectId)?.targetBranch ?? null,
          instructions: rows.find(p => p.projectId === saved.projectId)?.instructions ?? ''},
        ...rows.filter(p => p.projectId !== saved.projectId),
      ]);
      setHealth(undefined);
      select(saved.projectId);
      report(projects.some(p => p.projectId === saved.projectId)
        ? 'Project settings and commit updated locally.' : 'Project saved locally.');
    } catch {
      report('Could not confirm the import. Reopen Projects to check for changes and select the repository again.');
    } finally {
      setPending(undefined);
      setBusy(false);
    }
  }

  async function cancel() {
    if (!pending || busy) return;
    setBusy(true);
    try {
      await discardRepositorySelection();
      setCancelFailed(false);
      setPending(undefined);
      describe('');
      report('Import cancelled.');
    } catch {
      setCancelFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function check() {
    if (!selected || busy) return;
    setHealth(undefined);
    setBusy(true);
    report('Checking local repository...');
    try {
      setHealth(await checkRepository(selected));
      report('Repository checked locally.');
    } catch {
      report('Could not verify the repository. Check its location and saved commit.');
    } finally {
      setBusy(false);
    }
  }

  async function saveBranch(branch: string) {
    if (!selected || busy) return;
    setBusy(true);
    setBranchTip(undefined);
    try {
      const saved = await updateBranch(selected.projectId, branch);
      setProjects(rows => rows.map(row => row.projectId === saved.projectId ? {...row, targetBranch: saved.branch} : row));
      setHealth(undefined);
      setBranchTip(saved);
      report('Review branch saved locally.');
    } catch {
      report('Review branch could not be saved. Check that the local branch exists and has a valid name.');
    } finally {
      setBusy(false);
    }
  }

  async function saveInstructions() {
    if (!selected || busy) return;
    const id = selected.projectId;
    const text = drafts[id] ?? selected.instructions;
    setBusy(true);
    try {
      await updateInstructions(id, text);
      setProjects(rows => rows.map(row => row.projectId === id ? {...row, instructions: text} : row));
      report('Project instructions saved locally.');
    } catch {
      report('Instructions could not be saved. Check the text for sensitive information.');
    } finally {
      setBusy(false);
    }
  }

  async function saveLimits(form: HTMLFormElement) {
    if (busy) return;
    const fields = new FormData(form);
    setBusy(true);
    try {
      setLimits(await updateLimits({
        tokenBudget: Number(fields.get('budget')),
        maxConcurrency: Number(fields.get('concurrency')),
      }));
      setEditing(false);
      report('Review limits saved locally.');
    } catch {
      setLimitsError(true);
    } finally {
      setBusy(false);
    }
  }

  const fieldClass = 'block mt-1 w-full rounded border border-[var(--crs-border-strong)] bg-[var(--crs-surface)] p-2';
  return <main className="h-dvh flex flex-col overflow-y-auto bg-[var(--crs-bg)] text-[var(--crs-text-primary)]">
    <ProjectsHeader subtitle="Manage local Git repositories and their saved commit references."
      actions={launch
        ? <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--crs-text-secondary)]" data-testid="git-status">Git {git}</span>
          <Button size="sm" disabled={busy} data-testid="review-limits"
            onClick={() => { setLimitsError(false); setEditing(true); }}>Review limits</Button>
          <Button variant="primary" size="sm" onClick={choose} disabled={busy}
            data-testid="choose-folder" data-launch-count={launch}>
            <FolderPlus className="size-4" /> Choose folder
          </Button>
        </div>
        : <Button disabled={busy} onClick={() => { setBusy(true); retry(n => n + 1); }}>Retry</Button>} />
    <p role="status" data-testid="project-status" className="px-6 py-3 text-xs text-[var(--crs-text-secondary)]">{status}</p>
    {selected ? <div className="grid lg:grid-cols-12 border-t border-[var(--crs-border)]">
      <div className="lg:col-span-5 bg-[var(--crs-nav-bg)] divide-y divide-[var(--crs-border)]">
        {projects.map(p => <button key={p.projectId} type="button" aria-current={p === selected}
          disabled={busy} onClick={() => { setHealth(undefined); select(p.projectId); report('Local workspace ready.'); }}
          className="flex items-center gap-2 w-full px-4 py-3.5 text-left hover:bg-[var(--crs-hover)] aria-current:bg-[var(--crs-active-row)]">
          <GitHostBadge host="local" showLabel={false} />
          <span className="truncate text-[13px] font-semibold">{p.name}</span>
          <code className="ml-auto text-xs">{p.headSha.slice(0, 8)}</code>
        </button>)}
      </div>
      <article data-testid="project-card" data-project-id={selected.projectId}
        className="lg:col-span-7 bg-[var(--crs-surface)] p-6 space-y-3 break-all">
        <GitHostBadge host="local" />
        <h2 data-testid="project-name" className="font-semibold text-lg">{selected.name}</h2>
        <p data-testid="saved-description" className="text-sm">{selected.description}</p>
        <h3 className="text-sm font-semibold">Commit at import</h3>
        <code data-testid="project-sha" className="text-xs">{selected.headSha}</code>
        <div>
          <Button size="sm" disabled={busy} data-testid="check-repository" onClick={check}>Check repository</Button>
          {health && health.projectId === selected.projectId && <div className="mt-2 text-sm" data-testid="repository-health"
            data-changed={health.changed} data-head-sha={health.headSha}>
            <p>{health.changed ? 'HEAD differs from the imported commit.' : 'HEAD matches the imported commit.'}</p>
            {health.targetBranch && (health.targetSha
              ? <p>Review target {health.targetBranch} <code data-testid="review-tip" className="text-xs">{health.targetSha}</code></p>
              : <p role="status">Saved review branch unavailable.</p>)}
            <p>{health.branch ?? 'Detached HEAD'} <code className="text-xs">{health.headSha}</code></p>
          </div>}
        </div>
        <form key={selected.projectId} className="space-y-2" onSubmit={event => {
          event.preventDefault();
          void saveBranch(String(new FormData(event.currentTarget).get('branch')));
        }}>
          <label className="block text-sm font-semibold">Local review branch
            <input data-testid="target-branch" className={fieldClass + ' font-normal'} name="branch"
              defaultValue={selected.targetBranch ?? ''} required disabled={busy} maxLength={255} autoComplete="off" />
          </label>
          <p className="text-sm break-all">Saved branch <code data-testid="saved-branch"
            data-head-sha={branchTip?.projectId === selected.projectId ? branchTip.headSha : undefined}>
            {selected.targetBranch ?? 'None'}</code>. Saving leaves your checkout unchanged.</p>
          <Button type="submit" size="sm" data-testid="save-branch" disabled={busy}>Save branch</Button>
        </form>
        <label className="block text-sm font-semibold">Project instructions
          <textarea data-testid="project-instructions" className={fieldClass + ' font-normal'} rows={4}
            disabled={busy} maxLength={2000} value={drafts[selected.projectId] ?? selected.instructions}
            onChange={e => setDrafts({...drafts, [selected.projectId]: e.currentTarget.value})} />
        </label>
        <p className="text-xs text-[var(--crs-text-secondary)]">Saved locally for this project. Leave out credentials.</p>
        <Button data-testid="save-instructions" size="sm" disabled={busy} onClick={saveInstructions}>
          Save instructions
        </Button>
      </article>
    </div> : launch && !busy && !pending && <section className="m-auto p-6 max-w-lg">
      <EmptyState title="No local repositories yet" description="Choose a Git repository to save its name, location and current commit on this device."
        actionLabel="Import Local Git Repository" onAction={choose} />
    </section>}
    {limits && editing && <Modal open title="Review limits" onClose={() => { if (!busy) setEditing(false); }}>
      <form className="space-y-4 text-sm" onSubmit={e => { e.preventDefault(); void saveLimits(e.currentTarget); }}>
        <p>These limits apply to this workspace. Saving them does not start a review or send data.</p>
        <label className="block">Token budget (1,000 to 200,000)
          <input className={fieldClass} type="number" required name="budget" min={1000} max={200000}
            data-testid="token-budget" defaultValue={limits.tokenBudget} disabled={busy} />
        </label>
        <label className="block">Concurrent reviews (1 to 8)
          <input className={fieldClass} type="number" required name="concurrency" min={1} max={8}
            data-testid="max-concurrency" defaultValue={limits.maxConcurrency} disabled={busy} />
        </label>
        {limitsError && <p role="alert">Unable to save review limits. Check the values and retry.</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" disabled={busy} onClick={() => setEditing(false)}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy} data-testid="save-limits">Save limits</Button>
        </div>
      </form>
    </Modal>}
    <Modal open={!!pending} title="Import local repository" onClose={cancel}>
      <div className="space-y-4 text-sm">
        <h3 data-testid="pending-name" className="font-semibold break-all">{pending?.name}</h3>
        <p className="break-all">{pending?.repoPath}</p>
        <code data-testid="pending-sha" className="break-all text-xs">{pending?.headSha}</code>
        <label className="block">Description (optional)
          <input data-testid="project-description" className="block mt-1 p-2 w-full rounded border border-[var(--crs-border-strong)]"
            value={description} maxLength={256} disabled={busy || cancelFailed} onChange={e => describe(e.target.value)} />
        </label>
        {cancelFailed && <p role="alert">Unable to clear the folder selection. Retry Cancel or quit the app.</p>}
        <p>Importing again replaces the saved commit and description for this repository. No source files are uploaded.</p>
        <div className="flex justify-end gap-2">
          <Button data-testid="cancel-import" onClick={cancel} disabled={busy}>Cancel</Button>
          <Button data-testid="confirm-import" variant="primary" onClick={save} disabled={busy || cancelFailed}>Confirm import</Button>
        </div>
      </div>
    </Modal>
  </main>;
}
