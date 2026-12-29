import { isTauriRuntime } from './rpcClient.ts';

const faults = new Map<number, string>([
  [-32003, 'The sidecar is busy. Try again shortly.'],
  [-32098, 'The sidecar timed out. Retry the storage check.'],
  [-32099, 'The sidecar stopped. Retry to start a new session.'],
  [-32800, 'The storage request was cancelled.'],
  [-32601, 'The installed sidecar does not support this request.'],
  [-32602, 'The installed sidecar rejected the request.'],
  [-32603, 'The sidecar could not verify local storage.'],
]);

export class NativeStorageError extends Error {
  readonly code: number;
  constructor(reason: unknown) {
    const code = reason && typeof reason === 'object' && 'code' in reason &&
      typeof reason.code === 'number' && faults.has(reason.code) ? reason.code : -32603;
    super(faults.get(code));
    this.code = code;
  }
}

async function probe(method: 'system.health' | 'storage.status'): Promise<unknown> {
  try {
    // Desktop-only calls fail closed even if the bridge disappears between probes.
    const bridge = window.__TAURI_INTERNALS__;
    if (!bridge) throw new Error();
    return await bridge.invoke('rpc_call', { method, params: {} });
  } catch (reason) {
    throw new NativeStorageError(reason);
  }
}

export interface StorageStatus {
  readonly launchCount: number;
  readonly schemaVersion: number;
  readonly sqliteVersion: string;
}

function readLaunchCount(value: unknown): number {
  if (value && typeof value === 'object' && 'launchCount' in value
    && typeof value.launchCount === 'number' && Number.isSafeInteger(value.launchCount)
    && value.launchCount >= 1 && value.launchCount <= 0xffffffff) return value.launchCount;
  throw new Error('Invalid sidecar launch count');
}

export async function inspectNativeStorage(): Promise<StorageStatus> {
  if (!isTauriRuntime()) throw new Error('Native runtime required');
  const [health, storage] = await Promise.all([
    probe('system.health'), probe('storage.status'),
  ]);
  const launchCount = readLaunchCount(health);
  if (launchCount !== readLaunchCount(storage) || !storage || typeof storage !== 'object'
    || !('schemaVersion' in storage) || typeof storage.schemaVersion !== 'number'
    || !Number.isSafeInteger(storage.schemaVersion) || storage.schemaVersion < 1 || storage.schemaVersion > 0x7fffffff
    || !('sqliteVersion' in storage) || typeof storage.sqliteVersion !== 'string'
    || !/^\d{1,4}(?:\.\d{1,4}){2,3}$/.test(storage.sqliteVersion)) {
    throw new Error('Inconsistent native storage response');
  }
  return { launchCount, schemaVersion: storage.schemaVersion, sqliteVersion: storage.sqliteVersion };
}
