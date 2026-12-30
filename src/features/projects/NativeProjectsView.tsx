import { useEffect, useState } from 'react';
import { FolderPlus } from 'lucide-react';
import { Button, EmptyState, GitHostBadge, Modal } from '../../components/ui/Primitives';
import { inspectNativeStorage } from '../../services/nativeStorage';
import {
  discardRepositorySelection, inspectRepository, listRepositories, pickNativeFolder, registerRepository, signalStorageReady,
  type RegisteredProject, type RepositoryPreview,
} from '../../services/rpcClient';
import { ProjectsHeader } from './ProjectsHeader';

type Pending = RepositoryPreview & { repoPath: string };

export default function NativeProjectsView() {
  const [projects, setProjects] = useState<RegisteredProject[]>([]);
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
        const rows = await listRepositories();
        if (!active) return;
        setProjects(rows);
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
      setProjects(rows => [saved, ...rows.filter(p => p.projectId !== saved.projectId)]);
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

  return <main className="h-dvh flex flex-col overflow-y-auto bg-[var(--crs-bg)] text-[var(--crs-text-primary)]">
    <ProjectsHeader subtitle="Manage local Git repositories and their saved commit references."
      actions={launch
        ? <Button variant="primary" size="sm" onClick={choose} disabled={busy}
            data-testid="choose-folder" data-launch-count={launch}>
            <FolderPlus className="size-4" /> Choose folder
          </Button>
        : <Button disabled={busy} onClick={() => { setBusy(true); retry(n => n + 1); }}>Retry</Button>} />
    <p role="status" data-testid="project-status" className="px-6 py-3 text-xs text-[var(--crs-text-secondary)]">{status}</p>
    {selected ? <div className="grid lg:grid-cols-12 border-t border-[var(--crs-border)]">
      <div className="lg:col-span-5 bg-[var(--crs-nav-bg)] divide-y divide-[var(--crs-border)]">
        {projects.map(p => <button key={p.projectId} type="button" aria-current={p === selected}
          onClick={() => select(p.projectId)}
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
      </article>
    </div> : launch && !busy && !pending && <section className="m-auto p-6 max-w-lg">
      <EmptyState title="No local repositories yet" description="Choose a Git repository to save its name, location and current commit on this device."
        actionLabel="Import Local Git Repository" onAction={choose} />
    </section>}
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
