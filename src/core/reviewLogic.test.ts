import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSystemPromptPreview,
  calculateTokenMetrics,
  countFindingsBySeverity,
  filterFindings,
  filterPullRequests,
  formatTokenCount,
  validateMockProviderConnection,
  validateProjectRule,
} from './reviewLogic';
import { tokenizeCodeLine } from './syntaxHighlighter';
import type { AIProviderConfig, Project, ProjectRule, PullRequest, ReviewFinding } from '../types/models';

const sampleFindings: ReviewFinding[] = [
  {
    id: 'f1',
    prId: 'pr1',
    projectId: 'p1',
    title: 'SQL interpolation in settlement query',
    severity: 'critical',
    category: 'security',
    status: 'open',
    filePath: 'src/ledger/settlement.ts',
    lineNumber: 42,
    explanation: 'Unsanitized parameter interpolated into raw SQL.',
    impact: 'Allows arbitrary query execution.',
    sourceEvidence: 'db.query(`SELECT * FROM ledger WHERE id = ${id}`)',
    suggestedFix: 'db.query("SELECT * FROM ledger WHERE id = $1", [id])',
    confidence: 96,
    cwe: 'CWE-89',
    createdAt: '2m ago',
  },
  {
    id: 'f2',
    prId: 'pr1',
    projectId: 'p1',
    title: 'Missing idempotency check',
    severity: 'high',
    category: 'business-logic',
    status: 'accepted',
    filePath: 'src/ledger/settlement.ts',
    lineNumber: 78,
    explanation: 'Retries may double-debit.',
    impact: 'Duplicate customer charges.',
    sourceEvidence: 'await ledger.debit(amount)',
    suggestedFix: 'await ledger.debitWithKey(idempotencyKey, amount)',
    confidence: 91,
    createdAt: '2m ago',
  },
  {
    id: 'f3',
    prId: 'pr1',
    projectId: 'p1',
    title: 'Redundant object clone',
    severity: 'low',
    category: 'performance',
    status: 'dismissed',
    filePath: 'src/utils/format.ts',
    lineNumber: 12,
    explanation: 'Unnecessary spread inside map.',
    impact: 'Minor GC pressure.',
    sourceEvidence: 'items.map(x => ({ ...x }))',
    suggestedFix: 'items',
    confidence: 70,
    createdAt: '2m ago',
  },
];

test('countFindingsBySeverity excludes dismissed/false-positive by default', () => {
  const activeCounts = countFindingsBySeverity(sampleFindings);
  assert.equal(activeCounts.critical, 1);
  assert.equal(activeCounts.high, 1);
  assert.equal(activeCounts.low, 0);
  assert.equal(activeCounts.total, 2);

  const allCounts = countFindingsBySeverity(sampleFindings, { includeResolved: true });
  assert.equal(allCounts.total, 3);
  assert.equal(allCounts.low, 1);
});

test('filterFindings filters by category, status, and search query', () => {
  const secOnly = filterFindings(sampleFindings, { category: 'security' });
  assert.equal(secOnly.length, 1);
  assert.equal(secOnly[0].id, 'f1');

  const active = filterFindings(sampleFindings, { status: 'active' });
  assert.equal(active.length, 2);

  const byCwe = filterFindings(sampleFindings, { search: 'CWE-89' });
  assert.equal(byCwe.length, 1);
  assert.equal(byCwe[0].id, 'f1');
});

test('filterPullRequests matches host, status, severity, and search', () => {
  const prs: PullRequest[] = [
    {
      id: 'pr1',
      number: 412,
      projectId: 'p1',
      host: 'github',
      title: 'Enforce settlement idempotency',
      description: '',
      author: 'Maya Lin',
      authorHandle: '@mayalin',
      sourceBranch: 'feat/idempotency',
      targetBranch: 'main',
      status: 'changes-requested',
      updatedAt: '10m ago',
      commitSha: 'a1b2c3d',
      changedFilesCount: 3,
      additions: 90,
      deletions: 12,
      aiSummary: '',
      riskAssessment: 'high',
      files: [],
      inlineComments: [],
      reviewHistory: [
        {
          id: 'run1',
          prId: 'pr1',
          commitSha: 'a1b2c3d',
          provider: 'anthropic',
          model: 'claude-3-7-sonnet',
          mode: 'deep',
          startedAt: '10m ago',
          durationSec: 28,
          tokensUsed: 42500,
          estimatedCostUsd: 0.24,
          findingsCount: 2,
          status: 'completed',
          summary: 'Found 1 critical security issue.',
        },
      ],
    },
  ];

  const matched = filterPullRequests(prs, sampleFindings, {
    projectId: 'p1',
    host: 'github',
    status: 'changes-requested',
    severity: 'critical',
    search: 'idempotency',
  });
  assert.equal(matched.length, 1);

  const unmatched = filterPullRequests(prs, sampleFindings, {
    projectId: 'p1',
    host: 'gitlab',
    status: 'all',
    severity: 'all',
    search: '',
  });
  assert.equal(unmatched.length, 0);

  const metrics = calculateTokenMetrics(prs);
  assert.equal(metrics.totalTokens, 42500);
  assert.equal(metrics.totalCostUsd, 0.24);
  assert.equal(metrics.avgDurationSec, 28);
  assert.equal(formatTokenCount(42500), '42.5k');
});

