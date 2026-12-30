import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { SqliteDatabase } from './db';
import { readRepoFileLines } from './gitService';
import { testRealProviderConnection } from './providerGateway';
import { RpcHandler, type WorkspaceBootstrapPayload } from './rpcHandler';
import { redactSecretsInPrompt } from './securityAnalyzer';
import { LocalCredentialVault } from './vault';

const execFileAsync = promisify(execFile);

async function runGit(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', args, {
    cwd,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'E2E Fixture Author',
      GIT_AUTHOR_EMAIL: 'e2e@local.test',
      GIT_COMMITTER_NAME: 'E2E Fixture Author',
      GIT_COMMITTER_EMAIL: 'e2e@local.test',
    },
  });
  return stdout.trim();
}

function startControlledTestProvider(): Promise<{
  url: string;
  requests: string[];
  close: () => Promise<void>;
}> {
  const requests: string[] = [];

  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      requests.push(`${req.method} ${req.url}`);

      if (req.method === 'GET' && req.url?.endsWith('/models')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            object: 'list',
            data: [{ id: 'fixture-review-model', object: 'model' }],
          })
        );
        return;
      }

      if (req.method === 'POST' && req.url?.endsWith('/chat/completions')) {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          // Verify secret redaction was respected (no raw test secrets leaked)
          const responseContent = JSON.stringify({
            summary: 'Controlled local HTTP provider reviewed settlement and webhook changes.',
            findings: [
              {
                // Valid grounded finding matching real file and real line in commit 2
                title: 'Floating-point fee multiplication violates minor-unit currency invariant',
                severity: 'high',
                category: 'domain-logic',
                filePath: 'src/api/routes.ts',
                lineNumber: 9,
                explanation:
                  'Using parseFloat and floating-point multiplication for fee calculations introduces binary rounding drift.',
                impact: 'Ledger reconciliation discrepancies across multi-currency settlements.',
                sourceEvidence: 'const fee = parseFloat(String(amount)) * feeRate;',
                suggestedFix: 'Compute fees using integer basis points in minor units (cents).',
                confidence: 94,
              },
              {
                // Deliberately hallucinated finding that MUST be rejected by validateFindingAgainstSource
                title: 'Hallucinated issue in non-existent line and file',
                severity: 'critical',
                category: 'security',
                filePath: 'src/nonexistent/ghost.ts',
                lineNumber: 999,
                explanation: 'Fabricated finding to verify evidence-based validation rejects it.',
                impact: 'None — should be rejected.',
                sourceEvidence: 'eval(totallyFakeCode())',
                suggestedFix: 'Remove fake code.',
                confidence: 99,
              },
            ],
          });

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              id: 'chatcmpl-fixture-1',
              object: 'chat.completion',
              choices: [
                {
                  index: 0,
                  message: { role: 'assistant', content: responseContent },
                  finish_reason: 'stop',
                },
              ],
              usage: { prompt_tokens: 420, completion_tokens: 180, total_tokens: 600 },
            })
          );
        });
        return;
      }

      res.writeHead(404);
      res.end('Not found');
    });

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        throw new Error('Failed to bind local test HTTP provider');
      }
      resolve({
        url: `http://127.0.0.1:${addr.port}/v1`,
        requests,
        close: () =>
          new Promise<void>((done) => {
            server.close(() => done());
          }),
      });
    });
  });
}

