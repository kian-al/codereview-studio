/**
 * Unified JSON-RPC 2.0 transport for CodeReview Studio.
 *
 * - Inside the Tauri 2 native desktop runtime, invokes the Rust `rpc_call` command
 *   which communicates with the .NET 10 sidecar over stdio JSON-RPC 2.0.
 * - In local browser / Express dev runtime, sends JSON-RPC 2.0 requests to `POST /api/rpc`.
 */

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: TauriInternals;
  }
}

let nextRpcId = 1;

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && typeof window.__TAURI_INTERNALS__?.invoke === 'function';
}

// Native probes must never fall back to the development HTTP transport.
export async function nativeProbe(method: 'system.health' | 'storage.status'): Promise<unknown> {
  const bridge = window.__TAURI_INTERNALS__;
  if (!bridge) throw new Error('Native runtime required');
  return bridge.invoke('rpc_call', { method, params: {} });
}

export async function signalStorageReady(launchCount: number): Promise<void> {
  const bridge = window.__TAURI_INTERNALS__;
  if (!bridge) throw new Error('Native runtime required');
  await bridge.invoke('verification_ready', { launchCount });
}

export async function rpcCall<T = unknown>(
  method: string,
  params: Record<string, unknown> = {}
): Promise<T> {
  const id = nextRpcId++;

  if (isTauriRuntime() && window.__TAURI_INTERNALS__) {
    return window.__TAURI_INTERNALS__.invoke<T>('rpc_call', { method, params });
  }

  const response = await fetch('/api/rpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id,
      method,
      params,
    }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Backend HTTP ${response.status}: ${text || response.statusText}`);
  }

  const payload = (await response.json()) as {
    result?: T;
    error?: { code: number; message: string };
  };
  if (payload.error) {
    throw new Error(payload.error.message || `RPC error ${payload.error.code}`);
  }
  return payload.result as T;
}

export async function pickNativeFolder(): Promise<string | null> {
  if (!isTauriRuntime() || !window.__TAURI_INTERNALS__) {
    return null;
  }
  try {
    const value = await window.__TAURI_INTERNALS__.invoke<unknown>('pick_repository_folder');
    if (value === null) return null;
    if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)
        || !/^(?:\/(?!\/)|[A-Za-z]:[\\/])/.test(value)
        || value.split(/[\\/]/).includes('..')
        || (/^[A-Za-z]:/.test(value) && value.slice(2).includes(':'))) {
      throw new Error();
    }
    return value;
  } catch {
    throw new Error('Native folder selection failed.');
  }
}

export interface RepositoryPreview { name: string; headSha: string }
export interface RegisteredProject extends RepositoryPreview { projectId: string; description: string }

function validPreview(value: unknown): value is RepositoryPreview {
  return !!value && typeof value === 'object'
    && 'name' in value && typeof value.name === 'string' && value.name.length > 0
    && 'headSha' in value && typeof value.headSha === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value.headSha);
}

function validProject(value: unknown): value is RegisteredProject {
  return validPreview(value)
    && 'projectId' in value && typeof value.projectId === 'string' && value.projectId.length > 0
    && 'description' in value && typeof value.description === 'string' && value.description.length <= 256;
}

async function projectRequest(method: 'git.resolveBranch' | 'projects.updateBranch' | 'git.inspect' | 'projects.inspect' | 'projects.register' | 'projects.list' | 'workspace.bootstrap' | 'settings.update' | 'projects.updateInstructions', params: Record<string, string | number>) {
  const bridge = typeof window !== 'undefined' && window.__TAURI_INTERNALS__;
  if (!bridge) throw new Error('Native runtime required');
  return bridge.invoke('rpc_call', { method, params });
}

export async function inspectRepository(repoPath: string): Promise<RepositoryPreview> {
  const result = await projectRequest('projects.inspect', { repoPath });
  if (!validPreview(result)) throw new Error('Invalid repository metadata');
  return result;
}

export async function registerRepository(repoPath: string, headSha: string, description: string): Promise<RegisteredProject> {
  const result = await projectRequest('projects.register', { repoPath, headSha, description });
  if (!validProject(result) || result.headSha !== headSha) throw new Error('Invalid registration');
  return result;
}

export async function listRepositories(): Promise<RegisteredProject[]> {
  const result = await projectRequest('projects.list', {});
  if (!result || typeof result !== 'object' || !('projects' in result)
    || !Array.isArray(result.projects) || !result.projects.every(validProject)) throw new Error('Invalid project list');
  return result.projects;
}

export async function discardRepositorySelection(): Promise<void> {
  const bridge = window.__TAURI_INTERNALS__;
  if (!bridge) throw new Error('Native runtime required');
  await bridge.invoke<void>('discard_repository_selection', {});
}

export interface ReviewLimits { tokenBudget: number; maxConcurrency: number }
export interface WorkspaceProject extends RegisteredProject { instructions: string; targetBranch: string | null }

function validLimits(value: unknown): value is ReviewLimits {
  return !!value && typeof value === 'object'
    && 'tokenBudget' in value && typeof value.tokenBudget === 'number' && Number.isInteger(value.tokenBudget)
    && value.tokenBudget >= 1000 && value.tokenBudget <= 200000
    && 'maxConcurrency' in value && typeof value.maxConcurrency === 'number' && Number.isInteger(value.maxConcurrency)
    && value.maxConcurrency >= 1 && value.maxConcurrency <= 8;
}

export async function bootstrapWorkspace() {
  const summaries: WorkspaceProject[] = [];
  const seen = new Set<string>();
  let revision: string | undefined;
  let cursor: string | undefined;
  do {
    const page: unknown = await projectRequest('workspace.bootstrap', cursor ? {cursor, limit: 50} : {limit: 50});
    if (!page || typeof page !== 'object' || !('protocolVersion' in page) || page.protocolVersion !== '1.0'
      || !('revision' in page) || typeof page.revision !== 'string' || !/^(0|[1-9][0-9]{0,18})$/.test(page.revision)
      || (revision !== undefined && revision !== page.revision)
      || !('runtime' in page) || !page.runtime || typeof page.runtime !== 'object'
      || !('gitAvailable' in page.runtime) || typeof page.runtime.gitAvailable !== 'boolean'
      || !('gitVersion' in page.runtime) || !(page.runtime.gitVersion === null || typeof page.runtime.gitVersion === 'string' && /^\d+(?:\.\d+)+$/.test(page.runtime.gitVersion))
      || !('consents' in page) || !Array.isArray(page.consents) || page.consents.length !== 0
      || !('settings' in page) || !validLimits(page.settings)
      || !('summaries' in page) || !Array.isArray(page.summaries) || page.summaries.length > 50
      || !('nextCursor' in page)) throw new Error('Invalid workspace response');
    revision = page.revision;
    for (const item of page.summaries) {
      if (!validProject(item) || !('instructions' in item) || typeof item.instructions !== 'string'
        || !('targetBranch' in item) || !(item.targetBranch === null || validBranch(item.targetBranch))
        || item.instructions.length > 2000 || seen.has(item.projectId) || summaries.length >= 100)
        throw new Error('Invalid project summary');
      seen.add(item.projectId);
      summaries.push({...item, targetBranch: item.targetBranch, instructions: item.instructions});
    }
    if (page.nextCursor === null) return {
      revision, summaries, settings: page.settings,
      git: page.runtime.gitAvailable ? page.runtime.gitVersion || 'Available' : 'Unavailable',
    };
    if (!page.summaries.length || typeof page.nextCursor !== 'string' || !/^[a-f0-9]{32}$/.test(page.nextCursor) || page.nextCursor === cursor)
      throw new Error('Invalid workspace pagination');
    cursor = page.nextCursor;
  } while (true);
}

export async function updateLimits(limits: ReviewLimits) {
  if (!validLimits(limits)) throw new Error('Invalid limits');
  const saved = await projectRequest('settings.update', {...limits});
  if (!validLimits(saved) || saved.tokenBudget !== limits.tokenBudget || saved.maxConcurrency !== limits.maxConcurrency)
    throw new Error('Settings not confirmed');
  return saved;
}

export async function updateInstructions(projectId: string, instructions: string) {
  if (instructions.length > 2000) throw new Error('Instructions too long');
  const result = await projectRequest('projects.updateInstructions', {projectId, instructions});
  if (!result || typeof result !== 'object' || !('projectId' in result) || result.projectId !== projectId
    || !('instructions' in result) || result.instructions !== instructions) throw new Error('Instructions not confirmed');
}

export interface RepositoryHealth {
  projectId: string;
  headSha: string;
  branch: string | null;
  changed: boolean;
  targetBranch: string | null;
  targetSha: string | null;
}

export async function checkRepository(project: WorkspaceProject): Promise<RepositoryHealth> {
  const {projectId} = project;
  const result: unknown = await projectRequest('git.inspect', {projectId});
  if (!result || typeof result !== 'object' || Object.keys(result).length !== 6
    || !('targetBranch' in result) || result.targetBranch !== project.targetBranch
    || !('targetSha' in result) || !(result.targetSha === null || result.targetBranch !== null &&
      typeof result.targetSha === 'string' && /^[a-f0-9]{40}([a-f0-9]{24})?$/.test(result.targetSha))
    || !('projectId' in result) || result.projectId !== projectId
    || !('headSha' in result) || typeof result.headSha !== 'string' || !/^[a-f0-9]{40}([a-f0-9]{24})?$/.test(result.headSha)
    || !('branch' in result) || !(result.branch === null || typeof result.branch === 'string' && /^[A-Za-z0-9._/-]{1,255}$/.test(result.branch))
    || !('changed' in result) || result.changed !== (result.headSha !== project.headSha))
    throw new Error('Invalid repository status');
  return {projectId, headSha: result.headSha, branch: result.branch, changed: result.changed,
    targetBranch: project.targetBranch, targetSha: result.targetSha};
}

function validBranch(branch: unknown): branch is string {
  return typeof branch === 'string' && /^[A-Za-z0-9._/-]{1,255}$/.test(branch)
    && !branch.startsWith('-') && !branch.includes('..')
    && branch.split('/').every(part => part && !part.startsWith('.') && !part.endsWith('.') && !part.endsWith('.lock'));
}

export function resolveBranch(projectId: string, branch: string) {
  return branchRequest('git.resolveBranch', projectId, branch);
}

export function updateBranch(projectId: string, branch: string) {
  return branchRequest('projects.updateBranch', projectId, branch);
}

async function branchRequest(method: 'git.resolveBranch' | 'projects.updateBranch', projectId: string, branch: string) {
  if (!validBranch(branch)) throw new Error('Invalid local branch');
  const result: unknown = await projectRequest(method, {projectId, branch});
  if (!result || typeof result !== 'object' || Object.keys(result).length !== 3
    || !('projectId' in result) || result.projectId !== projectId
    || !('branch' in result) || result.branch !== branch
    || !('headSha' in result) || typeof result.headSha !== 'string' || !/^[a-f0-9]{40}([a-f0-9]{24})?$/.test(result.headSha))
    throw new Error('Branch not confirmed');
  return {projectId, branch, headSha: result.headSha};
}
