import crypto from 'node:crypto';
import { buildSystemPromptPreview } from '../src/core/reviewLogic';
import type {
  AIProviderId,
  DiffFile,
  KnowledgeItem,
  Project,
  ProjectRule,
  ReviewFinding,
  ReviewMode,
  ReviewRun,
  ReviewSettings,
} from '../src/types/models';
import type { SqliteDatabase } from './db';
import { readRepoFileLines } from './gitService';
import { invokeProviderReview } from './providerGateway';
import { redactSecretsInPrompt, runStaticSecurityAndRuleAnalysis } from './securityAnalyzer';
import type { LocalCredentialVault } from './vault';

export interface ValidatedFindingResult {
  finding: ReviewFinding;
  evidenceVerified: boolean;
}

export interface ReviewExecutionResult {
  run: ReviewRun;
  findings: ReviewFinding[];
  rejectedFindingsCount: number;
  aiProviderUsed: boolean;
  aiProviderNote: string;
  summary: string;
}

/**
 * Evidence-Based Finding Validation:
 * Verifies every finding against the actual repository source file or diff hunks:
 * 1. Target filePath must exist in the changed files or on disk inside repoRoot.
 * 2. Target lineNumber must fall within actual file line bounds.
 * 3. sourceEvidence must match (normalized substring) the target line or within ±3 lines.
 */
export function validateFindingAgainstSource(
  candidate: ReviewFinding,
  files: DiffFile[],
  repoRoot?: string | null
): { valid: boolean; adjustedLine?: number; actualLineText?: string } {
  const diffFile = files.find((f) => f.path === candidate.filePath);
  const diskLines = repoRoot ? readRepoFileLines(repoRoot, candidate.filePath) : null;

  if (!diffFile && !diskLines) {
    return { valid: false };
  }

  const evidenceNeedle = candidate.sourceEvidence.trim().slice(0, 48).toLowerCase();

  if (diskLines) {
    if (candidate.lineNumber < 1 || candidate.lineNumber > diskLines.length) {
      return { valid: false };
    }
    const exactLine = diskLines[candidate.lineNumber - 1] ?? '';
    if (!evidenceNeedle || exactLine.toLowerCase().includes(evidenceNeedle)) {
      return { valid: true, adjustedLine: candidate.lineNumber, actualLineText: exactLine.trim() };
    }
    // Check ±3 line window for minor line-number offset
    for (let offset = -3; offset <= 3; offset++) {
      const idx = candidate.lineNumber - 1 + offset;
      if (idx >= 0 && idx < diskLines.length) {
        if (diskLines[idx].toLowerCase().includes(evidenceNeedle)) {
          return { valid: true, adjustedLine: idx + 1, actualLineText: diskLines[idx].trim() };
        }
      }
    }
    return { valid: false };
  }

  // Fallback to diff hunks when reviewing remote PR without local checkout
  if (diffFile) {
    for (const hunk of diffFile.hunks) {
      for (const line of hunk.lines) {
        if (line.newLineNumber === candidate.lineNumber) {
          if (!evidenceNeedle || line.content.toLowerCase().includes(evidenceNeedle)) {
            return { valid: true, adjustedLine: line.newLineNumber, actualLineText: line.content.trim() };
          }
        }
      }
    }
  }

  return { valid: false };
}

