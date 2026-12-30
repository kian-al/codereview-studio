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

async function projectRequest(method: 'projects.inspect' | 'projects.register' | 'projects.list', params: Record<string, string>) {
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
