import type {
  AIProviderConfig,
  FindingCategory,
  FindingStatus,
  GitHost,
  Project,
  ProjectRule,
  PullRequest,
  ReviewFinding,
  ReviewStatus,
  Severity,
} from '../types/models';

export const SEVERITY_ORDER: Severity[] = ['critical', 'high', 'medium', 'low'];

export interface SeverityCounts {
  critical: number;
  high: number;
  medium: number;
  low: number;
  total: number;
}

export function countFindingsBySeverity(
  findings: ReviewFinding[],
  options?: { includeResolved?: boolean }
): SeverityCounts {
  const counts: SeverityCounts = { critical: 0, high: 0, medium: 0, low: 0, total: 0 };
  const includeResolved = options?.includeResolved ?? false;

  for (const f of findings) {
    if (!includeResolved && (f.status === 'dismissed' || f.status === 'false-positive')) {
      continue;
    }
    counts[f.severity] += 1;
    counts.total += 1;
  }
  return counts;
}

export function groupFindingsBySeverity(findings: ReviewFinding[]): Record<Severity, ReviewFinding[]> {
  const grouped: Record<Severity, ReviewFinding[]> = {
    critical: [],
    high: [],
    medium: [],
    low: [],
  };
  for (const finding of findings) {
    grouped[finding.severity].push(finding);
  }
  return grouped;
}