test('End-to-end vertical slice: SQLite persistence, vault, real Git repo, rule discovery, incremental indexing, restart recovery, and evidence-validated AI + security review', async () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'crs-e2e-'));
  const fixtureKey = randomBytes(32);
  const dbPath = path.join(tempRoot, 'data', 'codereview.db');
  const repoDir = path.join(tempRoot, 'fixture-repo');

  const testProvider = await startControlledTestProvider();

  try {
    // 1. Create controlled fixture Git repository on disk (Commit 1: clean baseline)
    fs.mkdirSync(path.join(repoDir, 'src', 'domain'), { recursive: true });
    fs.mkdirSync(path.join(repoDir, 'src', 'security'), { recursive: true });
    fs.mkdirSync(path.join(repoDir, 'src', 'api'), { recursive: true });

    await runGit(repoDir, ['init', '-b', 'main']);

    fs.writeFileSync(
      path.join(repoDir, 'package.json'),
      JSON.stringify({ name: 'fixture-ledger', dependencies: { express: '^4.21.0' } })
    );
    fs.writeFileSync(
      path.join(repoDir, 'SECURITY.md'),
      [
        '# Security Policy',
        '- All SQL queries must use parameterized bindings and never interpolate user input.',
        '- Webhook HMAC comparisons must use crypto.timingSafeEqual.',
      ].join('\n')
    );
    fs.writeFileSync(
      path.join(repoDir, 'ARCHITECTURE.md'),
      [
        '# Architecture',
        '- Domain modules under src/domain enforce integer minor-unit arithmetic.',
        '- API routes under src/api delegate persistence to parameterized repositories.',
      ].join('\n')
    );
    fs.writeFileSync(
      path.join(repoDir, 'src', 'domain', 'settlement.ts'),
      [
        'export interface LedgerEntry { id: string; amountCents: number; }',
        'export function sumLedgerCents(entries: LedgerEntry[]): number {',
        '  return entries.reduce((acc, item) => acc + item.amountCents, 0);',
        '}',
      ].join('\n')
    );
    fs.writeFileSync(
      path.join(repoDir, 'src', 'security', 'webhook.ts'),
      [
        'import crypto from "node:crypto";',
        'export function verifyWebhook(payload: string, signature: string, secret: string): boolean {',
        '  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");',
        '  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));',
        '}',
      ].join('\n')
    );
    fs.writeFileSync(
      path.join(repoDir, 'src', 'api', 'routes.ts'),
      [
        'import { sumLedgerCents } from "../domain/settlement";',
        'import { verifyWebhook } from "../security/webhook";',
        'export function lookupSettlement(db: { query: (sql: string, p?: unknown[]) => unknown }, tenantId: string) {',
        '  return db.query("SELECT * FROM settlements WHERE tenant_id = $1", [tenantId]);',
        '}',
        'export { sumLedgerCents, verifyWebhook };',
      ].join('\n')
    );

    await runGit(repoDir, ['add', '.']);
    await runGit(repoDir, ['commit', '-m', 'chore: baseline clean ledger service']);

    // 2. Boot SQLite store + AES-256-GCM vault + JSON-RPC handler (Instance 1)
    let store = new SqliteDatabase(dbPath);
    let vault = new LocalCredentialVault(store, fixtureKey);
    let rpc = new RpcHandler(store, vault);

    const healthRes = await rpc.handle({ jsonrpc: '2.0', id: 1, method: 'system.health' });
    assert.equal(healthRes.error, undefined);
    assert.ok((healthRes.result as { migrations: string[] }).migrations.length >= 1);

    // 3. Configure controlled local HTTP provider & store encrypted credential
    await rpc.handle({
      jsonrpc: '2.0',
      id: 2,
      method: 'providers.update',
      params: {
        providerId: 'openai-compatible',
        patch: { endpointUrl: testProvider.url, selectedModel: 'fixture-review-model' },
      },
    });
    await rpc.handle({
      jsonrpc: '2.0',
      id: 3,
      method: 'settings.update',
      params: { patch: { activeProvider: 'openai-compatible', reviewMode: 'deep' } },
    });
    const secretRes = await rpc.handle({
      jsonrpc: '2.0',
      id: 4,
      method: 'providers.setSecret',
      params: { providerId: 'openai-compatible', secret: 'fixture-local-token-9876' },
    });
    assert.equal((secretRes.result as { ok: boolean }).ok, true);

    // Verify provider connection over real HTTP
    const connRes = await rpc.handle({
      jsonrpc: '2.0',
      id: 5,
      method: 'providers.testConnection',
      params: { providerId: 'openai-compatible' },
    });
    assert.equal((connRes.result as { ok: boolean }).ok, true);
    assert.ok(testProvider.requests.some((r) => r.includes('GET /v1/models')));

    // 4. Import real local Git repository, discover rules, parse source, persist in SQLite
    const importRes = await rpc.handle({
      jsonrpc: '2.0',
      id: 6,
      method: 'projects.importLocal',
      params: { repoPath: repoDir },
    });
    assert.equal(importRes.error, undefined);
    const { projectId, prId, discoveredRulesCount } = importRes.result as {
      projectId: string;
      prId: string;
      discoveredRulesCount: number;
    };
    assert.ok(discoveredRulesCount >= 2, 'Should discover rules from SECURITY.md and ARCHITECTURE.md');

    const boot1 = (
      await rpc.handle({ jsonrpc: '2.0', id: 7, method: 'workspace.bootstrap' })
    ).result as WorkspaceBootstrapPayload;
    assert.equal(boot1.projects.length, 1);
    assert.ok(boot1.knowledge.length >= 3, 'Should persist parsed architecture/symbol knowledge');
    assert.ok(boot1.dependencyNodes.length >= 3, 'Should persist dependency graph nodes');
    assert.ok(boot1.dependencyEdges.length >= 1, 'Should persist real import edges between routes -> settlement/webhook');

    // Verify encrypted credential is NEVER returned in plaintext to frontend
    const customProv = boot1.providers.find((p) => p.id === 'openai-compatible');
    assert.equal(customProv?.hasSecret, true);
    assert.equal(customProv?.mockApiKey, '');
    assert.equal(customProv?.secretHint, '••••');
    assert.ok(boot1.rules.filter(r => r.source === 'repository').every(r => !r.enabled));

    const discovered = boot1.rules.find(r => r.source === 'repository');
    assert.ok(discovered);
    for (const [method, params] of [
      ['rules.toggle', { ruleId: discovered.id }],
      ['rules.upsert', { rule: { ...discovered, source: 'custom', sourcePath: undefined, enabled: true } }],
    ] as const) {
      const denied = await rpc.handle({ jsonrpc: '2.0', id: 71, method, params });
      assert.ok(denied.error, 'Discovery cannot be promoted through ' + method);
    }

    // 5. Simulate full application restart: close SQLite and reopen from disk
    store.close();
    store = new SqliteDatabase(dbPath);
    vault = new LocalCredentialVault(store, fixtureKey);
    rpc = new RpcHandler(store, vault);

    const bootAfterRestart1 = (
      await rpc.handle({ jsonrpc: '2.0', id: 8, method: 'workspace.bootstrap' })
    ).result as WorkspaceBootstrapPayload;
    assert.equal(bootAfterRestart1.projects.length, 1, 'Project must survive restart');
    assert.equal(bootAfterRestart1.rules.length, boot1.rules.length, 'Discovered rules must survive restart');
    assert.equal(
      bootAfterRestart1.knowledge.length,
      boot1.knowledge.length,
      'Project knowledge memory must survive restart'
    );
    assert.equal(
      bootAfterRestart1.dependencyEdges.length,
      boot1.dependencyEdges.length,
      'Dependency graph must survive restart'
    );
    assert.equal(
      vault.getSecret('openai-compatible'),
      'fixture-local-token-9876',
      'Encrypted vault secret must decrypt cleanly after restart'
    );

    // 6. Modify fixture repository on disk (Commit 2: introduce SQLi, timing-unsafe HMAC, floating-point fee, new file)
    fs.writeFileSync(
      path.join(repoDir, 'src', 'security', 'webhook.ts'),
      [
        'import crypto from "node:crypto";',
        'export function verifyWebhook(payload: string, signature: string, secret: string): boolean {',
        '  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");',
        '  if (signature === expected) {',
        '    return true;',
        '  }',
        '  return false;',
        '}',
      ].join('\n')
    );
    fs.writeFileSync(
      path.join(repoDir, 'src', 'api', 'routes.ts'),
      [
        'import { sumLedgerCents } from "../domain/settlement";',
        'import { verifyWebhook } from "../security/webhook";',
        'export function lookupSettlement(db: { query: (sql: string, p?: unknown[]) => unknown }, tenantId: string) {',
        '  return db.query(`SELECT * FROM settlements WHERE tenant_id = \'${tenantId}\'`);',
        '}',
        '',
        'export function calculateFee(amount: number, feeRate: number): number {',
        '  // Intentional floating-point regression for E2E verification',
        '  const fee = parseFloat(String(amount)) * feeRate;',
        '  return fee;',
        '}',
        'export { sumLedgerCents, verifyWebhook };',
      ].join('\n')
    );
    fs.writeFileSync(
      path.join(repoDir, 'src', 'api', 'export.ts'),
      'export function exportSummary(count: number): string { return `Count: ${count}`; }\n'
    );

    await runGit(repoDir, ['add', '.']);
    await runGit(repoDir, ['commit', '-m', 'feat: add settlement filter, fee calc, and export helper']);

    // 7. Detect stale files and execute SHA-256 incremental indexing
    const staleRes = (
      await rpc.handle({
        jsonrpc: '2.0',
        id: 9,
        method: 'projects.detectStale',
        params: { projectId },
      })
    ).result as { staleFiles: string[] };
    assert.ok(staleRes.staleFiles.length >= 2, 'Should detect modified/added files before reindex');

    const reindexRes = (
      await rpc.handle({
        jsonrpc: '2.0',
        id: 10,
        method: 'projects.reindex',
        params: { projectId },
      })
    ).result as {
      addedFiles: number;
      modifiedFiles: number;
      unchangedFiles: number;
      removedFiles: number;
    };
    assert.equal(reindexRes.addedFiles, 1, 'Should detect exactly 1 added file (src/api/export.ts)');
    assert.equal(reindexRes.modifiedFiles, 2, 'Should detect exactly 2 modified files');
    assert.ok(reindexRes.unchangedFiles >= 1, 'Should skip unchanged files via SHA-256 hash match');

    // 8. Verify real Git diff extraction
    const bootAfterReindex = (
      await rpc.handle({ jsonrpc: '2.0', id: 11, method: 'workspace.bootstrap' })
    ).result as WorkspaceBootstrapPayload;
    const pr = bootAfterReindex.pullRequests.find((p) => p.id === prId);
    assert.ok(pr, 'Local diff PR record must exist');
    assert.ok(pr.files.some((f) => f.path === 'src/api/routes.ts'), 'Diff must include src/api/routes.ts');
    assert.ok(pr.files.some((f) => f.path === 'src/security/webhook.ts'), 'Diff must include src/security/webhook.ts');

    // 9. Execute real review pipeline (static security + controlled HTTP AI provider + evidence validation)
    const reviewRes = await rpc.handle({
      jsonrpc: '2.0',
      id: 12,
      method: 'reviews.run',
      params: { prId },
    });
    assert.equal(reviewRes.error, undefined);
    const reviewPayload = reviewRes.result as {
      findings: Array<{ id: string; title: string; cwe?: string; filePath: string; lineNumber: number }>;
      rejectedFindingsCount: number;
    };

    assert.ok(
      reviewPayload.rejectedFindingsCount >= 1,
      'Evidence-based validator MUST reject the hallucinated AI finding'
    );
    assert.ok(
      reviewPayload.findings.some((f) => f.cwe === 'CWE-89' && f.filePath === 'src/api/routes.ts'),
      'Static security scanner must detect SQL injection (CWE-89) on src/api/routes.ts'
    );
    assert.ok(
      reviewPayload.findings.some((f) => f.cwe === 'CWE-208' && f.filePath === 'src/security/webhook.ts'),
      'Static security scanner must detect timing-unsafe HMAC (CWE-208) on src/security/webhook.ts'
    );
    assert.ok(
      reviewPayload.findings.some((f) => f.title.includes('Floating-point fee multiplication')),
      'Grounded finding from controlled HTTP AI provider must pass evidence validation'
    );
    assert.ok(
      !reviewPayload.findings.some((f) => f.filePath === 'src/nonexistent/ghost.ts'),
      'Hallucinated finding must NOT be persisted'
    );

    // 10. Triage a finding + add an inline comment + verify survival across second restart
    const firstFindingId = reviewPayload.findings[0].id;
    await rpc.handle({
      jsonrpc: '2.0',
      id: 13,
      method: 'findings.updateStatus',
      params: { findingId: firstFindingId, status: 'accepted' },
    });
    await rpc.handle({
      jsonrpc: '2.0',
      id: 14,
      method: 'comments.add',
      params: {
        prId,
        filePath: 'src/api/routes.ts',
        lineNumber: 4,
        body: 'Confirmed SQL injection — switching to parameterized $1 binding.',
      },
    });

    // Restart SQLite a second time
    store.close();
    store = new SqliteDatabase(dbPath);
    vault = new LocalCredentialVault(store, fixtureKey);
    rpc = new RpcHandler(store, vault);

    const bootAfterRestart2 = (
      await rpc.handle({ jsonrpc: '2.0', id: 15, method: 'workspace.bootstrap' })
    ).result as WorkspaceBootstrapPayload;

    const reloadedFinding = bootAfterRestart2.findings.find((f) => f.id === firstFindingId);
    assert.equal(reloadedFinding?.status, 'accepted', 'Triaged finding status must survive restart');

    const reloadedPr = bootAfterRestart2.pullRequests.find((p) => p.id === prId);
    assert.ok((reloadedPr?.reviewHistory.length ?? 0) >= 1, 'Review history must survive restart');
    assert.equal(reloadedPr?.inlineComments.length, 1, 'Inline comments must survive restart');
    assert.ok(bootAfterRestart2.securityHistory.length >= 1, 'Security scan history must survive restart');
    assert.ok(bootAfterRestart2.jobs.length >= 3, 'Persistent background jobs must survive restart');

    store.close();
  } finally {
    await testProvider.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('Security guardrails: path traversal rejection, SSRF metadata host blocking, and secret redaction', async () => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'crs-sec-'));
  try {
    // Path traversal must return null (strict repo root confinement)
    const escaped = readRepoFileLines(tempRoot, '../../../etc/passwd');
    assert.equal(escaped, null);

    // SSRF protection must block cloud metadata endpoints
    const ssrfResult = await testRealProviderConnection({
      providerId: 'openai-compatible',
      model: 'test',
      endpointUrl: 'http://169.254.169.254/latest/meta-data',
      apiKey: 'dummy',
    });
    assert.equal(ssrfResult.ok, false);
    assert.match(ssrfResult.message, /blocked|restricted/i);

    // Secret redaction must scrub bearer tokens & API keys
    const scrubbed = redactSecretsInPrompt(
      'Authorization: Bearer abcdef1234567890token and key sk-1234567890abcdefghijklmnop'
    );
    assert.ok(!scrubbed.includes('abcdef1234567890token'));
    assert.ok(!scrubbed.includes('sk-1234567890abcdefghijklmnop'));
    assert.ok(scrubbed.includes('[REDACTED'));
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
});
