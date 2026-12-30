import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
import type {
  AIProviderConfig,
  AIProviderId,
  ActivityEvent,
  DependencyEdge,
  DependencyNode,
  FindingStatus,
  InlineComment,
  KnowledgeItem,
  Project,
  ProjectRule,
  PullRequest,
  ReviewFinding,
  ReviewRun,
  ReviewSettings,
  SecurityScanRecord,
} from '../src/types/models';
import type { SqliteDatabase } from './db';
import {
  getRepositoryDiffFiles,
  inspectLocalRepository,
} from './gitService';
import {
  detectStaleFilesOnDisk,
  discoverProjectRulesFromDisk,
  runIncrementalProjectIndex,
} from './indexer';
import { testRealProviderConnection } from './providerGateway';
import { fetchGitHubPullRequests, fetchGitLabMergeRequests } from './remoteGitService';
import { executeReviewPipeline } from './reviewOrchestrator';
import type { LocalCredentialVault } from './vault';

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string };
}

export interface WorkspaceBootstrapPayload {
  runtime: {
    mode: 'local-backend';
    backend: 'node-sqlite-rpc';
    dbPath: string;
    migrationsApplied: number;
    geminiEnvConfigured: boolean;
  };
  projects: Project[];
  pullRequests: PullRequest[];
  findings: ReviewFinding[];
  rules: ProjectRule[];
  knowledge: KnowledgeItem[];
  dependencyNodes: DependencyNode[];
  dependencyEdges: DependencyEdge[];
  securityHistory: SecurityScanRecord[];
  providers: (AIProviderConfig & { hasSecret?: boolean; secretHint?: string })[];
  settings: ReviewSettings;
  activities: ActivityEvent[];
  jobs: Array<{
    id: string;
    projectId: string | null;
    jobType: string;
    status: string;
    progress: number;
    stageLabel: string;
    errorMessage: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
}

export class RpcHandler {
  private readonly store: SqliteDatabase;
  private readonly vault: LocalCredentialVault;

  constructor(store: SqliteDatabase, vault: LocalCredentialVault) {
    this.store = store;
    this.vault = vault;
  }

  public async handle(req: JsonRpcRequest): Promise<JsonRpcResponse> {
    if (!req || req.jsonrpc !== '2.0' || typeof req.method !== 'string') {
      return {
        jsonrpc: '2.0',
        id: req?.id ?? null,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request envelope.' },
      };
    }

    const params = (req.params ?? {}) as Record<string, unknown>;

    try {
      const result = await this.dispatch(req.method, params);
      return { jsonrpc: '2.0', id: req.id ?? null, result };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const code = message.startsWith('Unknown RPC method') ? -32601 : -32000;
      return { jsonrpc: '2.0', id: req.id ?? null, error: { code, message } };
    }
  }

  private async dispatch(method: string, params: Record<string, unknown>): Promise<unknown> {
    switch (method) {
      case 'system.health':
        return {
          status: 'ok',
          runtime: 'node-sqlite-rpc',
          dbPath: this.store.dbPath,
          migrations: this.store.getMigrations(),
          geminiEnvConfigured: false,
        };

      case 'workspace.bootstrap':
        return this.loadWorkspaceBootstrap();

      case 'projects.importLocal':
        return this.importLocalProject(params);

      case 'projects.createFixtureRepo':
        return this.createAndImportFixtureRepo();

      case 'projects.refreshDiff':
        return this.refreshProjectDiff(String(params.projectId || ''));

      case 'projects.syncRemote':
        return this.syncRemotePullRequests(params);

      case 'projects.reindex':
        return this.reindexProject(String(params.projectId || ''));

      case 'projects.detectStale':
        return this.detectStale(String(params.projectId || ''));

      case 'projects.updateBranch':
        return this.updateProjectBranch(String(params.projectId || ''), String(params.branch || ''));

      case 'projects.updateInstructions':
        return this.updateProjectInstructions(
          String(params.projectId || ''),
          String(params.instructions || '')
        );

      case 'rules.discover':
        return this.discoverRules(String(params.projectId || ''));

      case 'rules.toggle':
        return this.toggleRule(String(params.ruleId || ''));

      case 'rules.upsert':
        return this.upsertRule(params.rule as ProjectRule);

      case 'rules.delete':
        return this.deleteRule(String(params.ruleId || ''));

      case 'reviews.run':
        return executeReviewPipeline({
          store: this.store,
          vault: this.vault,
          prId: String(params.prId || ''),
        });

      case 'findings.updateStatus':
        return this.updateFindingStatus(
          String(params.findingId || ''),
          String(params.status || 'open') as FindingStatus
        );

      case 'comments.add':
        return this.addInlineComment(
          String(params.prId || ''),
          String(params.filePath || ''),
          Number(params.lineNumber || 1),
          String(params.body || '')
        );

      case 'providers.update':
        return this.updateProvider(
          String(params.providerId || '') as AIProviderId,
          (params.patch ?? {}) as Partial<AIProviderConfig>
        );

      case 'providers.setSecret':
        return this.setProviderSecret(
          String(params.providerId || ''),
          String(params.secret || '')
        );

      case 'providers.deleteSecret':
        this.vault.deleteSecret(String(params.providerId || ''));
        return { ok: true };

      case 'providers.testConnection':
        return this.testProvider(String(params.providerId || '') as AIProviderId);

      case 'settings.update':
        return this.updateSettings((params.patch ?? {}) as Partial<ReviewSettings>);

      case 'jobs.list':
        return this.loadJobs();

      default:
        throw new Error(`Unknown RPC method: ${method}`);
    }
  }

