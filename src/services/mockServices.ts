import { validateMockProviderConnection } from '../core/reviewLogic';
import type {
  AIProviderConfig,
  ProjectRule,
  ReviewFinding,
  ReviewMode,
  ReviewRun,
  UIPreferences,
} from '../types/models';
import { DISCOVERABLE_REPO_RULES } from './mockData';

/**
 * Clean service boundaries designed so a future production Angular/desktop core
 * can replace these mock implementations without altering UI contracts.
 */

const PREFS_STORAGE_KEY = 'codereview_studio_ui_prefs_v1';

export const DEFAULT_UI_PREFERENCES: UIPreferences = {
  theme: 'dark',
  density: 'comfortable',
  sidebarCollapsed: false,
  diffViewMode: 'unified',
  leftPanelWidth: 248,
  rightPanelWidth: 380,
  leftPanelCollapsed: false,
  rightPanelCollapsed: false,
  activeProjectId: 'proj-atlas',
  onboardingCompleted: true,
};

export interface IPreferencesService {
  load(): UIPreferences;
  save(prefs: UIPreferences): void;
  reset(): UIPreferences;
}

export const mockPreferencesService: IPreferencesService = {
  load(): UIPreferences {
    try {
      const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) return DEFAULT_UI_PREFERENCES;
      const parsed = JSON.parse(raw) as Partial<UIPreferences>;
      return { ...DEFAULT_UI_PREFERENCES, ...parsed };
    } catch {
      return DEFAULT_UI_PREFERENCES;
    }
  },
  save(prefs: UIPreferences): void {
    try {
      window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota / private mode failures
    }
  },
  reset(): UIPreferences {
    try {
      window.localStorage.removeItem(PREFS_STORAGE_KEY);
    } catch {
      // Ignore
    }
    return DEFAULT_UI_PREFERENCES;
  },
};

export interface IProviderService {
  testConnection(provider: AIProviderConfig): Promise<{ ok: boolean; message: string; latencyMs?: number }>;
}

export const mockProviderService: IProviderService = {
  async testConnection(provider: AIProviderConfig) {
    await delay(520);
    return validateMockProviderConnection(provider);
  },
};

export interface IRuleDiscoveryService {
  discoverFromRepository(projectId: string): Promise<ProjectRule[]>;
}

export const mockRuleDiscoveryService: IRuleDiscoveryService = {
  async discoverFromRepository(projectId: string) {
    await delay(480);
    return DISCOVERABLE_REPO_RULES.map((rule, idx) => ({
      ...rule,
      id: `discovered-${projectId}-${idx}-${Date.now()}`,
      projectId,
    }));
  },
};

export interface IndexingStage {
  label: string;
  progress: number;
}

export const INDEXING_STAGES: IndexingStage[] = [
  { label: 'Scanning repository tree & git metadata', progress: 18 },
  { label: 'Parsing AST and extracting exported symbols', progress: 44 },
  { label: 'Building cross-module dependency graph', progress: 68 },
  { label: 'Synthesizing architecture & domain invariants', progress: 88 },
  { label: 'Project intelligence synchronized', progress: 100 },
];

export interface ReviewStage {
  label: string;
  progress: number;
}

export const REVIEW_STAGES: ReviewStage[] = [
  { label: 'Loading diff hunks & linked project memory', progress: 22 },
  { label: 'Evaluating active repository rules & invariants', progress: 52 },
  { label: 'Running security & dataflow verification', progress: 78 },
  { label: 'Assembling structured findings & patch suggestions', progress: 100 },
];

export interface SimulatedReviewResult {
  run: ReviewRun;
  newFindings: ReviewFinding[];
  summary: string;
}

export interface IReviewService {
  generateSimulatedReviewResult(params: {
    prId: string;
    projectId: string;
    commitSha: string;
    provider: AIProviderConfig;
    mode: ReviewMode;
    existingFindingsCount: number;
    firstFilePath: string;
  }): SimulatedReviewResult;
}

export const mockReviewService: IReviewService = {
  generateSimulatedReviewResult({
    prId,
    projectId,
    commitSha,
    provider,
    mode,
    existingFindingsCount,
    firstFilePath,
  }) {
    const modeMultiplier = mode === 'fast' ? 0.55 : mode === 'balanced' ? 1 : 1.55;
    const tokensUsed = Math.round(36000 * modeMultiplier);
    const estimatedCostUsd =
      provider.id === 'ollama' ? 0 : Number((0.18 * modeMultiplier).toFixed(2));
    const durationSec = Math.round(18 * modeMultiplier);

    const newFindings: ReviewFinding[] =
      existingFindingsCount === 0
        ? [
            {
              id: `find-sim-${Date.now()}`,
              prId,
              projectId,
              title: 'Validate snapshot expiration before committing FX settlement',
              severity: 'medium',
              category: 'business-logic',
              status: 'open',
              filePath: firstFilePath,
              lineNumber: 6,
              explanation:
                'FxRateSnapshot declares an expiresAt timestamp, but no runtime guard enforces expiration checks prior to settlement ledger posting.',
              impact: 'Expired FX rates could be applied during delayed batch retries.',
              sourceEvidence: 'readonly expiresAt: Date;',
              violatedRuleName: 'Enforce domain invariants before ledger write',
              suggestedFix: `export function assertQuoteFresh(snapshot: FxRateSnapshot, now = new Date()): void {
  if (snapshot.expiresAt.getTime() <= now.getTime()) {
    throw new ExpiredFxQuoteError(snapshot.quoteId);
  }
}`,
              confidence: 88,
              createdAt: 'Just now',
            },
          ]
        : [];

    const totalFindings = existingFindingsCount + newFindings.length;
    const summary =
      newFindings.length > 0
        ? `Completed ${mode} review with ${provider.selectedModel}. Identified ${totalFindings} actionable finding(s) against project intelligence.`
        : `Re-verified diff against ${provider.selectedModel} (${mode} mode). All ${totalFindings} active findings remain valid for commit ${commitSha}.`;

    const run: ReviewRun = {
      id: `run-${Date.now()}`,
      prId,
      commitSha,
      provider: provider.id,
      model: provider.selectedModel,
      mode,
      startedAt: 'Just now',
      durationSec,
      tokensUsed,
      estimatedCostUsd,
      findingsCount: totalFindings,
      status: 'completed',
      summary,
    };

    return { run, newFindings, summary };
  },
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
