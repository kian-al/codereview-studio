import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { verify } from './verify.mjs';

const commit = 'a'.repeat(40);
function fixture() {
  const files = new Map();
  const artifacts = ['windows-x64.exe', 'windows-x64.msi', 'linux-x64.AppImage',
    'linux-x64.deb', 'macos-x64.dmg', 'macos-arm64.dmg'].map(filename => {
    const target = filename.split('.')[0];
    const data = Buffer.from('unit test input ' + filename);
    const sha256 = createHash('sha256').update(data).digest('hex');
    const evidence = filename + '.json';
    files.set(filename, data);
    files.set(evidence, { commit, filename, target, sha256, osVersion: 'fixture', checks: {
      install: true, launch: true, selectRepository: true, fixtureReview: true, persistSettings: true,
      reopen: true, cancel: true, cleanExit: true, upgrade: true, uninstall: true,
      noDeveloperTools: true, matchingSidecar: true, webView2: true, currentUser: true,
      signature: true, timestamp: true, webKitGtk: true, packageIntegrity: true,
      appBundle: true, nativeLaunch: true, notarization: true, stapledTicket: true,
    } });
    return { filename, target, sha256, evidence, bytes: data.length };
  });
  const read = name => name.endsWith('.json') ? JSON.stringify(files.get(name)) : files.get(name);
  return { artifacts, files, run: () => verify({ commit, artifacts }, commit, read) };
}

test('complete synthetic matrix passes in memory', () => fixture().run());
for (const [label, change] of Object.entries({
  'missing target': a => a.pop(),
  'duplicate': a => a.push(a[0]),
  'extra path': a => { a[0].filename = '../test.exe'; },
  'wrong size': a => a[0].bytes++,
  'short hash': a => { a[0].sha256 = '123'; },
  'modified bytes': (a, f) => f.get(a[0].filename).fill(0),
  'wrong source': (a, f) => { f.get(a[1].evidence).commit = 'b'.repeat(40); },
  'wrong target': (a, f) => { f.get(a[5].evidence).target = a[4].target; },
  'wrong digest': (a, f) => { f.get(a[4].evidence).sha256 = a[5].sha256; },
  'missing uninstall': (a, f) => delete f.get(a[2].evidence).checks.uninstall,
  'failed install': (a, f) => { f.get(a[3].evidence).checks.install = false; },
  'unverified notarization': (a, f) => { f.get(a[5].evidence).checks.notarization = 'true'; },
})) {
  test('rejects ' + label, () => {
    const { artifacts, files, run } = fixture();
    change(artifacts, files);
    assert.throws(run, assert.AssertionError);
  });
}