  public loadWorkspaceBootstrap(): WorkspaceBootstrapPayload {
    const projectRows = this.store.db
      .prepare('SELECT * FROM projects ORDER BY last_indexed_at DESC')
      .all() as Record<string, unknown>[];

    const projects: Project[] = projectRows.map((p) => ({
      id: String(p.id),
      name: String(p.name),
      fullName: String(p.full_name),
      host: String(p.host) as Project['host'],
      repoUrl: String(p.repo_url),
      localPath: p.local_path ? String(p.local_path) : undefined,
      language: String(p.language),
      framework: String(p.framework),
      targetBranch: String(p.target_branch),
      availableBranches: JSON.parse(String(p.available_branches_json || '["main"]')) as string[],
      indexingStatus: String(p.indexing_status) as Project['indexingStatus'],
      indexingProgress: Number(p.indexing_progress),
      lastIndexedCommit: String(p.last_indexed_commit),
      lastIndexedAt: String(p.last_indexed_at),
      indexedFilesCount: Number(p.indexed_files_count),
      symbolsCount: Number(p.symbols_count),
      staleFilesCount: Number(p.stale_files_count),
      customInstructions: String(p.custom_instructions),
      description: String(p.description),
    }));

    const commentRows = this.store.db
      .prepare('SELECT * FROM inline_comments ORDER BY created_at ASC')
      .all() as Record<string, unknown>[];
    const commentsByPr = new Map<string, InlineComment[]>();
    for (const c of commentRows) {
      const prId = String(c.pr_id);
      const list = commentsByPr.get(prId) ?? [];
      list.push({
        id: String(c.id),
        filePath: String(c.file_path),
        lineNumber: Number(c.line_number),
        author: String(c.author),
        role: String(c.role) as InlineComment['role'],
        createdAt: String(c.created_at),
        body: String(c.body),
      });
      commentsByPr.set(prId, list);
    }

    const runRows = this.store.db
      .prepare('SELECT * FROM review_runs ORDER BY started_at DESC')
      .all() as Record<string, unknown>[];
    const runsByPr = new Map<string, ReviewRun[]>();
    for (const r of runRows) {
      const prId = String(r.pr_id);
      const list = runsByPr.get(prId) ?? [];
      list.push({
        id: String(r.id),
        prId,
        commitSha: String(r.commit_sha),
        provider: String(r.provider) as AIProviderId,
        model: String(r.model),
        mode: String(r.mode) as ReviewRun['mode'],
        startedAt: String(r.started_at),
        durationSec: Number(r.duration_sec),
        tokensUsed: Number(r.tokens_used),
        estimatedCostUsd: Number(r.estimated_cost_usd),
        findingsCount: Number(r.findings_count),
        status: String(r.status) as ReviewRun['status'],
        summary: String(r.summary),
      });
      runsByPr.set(prId, list);
    }

    const prRows = this.store.db
      .prepare('SELECT * FROM pull_requests ORDER BY updated_at DESC')
      .all() as Record<string, unknown>[];
    const pullRequests: PullRequest[] = prRows.map((pr) => ({
      id: String(pr.id),
      number: Number(pr.number),
      projectId: String(pr.project_id),
      host: String(pr.host) as PullRequest['host'],
      title: String(pr.title),
      description: String(pr.description),
      author: String(pr.author),
      authorHandle: String(pr.author_handle),
      sourceBranch: String(pr.source_branch),
      targetBranch: String(pr.target_branch),
      status: String(pr.status) as PullRequest['status'],
      updatedAt: String(pr.updated_at),
      commitSha: String(pr.commit_sha),
      changedFilesCount: Number(pr.changed_files_count),
      additions: Number(pr.additions),
      deletions: Number(pr.deletions),
      aiSummary: String(pr.ai_summary),
      riskAssessment: String(pr.risk_assessment) as PullRequest['riskAssessment'],
      files: JSON.parse(String(pr.files_json || '[]')),
      inlineComments: commentsByPr.get(String(pr.id)) ?? [],
      reviewHistory: runsByPr.get(String(pr.id)) ?? [],
    }));

    const findingRows = this.store.db
      .prepare('SELECT * FROM findings ORDER BY created_at DESC')
      .all() as Record<string, unknown>[];
    const findings: ReviewFinding[] = findingRows.map((f) => ({
      id: String(f.id),
      prId: String(f.pr_id),
      projectId: String(f.project_id),
      title: String(f.title),
      severity: String(f.severity) as ReviewFinding['severity'],
      category: String(f.category) as ReviewFinding['category'],
      status: String(f.status) as FindingStatus,
      filePath: String(f.file_path),
      lineNumber: Number(f.line_number),
      endLineNumber: f.end_line_number ? Number(f.end_line_number) : undefined,
      explanation: String(f.explanation),
      impact: String(f.impact),
      sourceEvidence: String(f.source_evidence),
      violatedRuleId: f.violated_rule_id ? String(f.violated_rule_id) : undefined,
      violatedRuleName: f.violated_rule_name ? String(f.violated_rule_name) : undefined,
      suggestedFix: String(f.suggested_fix),
      confidence: Number(f.confidence),
      cwe: f.cwe ? String(f.cwe) : undefined,
      owasp: f.owasp ? String(f.owasp) : undefined,
      createdAt: String(f.created_at),
    }));

    const ruleRows = this.store.db
      .prepare('SELECT * FROM project_rules ORDER BY source ASC, name ASC')
      .all() as Record<string, unknown>[];
    const rules: ProjectRule[] = ruleRows.map((r) => ({
      id: String(r.id),
      projectId: String(r.project_id),
      name: String(r.name),
      category: String(r.category) as ProjectRule['category'],
      severity: String(r.severity) as ProjectRule['severity'],
      source: String(r.source) as ProjectRule['source'],
      sourcePath: r.source_path ? String(r.source_path) : undefined,
      enabled: r.source !== 'repository' && Number(r.enabled) === 1,
      filePattern: String(r.file_pattern),
      description: String(r.description),
      rationale: String(r.rationale),
      exampleBad: r.example_bad ? String(r.example_bad) : undefined,
      exampleGood: r.example_good ? String(r.example_good) : undefined,
      validationStatus: String(r.validation_status) as ProjectRule['validationStatus'],
      validationMessage: r.validation_message ? String(r.validation_message) : undefined,
    }));

    const knowledgeRows = this.store.db
      .prepare('SELECT * FROM knowledge_items ORDER BY kind ASC, title ASC')
      .all() as Record<string, unknown>[];
    const knowledge: KnowledgeItem[] = knowledgeRows.map((k) => ({
      id: String(k.id),
      projectId: String(k.project_id),
      kind: String(k.kind) as KnowledgeItem['kind'],
      title: String(k.title),
      summary: String(k.summary),
      detail: String(k.detail),
      sourcePath: String(k.source_path),
      lastSyncedAt: String(k.last_synced_at),
      stale: Number(k.stale) === 1,
      staleReason: k.stale_reason ? String(k.stale_reason) : undefined,
      symbolKind: k.symbol_kind ? (String(k.symbol_kind) as KnowledgeItem['symbolKind']) : undefined,
      referencesCount: Number(k.references_count || 0),
    }));

    const nodeRows = this.store.db.prepare('SELECT * FROM dependency_nodes').all() as Record<string, unknown>[];
    const dependencyNodes: DependencyNode[] = nodeRows.map((n) => ({
      id: String(n.id),
      projectId: String(n.project_id),
      label: String(n.label),
      path: String(n.path),
      layer: String(n.layer) as DependencyNode['layer'],
      x: Number(n.x),
      y: Number(n.y),
      symbols: Number(n.symbols),
      stale: Number(n.stale) === 1,
      summary: String(n.summary),
    }));

    const edgeRows = this.store.db.prepare('SELECT * FROM dependency_edges').all() as Record<string, unknown>[];
    const dependencyEdges: DependencyEdge[] = edgeRows.map((e) => ({
      id: String(e.id),
      projectId: String(e.project_id),
      from: String(e.from_node),
      to: String(e.to_node),
      kind: String(e.kind) as DependencyEdge['kind'],
    }));

    const scanRows = this.store.db
      .prepare('SELECT * FROM security_scans ORDER BY scanned_at DESC LIMIT 30')
      .all() as Record<string, unknown>[];
    const securityHistory: SecurityScanRecord[] = scanRows.map((s) => ({
      id: String(s.id),
      projectId: String(s.project_id),
      prNumber: s.pr_number ? Number(s.pr_number) : undefined,
      commitSha: String(s.commit_sha),
      scannedAt: String(s.scanned_at),
      critical: Number(s.critical),
      high: Number(s.high),
      medium: Number(s.medium),
      low: Number(s.low),
      status: String(s.status) as SecurityScanRecord['status'],
    }));

    const providerRows = this.store.db
      .prepare('SELECT * FROM provider_configs')
      .all() as Record<string, unknown>[];
    const providers = providerRows.map((p) => {
      const id = String(p.id) as AIProviderId;
      const secretStatus = this.vault.getSecretStatus(id);
      return {
        id,
        name: String(p.name),
        description: String(p.description),
        endpointUrl: String(p.endpoint_url),
        models: JSON.parse(String(p.models_json || '[]')),
        selectedModel: String(p.selected_model),
        mockApiKey: '', // Never return plaintext secrets to browser
        hasSecret: secretStatus.hasSecret,
        secretHint: secretStatus.hint,
        requiresKey: Number(p.requires_key) === 1,
        connectionStatus: String(p.connection_status) as AIProviderConfig['connectionStatus'],
        lastCheckedAt: p.last_checked_at ? String(p.last_checked_at) : undefined,
        lastError: p.last_error ? String(p.last_error) : undefined,
        latencyMs: p.latency_ms ? Number(p.latency_ms) : undefined,
      };
    });

    const settingsRow = this.store.db
      .prepare('SELECT value_json FROM app_settings WHERE key = ?')
      .get('review_settings') as { value_json: string } | undefined;
    const settings: ReviewSettings = settingsRow
      ? JSON.parse(settingsRow.value_json)
      : {
          activeProvider: 'gemini',
          reviewMode: 'balanced',
          tokenBudget: 120000,
          maxConcurrency: 3,
          autoReviewOnPush: true,
          redactSecretsBeforePrompt: true,
          zeroDataRetentionHeader: true,
          localOnlyMemory: true,
        };

    const actRows = this.store.db
      .prepare('SELECT * FROM activity_events ORDER BY timestamp DESC LIMIT 40')
      .all() as Record<string, unknown>[];
    const activities: ActivityEvent[] = actRows.map((a) => ({
      id: String(a.id),
      projectId: String(a.project_id),
      prId: a.pr_id ? String(a.pr_id) : undefined,
      title: String(a.title),
      detail: String(a.detail),
      timestamp: String(a.timestamp),
      kind: String(a.kind) as ActivityEvent['kind'],
    }));

    return {
      runtime: {
        mode: 'local-backend',
        backend: 'node-sqlite-rpc',
        dbPath: this.store.dbPath,
        migrationsApplied: this.store.getMigrations().length,
        geminiEnvConfigured: false,
      },
      projects,
      pullRequests,
      findings,
      rules,
      knowledge,
      dependencyNodes,
      dependencyEdges,
      securityHistory,
      providers,
      settings,
      activities,
      jobs: this.loadJobs(),
    };
  }