export function filterFindings(
  findings: ReviewFinding[],
  filters: {
    category?: FindingCategory | 'all';
    severity?: Severity | 'all';
    status?: FindingStatus | 'all' | 'active';
    search?: string;
    filePath?: string;
  }
): ReviewFinding[] {
  const query = (filters.search ?? '').trim().toLowerCase();

  return findings.filter((f) => {
    if (filters.category && filters.category !== 'all' && f.category !== filters.category) {
      return false;
    }
    if (filters.severity && filters.severity !== 'all' && f.severity !== filters.severity) {
      return false;
    }
    if (filters.status && filters.status !== 'all') {
      if (filters.status === 'active') {
        if (f.status !== 'open' && f.status !== 'accepted') return false;
      } else if (f.status !== filters.status) {
        return false;
      }
    }
    if (filters.filePath && f.filePath !== filters.filePath) {
      return false;
    }
    if (query) {
      const hay = `${f.title} ${f.filePath} ${f.explanation} ${f.violatedRuleName ?? ''} ${f.cwe ?? ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

export interface InboxFilterOptions {
  projectId: string | 'all';
  host: GitHost | 'all';
  status: ReviewStatus | 'all';
  severity: Severity | 'all';
  search: string;
}

export function filterPullRequests(
  prs: PullRequest[],
  allFindings: ReviewFinding[],
  filters: InboxFilterOptions
): PullRequest[] {
  const query = filters.search.trim().toLowerCase();

  return prs.filter((pr) => {
    if (filters.projectId !== 'all' && pr.projectId !== filters.projectId) {
      return false;
    }
    if (filters.host !== 'all' && pr.host !== filters.host) {
      return false;
    }
    if (filters.status !== 'all' && pr.status !== filters.status) {
      return false;
    }
    if (filters.severity !== 'all') {
      const prFindings = allFindings.filter(
        (f) => f.prId === pr.id && f.status !== 'dismissed' && f.status !== 'false-positive'
      );
      if (!prFindings.some((f) => f.severity === filters.severity)) {
        return false;
      }
    }
    if (query) {
      const hay = `#${pr.number} ${pr.title} ${pr.author} ${pr.authorHandle} ${pr.sourceBranch} ${pr.targetBranch}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
}

export function buildSystemPromptPreview(
  project: Project | undefined,
  rules: ProjectRule[],
  options?: { redactSecrets?: boolean }
): { prompt: string; estimatedTokens: number; activeRuleCount: number } {
  const enabledRules = rules.filter((r) => r.enabled);
  const projectName = project?.name ?? 'Workspace Project';
  const stack = project ? `${project.language} / ${project.framework}` : 'General';
  const targetBranch = project?.targetBranch ?? 'main';

  const ruleLines =
    enabledRules.length > 0
      ? enabledRules
          .map(
            (r, idx) =>
              `${idx + 1}. [${r.severity.toUpperCase()} · ${r.category}] ${r.name} (${r.filePattern})\n   Rule: ${r.description}`
          )
          .join('\n')
      : 'No active project rules enabled.';

  const privacyDirective = options?.redactSecrets
    ? 'Privacy Policy: Secret-like tokens, credentials, and PII patterns are redacted locally prior to inference.'
    : 'Privacy Policy: Standard local diff context transmission.';

  const prompt = [
    `You are CodeReview Studio reviewing changes for "${projectName}" (${stack}, base branch: ${targetBranch}).`,
    privacyDirective,
    '',
    '## Project Instructions',
    project?.customInstructions?.trim() || 'Focus on correctness, architectural boundaries, and security regressions.',
    '',
    `## Active Project Rules (${enabledRules.length})`,
    ruleLines,
    '',
    '## Output Contract',
    'Return structured findings referencing exact file paths, line numbers, violated rule IDs, confidence scores, and minimal diff patches.',
  ].join('\n');

  // Rough deterministic token heuristic (~4 chars per token)
  const estimatedTokens = Math.max(1, Math.ceil(prompt.length / 4));
  return { prompt, estimatedTokens, activeRuleCount: enabledRules.length };
}

export interface ValidationResult {
  status: 'valid' | 'warning' | 'invalid';
  message: string;
}

export function validateProjectRule(rule: {
  name: string;
  filePattern: string;
  description: string;
}): ValidationResult {
  const name = rule.name.trim();
  const pattern = rule.filePattern.trim();
  const desc = rule.description.trim();

  if (name.length < 3) {
    return { status: 'invalid', message: 'Rule name must be at least 3 characters.' };
  }
  if (!pattern) {
    return { status: 'invalid', message: 'File glob pattern is required (e.g. src/**/*.ts).' };
  }
  if (desc.length < 12) {
    return { status: 'invalid', message: 'Rule description needs at least 12 characters of actionable guidance.' };
  }
  if (pattern === '*' || pattern === '**/*') {
    return {
      status: 'warning',
      message: 'Broad wildcard pattern applies to every file; scoping by directory improves signal-to-noise.',
    };
  }
  return { status: 'valid', message: 'Rule syntax and scope validated.' };
}

export function validateMockProviderConnection(provider: AIProviderConfig): {
  ok: boolean;
  message: string;
  latencyMs?: number;
} {
  if (provider.requiresKey) {
    const key = provider.mockApiKey.trim();
    if (!key) {
      return {
        ok: false,
        message: 'Enter a mock API key to simulate provider validation (e.g. sk-mock-demo-4821).',
      };
    }
    if (key.toLowerCase().includes('invalid') || key.length < 8) {
      return {
        ok: false,
        message: 'Authentication check failed (simulated 401): key must be at least 8 characters and not marked invalid.',
      };
    }
  } else {
    if (!provider.endpointUrl.trim().startsWith('http')) {
      return {
        ok: false,
        message: 'Provide a valid local or custom HTTP(S) endpoint URL.',
      };
    }
  }

  const baseLatency: Record<string, number> = {
    openai: 214,
    anthropic: 248,
    gemini: 186,
    ollama: 42,
    'openai-compatible': 164,
  };
  return {
    ok: true,
    message: `Connected to ${provider.name} (${provider.selectedModel})`,
    latencyMs: baseLatency[provider.id] ?? 180,
  };
}

export function calculateTokenMetrics(prs: PullRequest[]): {
  totalTokens: number;
  totalCostUsd: number;
  reviewCount: number;
  avgDurationSec: number;
} {
  let totalTokens = 0;
  let totalCostUsd = 0;
  let reviewCount = 0;
  let totalDuration = 0;

  for (const pr of prs) {
    for (const run of pr.reviewHistory) {
      totalTokens += run.tokensUsed;
      totalCostUsd += run.estimatedCostUsd;
      totalDuration += run.durationSec;
      reviewCount += 1;
    }
  }

  return {
    totalTokens,
    totalCostUsd: Number(totalCostUsd.toFixed(2)),
    reviewCount,
    avgDurationSec: reviewCount > 0 ? Math.round(totalDuration / reviewCount) : 0,
  };
}

export function formatTokenCount(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(2)}M`;
  if (tokens >= 1_000) return `${(tokens / 1_000).toFixed(1)}k`;
  return String(tokens);
}
