import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectNativeStorage } from '../src/services/nativeStorage.ts';

test('storage cannot fall back to HTTP', async t => {
  const request = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected HTTP'); });
  await assert.rejects(inspectNativeStorage(), /Native runtime required/);
  assert.equal(request.mock.callCount(), 0);
});

test('native status validates both replies and projects only allowed fields', async t => {
  const calls = [];
  const status = { launchCount: 2, schemaVersion: 1, sqliteVersion: '3.50.4', private: 'fixture' };
  globalThis.window = { __TAURI_INTERNALS__: { invoke: async (cmd, args) => {
    assert.equal(cmd, 'rpc_call');
    assert.deepEqual(args.params, {});
    calls.push(args.method);
    return args.method === 'system.health' ? { launchCount: 2 } : status;
  } } };
  t.after(() => { delete globalThis.window; });
  assert.deepEqual(await inspectNativeStorage(), { launchCount: 2, schemaVersion: 1, sqliteVersion: '3.50.4' });
  assert.deepEqual(calls, ['system.health', 'storage.status']);
  status.launchCount = 3;
  await assert.rejects(inspectNativeStorage());
  status.launchCount = 2;
  status.sqliteVersion = '3.50.4.1';
  assert.equal((await inspectNativeStorage()).sqliteVersion, '3.50.4.1');
  for (const bad of [0, -1, 0x80000000, 1.5]) {
    status.schemaVersion = bad;
    await assert.rejects(inspectNativeStorage());
  }
  status.schemaVersion = 1;
  status.sqliteVersion = 'not a version';
  await assert.rejects(inspectNativeStorage());
});
