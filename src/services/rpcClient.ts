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

export async function rpcCall<T = unknown>(
  method: string,
  params: Record<string, unknown> = {}
): Promise<T> {
  const id = nextRpcId++;

  if (isTauriRuntime() && window.__TAURI_INTERNALS__) {
    const raw = await window.__TAURI_INTERNALS__.invoke<string>('rpc_call', {
      method,
      paramsJson: JSON.stringify(params),
    });
    const parsed = JSON.parse(raw) as { result?: T; error?: { code: number; message: string } };
    if (parsed.error) {
      throw new Error(parsed.error.message || `RPC error ${parsed.error.code}`);
    }
    return parsed.result as T;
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
  return window.__TAURI_INTERNALS__.invoke<string | null>('pick_repository_folder');
}