  private loadJobs() {
    const rows = this.store.db
      .prepare('SELECT * FROM background_jobs ORDER BY created_at DESC LIMIT 30')
      .all() as Record<string, unknown>[];
    return rows.map((j) => ({
      id: String(j.id),
      projectId: j.project_id ? String(j.project_id) : null,
      jobType: String(j.job_type),
      status: String(j.status),
      progress: Number(j.progress),
      stageLabel: String(j.stage_label),
      errorMessage: j.error_message ? String(j.error_message) : null,
      createdAt: String(j.created_at),
      updatedAt: String(j.updated_at),
    }));
  }

  private async importLocalProject(params: Record<string, unknown>) {
    const repoPath = String(params.repoPath || '').trim();
    const meta = await inspectLocalRepository(repoPath);
    const projectId = `proj-${crypto.createHash('sha1').update(meta.localPath).digest('hex').slice(0, 10)}`;
    const now = new Date().toISOString();

    this.store.db
      .prepare(
        `INSERT INTO projects (
          id, name, full_name, host, repo_url, local_path, language, framework, target_branch,
          available_branches_json, indexing_status, indexing_progress, last_indexed_commit,
          last_indexed_at, custom_instructions, description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'indexing', 10, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          full_name = excluded.full_name,
          repo_url = excluded.repo_url,
          local_path = excluded.local_path,
          language = excluded.language,
          framework = excluded.framework,
          target_branch = excluded.target_branch,
          available_branches_json = excluded.available_branches_json`
      )
      .run(
        projectId,
        meta.name,
        meta.fullName,
        meta.host,
        meta.repoUrl,
        meta.localPath,
        meta.language,
        meta.framework,
        meta.currentBranch,
        JSON.stringify(meta.availableBranches),
        meta.headCommit,
        now,
        String(params.customInstructions || 'Verify architecture boundaries, error handling, domain invariants, and security regressions.'),
        String(params.description || meta.description)
      );

    // 1. Discover repository rules from disk
    const discoveredRules = discoverProjectRulesFromDisk(projectId, meta.localPath);
    const upsertRule = this.store.db.prepare(`
      INSERT INTO project_rules (
        id, project_id, name, category, severity, source, source_path, enabled,
        file_pattern, description, rationale, validation_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET description = excluded.description, rationale = excluded.rationale, enabled = 0
        WHERE project_rules.source = 'repository'
    `);
    for (const r of discoveredRules) {
      upsertRule.run(
        r.id,
        r.projectId,
        r.name,
        r.category,
        r.severity,
        r.source,
        r.sourcePath ?? null,
        r.enabled ? 1 : 0,
        r.filePattern,
        r.description,
        r.rationale,
        r.validationStatus
      );
    }

    // 2. Run real incremental indexing into SQLite
    const indexReport = await runIncrementalProjectIndex(this.store, projectId, meta.localPath);

    // 3. Extract current local Git diff as an active reviewable change set
    const diff = await this.upsertLocalDiffPullRequest(projectId, meta.localPath, meta.host, meta.currentBranch);

    return {
      projectId,
      indexReport,
      discoveredRulesCount: discoveredRules.length,
      prId: diff.prId,
    };
  }

