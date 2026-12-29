import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Keyboard,
  Lock,
  Palette,
  RefreshCw,
  Sliders,
} from 'lucide-react';
import { useApp } from '../../state/AppContext';
import type { AIProviderId, ReviewMode } from '../../types/models';
import { AlertBanner, Button, PageHeader } from '../../components/ui/Primitives';

type SettingsSection = 'providers' | 'engine' | 'privacy' | 'appearance' | 'shortcuts';

const REVIEW_MODES: { id: ReviewMode; name: string; summary: string; tokenEst: string }[] = [
  {
    id: 'fast',
    name: 'Fast',
    summary: 'Single-pass diff review checking critical security issues and syntax invariants.',
    tokenEst: '~18k tokens / PR',
  },
  {
    id: 'balanced',
    name: 'Balanced',
    summary: 'Evaluates diffs with linked symbol definitions, repository rules, and tests.',
    tokenEst: '~42k tokens / PR',
  },
  {
    id: 'deep',
    name: 'Deep',
    summary: 'Cross-module call graph traversal, business invariant verification, and patch synthesis.',
    tokenEst: '~75k tokens / PR',
  },
];

export const SettingsView: React.FC = () => {
  const {
    workspaceMode,
    backendRuntime,
    jobs,
    providers,
    settings,
    preferences,
    updateProvider,
    setProviderSecret,
    deleteProviderSecret,
    testProviderConnection,
    updateSettings,
    updatePreferences,
    resetPreferences,
    pushToast,
  } = useApp();

  const [section, setSection] = useState<SettingsSection>('providers');
  const [selectedProviderId, setSelectedProviderId] = useState<AIProviderId>(
    settings.activeProvider
  );
  const [revealKey, setRevealKey] = useState(false);
  const [secretDraft, setSecretDraft] = useState('');
  const [savingSecret, setSavingSecret] = useState(false);

  const selectedProvider =
    providers.find((p) => p.id === selectedProviderId) ?? providers[0];

  const navItems: { id: SettingsSection; label: string; Icon: React.FC<{ className?: string }> }[] = [
    { id: 'providers', label: 'AI Providers', Icon: Cpu },
    { id: 'engine', label: 'Review Engine', Icon: Sliders },
    { id: 'privacy', label: 'Privacy & Storage', Icon: Lock },
    { id: 'appearance', label: 'Appearance', Icon: Palette },
    { id: 'shortcuts', label: 'Shortcuts', Icon: Keyboard },
  ];

  return (
    <div className="h-full flex flex-col lg:flex-row bg-[var(--crs-bg)] overflow-hidden">
      {/* Left Settings Sub-nav */}
      <select
        aria-label="Settings section"
        className="lg:hidden m-3 p-2 rounded-[var(--crs-radius-sm)] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)]"
        value={section}
        onChange={event => setSection(event.target.value as SettingsSection)}
      >
        {navItems.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
      </select>
      <aside className="hidden lg:flex w-56 shrink-0 bg-[var(--crs-nav-bg)] border-r border-[var(--crs-border)] p-3 flex-col gap-0.5">
        <div className="px-2.5 pb-2 text-[11px] font-semibold text-[var(--crs-text-muted)] uppercase tracking-wider">
          Application Settings
        </div>
        {navItems.map(({ id, label, Icon }) => {
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              aria-current={active ? 'page' : undefined}
              className={`h-8 px-2.5 rounded-[4px] flex items-center gap-2 text-[12.5px] text-left whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? 'bg-[var(--crs-active-row)] text-[var(--crs-text-primary)] font-semibold'
                  : 'text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)]'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 shrink-0 ${
                  active ? 'text-[var(--crs-accent)]' : 'text-[var(--crs-text-muted)]'
                }`}
              />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </aside>

      {/* Main Settings Content */}
      <div className="flex-1 min-w-0 overflow-y-auto p-3 sm:p-6">
        <div className="max-w-3xl space-y-5">
          {section === 'providers' && (
            <>
              <PageHeader
                breadcrumbs={['Settings', 'AI Providers']}
                title="AI Providers"
                subtitle={
                  workspaceMode === 'demo'
                    ? 'Demo Mode active: provider validation is simulated locally.'
                    : 'Configure real AI providers. Gemini uses the server-side GEMINI_API_KEY environment variable; other provider credentials are encrypted in the local vault and never sent back to the browser.'
                }
              />

              {/* Provider Selector Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
                {providers.map((p) => {
                  const isSelected = p.id === selectedProvider.id;
                  const isPrimary = p.id === settings.activeProvider;
                  const shortTileLabel =
                    p.id === 'openai-compatible'
                      ? 'Custom API'
                      : p.name.replace(' Endpoint', '');
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setSelectedProviderId(p.id);
                        setRevealKey(false);
                      }}
                      className={`p-2.5 rounded-[4px] border text-left cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[var(--crs-active-row)] border-[var(--crs-accent-border)]'
                          : 'bg-[var(--crs-surface)] border-[var(--crs-border)] hover:bg-[var(--crs-hover)]'
                      }`}
                    >
                      <div className="text-[12px] font-semibold text-[var(--crs-text-primary)] break-words">
                        {shortTileLabel}
                      </div>
                      <div className="mt-1 text-[10.5px] flex flex-wrap items-center justify-between gap-1">
                        <span
                          className={
                            p.connectionStatus === 'connected'
                              ? 'text-[var(--crs-success)] font-medium'
                              : p.connectionStatus === 'error'
                              ? 'text-[var(--crs-error)] font-medium'
                              : 'text-[var(--crs-text-muted)]'
                          }
                        >
                          {p.connectionStatus === 'connected'
                            ? 'Ready'
                            : p.connectionStatus === 'error'
                            ? 'Error'
                            : 'Untested'}
                        </span>
                        {isPrimary && (
                          <span className="text-[var(--crs-accent)] font-semibold">Active</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Provider Configuration Form */}
              <div className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
                <div className="px-4 py-3 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[14px] font-semibold text-[var(--crs-text-primary)]">
                      {selectedProvider.name}
                    </h2>
                    <p className="text-[12px] text-[var(--crs-text-secondary)] mt-0.5">
                      {selectedProvider.description}
                    </p>
                  </div>
                  {settings.activeProvider !== selectedProvider.id ? (
                    <Button
                      variant="primary"
                      size="xs"
                      onClick={() => updateSettings({ activeProvider: selectedProvider.id })}
                    >
                      Set as Active Provider
                    </Button>
                  ) : (
                    <span className="text-[11.5px] font-semibold text-[var(--crs-accent)]">
                      Active review provider
                    </span>
                  )}
                </div>

                <div className="p-4 space-y-4">
                  {/* Model Selection */}
                  <div>
                    <label
                      htmlFor="provider-model-select"
                      className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                    >
                      Model
                    </label>
                    <select
                      id="provider-model-select"
                      value={selectedProvider.selectedModel}
                      onChange={(e) =>
                        updateProvider(selectedProvider.id, { selectedModel: e.target.value })
                      }
                      className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12.5px] font-mono-code text-[var(--crs-text-primary)]"
                    >
                      {selectedProvider.models.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label} — {m.contextWindow} ctx · {m.costPer1M}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Endpoint URL */}
                  <div>
                    <label
                      htmlFor="provider-endpoint-input"
                      className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                    >
                      Endpoint URL
                    </label>
                    <input
                      id="provider-endpoint-input"
                      type="text"
                      value={selectedProvider.endpointUrl}
                      onChange={(e) =>
                        updateProvider(selectedProvider.id, { endpointUrl: e.target.value })
                      }
                      className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12px] font-mono-code text-[var(--crs-text-primary)]"
                    />
                  </div>

                  {/* Credential Management */}
                  {selectedProvider.requiresKey && (
                    <div>
                      {workspaceMode === 'live' && selectedProvider.id === 'gemini' ? (
                        <AlertBanner
                          tone={backendRuntime.geminiEnvConfigured ? 'success' : 'warning'}
                          title="Server-Managed Gemini Credential"
                        >
                          Gemini runs server-side via the{' '}
                          <span className="font-mono-code">@google/genai</span> Interactions API using{' '}
                          <span className="font-mono-code">process.env.GEMINI_API_KEY</span>. Status:{' '}
                          <span className="font-semibold text-[var(--crs-text-primary)]">
                            {backendRuntime.geminiEnvConfigured
                              ? 'Configured in server environment'
                              : 'Not set in server environment'}
                          </span>
                          .
                        </AlertBanner>
                      ) : workspaceMode === 'live' ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <label
                              htmlFor="provider-key-input"
                              className="block text-[12px] font-medium text-[var(--crs-text-secondary)]"
                            >
                              Encrypted Local Vault Credential ({selectedProvider.name})
                            </label>
                            <span className="text-[11px] font-mono-code text-[var(--crs-text-muted)]">
                              {selectedProvider.hasSecret
                                ? `Stored (${selectedProvider.secretHint ?? 'encrypted'})`
                                : 'No key stored'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              id="provider-key-input"
                              type={revealKey ? 'text' : 'password'}
                              value={secretDraft}
                              onChange={(e) => setSecretDraft(e.target.value)}
                              placeholder={
                                selectedProvider.hasSecret
                                  ? 'Enter a new key to rotate stored secret'
                                  : 'Enter API key to encrypt in local vault'
                              }
                              className="min-w-0 flex-1 h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12px] font-mono-code text-[var(--crs-text-primary)]"
                            />
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setRevealKey((v) => !v)}
                              aria-label={revealKey ? 'Hide API key input' : 'Show API key input'}
                            >
                              {revealKey ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </Button>
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={savingSecret || secretDraft.trim().length < 4}
                              onClick={() => {
                                setSavingSecret(true);
                                void setProviderSecret(selectedProvider.id, secretDraft.trim())
                                  .then(() => setSecretDraft(''))
                                  .catch((err) =>
                                    pushToast(
                                      err instanceof Error ? err.message : String(err),
                                      'error'
                                    )
                                  )
                                  .finally(() => setSavingSecret(false));
                              }}
                            >
                              Save to Vault
                            </Button>
                            {selectedProvider.hasSecret && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => void deleteProviderSecret(selectedProvider.id)}
                              >
                                Clear
                              </Button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label
                            htmlFor="provider-key-input"
                            className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
                          >
                            Demo Mode Key (simulated only)
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              id="provider-key-input"
                              type={revealKey ? 'text' : 'password'}
                              value={selectedProvider.mockApiKey}
                              onChange={(e) =>
                                updateProvider(selectedProvider.id, {
                                  mockApiKey: e.target.value,
                                  connectionStatus: 'untested',
                                  lastError: undefined,
                                })
                              }
                              placeholder="sk-mock-demo-4821"
                              className="min-w-0 flex-1 h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12px] font-mono-code text-[var(--crs-text-primary)]"
                            />
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => setRevealKey((v) => !v)}
                              aria-label={revealKey ? 'Hide mock API key' : 'Show mock API key'}
                            >
                              {revealKey ? (
                                <EyeOff className="w-3.5 h-3.5" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" />
                              )}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Connection Test */}
                  <div className="pt-3 border-t border-[var(--crs-border)] flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[12px]">
                      {selectedProvider.connectionStatus === 'connected' ? (
                        <span className="inline-flex items-center gap-1.5 text-[var(--crs-success)] font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Connected · {selectedProvider.latencyMs}ms{' '}
                          {workspaceMode === 'demo' ? 'simulated check' : 'live check'} (
                          {selectedProvider.lastCheckedAt})
                        </span>
                      ) : selectedProvider.connectionStatus === 'error' ? (
                        <span className="inline-flex items-center gap-1.5 text-[var(--crs-error)] font-medium">
                          <AlertCircle className="w-3.5 h-3.5" />
                          {selectedProvider.lastError}
                        </span>
                      ) : (
                        <span className="text-[var(--crs-text-muted)]">
                          Connection not verified yet.
                        </span>
                      )}
                    </div>

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => testProviderConnection(selectedProvider.id)}
                      disabled={selectedProvider.connectionStatus === 'testing'}
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          selectedProvider.connectionStatus === 'testing' ? 'animate-spin' : ''
                        }`}
                      />
                      <span>
                        {selectedProvider.connectionStatus === 'testing'
                          ? 'Validating…'
                          : 'Test Connection'}
                      </span>
                    </Button>
                  </div>
                </div>
              </div>
            </>
          )}

          {section === 'engine' && (
            <>
              <PageHeader
                breadcrumbs={['Settings', 'Review Engine']}
                title="Review Engine"
                subtitle="Balance depth of architectural reasoning, token budgets, and concurrent file analysis."
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {REVIEW_MODES.map((m) => {
                  const active = settings.reviewMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => updateSettings({ reviewMode: m.id })}
                      aria-pressed={active}
                      className={`p-3.5 rounded-[6px] border text-left cursor-pointer transition-colors ${
                        active
                          ? 'bg-[var(--crs-active-row)] border-[var(--crs-accent-border)]'
                          : 'bg-[var(--crs-surface)] border-[var(--crs-border)] hover:bg-[var(--crs-hover)]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                          {m.name}
                        </span>
                        {active && (
                          <span className="text-[11px] font-semibold text-[var(--crs-accent)]">
                            Selected
                          </span>
                        )}
                      </div>
                      <p className="text-[12px] text-[var(--crs-text-secondary)] mt-1.5 leading-relaxed">
                        {m.summary}
                      </p>
                      <div className="mt-2.5 text-[11px] font-mono-code text-[var(--crs-text-muted)]">
                        {m.tokenEst}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] space-y-4">
                <div>
                  <div className="flex items-center justify-between text-[12px] mb-1.5">
                    <label
                      htmlFor="token-budget-range"
                      className="font-medium text-[var(--crs-text-primary)]"
                    >
                      Per-Review Token Budget
                    </label>
                    <span className="font-mono-code tabular-nums text-[var(--crs-accent)] font-medium">
                      {settings.tokenBudget.toLocaleString()} tokens
                    </span>
                  </div>
                  <input
                    id="token-budget-range"
                    type="range"
                    min={20000}
                    max={250000}
                    step={10000}
                    value={settings.tokenBudget}
                    onChange={(e) => updateSettings({ tokenBudget: Number(e.target.value) })}
                    className="w-full accent-[var(--crs-accent-btn)]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--crs-border)]">
                  <div>
                    <label
                      htmlFor="concurrency-select"
                      className="block text-[12px] font-medium text-[var(--crs-text-primary)] mb-1"
                    >
                      Max Concurrent File Analyzers
                    </label>
                    <select
                      id="concurrency-select"
                      value={settings.maxConcurrency}
                      onChange={(e) => updateSettings({ maxConcurrency: Number(e.target.value) })}
                      className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12.5px] font-mono-code text-[var(--crs-text-primary)]"
                    >
                      {[1, 2, 4, 6, 8].map((n) => (
                        <option key={n} value={n}>
                          {n} parallel workers
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border)]">
                    <div>
                      <div className="text-[12px] font-medium text-[var(--crs-text-primary)]">
                        Auto-review on PR push
                      </div>
                      <div className="text-[11px] text-[var(--crs-text-muted)]">
                        Queue incremental diff reviews automatically
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      aria-label="Auto-review on PR push"
                      checked={settings.autoReviewOnPush}
                      onChange={(e) => updateSettings({ autoReviewOnPush: e.target.checked })}
                      className="accent-[var(--crs-accent-btn)]"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {section === 'privacy' && (
            <>
              <PageHeader
                breadcrumbs={['Settings', 'Privacy & Storage']}
                title="Privacy & Local Storage"
                subtitle="Control redaction guardrails, retention headers, and local desktop memory preferences."
              />

              <div className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] divide-y divide-[var(--crs-border)]">
                {[
                  {
                    key: 'redactSecretsBeforePrompt' as const,
                    title: 'Redact secrets & credentials before prompt assembly',
                    desc: 'Scrubs API keys, private PEM blocks, and bearer tokens locally prior to inference.',
                  },
                  {
                    key: 'zeroDataRetentionHeader' as const,
                    title: 'Send zero-data-retention provider headers',
                    desc: 'Requests providers not to store diffs or use code context for training.',
                  },
                  {
                    key: 'localOnlyMemory' as const,
                    title: 'Store project intelligence exclusively on local disk',
                    desc: 'Keep symbol graphs, invariants, and architectural notes inside your workspace directory.',
                  },
                ].map((item) => (
                  <label
                    key={item.key}
                    className="p-4 flex items-center justify-between gap-4 cursor-pointer hover:bg-[var(--crs-hover)] transition-colors"
                  >
                    <div>
                      <div className="text-[13px] font-medium text-[var(--crs-text-primary)]">
                        {item.title}
                      </div>
                      <div className="text-[12px] text-[var(--crs-text-secondary)] mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings[item.key]}
                      onChange={(e) => updateSettings({ [item.key]: e.target.checked })}
                      className="accent-[var(--crs-accent-btn)] shrink-0"
                    />
                  </label>
                ))}
              </div>

              <div className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] overflow-hidden">
                <div className="px-4 py-2.5 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)]">
                  <div className="text-[13px] font-semibold text-[var(--crs-text-primary)]">
                    Local SQLite Persistence & Background Jobs
                  </div>
                </div>
                <div className="p-4 space-y-2.5">
                  <div className="text-[12px] font-mono-code text-[var(--crs-text-secondary)] break-all">
                    Runtime: {backendRuntime.backend} · Migrations: {backendRuntime.migrationsApplied} · DB: {backendRuntime.dbPath}
                  </div>
                  {jobs.length > 0 && (
                    <div className="border border-[var(--crs-border)] rounded-[4px] divide-y divide-[var(--crs-border)] bg-[var(--crs-bg)]">
                      {jobs.slice(0, 6).map((job) => (
                        <div
                          key={job.id}
                          className="px-3 py-2 flex items-center justify-between gap-3 text-[11.5px]"
                        >
                          <span className="font-mono-code text-[var(--crs-text-primary)] truncate">
                            {job.jobType} · {job.stageLabel}
                          </span>
                          <span
                            className={`font-mono-code shrink-0 font-medium ${
                              job.status === 'completed'
                                ? 'text-[var(--crs-success)]'
                                : job.status === 'failed'
                                ? 'text-[var(--crs-error)]'
                                : 'text-[var(--crs-accent)]'
                            }`}
                          >
                            {job.status} ({job.progress}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] flex items-center justify-between gap-4">
                <div>
                  <div className="text-[13px] font-medium text-[var(--crs-text-primary)]">
                    Reset Saved UI Preferences
                  </div>
                  <div className="text-[12px] text-[var(--crs-text-secondary)]">
                    Restore default dark theme, comfortable density, and panel split sizes.
                  </div>
                </div>
                <Button variant="secondary" size="sm" onClick={resetPreferences}>
                  Reset Preferences
                </Button>
              </div>
            </>
          )}

          {section === 'appearance' && (
            <>
              <PageHeader
                breadcrumbs={['Settings', 'Appearance']}
                title="Appearance & Workspace Preferences"
                subtitle="Non-sensitive UI preferences are persisted locally in your browser."
              />

              <div className="p-4 rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13px] font-medium text-[var(--crs-text-primary)]">
                      Color Theme
                    </div>
                    <div className="text-[12px] text-[var(--crs-text-secondary)]">
                      Switch between Pajamas dark obsidian workspace and high-contrast light surface.
                    </div>
                  </div>
                  <div className="inline-flex p-0.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)]">
                    {(['dark', 'light'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => updatePreferences({ theme: t })}
                        aria-pressed={preferences.theme === t}
                        className={`h-7 px-3 rounded-[3px] text-[12px] capitalize cursor-pointer transition-colors ${
                          preferences.theme === t
                            ? 'bg-[var(--crs-accent-btn)] text-white font-medium'
                            : 'text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)]'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--crs-border)] flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13px] font-medium text-[var(--crs-text-primary)]">
                      Interface Density
                    </div>
                    <div className="text-[12px] text-[var(--crs-text-secondary)]">
                      Adjust vertical padding across tables, lists, and inspector rows.
                    </div>
                  </div>
                  <div className="inline-flex p-0.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)]">
                    {(['compact', 'comfortable'] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => updatePreferences({ density: d })}
                        aria-pressed={preferences.density === d}
                        className={`h-7 px-3 rounded-[3px] text-[12px] capitalize cursor-pointer transition-colors ${
                          preferences.density === d
                            ? 'bg-[var(--crs-accent-btn)] text-white font-medium'
                            : 'text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)]'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--crs-border)] flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13px] font-medium text-[var(--crs-text-primary)]">
                      Default Code Diff Layout
                    </div>
                    <div className="text-[12px] text-[var(--crs-text-secondary)]">
                      Choose Unified inline diff or Split side-by-side comparison.
                    </div>
                  </div>
                  <div className="inline-flex p-0.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)]">
                    {(['unified', 'split'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => updatePreferences({ diffViewMode: m })}
                        aria-pressed={preferences.diffViewMode === m}
                        className={`h-7 px-3 rounded-[3px] text-[12px] capitalize cursor-pointer transition-colors ${
                          preferences.diffViewMode === m
                            ? 'bg-[var(--crs-accent-btn)] text-white font-medium'
                            : 'text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {section === 'shortcuts' && (
            <>
              <PageHeader
                breadcrumbs={['Settings', 'Shortcuts']}
                title="Keyboard Shortcuts"
                subtitle="Fast keyboard controls built for desktop code review triage."
              />

              <div className="rounded-[6px] bg-[var(--crs-surface)] border border-[var(--crs-border)] divide-y divide-[var(--crs-border)]">
                {[
                  { keys: '⌘ K / Ctrl K', action: 'Open Command Palette & global search' },
                  { keys: '[', action: 'Collapse or expand left navigation sidebar' },
                  { keys: ']', action: 'Collapse or expand right findings inspector' },
                  { keys: 'U', action: 'Switch Review Workspace diff to Unified view' },
                  { keys: 'S', action: 'Switch Review Workspace diff to Split view' },
                  { keys: '?', action: 'Open keyboard shortcuts dialog' },
                ].map((row) => (
                  <div
                    key={row.keys}
                    className="px-4 py-3 flex items-center justify-between text-[12.5px]"
                  >
                    <span className="text-[var(--crs-text-primary)]">{row.action}</span>
                    <kbd className="px-2 py-0.5 rounded-[4px] bg-[var(--crs-nav-bg)] border border-[var(--crs-border-strong)] font-mono-code text-[11px] text-[var(--crs-text-secondary)]">
                      {row.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
