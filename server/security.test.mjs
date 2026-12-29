// Run with Node 24: node --test server/security.test.mjs
// Independent migration gates. Failures are unresolved defects in the read-only reference.
import test from 'node:test';
import assert from 'node:assert/strict';

import { assertSafeGitRef, resolveSafeRepoFile } from './gitService.ts';
import { buildSystemPromptPreview } from '../src/core/reviewLogic.ts';
import { mkdtempSync, mkdirSync, symlinkSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

import { validateProviderEndpoint, testRealProviderConnection } from './providerGateway.ts';

test('reject option-shaped refs, traversal and metadata addresses', () => {
  assert.equal(assertSafeGitRef('feature/check'), 'feature/check');
  assert.throws(() => assertSafeGitRef('--help'));
  assert.throws(() => resolveSafeRepoFile('fixture', '../outside'));
  assert.throws(() => validateProviderEndpoint('openai-compatible', 'https://169.254.169.254/'));
});

test('reject links leaving the repository', t => {
  const box = mkdtempSync(join(tmpdir(), 'crs-guard-'));
  t.after(() => rmSync(box, { recursive: true, force: true }));
  const root = join(box, 'repo');
  const sibling = join(box, 'other');
  mkdirSync(root);
  mkdirSync(sibling);
  symlinkSync(sibling, join(root, 'linked'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => resolveSafeRepoFile(root, 'linked'));
  assert.throws(() => resolveSafeRepoFile(root, 'linked/missing.txt'));
});

test('cloud endpoints require TLS', () => {
  assert.throws(() => validateProviderEndpoint('openai', 'http://api.openai.com'));
});

test('provider probes never automatically follow redirects', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, {status: 302}));
  await testRealProviderConnection({ providerId: 'openai-compatible', endpointUrl: 'http://127.0.0.1:49152', model: 'test' });
  assert.equal(fetch.mock.callCount(), 1);
  assert.ok(['error', 'manual'].includes(fetch.mock.calls[0].arguments[1].redirect));
});

test('malformed provider addresses are not echoed in errors', async () => {
  const result = await testRealProviderConnection({ providerId: 'openai-compatible', endpointUrl: 'invalid fixture-marker', model: 'test' });
  assert.equal(result.ok, false);
  assert.ok(!result.message.includes('fixture-marker'));
});

test('repository rule text requires trust before system prompt inclusion', () => {
  const rule = { source: 'repository', enabled: true, severity: 'high', category: 'security',
    name: 'fixture', filePattern: '*', description: 'unapproved-fixture-marker' };
  const { prompt } = buildSystemPromptPreview({ name: 'repo-marker', targetBranch: 'branch-marker' }, [rule], { redactSecrets: true });
  assert.ok(!prompt.includes(rule.description));
  assert.doesNotMatch(prompt, /repo-marker|branch-marker/);
});