  private async createAndImportFixtureRepo() {
    const baseDir = path.dirname(this.store.dbPath);
    const repoDir = path.join(baseDir, 'fixture-payments-repo');

    const runGit = (args: string[]) =>
      execFileAsync('git', args, {
        cwd: repoDir,
        env: {
          ...process.env,
          GIT_AUTHOR_NAME: 'Fixture Author',
          GIT_AUTHOR_EMAIL: 'fixture@local.dev',
          GIT_COMMITTER_NAME: 'Fixture Author',
          GIT_COMMITTER_EMAIL: 'fixture@local.dev',
        },
      });

    if (!fs.existsSync(path.join(repoDir, '.git'))) {
      fs.mkdirSync(path.join(repoDir, 'src', 'domain'), { recursive: true });
      fs.mkdirSync(path.join(repoDir, 'src', 'security'), { recursive: true });
      fs.mkdirSync(path.join(repoDir, 'src', 'api'), { recursive: true });

      await runGit(['init', '-b', 'main']);

      fs.writeFileSync(
        path.join(repoDir, 'package.json'),
        JSON.stringify(
          {
            name: 'fixture-payments-ledger',
            version: '1.0.0',
            description: 'Local fixture Git repository for verifying real Git, SQLite, security, and review pipelines',
            dependencies: { express: '^4.21.0' },
          },
          null,
          2
        )
      );

      fs.writeFileSync(
        path.join(repoDir, 'SECURITY.md'),
        [
          '# Security Policy',
          '- All database queries must use parameterized bindings and never interpolate user input into SQL strings.',
          '- All webhook HMAC signatures must use constant-time comparison via crypto.timingSafeEqual.',
          '- Never commit hardcoded API keys, tokens, or secrets into source files.',
        ].join('\n')
      );

      fs.writeFileSync(
        path.join(repoDir, 'ARCHITECTURE.md'),
        [
          '# Architecture',
          '- Domain services under src/domain must use integer minor-unit arithmetic (cents) for monetary totals.',
          '- API handlers under src/api must validate inputs and delegate persistence to parameterized repositories.',
        ].join('\n')
      );

      fs.writeFileSync(
        path.join(repoDir, 'src', 'domain', 'settlement.ts'),
        [
          'export interface LedgerEntry {',
          '  id: string;',
          '  amountCents: number;',
          '}',
          '',
          'export function calculateNetSettlementCents(entries: LedgerEntry[]): number {',
          '  return entries.reduce((sum, entry) => sum + entry.amountCents, 0);',
          '}',
        ].join('\n')
      );

      fs.writeFileSync(
        path.join(repoDir, 'src', 'security', 'webhook.ts'),
        [
          'import crypto from "node:crypto";',
          '',
          'export function verifyWebhookSignature(payload: string, signature: string, secret: string): boolean {',
          '  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");',
          '  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));',
          '}',
        ].join('\n')
      );

      fs.writeFileSync(
        path.join(repoDir, 'src', 'api', 'routes.ts'),
        [
          'import { calculateNetSettlementCents } from "../domain/settlement";',
          'import { verifyWebhookSignature } from "../security/webhook";',
          '',
          'export function handleSettlementQuery(db: { query: (sql: string, params?: unknown[]) => unknown }, tenantId: string) {',
          '  return db.query("SELECT * FROM settlements WHERE tenant_id = $1", [tenantId]);',
          '}',
          '',
          'export { calculateNetSettlementCents, verifyWebhookSignature };',
        ].join('\n')
      );

      await runGit(['add', '.']);
      await runGit(['commit', '-m', 'chore: initial baseline settlement service']);

      // Commit 2: introduce real reviewable regressions (SQLi, timing-unsafe HMAC, floating-point money)
      fs.writeFileSync(
        path.join(repoDir, 'src', 'security', 'webhook.ts'),
        [
          'import crypto from "node:crypto";',
          '',
          'export function verifyWebhookSignature(payload: string, signature: string, secret: string): boolean {',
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
          'import { calculateNetSettlementCents } from "../domain/settlement";',
          'import { verifyWebhookSignature } from "../security/webhook";',
          '',
          'export function handleSettlementQuery(db: { query: (sql: string, params?: unknown[]) => unknown }, tenantId: string) {',
          '  return db.query(`SELECT * FROM settlements WHERE tenant_id = \'${tenantId}\'`);',
          '}',
          '',
          'export function formatFeeAmount(amount: number, feeRate: number): number {',
          '  const fee = parseFloat(String(amount)) * feeRate;',
          '  return fee;',
          '}',
          '',
          'export { calculateNetSettlementCents, verifyWebhookSignature };',
        ].join('\n')
      );

      await runGit(['add', '.']);
      await runGit(['commit', '-m', 'feat: add settlement lookup and fee helper']);
    }

    return this.importLocalProject({
      repoPath: repoDir,
      description: 'Local Git fixture repository on disk for end-to-end verification of Git diffs, SQLite persistence, static security scans, and AI review orchestration.',
    });
  }

