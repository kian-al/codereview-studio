import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  DependencyEdge,
  DependencyNode,
  KnowledgeItem,
  ProjectRule,
} from '../src/types/models';
import type { SqliteDatabase } from './db';
import {
  assertValidRepoRoot,
  listRepositorySourceFiles,
  resolveSafeRepoFile,
  runGit,
} from './gitService';

export interface ParsedSymbol {
  name: string;
  kind: 'class' | 'function' | 'interface' | 'service' | 'middleware';
  line: number;
}

export interface ParsedFileAnalysis {
  relPath: string;
  sha256: string;
  language: string;
  lineCount: number;
  symbols: ParsedSymbol[];
  imports: string[];
  invariants: { title: string; summary: string; line: number; snippet: string }[];
  layer: DependencyNode['layer'];
}

export interface IncrementalIndexReport {
  projectId: string;
  commitSha: string;
  totalFiles: number;
  addedFiles: number;
  modifiedFiles: number;
  unchangedFiles: number;
  deletedFiles: number;
  symbolsCount: number;
  knowledgeCount: number;
  dependencyNodesCount: number;
  dependencyEdgesCount: number;
}

const RULE_SOURCE_CANDIDATES = [
  'SECURITY.md',
  'CONTRIBUTING.md',
  'ARCHITECTURE.md',
  'AGENTS.md',
  '.cursorrules',
  'RULES.md',
  'tsconfig.json',
];

function inferFileLanguage(relPath: string): string {
  const ext = path.extname(relPath).toLowerCase();
  switch (ext) {
    case '.ts':
    case '.tsx':
      return 'typescript';
    case '.js':
    case '.jsx':
    case '.mjs':
      return 'javascript';
    case '.go':
      return 'go';
    case '.py':
      return 'python';
    case '.cs':
      return 'csharp';
    case '.rs':
      return 'rust';
    case '.sql':
      return 'sql';
    case '.md':
      return 'markdown';
    case '.json':
      return 'json';
    case '.yml':
    case '.yaml':
      return 'yaml';
    default:
      return 'text';
  }
}

function inferLayer(relPath: string): DependencyNode['layer'] {
  const lower = relPath.toLowerCase();
  if (lower.includes('security') || lower.includes('auth') || lower.includes('crypto') || lower.includes('vault')) {
    return 'security';
  }
  if (lower.includes('route') || lower.includes('api') || lower.includes('controller') || lower.includes('handler') || lower.includes('rpc')) {
    return 'api';
  }
  if (lower.includes('repo') || lower.includes('db') || lower.includes('store') || lower.includes('migration') || lower.includes('data') || lower.endsWith('.sql')) {
    return 'data';
  }
  if (lower.includes('domain') || lower.includes('service') || lower.includes('processor') || lower.includes('engine') || lower.includes('core')) {
    return 'domain';
  }
  return 'shared';
}

