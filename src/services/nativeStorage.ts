import { isTauriRuntime, rpcCall } from './rpcClient.ts';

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
    rpcCall<unknown>('system.health'), rpcCall<unknown>('storage.status'),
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
