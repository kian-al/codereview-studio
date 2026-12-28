export type ScreenId =
  | 'overview'
  | 'inbox'
  | 'workspace'
  | 'projects'
  | 'intelligence'
  | 'rules'
  | 'security'
  | 'settings'
  | 'onboarding';

export type ThemeMode = 'dark' | 'light';
export type DensityMode = 'compact' | 'comfortable';
export type DiffViewMode = 'unified' | 'split';
export type GitHost = 'github' | 'gitlab' | 'local';

export type Severity = 'critical' | 'high' | 'medium' | 'low';

export type FindingCategory =
  | 'security'
  | 'architecture'
  | 'business-logic'
  | 'reliability'
  | 'performance'
  | 'maintainability';

export type FindingStatus = 'open' | 'accepted' | 'dismissed' | 'false-positive';

export type ReviewStatus = 'pending' | 'in-review' | 'reviewed' | 'changes-requested';

export type IndexingStatus = 'indexed' | 'indexing' | 'stale' | 'error';

export type AIProviderId = 'openai' | 'anthropic' | 'gemini' | 'ollama' | 'openai-compatible';

export type ReviewMode = 'fast' | 'balanced' | 'deep';

export type WorkspaceTab = 'overview' | 'files' | 'findings' | 'security' | 'history';

export interface Project {
  id: string;
  name: string;
  fullName: string;
  host: GitHost;
  repoUrl: string;
  localPath?: string;
  language: string;
  framework: string;
  targetBranch: string;
  availableBranches: string[];
  indexingStatus: IndexingStatus;
  indexingProgress: number;
  lastIndexedCommit: string;
  lastIndexedAt: string;
  indexedFilesCount: number;
  symbolsCount: number;
  staleFilesCount: number;
  customInstructions: string;
  description: string;
}

export interface DiffLine {
  id: string;
  type: 'context' | 'add' | 'del';
  oldLineNumber: number | null;
  newLineNumber: number | null;
  content: string;
}

export interface DiffHunk {
  id: string;
  header: string;
  oldStart: number;
  newStart: number;
  lines: DiffLine[];
}

export interface DiffFile {
  id: string;
  path: string;
  status: 'added' | 'modified' | 'deleted';
  language: 'typescript' | 'go' | 'python' | 'sql' | 'yaml';
  additions: number;
  deletions: number;
  hunks: DiffHunk[];
}

export interface InlineComment {
  id: string;
  filePath: string;
  lineNumber: number;
  author: string;
  role: 'developer' | 'ai';
  createdAt: string;
  body: string;
}

export interface ReviewFinding {
  id: string;
  prId: string;
  projectId: string;
  title: string;
  severity: Severity;
  category: FindingCategory;
  status: FindingStatus;
  filePath: string;
  lineNumber: number;
  endLineNumber?: number;
  explanation: string;
  impact: string;
  sourceEvidence: string;
  violatedRuleId?: string;
  violatedRuleName?: string;
  suggestedFix: string;
  confidence: number; // 0-100
  cwe?: string;
  owasp?: string;
  createdAt: string;
}

export interface ReviewRun {
  id: string;
  prId: string;
  commitSha: string;
  provider: AIProviderId;
  model: string;
  mode: ReviewMode;
  startedAt: string;
  durationSec: number;
  tokensUsed: number;
  estimatedCostUsd: number;
  findingsCount: number;
  status: 'completed' | 'failed';
  summary: string;
}

export interface PullRequest {
  id: string;
  number: number;
  projectId: string;
  host: GitHost;
  title: string;
  description: string;
  author: string;
  authorHandle: string;
  sourceBranch: string;
  targetBranch: string;
  status: ReviewStatus;
  updatedAt: string;
  commitSha: string;
  changedFilesCount: number;
  additions: number;
  deletions: number;
  aiSummary: string;
  riskAssessment: 'low' | 'moderate' | 'elevated' | 'high';
  files: DiffFile[];
  inlineComments: InlineComment[];
  reviewHistory: ReviewRun[];
}

export interface ProjectRule {
  id: string;
  projectId: string;
  name: string;
  category: 'security' | 'architecture' | 'domain-logic' | 'reliability' | 'style' | 'testing';
  severity: Severity;
  source: 'repository' | 'custom' | 'preset';
  sourcePath?: string;
  enabled: boolean;
  filePattern: string;
  description: string;
  rationale: string;
  exampleBad?: string;
  exampleGood?: string;
  validationStatus: 'valid' | 'warning' | 'invalid';
  validationMessage?: string;
}

export interface KnowledgeItem {
  id: string;
  projectId: string;
  kind: 'architecture' | 'invariant' | 'symbol' | 'document';
  title: string;
  summary: string;
  detail: string;
  sourcePath: string;
  lastSyncedAt: string;
  stale: boolean;
  staleReason?: string;
  symbolKind?: 'class' | 'function' | 'interface' | 'service' | 'middleware';
  referencesCount?: number;
}

export interface DependencyNode {
  id: string;
  projectId: string;
  label: string;
  path: string;
  layer: 'api' | 'domain' | 'data' | 'security' | 'shared';
  x: number;
  y: number;
  symbols: number;
  stale: boolean;
  summary: string;
}

export interface DependencyEdge {
  id: string;
  projectId: string;
  from: string;
  to: string;
  kind: 'imports' | 'calls' | 'enforces';
}

export interface AIProviderConfig {
  id: AIProviderId;
  name: string;
  description: string;
  endpointUrl: string;
  models: { id: string; label: string; contextWindow: string; costPer1M: string }[];
  selectedModel: string;
  mockApiKey: string;
  hasSecret?: boolean;
  secretHint?: string;
  requiresKey: boolean;
  connectionStatus: 'untested' | 'testing' | 'connected' | 'error';
  lastCheckedAt?: string;
  lastError?: string;
  latencyMs?: number;
}

export interface ReviewSettings {
  activeProvider: AIProviderId;
  reviewMode: ReviewMode;
  tokenBudget: number;
  maxConcurrency: number;
  autoReviewOnPush: boolean;
  redactSecretsBeforePrompt: boolean;
  zeroDataRetentionHeader: boolean;
  localOnlyMemory: boolean;
}

export interface UIPreferences {
  theme: ThemeMode;
  density: DensityMode;
  sidebarCollapsed: boolean;
  diffViewMode: DiffViewMode;
  leftPanelWidth: number;
  rightPanelWidth: number;
  leftPanelCollapsed: boolean;
  rightPanelCollapsed: boolean;
  activeProjectId: string;
  onboardingCompleted: boolean;
}

export interface ActivityEvent {
  id: string;
  projectId: string;
  prId?: string;
  title: string;
  detail: string;
  timestamp: string;
  kind: 'review' | 'finding' | 'index' | 'rule' | 'security';
}

export interface SecurityScanRecord {
  id: string;
  projectId: string;
  prNumber?: number;
  commitSha: string;
  scannedAt: string;
  critical: number;
  high: number;
  medium: number;
  low: number;
  status: 'passed' | 'flagged' | 'blocked';
}