export function parseSourceContent(relPath: string, content: string): ParsedFileAnalysis {
  const sha256 = crypto.createHash('sha256').update(content).digest('hex');
  const lines = content.split('\n');
  const language = inferFileLanguage(relPath);
  const symbols: ParsedSymbol[] = [];
  const imports: string[] = [];
  const invariants: { title: string; summary: string; line: number; snippet: string }[] = [];

  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const trimmed = rawLine.trim();

    // Extract imports across TS/JS, Go, Python, C#
    const tsImport = trimmed.match(/^import\s+.*from\s+['"]([^'"]+)['"]/);
    if (tsImport?.[1]) imports.push(tsImport[1]);
    const pyImport = trimmed.match(/^(?:from\s+([a-zA-Z0-9_.]+)\s+import|import\s+([a-zA-Z0-9_.]+))/);
    if (pyImport) imports.push(pyImport[1] || pyImport[2]);
    const goImport = trimmed.match(/^"([^"]+)"$/);
    if (language === 'go' && goImport?.[1]) imports.push(goImport[1]);

    // Extract symbols
    const classMatch = trimmed.match(/^(?:export\s+)?(?:abstract\s+)?(?:sealed\s+)?(?:public\s+)?class\s+([A-Za-z_][A-Za-z0-9_]*)/);
    if (classMatch?.[1]) {
      const kind = classMatch[1].toLowerCase().includes('service')
        ? 'service'
        : classMatch[1].toLowerCase().includes('middleware')
        ? 'middleware'
        : 'class';
      symbols.push({ name: classMatch[1], kind, line: lineNo });
    }

    const ifaceMatch = trimmed.match(/^(?:export\s+)?(?:interface|type|record)\s+([A-Za-z_][A-Za-z0-9_]*)/);
    if (ifaceMatch?.[1]) {
      symbols.push({ name: ifaceMatch[1], kind: 'interface', line: lineNo });
    }

    const fnMatch =
      trimmed.match(/^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_][A-Za-z0-9_]*)/) ||
      trimmed.match(/^def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/) ||
      trimmed.match(/^func\s+(?:\([^)]+\)\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*\(/);
    if (fnMatch?.[1]) {
      const kind = fnMatch[1].toLowerCase().includes('middleware') ? 'middleware' : 'function';
      symbols.push({ name: fnMatch[1], kind, line: lineNo });
    }

    // Extract business logic / security invariants
    const invMatch = trimmed.match(/^(?:export\s+)?(?:async\s+)?(?:function|def|func)\s+((?:assert|verify|validate|require|enforce|check)[A-Za-z0-9_]*)/i);
    if (invMatch?.[1]) {
      invariants.push({
        title: `Invariant guard: ${invMatch[1]}`,
        summary: `Enforces explicit precondition or domain rule in ${path.basename(relPath)}:${lineNo}.`,
        line: lineNo,
        snippet: trimmed,
      });
    }
    if (
      /INVARIANT:|SECURITY:|BUSINESS RULE:/i.test(trimmed)
    ) {
      const cleanComment = trimmed.replace(/^(\/\/|#|\/\*|\*)\s*/, '').trim();
      invariants.push({
        title: cleanComment.slice(0, 72),
        summary: cleanComment,
        line: lineNo,
        snippet: trimmed,
      });
    }
  });

  return {
    relPath,
    sha256,
    language,
    lineCount: lines.length,
    symbols,
    imports: Array.from(new Set(imports)),
    invariants,
    layer: inferLayer(relPath),
  };
}

export function discoverProjectRulesFromDisk(projectId: string, repoRoot: string): ProjectRule[] {
  const root = assertValidRepoRoot(repoRoot);
  const discovered: ProjectRule[] = [];

  for (const candidate of RULE_SOURCE_CANDIDATES) {
    const full = resolveSafeRepoFile(root, candidate);
    if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;

    const text = fs.readFileSync(full, 'utf8');

    if (candidate === 'tsconfig.json') {
      try {
        const cfg = JSON.parse(text) as { compilerOptions?: { strict?: boolean; noImplicitAny?: boolean } };
        if (cfg.compilerOptions?.strict || cfg.compilerOptions?.noImplicitAny) {
          discovered.push({
            id: `rule-${projectId}-tsconfig-strict`,
            projectId,
            name: 'Enforce TypeScript strict type checking',
            category: 'reliability',
            severity: 'medium',
            source: 'repository',
            sourcePath: candidate,
            enabled: false,
            filePattern: '**/*.{ts,tsx}',
            description: 'Disallow implicit any and unguarded nullable dereferences per repository tsconfig.json.',
            rationale: 'Repository compiler configuration mandates strict static typing.',
            validationStatus: 'valid',
          });
        }
      } catch {
        // Ignore JSONC parse errors
      }
      continue;
    }

    // Parse markdown/bullet rules from SECURITY.md, ARCHITECTURE.md, CONTRIBUTING.md, .cursorrules, etc.
    const lines = text.split('\n');
    let ruleIdx = 0;
    for (const raw of lines) {
      const line = raw.trim();
      const bullet = line.match(/^(?:[-*]|\d+\.)\s+(.{14,})$/);
      if (!bullet) continue;
      const ruleText = bullet[1].replace(/\*\*/g, '').trim();
      if (ruleText.startsWith('http')) continue;

      ruleIdx += 1;
      const lower = `${candidate} ${ruleText}`.toLowerCase();
      const category: ProjectRule['category'] = lower.includes('sql') || lower.includes('secret') || lower.includes('hmac') || lower.includes('auth') || lower.includes('security') || lower.includes('injection')
        ? 'security'
        : lower.includes('layer') || lower.includes('architecture') || lower.includes('boundary') || lower.includes('import')
        ? 'architecture'
        : lower.includes('currency') || lower.includes('ledger') || lower.includes('idempot') || lower.includes('domain') || lower.includes('invariant')
        ? 'domain-logic'
        : lower.includes('test')
        ? 'testing'
        : 'reliability';

      const severity: ProjectRule['severity'] =
        lower.includes('critical') || lower.includes('never') || lower.includes('sql injection') || lower.includes('secret') || lower.includes('parameterized')
          ? 'critical'
          : lower.includes('must') || lower.includes('require') || lower.includes('constant-time') || lower.includes('atomic')
          ? 'high'
          : 'medium';

      const name = ruleText.length > 64 ? `${ruleText.slice(0, 61).trimEnd()}...` : ruleText;
      const hash = crypto.createHash('sha1').update(`${candidate}:${ruleText}`).digest('hex').slice(0, 10);

      discovered.push({
        id: `rule-${projectId}-${hash}`,
        projectId,
        name,
        category,
        severity,
        source: 'repository',
        sourcePath: candidate,
        enabled: false,
        filePattern: category === 'security' ? 'src/**/*' : '**/*',
        description: ruleText,
        rationale: `Discovered directly from repository guideline file ${candidate}.`,
        validationStatus: 'valid',
      });

      if (ruleIdx >= 8) break;
    }
  }

  return discovered;
}

