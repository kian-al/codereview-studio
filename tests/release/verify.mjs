import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

// Each DMG carries the matching app bundle. Test each format independently.
export const targets = {
  'windows-x64': ['.exe', '.msi'],
  'linux-x64': ['.AppImage', '.deb'],
  'macos-x64': ['.dmg'],
  'macos-arm64': ['.dmg'],
};
const checks = ['install', 'launch', 'selectRepository', 'fixtureReview', 'persistSettings',
  'reopen', 'cancel', 'cleanExit', 'upgrade', 'uninstall', 'noDeveloperTools', 'matchingSidecar'];
const platformChecks = {
  windows: ['webView2', 'currentUser', 'signature', 'timestamp'],
  linux: ['webKitGtk', 'packageIntegrity'],
  macos: ['appBundle', 'nativeLaunch', 'signature', 'notarization', 'stapledTicket'],
};

export function verify(manifest, expectedCommit, read) {
  assert.equal(typeof expectedCommit, 'string');
  assert.match(expectedCommit, /^[a-f0-9]{40}$/);
  assert.equal(manifest.commit, expectedCommit, 'Unexpected source commit');
  assert.ok(Array.isArray(manifest.artifacts));
  const pending = new Set(Object.entries(targets).flatMap(([target, formats]) =>
    formats.map(format => target + format)));
  const seen = new Set();
  for (const artifact of manifest.artifacts) {
    const { target, filename, bytes, sha256, evidence } = artifact;
    assert.ok(Object.hasOwn(targets, target) && typeof target === 'string');
    for (const name of [filename, evidence]) {
      assert.equal(typeof name, 'string');
      assert.match(name, /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/);
      assert.doesNotMatch(name, /^(con|prn|aux|nul|com\d|lpt\d)\./i);
      assert.ok(!seen.has(name.toLowerCase()), 'Reused filename');
      seen.add(name.toLowerCase());
    }
    const format = targets[target].find(ext => filename.endsWith(ext));
    assert.ok(format && pending.delete(target + format), 'Unexpected or duplicate format');
    assert.ok(evidence.endsWith('.json'));
    assert.equal(typeof sha256, 'string');
    assert.match(sha256, /^[a-f0-9]{64}$/);
    assert.ok(Number.isSafeInteger(bytes) && bytes > 0);
    const data = read(filename);
    assert.equal(data.length, bytes, 'Artifact size mismatch');
    assert.equal(createHash('sha256').update(data).digest('hex'), sha256, 'Digest mismatch');
    const report = JSON.parse(read(evidence));
    assert.equal(report.commit, expectedCommit);
    assert.equal(report.target, target);
    assert.equal(report.filename, filename);
    assert.equal(report.sha256, sha256);
    assert.equal(typeof report.osVersion, 'string');
    assert.ok(report.osVersion.trim());
    for (const check of [...checks, ...platformChecks[target.split('-')[0]]]) {
      assert.equal(report.checks[check], true, evidence + ' failed or missing ' + check);
    }
  }
  assert.equal(pending.size, 0, 'Missing formats ' + [...pending].join(', '));
}

if (import.meta.main) {
  const [, , manifest, commit] = process.argv;
  const dir = dirname(resolve(manifest));
  verify(JSON.parse(readFileSync(manifest)), commit, name => {
    const path = join(dir, name);
    assert.ok(lstatSync(path).isFile(), 'Expected a regular file');
    return readFileSync(path);
  });
  console.log('Inventory and smoke records consistent. Independent verification still required.');
}
