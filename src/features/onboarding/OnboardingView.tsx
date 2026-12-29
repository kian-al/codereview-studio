import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  FolderGit2,
  FolderOpen,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { isTauriRuntime, pickNativeFolder } from '../../services/rpcClient';
import { useApp } from '../../state/AppContext';
import type { AIProviderId } from '../../types/models';
import {
  AlertBanner,
  Button,
  ProgressBar,
  SeverityLabel,
} from '../../components/ui/Primitives';

const STEPS = ['Welcome', 'AI Provider', 'Repository', 'Rules', 'Ready'];

export const OnboardingView: React.FC = () => {
  const {
    workspaceMode,
    backendRuntime,
    providers,
    rules,
    updateProvider,
    testProviderConnection,
    updateSettings,
    importLocalProject,
    createAndImportFixtureRepo,
    setActiveScreen,
    pushToast,
  } = useApp();

  const [step, setStep] = useState(0);
  const [providerId, setProviderId] = useState<AIProviderId>('gemini');
  const [connectionTested, setConnectionTested] = useState(false);
  const [connectionError, setConnectionError] = useState('');

  // Repo state
  const [repoPath, setRepoPath] = useState('');
  const [repoError, setRepoError] = useState('');
  const [importing, setImporting] = useState(false);
  const [importedProjectId, setImportedProjectId] = useState<string | null>(null);

  const selectedProvider =
    providers.find((p) => p.id === providerId) ?? providers[0];

  const importedRules = importedProjectId
    ? rules.filter((r) => r.projectId === importedProjectId)
    : [];

  const handleTestConnection = async () => {
    setConnectionError('');
    const result = await testProviderConnection(providerId);
    if (result.ok) {
      setConnectionTested(true);
      updateSettings({ activeProvider: providerId });
    } else {
      setConnectionTested(false);
      setConnectionError(result.message);
    }
  };

  const handleImportRealRepo = async (useFixture: boolean) => {
    setRepoError('');
    setImporting(true);
    try {
      const res = useFixture
        ? await createAndImportFixtureRepo()
        : await importLocalProject(repoPath.trim());
      setImportedProjectId(res.projectId);
      setStep(3);
    } catch (err) {
      setRepoError(err instanceof Error ? err.message : String(err));
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[var(--crs-bg)] flex items-start justify-center p-6">
      <div className="w-full max-w-[820px] rounded-[8px] bg-[var(--crs-surface)] border border-[var(--crs-border)] shadow-[var(--crs-shadow-sm)] overflow-hidden my-auto">
        {/* Stepper Header */}
        <div className="px-6 py-3.5 border-b border-[var(--crs-border)] bg-[var(--crs-nav-bg)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {STEPS.map((label, idx) => {
              const completed = idx < step;
              const current = idx === step;
              return (
                <div key={label} className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`w-5 h-5 rounded-full text-[11px] font-mono-code inline-flex items-center justify-center ${
                      completed
                        ? 'bg-[var(--crs-success)] text-white'
                        : current
                        ? 'bg-[var(--crs-accent-btn)] text-white font-semibold'
                        : 'bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] text-[var(--crs-text-muted)]'
                    }`}
                  >
                    {completed ? <Check className="w-3 h-3" /> : idx + 1}
                  </span>
                  <span
                    className={`text-[12px] ${
                      current
                        ? 'text-[var(--crs-text-primary)] font-semibold'
                        : 'text-[var(--crs-text-muted)]'
                    }`}
                  >
                    {label}
                  </span>
                  {idx < STEPS.length - 1 && (
                    <span className="text-[var(--crs-border-strong)] mx-1" aria-hidden="true">
                      /
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setActiveScreen('overview')}
            className="text-[12px] text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Skip to workspace
          </button>
        </div>

        {/* Step Content */}
        <div className="p-6 min-h-[360px] flex flex-col justify-between">
          {step === 0 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--crs-text-primary)]">
                  Welcome to CodeReview Studio
                </h1>
                <p className="text-[13px] text-[var(--crs-text-secondary)] mt-1.5 leading-relaxed max-w-2xl">
                  Set up a local-first AI review workspace backed by SQLite project memory, real Git diff analysis, static security scanning, and evidence-validated findings.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-4 rounded-[6px] bg-[var(--crs-bg)] border border-[var(--crs-border)]">
                  <Cpu className="w-4 h-4 text-[var(--crs-accent)] mb-2" />
                  <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                    Multi-Provider Gateway
                  </h2>
                  <p className="text-[12px] text-[var(--crs-text-secondary)] mt-1 leading-relaxed">
                    Connect Gemini, OpenAI, Anthropic, local Ollama, or custom OpenAI-compatible endpoints.
                  </p>
                </div>
                <div className="p-4 rounded-[6px] bg-[var(--crs-bg)] border border-[var(--crs-border)]">
                  <FolderGit2 className="w-4 h-4 text-[var(--crs-accent)] mb-2" />
                  <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                    Persistent SQLite Memory
                  </h2>
                  <p className="text-[12px] text-[var(--crs-text-secondary)] mt-1 leading-relaxed">
                    SHA-256 incremental indexing stores symbol graphs, dependencies, rules, and review history on disk.
                  </p>
                </div>
                <div className="p-4 rounded-[6px] bg-[var(--crs-bg)] border border-[var(--crs-border)]">
                  <ShieldCheck className="w-4 h-4 text-[var(--crs-accent)] mb-2" />
                  <h2 className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                    Encrypted Local Vault
                  </h2>
                  <p className="text-[12px] text-[var(--crs-text-secondary)] mt-1 leading-relaxed">
                    Provider keys are AES-256-GCM encrypted in local SQLite (or OS keyring under Tauri) and never returned to the browser.
                  </p>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[var(--crs-text-primary)]">
                  Configure AI Provider
                </h2>
                <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-0.5">
                  Select a provider and validate connectivity. You can also manage encrypted keys in Providers & Settings.
                </p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {providers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setProviderId(p.id);
                      setConnectionTested(p.connectionStatus === 'connected');
                      setConnectionError('');
                    }}
                    className={`p-2.5 rounded-[4px] border text-left cursor-pointer transition-colors ${
                      providerId === p.id
                        ? 'bg-[var(--crs-active-row)] border-[var(--crs-accent-border)]'
                        : 'bg-[var(--crs-bg)] border-[var(--crs-border)] hover:bg-[var(--crs-hover)]'
                    }`}
                  >
                    <div className="text-[12px] font-semibold text-[var(--crs-text-primary)] truncate">
                      {p.id === 'openai-compatible'
                        ? 'Custom API'
                        : p.name.replace(' Endpoint', '')}
                    </div>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="onboard-model"
                    className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                  >
                    Model
                  </label>
                  <select
                    id="onboard-model"
                    value={selectedProvider.selectedModel}
                    onChange={(e) =>
                      updateProvider(selectedProvider.id, { selectedModel: e.target.value })
                    }
                    className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12px] font-mono-code text-[var(--crs-text-primary)]"
                  >
                    {selectedProvider.models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label} ({m.contextWindow})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1">
                    Credential Status
                  </div>
                  <div className="h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border)] flex items-center text-[12px] text-[var(--crs-text-secondary)] truncate">
                    {selectedProvider.id === 'gemini'
                      ? backendRuntime.geminiEnvConfigured
                        ? 'Server GEMINI_API_KEY configured'
                        : 'Configure GEMINI_API_KEY in server env'
                      : selectedProvider.requiresKey
                      ? selectedProvider.hasSecret
                        ? `Vault key stored (${selectedProvider.secretHint})`
                        : 'Configure encrypted key in Settings'
                      : selectedProvider.endpointUrl}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border)] flex flex-wrap items-center justify-between gap-3">
                <div className="text-[12px]">
                  {connectionError ? (
                    <span className="inline-flex items-center gap-1.5 text-[var(--crs-error)] font-medium">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {connectionError}
                    </span>
                  ) : connectionTested || selectedProvider.connectionStatus === 'connected' ? (
                    <span className="inline-flex items-center gap-1.5 text-[var(--crs-success)] font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Validation succeeded for {selectedProvider.selectedModel}
                    </span>
                  ) : (
                    <span className="text-[var(--crs-text-secondary)]">
                      Click “Validate Connection” to run a live provider check.
                    </span>
                  )}
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleTestConnection()}
                  disabled={selectedProvider.connectionStatus === 'testing'}
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      selectedProvider.connectionStatus === 'testing' ? 'animate-spin' : ''
                    }`}
                  />
                  <span>Validate Connection</span>
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[var(--crs-text-primary)]">
                  Import & Index Local Git Repository
                </h2>
                <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-0.5">
                  Point to an existing local Git checkout on disk, or initialize a real local fixture Git repository to verify end-to-end indexing and analysis.
                </p>
              </div>

              {repoError && <AlertBanner tone="error">{repoError}</AlertBanner>}

              <div>
                <label
                  htmlFor="onboard-repo-path"
                  className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                >
                  Local Git Directory Path
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="onboard-repo-path"
                    type="text"
                    value={repoPath}
                    onChange={(e) => {
                      setRepoPath(e.target.value);
                      setRepoError('');
                    }}
                    placeholder="/path/to/local-git-repo"
                    className="flex-1 h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12px] font-mono-code text-[var(--crs-text-primary)]"
                  />
                  {isTauriRuntime() && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        void pickNativeFolder().then((picked) => {
                          if (picked) setRepoPath(picked);
                        });
                      }}
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Browse…</span>
                    </Button>
                  )}
                </div>
              </div>

              {importing && (
                <AlertBanner
                  tone="info"
                  title="Discovering repository rules and indexing files into SQLite…"
                >
                  <div className="mt-2">
                    <ProgressBar label="Setup progress" value={65} />
                  </div>
                </AlertBanner>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={importing || workspaceMode !== 'live' || repoPath.trim().length < 2}
                  onClick={() => void handleImportRealRepo(false)}
                >
                  Import & Index Local Path
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={importing || workspaceMode !== 'live'}
                  onClick={() => void handleImportRealRepo(true)}
                >
                  Create & Index Local Fixture Git Repo
                </Button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[16px] font-semibold text-[var(--crs-text-primary)]">
                  Discovered Repository Rules
                </h2>
                <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-0.5">
                  Scanned repository markdown and configuration files and persisted {importedRules.length} enforceable rule(s) in SQLite.
                </p>
              </div>

              <div className="rounded-[6px] border border-[var(--crs-border)] divide-y divide-[var(--crs-border)] bg-[var(--crs-bg)] max-h-60 overflow-y-auto">
                {importedRules.length === 0 ? (
                  <div className="p-4 text-[12px] text-[var(--crs-text-muted)]">
                    No repository rules discovered yet. You can add custom rules in Project Rules at any time.
                  </div>
                ) : (
                  importedRules.map((rule) => (
                    <div key={rule.id} className="p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                          {rule.name}
                        </span>
                        <SeverityLabel severity={rule.severity} compact />
                      </div>
                      <p className="text-[12px] text-[var(--crs-text-secondary)] mt-0.5">
                        {rule.description}
                      </p>
                      <div className="text-[11px] font-mono-code text-[var(--crs-text-muted)] mt-1">
                        Source: {rule.sourcePath ?? rule.source} · {rule.filePattern}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[var(--crs-success)]">
                <CheckCircle2 className="w-5 h-5" />
                <span className="text-[13px] font-semibold">Workspace ready</span>
              </div>
              <h2 className="text-[18px] font-semibold text-[var(--crs-text-primary)]">
                CodeReview Studio is initialized
              </h2>
              <p className="text-[12.5px] text-[var(--crs-text-secondary)] max-w-xl leading-relaxed">
                Your repository index, discovered rules, and Git diffs are persisted in SQLite and ready for review.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    pushToast('Workspace ready.', 'success');
                    setActiveScreen('overview');
                  }}
                >
                  Open Overview
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setActiveScreen('workspace')}
                >
                  Open Review Workspace
                </Button>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="pt-5 mt-6 border-t border-[var(--crs-border)] flex items-center justify-between">
            <Button
              variant="ghost"
              size="sm"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </Button>

            {step < 4 && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setStep((s) => Math.min(4, s + 1))}
              >
                <span>Continue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
