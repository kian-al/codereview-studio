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

test('native failures retain only safe structured codes and never retry over HTTP', async t => {
  const request = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected HTTP'); });
  t.after(() => { delete globalThis.window; });
  for (const code of [-32003, -32098, -32099, -32800, 42]) {
    globalThis.window = { __TAURI_INTERNALS__: { invoke: async () => {
      throw { code, message: 'private-marker', data: 'private-marker' };
    } } };
    await assert.rejects(inspectNativeStorage(), error => {
      assert.equal(error.code, code === 42 ? -32603 : code);
      assert.doesNotMatch(String(error) + JSON.stringify(error), /private-marker/);
      return true;
    });
  }
  assert.equal(request.mock.callCount(), 0);
});

test('folder chooser uses the native command only and masks errors', async t => {
  const { pickNativeFolder } = await import('../src/services/rpcClient.ts');
  assert.equal(await pickNativeFolder(), null);
  const request = t.mock.method(globalThis, 'fetch', () => { throw Error('unexpected HTTP'); });
  const calls = [];
  let reply = null;
  globalThis.window = { __TAURI_INTERNALS__: { invoke: async (...args) => {
    calls.push(args);
    if (reply instanceof Error) throw reply;
    return reply;
  } } };
  t.after(() => { delete globalThis.window; });
  for (reply of [null, '/tmp/project', 'C:\\Users\\fixture\\project']) {
    assert.equal(await pickNativeFolder(), reply);
  }
  for (reply of ['\\\\server\\share', '//server/share', '/tmp/../other', 'C:\\repo\\..\\else', 'C:\\repo:stream', undefined, '../relative', '/tmp/\0bad', {}, new Error('private-path')]) {
    await assert.rejects(pickNativeFolder(), { message: 'Native folder selection failed.' });
  }
  assert.equal(calls.length, 13);
  for (const args of calls) assert.deepEqual(args, ['pick_repository_folder']);
  assert.equal(request.mock.callCount(), 0);
});