export async function runIncrementalProjectIndex(
  store: SqliteDatabase,
  projectId: string,
  repoRoot: string
): Promise<IncrementalIndexReport> {
  const root = assertValidRepoRoot(repoRoot);
  const now = new Date().toISOString();
  let commitSha = 'HEAD';
  try {
    commitSha = (await runGit(root, ['rev-parse', '--short', 'HEAD'])).trim() || 'HEAD';
  } catch {
    commitSha = 'unborn';
  }

  const jobId = `job-idx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  store.db
    .prepare(
      `INSERT INTO background_jobs (id, project_id, job_type, status, progress, stage_label, created_at, updated_at)
       VALUES (?, ?, 'index', 'running', 10, 'Scanning repository tree', ?, ?)`
    )
    .run(jobId, projectId, now, now);

  try {
    const filePaths = await listRepositorySourceFiles(root);

    // Load previously indexed files from SQLite
    const prevRows = store.db
      .prepare('SELECT id, rel_path, sha256, language, line_count, symbols_json, imports_json FROM indexed_files WHERE project_id = ?')
      .all(projectId) as Array<{
      id: string;
      rel_path: string;
      sha256: string;
      language: string;
      line_count: number;
      symbols_json: string;
      imports_json: string;
    }>;

    const prevMap = new Map(prevRows.map((r) => [r.rel_path, r]));
    const currentSet = new Set(filePaths);

    let addedFiles = 0;
    let modifiedFiles = 0;
    let unchangedFiles = 0;
    let deletedFiles = 0;

    const analyses: ParsedFileAnalysis[] = [];

    const upsertFileStmt = store.db.prepare(`
      INSERT INTO indexed_files (id, project_id, rel_path, sha256, language, line_count, symbols_json, imports_json, last_indexed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(project_id, rel_path) DO UPDATE SET
        sha256 = excluded.sha256,
        language = excluded.language,
        line_count = excluded.line_count,
        symbols_json = excluded.symbols_json,
        imports_json = excluded.imports_json,
        last_indexed_at = excluded.last_indexed_at
    `);

    const deleteFileStmt = store.db.prepare(
      'DELETE FROM indexed_files WHERE project_id = ? AND rel_path = ?'
    );

    // Remove deleted files
    for (const prev of prevRows) {
      if (!currentSet.has(prev.rel_path)) {
        deleteFileStmt.run(projectId, prev.rel_path);
        deletedFiles += 1;
      }
    }

    // Incrementally hash & parse only new or modified files
    for (const relPath of filePaths) {
      const full = resolveSafeRepoFile(root, relPath);
      const stat = fs.statSync(full);
      if (stat.size > 512 * 1024) continue; // skip huge files > 512KB
      const content = fs.readFileSync(full, 'utf8');
      if (content.includes('\0')) continue;

      const sha256 = crypto.createHash('sha256').update(content).digest('hex');
      const prev = prevMap.get(relPath);

      if (prev && prev.sha256 === sha256) {
        unchangedFiles += 1;
        analyses.push({
          relPath,
          sha256,
          language: prev.language,
          lineCount: prev.line_count,
          symbols: JSON.parse(prev.symbols_json) as ParsedSymbol[],
          imports: JSON.parse(prev.imports_json) as string[],
          invariants: parseSourceContent(relPath, content).invariants,
          layer: inferLayer(relPath),
        });
      } else {
        const parsed = parseSourceContent(relPath, content);
        if (prev) modifiedFiles += 1;
        else addedFiles += 1;

        upsertFileStmt.run(
          prev?.id ?? `idx-${crypto.createHash('sha1').update(`${projectId}:${relPath}`).digest('hex').slice(0, 12)}`,
          projectId,
          relPath,
          parsed.sha256,
          parsed.language,
          parsed.lineCount,
          JSON.stringify(parsed.symbols),
          JSON.stringify(parsed.imports),
          now
        );
        analyses.push(parsed);
      }
    }

    // Rebuild dependency graph & persistent architecture/business memory in SQLite
    const codeFiles = analyses.filter((a) =>
      ['typescript', 'javascript', 'go', 'python', 'csharp', 'rust', 'sql'].includes(a.language)
    );

    const layerBuckets: Record<DependencyNode['layer'], ParsedFileAnalysis[]> = {
      api: [],
      security: [],
      domain: [],
      data: [],
      shared: [],
    };
    for (const f of codeFiles) {
      layerBuckets[f.layer].push(f);
    }

    const layerX: Record<DependencyNode['layer'], number> = {
      api: 70,
      security: 270,
      domain: 470,
      data: 680,
      shared: 270,
    };

    const depNodes: DependencyNode[] = [];
    const nodeIdByPath = new Map<string, string>();
    const layersOrder: DependencyNode['layer'][] = ['api', 'security', 'domain', 'data', 'shared'];

    for (const layer of layersOrder) {
      const bucket = layerBuckets[layer].slice(0, 6);
      bucket.forEach((file, idx) => {
        const nodeId = `node-${projectId}-${crypto.createHash('sha1').update(file.relPath).digest('hex').slice(0, 8)}`;
        nodeIdByPath.set(file.relPath, nodeId);
        const yBase = layer === 'shared' ? 280 : 60;
        depNodes.push({
          id: nodeId,
          projectId,
          label: path.basename(file.relPath, path.extname(file.relPath)),
          path: file.relPath,
          layer,
          x: layerX[layer] + (idx % 2) * 18,
          y: yBase + idx * 78,
          symbols: file.symbols.length,
          stale: false,
          summary: `${file.language} module (${file.lineCount} lines, ${file.symbols.length} symbols, ${file.imports.length} imports).`,
        });
      });
    }

    const depEdges: DependencyEdge[] = [];
    for (const file of codeFiles) {
      const fromId = nodeIdByPath.get(file.relPath);
      if (!fromId) continue;
      for (const imp of file.imports) {
        if (!imp.startsWith('.')) continue;
        const resolvedBase = path.posix.normalize(path.posix.join(path.posix.dirname(file.relPath), imp));
        const target = codeFiles.find(
          (candidate) =>
            candidate.relPath === resolvedBase ||
            candidate.relPath.replace(/\.[^.]+$/, '') === resolvedBase ||
            candidate.relPath === `${resolvedBase}/index.ts` ||
            candidate.relPath === `${resolvedBase}/index.js`
        );
        const toId = target ? nodeIdByPath.get(target.relPath) : undefined;
        if (toId && toId !== fromId) {
          depEdges.push({
            id: `edge-${fromId}-${toId}`,
            projectId,
            from: fromId,
            to: toId,
            kind: target?.layer === 'security' ? 'enforces' : 'imports',
          });
        }
      }
    }

    // Build KnowledgeItem records
    const knowledgeItems: KnowledgeItem[] = [];
    const layerSummary = layersOrder
      .filter((l) => layerBuckets[l].length > 0)
      .map((l) => `${l}: ${layerBuckets[l].length} module(s)`)
      .join(', ');

    knowledgeItems.push({
      id: `know-${projectId}-arch-map`,
      projectId,
      kind: 'architecture',
      title: 'Repository Layered Module Architecture',
      summary: `Extracted ${codeFiles.length} code modules across ${layerSummary || 'root'}.`,
      detail: codeFiles
        .slice(0, 12)
        .map((f) => `- [${f.layer}] ${f.relPath} (${f.symbols.map((s) => s.name).join(', ') || 'module'})`)
        .join('\n'),
      sourcePath: '.',
      lastSyncedAt: now,
      stale: false,
    });

    for (const f of analyses) {
      for (const inv of f.invariants) {
        const h = crypto.createHash('sha1').update(`${f.relPath}:${inv.line}:${inv.title}`).digest('hex').slice(0, 8);
        knowledgeItems.push({
          id: `know-${projectId}-inv-${h}`,
          projectId,
          kind: 'invariant',
          title: inv.title,
          summary: inv.summary,
          detail: `Verified in ${f.relPath}:${inv.line}\n${inv.snippet}`,
          sourcePath: `${f.relPath}:${inv.line}`,
          lastSyncedAt: now,
          stale: false,
        });
      }

      for (const sym of f.symbols.slice(0, 4)) {
        const h = crypto.createHash('sha1').update(`${f.relPath}:${sym.name}`).digest('hex').slice(0, 8);
        knowledgeItems.push({
          id: `know-${projectId}-sym-${h}`,
          projectId,
          kind: 'symbol',
          title: sym.name,
          summary: `${sym.kind} declared in ${f.relPath}:${sym.line}`,
          detail: `Layer: ${f.layer} · Imports: ${f.imports.slice(0, 6).join(', ') || 'none'}`,
          sourcePath: `${f.relPath}:${sym.line}`,
          lastSyncedAt: now,
          stale: false,
          symbolKind: sym.kind,
          referencesCount: f.imports.length,
        });
      }

      if (f.language === 'markdown') {
        const h = crypto.createHash('sha1').update(f.relPath).digest('hex').slice(0, 8);
        knowledgeItems.push({
          id: `know-${projectId}-doc-${h}`,
          projectId,
          kind: 'document',
          title: path.basename(f.relPath),
          summary: `Repository documentation file (${f.lineCount} lines).`,
          detail: `Indexed from ${f.relPath} at commit ${commitSha}.`,
          sourcePath: f.relPath,
          lastSyncedAt: now,
          stale: false,
        });
      }
    }

    const totalSymbols = analyses.reduce((sum, f) => sum + f.symbols.length, 0);

    // Persist atomically in SQLite
    store.db.exec('BEGIN IMMEDIATE');
    try {
      store.db.prepare('DELETE FROM dependency_nodes WHERE project_id = ?').run(projectId);
      store.db.prepare('DELETE FROM dependency_edges WHERE project_id = ?').run(projectId);
      store.db.prepare('DELETE FROM knowledge_items WHERE project_id = ?').run(projectId);

      const insNode = store.db.prepare(`
        INSERT INTO dependency_nodes (id, project_id, label, path, layer, x, y, symbols, stale, summary)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const n of depNodes) {
        insNode.run(n.id, n.projectId, n.label, n.path, n.layer, n.x, n.y, n.symbols, n.stale ? 1 : 0, n.summary);
      }

      const insEdge = store.db.prepare(`
        INSERT INTO dependency_edges (id, project_id, from_node, to_node, kind)
        VALUES (?, ?, ?, ?, ?)
      `);
      for (const e of depEdges) {
        insEdge.run(e.id, e.projectId, e.from, e.to, e.kind);
      }

      const insKnow = store.db.prepare(`
        INSERT INTO knowledge_items (id, project_id, kind, title, summary, detail, source_path, last_synced_at, stale, stale_reason, symbol_kind, references_count)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const k of knowledgeItems.slice(0, 80)) {
        insKnow.run(
          k.id,
          k.projectId,
          k.kind,
          k.title,
          k.summary,
          k.detail,
          k.sourcePath,
          k.lastSyncedAt,
          k.stale ? 1 : 0,
          k.staleReason ?? null,
          k.symbolKind ?? null,
          k.referencesCount ?? 0
        );
      }

      store.db
        .prepare(
          `UPDATE projects
           SET indexing_status = 'indexed',
               indexing_progress = 100,
               last_indexed_commit = ?,
               last_indexed_at = ?,
               indexed_files_count = ?,
               symbols_count = ?,
               stale_files_count = 0
           WHERE id = ?`
        )
        .run(commitSha, now, analyses.length, totalSymbols, projectId);

      store.db
        .prepare(
          `UPDATE background_jobs
           SET status = 'completed', progress = 100, stage_label = 'Project intelligence synchronized', result_json = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          JSON.stringify({ addedFiles, modifiedFiles, unchangedFiles, deletedFiles, symbolsCount: totalSymbols }),
          now,
          jobId
        );

      store.db
        .prepare(
          `INSERT INTO activity_events (id, project_id, pr_id, title, detail, timestamp, kind)
           VALUES (?, ?, NULL, ?, ?, ?, 'index')`
        )
        .run(
          `act-idx-${Date.now()}`,
          projectId,
          `Incremental index synced (${commitSha})`,
          `${analyses.length} files (${addedFiles} added, ${modifiedFiles} modified, ${unchangedFiles} unchanged, ${deletedFiles} deleted) · ${totalSymbols} symbols.`,
          now
        );

      store.db.exec('COMMIT');
    } catch (err) {
      store.db.exec('ROLLBACK');
      throw err;
    }

    return {
      projectId,
      commitSha,
      totalFiles: analyses.length,
      addedFiles,
      modifiedFiles,
      unchangedFiles,
      deletedFiles,
      symbolsCount: totalSymbols,
      knowledgeCount: Math.min(80, knowledgeItems.length),
      dependencyNodesCount: depNodes.length,
      dependencyEdgesCount: depEdges.length,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    store.db
      .prepare(
        `UPDATE background_jobs SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ?`
      )
      .run(msg, new Date().toISOString(), jobId);
    throw err;
  }
}