export async function executeReviewPipeline(params: {
  store: SqliteDatabase;
  vault: LocalCredentialVault;
  prId: string;
}): Promise<ReviewExecutionResult> {
  const { store, vault, prId } = params;
  const startedMs = Date.now();
  const startedAt = new Date().toISOString();

  const prRow = store.db
    .prepare('SELECT * FROM pull_requests WHERE id = ?')
    .get(prId) as Record<string, unknown> | undefined;
  if (!prRow) {
    throw new Error(`Pull request not found: ${prId}`);
  }

  const projectId = String(prRow.project_id);
  const projectRow = store.db
    .prepare('SELECT * FROM projects WHERE id = ?')
    .get(projectId) as Record<string, unknown> | undefined;
  if (!projectRow) {
    throw new Error(`Project not found: ${projectId}`);
  }

  const localPath = projectRow.local_path ? String(projectRow.local_path) : null;
  const files = JSON.parse(String(prRow.files_json || '[]')) as DiffFile[];
  const commitSha = String(prRow.commit_sha || 'HEAD');

  const settingsRow = store.db
    .prepare('SELECT value_json FROM app_settings WHERE key = ?')
    .get('review_settings') as { value_json: string } | undefined;
  const settings: ReviewSettings = settingsRow
    ? (JSON.parse(settingsRow.value_json) as ReviewSettings)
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

  const providerRow = store.db
    .prepare('SELECT * FROM provider_configs WHERE id = ?')
    .get(settings.activeProvider) as Record<string, unknown> | undefined;

  const activeProviderId = (providerRow?.id ? String(providerRow.id) : settings.activeProvider) as AIProviderId;
  const selectedModel = providerRow?.selected_model ? String(providerRow.selected_model) : 'gemini-helium';
  const endpointUrl = providerRow?.endpoint_url ? String(providerRow.endpoint_url) : '';

  const jobId = `job-rev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  store.db
    .prepare(
      `INSERT INTO background_jobs (id, project_id, job_type, status, progress, stage_label, created_at, updated_at)
       VALUES (?, ?, 'review', 'running', 15, 'Loading project memory and diff hunks', ?, ?)`
    )
    .run(jobId, projectId, startedAt, startedAt);

  try {
    // 1. Load project rules & persistent memory from SQLite
    const ruleRows = store.db
      .prepare('SELECT * FROM project_rules WHERE project_id = ?')
      .all(projectId) as Record<string, unknown>[];
    const rules: ProjectRule[] = ruleRows.map((r) => ({
      id: String(r.id),
      projectId: String(r.project_id),
      name: String(r.name),
      category: String(r.category) as ProjectRule['category'],
      severity: String(r.severity) as ProjectRule['severity'],
      source: String(r.source) as ProjectRule['source'],
      sourcePath: r.source_path ? String(r.source_path) : undefined,
      enabled: Number(r.enabled) === 1,
      filePattern: String(r.file_pattern),
      description: String(r.description),
      rationale: String(r.rationale),
      validationStatus: String(r.validation_status) as ProjectRule['validationStatus'],
    }));

    const knowledgeRows = store.db
      .prepare('SELECT * FROM knowledge_items WHERE project_id = ? LIMIT 30')
      .all(projectId) as Record<string, unknown>[];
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
    }));

    // 2. Run deterministic static security & domain analyzer over actual diff lines
    const staticCandidates = runStaticSecurityAndRuleAnalysis({
      prId,
      projectId,
      files,
      rules,
    });

    // 3. Build grounded prompt with persistent memory + active rules + diff hunks
    const projectModel: Project = {
      id: projectId,
      name: String(projectRow.name),
      fullName: String(projectRow.full_name),
      host: String(projectRow.host) as Project['host'],
      repoUrl: String(projectRow.repo_url),
      language: String(projectRow.language),
      framework: String(projectRow.framework),
      targetBranch: String(projectRow.target_branch),
      availableBranches: JSON.parse(String(projectRow.available_branches_json || '["main"]')) as string[],
      indexingStatus: String(projectRow.indexing_status) as Project['indexingStatus'],
      indexingProgress: Number(projectRow.indexing_progress),
      lastIndexedCommit: String(projectRow.last_indexed_commit),
      lastIndexedAt: String(projectRow.last_indexed_at),
      indexedFilesCount: Number(projectRow.indexed_files_count),
      symbolsCount: Number(projectRow.symbols_count),
      staleFilesCount: Number(projectRow.stale_files_count),
      customInstructions: String(projectRow.custom_instructions),
      description: String(projectRow.description),
    };

    const promptPreview = buildSystemPromptPreview(projectModel, rules, {
      redactSecrets: settings.redactSecretsBeforePrompt,
    });

    const memoryContext = knowledge
      .slice(0, 12)
      .map((k) => `- [${k.kind}] ${k.title}: ${k.summary} (${k.sourcePath})`)
      .join('\n');

    const rawDiffText = files
      .map((f) => {
        const hunks = f.hunks
          .map(
            (h) =>
              `${h.header}\n` +
              h.lines
                .map((l) => `${l.type === 'add' ? `+${l.newLineNumber}` : l.type === 'del' ? `-${l.oldLineNumber}` : ` ${l.newLineNumber}`}: ${l.content}`)
                .join('\n')
          )
          .join('\n');
        return `### File: ${f.path}\n${hunks}`;
      })
      .join('\n\n');

    const diffPayload = settings.redactSecretsBeforePrompt
      ? redactSecretsInPrompt(`## Project Memory\n${memoryContext}\n\n## Diff Hunks\n${rawDiffText}`)
      : `## Project Memory\n${memoryContext}\n\n## Diff Hunks\n${rawDiffText}`;

    // 4. Invoke configured AI provider when credentials/endpoint are configured
    const aiCandidates: ReviewFinding[] = [];
    let aiProviderUsed = false;
    let aiProviderNote = 'Static security & rule engine executed.';
    let aiSummary = '';
    let tokensUsed = Math.ceil((promptPreview.prompt.length + diffPayload.length) / 4);
    let estimatedCostUsd = 0;

    const storedKey = vault.getSecret(activeProviderId);
    const canInvokeProvider =
      (activeProviderId === 'gemini' && Boolean(process.env.GEMINI_API_KEY)) ||
      ((activeProviderId === 'openai' || activeProviderId === 'anthropic') && Boolean(storedKey)) ||
      activeProviderId === 'ollama' ||
      activeProviderId === 'openai-compatible';

    if (canInvokeProvider) {
      try {
        const aiRes = await invokeProviderReview({
          providerId: activeProviderId,
          model: selectedModel,
          endpointUrl,
          apiKey: storedKey,
          systemPrompt: promptPreview.prompt,
          diffPayload,
        });
        aiProviderUsed = true;
        aiProviderNote = `AI review executed via ${activeProviderId} (${selectedModel}, ${aiRes.providerMode}).`;
        aiSummary = aiRes.summary;
        tokensUsed = aiRes.tokensUsed;
        estimatedCostUsd = aiRes.estimatedCostUsd;

        for (const f of aiRes.findings) {
          const validSev = (['critical', 'high', 'medium', 'low'] as const).includes(f.severity)
            ? f.severity
            : 'medium';
          const validCat = (
            ['security', 'architecture', 'business-logic', 'reliability', 'performance', 'maintainability'] as const
          ).includes(f.category)
            ? f.category
            : 'reliability';
          const hash = crypto
            .createHash('sha1')
            .update(`${prId}:${f.filePath}:${f.lineNumber}:${f.title}`)
            .digest('hex')
            .slice(0, 10);

          aiCandidates.push({
            id: `find-ai-${hash}`,
            prId,
            projectId,
            title: f.title,
            severity: validSev,
            category: validCat,
            status: 'open',
            filePath: f.filePath,
            lineNumber: Number(f.lineNumber) || 1,
            explanation: f.explanation,
            impact: f.impact,
            sourceEvidence: f.sourceEvidence,
            suggestedFix: f.suggestedFix,
            confidence: Math.max(1, Math.min(100, Number(f.confidence) || 80)),
            cwe: f.cwe || undefined,
            owasp: f.owasp || undefined,
            createdAt: startedAt,
          });
        }
      } catch (err) {
        aiProviderNote = `AI provider (${activeProviderId}) unavailable (${err instanceof Error ? err.message : String(err)}); static security analyzer findings preserved.`;
      }
    } else {
      aiProviderNote = `Provider ${activeProviderId} has no active credential; static security and repository rule analyzer executed.`;
    }

    // 5. Evidence-based validation against actual source lines & deduplication
    const allCandidates = [...staticCandidates, ...aiCandidates];
    const verifiedFindings: ReviewFinding[] = [];
    const seenKeys = new Set<string>();
    let rejectedFindingsCount = 0;

    for (const candidate of allCandidates) {
      const check = validateFindingAgainstSource(candidate, files, localPath);
      if (!check.valid) {
        rejectedFindingsCount += 1;
        continue;
      }
      const lineNo = check.adjustedLine ?? candidate.lineNumber;
      const dedupeKey = `${candidate.filePath}:${lineNo}:${candidate.cwe ?? candidate.category}:${candidate.title.slice(0, 28).toLowerCase()}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      verifiedFindings.push({
        ...candidate,
        lineNumber: lineNo,
        sourceEvidence: check.actualLineText || candidate.sourceEvidence,
      });
    }

    const durationSec = Math.max(1, Math.round((Date.now() - startedMs) / 1000));
    const criticalCount = verifiedFindings.filter((f) => f.severity === 'critical').length;
    const highCount = verifiedFindings.filter((f) => f.severity === 'high').length;
    const hasBlocking = criticalCount > 0 || highCount > 0;

    const finalSummary =
      aiSummary ||
      `Analyzed ${files.length} changed file(s) at ${commitSha}. Verified ${verifiedFindings.length} evidence-backed finding(s) (${criticalCount} critical, ${highCount} high)${rejectedFindingsCount > 0 ? `; filtered ${rejectedFindingsCount} unverified candidate(s)` : ''}. ${aiProviderNote}`;

    const run: ReviewRun = {
      id: `run-${Date.now()}`,
      prId,
      commitSha,
      provider: activeProviderId,
      model: selectedModel,
      mode: settings.reviewMode as ReviewMode,
      startedAt,
      durationSec,
      tokensUsed,
      estimatedCostUsd,
      findingsCount: verifiedFindings.length,
      status: 'completed',
      summary: finalSummary,
    };

    // 6. Persist findings, review run, security scan, PR status, and job state in SQLite
    store.db.exec('BEGIN IMMEDIATE');
    try {
      const upsertFinding = store.db.prepare(`
        INSERT INTO findings (
          id, pr_id, project_id, title, severity, category, status, file_path, line_number,
          end_line_number, explanation, impact, source_evidence, violated_rule_id, violated_rule_name,
          suggested_fix, confidence, cwe, owasp, evidence_verified, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
        ON CONFLICT(id) DO UPDATE SET
          line_number = excluded.line_number,
          source_evidence = excluded.source_evidence,
          explanation = excluded.explanation,
          suggested_fix = excluded.suggested_fix
      `);

      for (const f of verifiedFindings) {
        upsertFinding.run(
          f.id,
          f.prId,
          f.projectId,
          f.title,
          f.severity,
          f.category,
          f.status,
          f.filePath,
          f.lineNumber,
          f.endLineNumber ?? null,
          f.explanation,
          f.impact,
          f.sourceEvidence,
          f.violatedRuleId ?? null,
          f.violatedRuleName ?? null,
          f.suggestedFix,
          f.confidence,
          f.cwe ?? null,
          f.owasp ?? null,
          f.createdAt
        );
      }

      store.db
        .prepare(
          `INSERT INTO review_runs (
            id, pr_id, project_id, commit_sha, provider, model, mode, started_at,
            duration_sec, tokens_used, estimated_cost_usd, findings_count, status, summary
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          run.id,
          run.prId,
          projectId,
          run.commitSha,
          run.provider,
          run.model,
          run.mode,
          run.startedAt,
          run.durationSec,
          run.tokensUsed,
          run.estimatedCostUsd,
          run.findingsCount,
          run.status,
          run.summary
        );

      const secFindings = verifiedFindings.filter((f) => f.category === 'security');
      store.db
        .prepare(
          `INSERT INTO security_scans (id, project_id, pr_number, commit_sha, scanned_at, critical, high, medium, low, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          `sec-${Date.now()}`,
          projectId,
          Number(prRow.number),
          commitSha,
          startedAt,
          secFindings.filter((f) => f.severity === 'critical').length,
          secFindings.filter((f) => f.severity === 'high').length,
          secFindings.filter((f) => f.severity === 'medium').length,
          secFindings.filter((f) => f.severity === 'low').length,
          secFindings.some((f) => f.severity === 'critical')
            ? 'blocked'
            : secFindings.length > 0
            ? 'flagged'
            : 'passed'
        );

      store.db
        .prepare(
          `UPDATE pull_requests
           SET status = ?, updated_at = ?, ai_summary = ?, risk_assessment = ?
           WHERE id = ?`
        )
        .run(
          hasBlocking ? 'changes-requested' : 'reviewed',
          startedAt,
          finalSummary,
          criticalCount > 0 ? 'high' : highCount > 0 ? 'elevated' : verifiedFindings.length > 0 ? 'moderate' : 'low',
          prId
        );

      store.db
        .prepare(
          `UPDATE background_jobs
           SET status = 'completed', progress = 100, stage_label = 'Review completed', result_json = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(
          JSON.stringify({ runId: run.id, findingsCount: verifiedFindings.length, rejectedFindingsCount, aiProviderUsed }),
          new Date().toISOString(),
          jobId
        );

      store.db
        .prepare(
          `INSERT INTO activity_events (id, project_id, pr_id, title, detail, timestamp, kind)
           VALUES (?, ?, ?, ?, ?, ?, 'review')`
        )
        .run(
          `act-rev-${Date.now()}`,
          projectId,
          prId,
          `Review completed on #${prRow.number}`,
          finalSummary.slice(0, 220),
          startedAt
        );

      store.db.exec('COMMIT');
    } catch (err) {
      store.db.exec('ROLLBACK');
      throw err;
    }

    return {
      run,
      findings: verifiedFindings,
      rejectedFindingsCount,
      aiProviderUsed,
      aiProviderNote,
      summary: finalSummary,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    store.db
      .prepare(`UPDATE background_jobs SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ?`)
      .run(msg, new Date().toISOString(), jobId);
    throw err;
  }
}