  private async upsertLocalDiffPullRequest(
    projectId: string,
    localPath: string,
    host: Project['host'],
    targetBranch: string
  ): Promise<{ prId: string; changedFiles: number }> {
    const diff = await getRepositoryDiffFiles(localPath);
    const prId = `local-diff-${projectId}`;
    const now = new Date().toISOString();
    const additions = diff.files.reduce((sum, f) => sum + f.additions, 0);
    const deletions = diff.files.reduce((sum, f) => sum + f.deletions, 0);

    this.store.db
      .prepare(
        `INSERT INTO pull_requests (
          id, number, project_id, host, title, description, author, author_handle,
          source_branch, target_branch, status, updated_at, commit_sha,
          changed_files_count, additions, deletions, ai_summary, risk_assessment, files_json
        ) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          description = excluded.description,
          author = excluded.author,
          source_branch = excluded.source_branch,
          updated_at = excluded.updated_at,
          commit_sha = excluded.commit_sha,
          changed_files_count = excluded.changed_files_count,
          additions = excluded.additions,
          deletions = excluded.deletions,
          files_json = excluded.files_json`
      )
      .run(
        prId,
        projectId,
        host,
        diff.diffTitle,
        diff.diffDescription,
        diff.author,
        `@${diff.author.toLowerCase().replace(/[^a-z0-9]/g, '') || 'local'}`,
        diff.sourceBranch,
        targetBranch,
        now,
        diff.commitSha,
        diff.files.length,
        additions,
        deletions,
        diff.files.length > 0
          ? `Loaded ${diff.files.length} changed file(s) (+${additions} -${deletions}) from local Git repository. Click Run AI Review to analyze.`
          : 'No changed files detected in current diff.',
        additions + deletions > 250 ? 'elevated' : 'moderate',
        JSON.stringify(diff.files)
      );

    return { prId, changedFiles: diff.files.length };
  }