export async function detectStaleFilesOnDisk(
  store: SqliteDatabase,
  projectId: string,
  repoRoot: string
): Promise<string[]> {
  const root = assertValidRepoRoot(repoRoot);
  const currentPaths = await listRepositorySourceFiles(root);
  const prevRows = store.db
    .prepare('SELECT rel_path, sha256 FROM indexed_files WHERE project_id = ?')
    .all(projectId) as Array<{ rel_path: string; sha256: string }>;

  const prevMap = new Map(prevRows.map((r) => [r.rel_path, r.sha256]));
  const stalePaths: string[] = [];

  for (const rel of currentPaths) {
    const full = resolveSafeRepoFile(root, rel);
    const stat = fs.statSync(full);
    if (stat.size > 512 * 1024) continue;
    const content = fs.readFileSync(full, 'utf8');
    if (content.includes('\0')) continue;
    const sha = crypto.createHash('sha256').update(content).digest('hex');
    if (prevMap.get(rel) !== sha) {
      stalePaths.push(rel);
    }
  }

  for (const prev of prevRows) {
    if (!currentPaths.includes(prev.rel_path)) {
      stalePaths.push(prev.rel_path);
    }
  }

  if (stalePaths.length > 0) {
    store.db
      .prepare(`UPDATE projects SET stale_files_count = ?, indexing_status = 'stale' WHERE id = ?`)
      .run(stalePaths.length, projectId);
  }

  return stalePaths;
}