test('buildSystemPromptPreview reflects only enabled rules and privacy directive', () => {
  const project: Project = {
    id: 'p1',
    name: 'atlas-payments',
    fullName: 'acme/atlas-payments',
    host: 'github',
    repoUrl: 'https://github.com/acme/atlas-payments',
    language: 'TypeScript',
    framework: 'Node.js / Fastify',
    targetBranch: 'main',
    availableBranches: ['main'],
    indexingStatus: 'indexed',
    indexingProgress: 100,
    lastIndexedCommit: '8f12c9a',
    lastIndexedAt: '12m ago',
    indexedFilesCount: 240,
    symbolsCount: 1890,
    staleFilesCount: 0,
    customInstructions: 'Always verify ledger transaction isolation.',
    description: 'Core payment ledger service.',
  };

  const rules: ProjectRule[] = [
    {
      id: 'r1',
      projectId: 'p1',
      name: 'Require parameterized SQL',
      category: 'security',
      severity: 'critical',
      source: 'custom',
      enabled: true,
      filePattern: 'src/**/*.ts',
      description: 'Never interpolate user or entity values into raw SQL queries.',
      rationale: 'Prevents SQL injection.',
      validationStatus: 'valid',
    },
    {
      id: 'r2',
      projectId: 'p1',
      name: 'Disabled style check',
      category: 'style',
      severity: 'low',
      source: 'custom',
      enabled: false,
      filePattern: 'src/**/*.ts',
      description: 'Prefer explicit return types on helpers.',
      rationale: 'Readability.',
      validationStatus: 'valid',
    },
  ];

  const preview = buildSystemPromptPreview(project, rules, { redactSecrets: true });
  const pending = buildSystemPromptPreview(project, [{ ...rules[0], source: 'repository' }]);
  assert.equal(pending.activeRuleCount, 0);
  assert.ok(!pending.prompt.includes(rules[0].description));
  assert.equal(preview.activeRuleCount, 1);
  assert.ok(preview.prompt.includes('Require parameterized SQL'));
  assert.ok(!preview.prompt.includes('Disabled style check'));
  assert.ok(preview.prompt.includes('redacted locally'));
  assert.ok(preview.estimatedTokens > 20);
});

test('validateProjectRule and validateMockProviderConnection catch invalid inputs', () => {
  assert.equal(
    validateProjectRule({ name: 'a', filePattern: 'src/**', description: 'too short' }).status,
    'invalid'
  );
  assert.equal(
    validateProjectRule({
      name: 'Enforce strict boundaries',
      filePattern: '**/*',
      description: 'Controllers must not import repository layer directly.',
    }).status,
    'warning'
  );
  assert.equal(
    validateProjectRule({
      name: 'Enforce strict boundaries',
      filePattern: 'src/api/**/*.ts',
      description: 'Controllers must not import repository layer directly.',
    }).status,
    'valid'
  );

  const provider: AIProviderConfig = {
    id: 'openai',
    name: 'OpenAI',
    description: '',
    endpointUrl: 'https://api.openai.com/v1',
    models: [{ id: 'gpt-4.1', label: 'GPT-4.1', contextWindow: '1M', costPer1M: '$2/$8' }],
    selectedModel: 'gpt-4.1',
    mockApiKey: '',
    requiresKey: true,
    connectionStatus: 'untested',
  };
  assert.equal(validateMockProviderConnection(provider).ok, false);
  assert.equal(validateMockProviderConnection({ ...provider, mockApiKey: 'sk-invalid-key' }).ok, false);
  assert.equal(validateMockProviderConnection({ ...provider, mockApiKey: 'sk-mock-demo-9821' }).ok, true);
});

test('tokenizeCodeLine identifies keywords, strings, comments, and functions', () => {
  const tokens = tokenizeCodeLine('const total = computeFee("USD", 120); // fee', 'typescript');
  assert.ok(tokens.some((t) => t.type === 'keyword' && t.value === 'const'));
  assert.ok(tokens.some((t) => t.type === 'function' && t.value === 'computeFee'));
  assert.ok(tokens.some((t) => t.type === 'string' && t.value === '"USD"'));
  assert.ok(tokens.some((t) => t.type === 'number' && t.value === '120'));
  assert.ok(tokens.some((t) => t.type === 'comment' && t.value === '// fee'));
});
