import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LocalCredentialVault } from './vault.ts';

test('reference vault never provisions or consumes a database-adjacent key', t => {
  const box = mkdtempSync(join(tmpdir(), 'crs-vault-'));
  t.after(() => rmSync(box, { recursive: true, force: true }));
  const store = { dbPath: join(box, 'test.sqlite') };
  const vault = new LocalCredentialVault(store);
  assert.deepEqual(readdirSync(box), []);
  assert.throws(() => vault.storeSecret('test', 'fixture'), /credential storage unavailable/i);
  const old = join(box, '.vault.key');
  writeFileSync(old, 'a'.repeat(64));
  assert.throws(() => new LocalCredentialVault(store).storeSecret('test', 'fixture'), /credential storage unavailable/i);
  assert.equal(readFileSync(old, 'utf8'), 'a'.repeat(64));
});