  private async refreshProjectDiff(projectId: string) {
    const row = this.store.db
      .prepare('SELECT local_path, host, target_branch FROM projects WHERE id = ?')
      .get(projectId) as { local_path: string | null; host: Project['host']; target_branch: string } | undefined;
    if (!row?.local_path) {
      throw new Error('Project does not have a connected local repository path.');
    }
    return this.upsertLocalDiffPullRequest(projectId, row.local_path, row.host, row.target_branch);
  }

  private async syncRemotePullRequests(params: Record<string, unknown>) {
    const projectId = String(params.projectId || '');
    const row = this.store.db
      .prepare('SELECT host, repo_url FROM projects WHERE id = ?')
      .get(projectId) as { host: Project['host']; repo_url: string } | undefined;
    if (!row) throw new Error(`Project not found: ${projectId}`);

    const tokenKey = row.host === 'gitlab' ? 'gitlab-token' : 'github-token';
    const token = this.vault.getSecret(tokenKey);

    const prs =
      row.host === 'gitlab'
        ? await fetchGitLabMergeRequests({ projectId, repoUrl: row.repo_url, token })
        : await fetchGitHubPullRequests({ projectId, repoUrl: row.repo_url, token });

    const stmt = this.store.db.prepare(`
      INSERT INTO pull_requests (
        id, number, project_id, host, title, description, author, author_handle,
        source_branch, target_branch, status, updated_at, commit_sha,
        changed_files_count, additions, deletions, ai_summary, risk_assessment, files_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        description = excluded.description,
        updated_at = excluded.updated_at,
        commit_sha = excluded.commit_sha,
        changed_files_count = excluded.changed_files_count,
        additions = excluded.additions,
        deletions = excluded.deletions,
        files_json = excluded.files_json
    `);

    for (const pr of prs) {
      stmt.run(
        pr.id,
        pr.number,
        pr.projectId,
        pr.host,
        pr.title,
        pr.description,
        pr.author,
        pr.authorHandle,
        pr.sourceBranch,
        pr.targetBranch,
        pr.status,
        pr.updatedAt,
        pr.commitSha,
        pr.changedFilesCount,
        pr.additions,
        pr.deletions,
        pr.aiSummary,
        pr.riskAssessment,
        JSON.stringify(pr.files)
      );
    }

    return { importedCount: prs.length };
  }

  private async reindexProject(projectId: string) {
    const row = this.store.db
      .prepare('SELECT local_path, host, target_branch FROM projects WHERE id = ?')
      .get(projectId) as { local_path: string | null; host: Project['host']; target_branch: string } | undefined;
    if (!row?.local_path) {
      throw new Error('Cannot re-index: project has no local Git checkout path.');
    }
    const report = await runIncrementalProjectIndex(this.store, projectId, row.local_path);
    await this.upsertLocalDiffPullRequest(projectId, row.local_path, row.host, row.target_branch);
    return report;
  }

  private async detectStale(projectId: string) {
    const row = this.store.db
      .prepare('SELECT local_path FROM projects WHERE id = ?')
      .get(projectId) as { local_path: string | null } | undefined;
    if (!row?.local_path) return { staleFiles: [] };
    const staleFiles = await detectStaleFilesOnDisk(this.store, projectId, row.local_path);
    return { staleFiles };
  }

  private updateProjectBranch(projectId: string, branch: string) {
    this.store.db.prepare('UPDATE projects SET target_branch = ? WHERE id = ?').run(branch, projectId);
    return { ok: true };
  }

  private updateProjectInstructions(projectId: string, instructions: string) {
    this.store.db
      .prepare('UPDATE projects SET custom_instructions = ? WHERE id = ?')
      .run(instructions, projectId);
    return { ok: true };
  }

  private discoverRules(projectId: string) {
    const row = this.store.db
      .prepare('SELECT local_path FROM projects WHERE id = ?')
      .get(projectId) as { local_path: string | null } | undefined;
    if (!row?.local_path) {
      throw new Error('Project does not have a local checkout path for rule discovery.');
    }
    const discovered = discoverProjectRulesFromDisk(projectId, row.local_path);
    const upsert = this.store.db.prepare(`
      INSERT INTO project_rules (
        id, project_id, name, category, severity, source, source_path, enabled,
        file_pattern, description, rationale, validation_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET description = excluded.description, rationale = excluded.rationale, enabled = 0
        WHERE project_rules.source = 'repository'
    `);
    for (const r of discovered) {
      upsert.run(
        r.id,
        r.projectId,
        r.name,
        r.category,
        r.severity,
        r.source,
        r.sourcePath ?? null,
        r.enabled ? 1 : 0,
        r.filePattern,
        r.description,
        r.rationale,
        r.validationStatus
      );
    }
    return { rules: discovered };
  }

  private toggleRule(ruleId: string) {
    if (this.store.db.prepare("SELECT 1 FROM project_rules WHERE id = ? AND source = 'repository'").get(ruleId)) {
      throw new Error('Repository rules require explicit revision approval.');
    }
    this.store.db
      .prepare('UPDATE project_rules SET enabled = CASE WHEN enabled = 1 THEN 0 ELSE 1 END WHERE id = ?')
      .run(ruleId);
    return { ok: true };
  }

  private upsertRule(rule: ProjectRule) {
    if (rule?.source !== 'custom' || rule.sourcePath ||
        this.store.db.prepare("SELECT 1 FROM project_rules WHERE id = ? AND (source != 'custom' OR project_id != ?)").get(rule.id, rule.projectId)) {
      throw new Error('Invalid rule provenance.');
    }
    if (!rule?.id || !rule?.projectId || !rule?.name) {
      throw new Error('Invalid rule payload.');
    }
    this.store.db
      .prepare(`
        INSERT INTO project_rules (
          id, project_id, name, category, severity, source, source_path, enabled,
          file_pattern, description, rationale, example_bad, example_good, validation_status, validation_message
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          category = excluded.category,
          severity = excluded.severity,
          enabled = excluded.enabled,
          file_pattern = excluded.file_pattern,
          description = excluded.description,
          rationale = excluded.rationale,
          example_bad = excluded.example_bad,
          example_good = excluded.example_good,
          validation_status = excluded.validation_status,
          validation_message = excluded.validation_message
      `)
      .run(
        rule.id,
        rule.projectId,
        rule.name,
        rule.category,
        rule.severity,
        rule.source,
        rule.sourcePath ?? null,
        rule.enabled ? 1 : 0,
        rule.filePattern,
        rule.description,
        rule.rationale,
        rule.exampleBad ?? null,
        rule.exampleGood ?? null,
        rule.validationStatus,
        rule.validationMessage ?? null
      );
    return { ok: true };
  }

  private deleteRule(ruleId: string) {
    this.store.db.prepare('DELETE FROM project_rules WHERE id = ?').run(ruleId);
    return { ok: true };
  }

  private updateFindingStatus(findingId: string, status: FindingStatus) {
    const allowed: FindingStatus[] = ['open', 'accepted', 'dismissed', 'false-positive'];
    if (!allowed.includes(status)) {
      throw new Error(`Invalid finding status: ${status}`);
    }
    this.store.db.prepare('UPDATE findings SET status = ? WHERE id = ?').run(status, findingId);
    return { ok: true };
  }

  private addInlineComment(prId: string, filePath: string, lineNumber: number, body: string) {
    const trimmed = body.trim();
    if (!trimmed) throw new Error('Comment body cannot be empty.');
    const id = `cmt-${Date.now()}`;
    const now = new Date().toISOString();
    this.store.db
      .prepare(
        `INSERT INTO inline_comments (id, pr_id, file_path, line_number, author, role, created_at, body)
         VALUES (?, ?, ?, ?, 'You', 'developer', ?, ?)`
      )
      .run(id, prId, filePath, lineNumber, now, trimmed);
    return { id, createdAt: now };
  }

  private updateProvider(providerId: AIProviderId, patch: Partial<AIProviderConfig>) {
    if (patch.selectedModel !== undefined) {
      this.store.db
        .prepare('UPDATE provider_configs SET selected_model = ? WHERE id = ?')
        .run(patch.selectedModel, providerId);
    }
    if (patch.endpointUrl !== undefined) {
      this.store.db
        .prepare('UPDATE provider_configs SET endpoint_url = ? WHERE id = ?')
        .run(patch.endpointUrl, providerId);
    }
    return { ok: true };
  }

  private setProviderSecret(providerId: string, secret: string) {
    const res = this.vault.storeSecret(providerId, secret);
    return { ok: true, hint: res.hint };
  }

  private async testProvider(providerId: AIProviderId) {
    const row = this.store.db
      .prepare('SELECT id, selected_model, endpoint_url FROM provider_configs WHERE id = ?')
      .get(providerId) as { id: string; selected_model: string; endpoint_url: string } | undefined;
    if (!row) throw new Error(`Provider not found: ${providerId}`);

    const apiKey = this.vault.getSecret(providerId);
    const res = await testRealProviderConnection({
      providerId,
      model: row.selected_model,
      endpointUrl: row.endpoint_url,
      apiKey,
    });

    const now = new Date().toISOString();
    this.store.db
      .prepare(
        `UPDATE provider_configs
         SET connection_status = ?, last_checked_at = ?, last_error = ?, latency_ms = ?
         WHERE id = ?`
      )
      .run(res.ok ? 'connected' : 'error', now, res.ok ? null : res.message, res.latencyMs, providerId);

    return res;
  }

  private updateSettings(patch: Partial<ReviewSettings>) {
    const currentRow = this.store.db
      .prepare('SELECT value_json FROM app_settings WHERE key = ?')
      .get('review_settings') as { value_json: string } | undefined;
    const current = currentRow ? JSON.parse(currentRow.value_json) : {};
    const merged = { ...current, ...patch };
    this.store.db
      .prepare(
        `INSERT INTO app_settings (key, value_json) VALUES ('review_settings', ?)
         ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`
      )
      .run(JSON.stringify(merged));
    return merged;
  }
}
