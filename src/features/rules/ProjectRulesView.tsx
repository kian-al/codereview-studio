import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileSearch,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { buildSystemPromptPreview, validateProjectRule } from '../../core/reviewLogic';
import { useApp } from '../../state/AppContext';
import type { ProjectRule, Severity } from '../../types/models';
import {
  AlertBanner,
  Button,
  handleTabKeyDown,
  EmptyState,
  Modal,
  PageHeader,
  SeverityLabel,
} from '../../components/ui/Primitives';

export const ProjectRulesView: React.FC = () => {
  const {
    workspaceMode,
    activeProject,
    rules,
    toggleRule,
    upsertRule,
    deleteRule,
    importRules,
    discoverRepositoryRules,
    updateProjectInstructions,
    settings,
    setActiveScreen,
    pushToast,
  } = useApp();

  const [categoryFilter, setCategoryFilter] = useState<ProjectRule['category'] | 'all'>('all');
  const [search, setSearch] = useState('');
  const [rightTab, setRightTab] = useState<'prompt' | 'instructions'>('prompt');
  const [discovering, setDiscovering] = useState(false);
  const [discoveredCandidates, setDiscoveredCandidates] = useState<ProjectRule[]>([]);

  // Rule Editor Modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<ProjectRule | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftCategory, setDraftCategory] = useState<ProjectRule['category']>('security');
  const [draftSeverity, setDraftSeverity] = useState<Severity>('high');
  const [draftPattern, setDraftPattern] = useState('src/**/*.ts');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftRationale, setDraftRationale] = useState('');

  const projectRules = useMemo(
    () => (activeProject ? rules.filter((r) => r.projectId === activeProject.id) : []),
    [rules, activeProject]
  );

  const filteredRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projectRules.filter((r) => {
      if (categoryFilter !== 'all' && r.category !== categoryFilter) return false;
      if (q) {
        const hay = `${r.name} ${r.description} ${r.filePattern} ${r.sourcePath ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [projectRules, categoryFilter, search]);

  const promptPreview = useMemo(
    () =>
      activeProject
        ? buildSystemPromptPreview(activeProject, projectRules, {
            redactSecrets: settings.redactSecretsBeforePrompt,
          })
        : { prompt: '', activeRuleCount: 0, estimatedTokens: 0 },
    [activeProject, projectRules, settings.redactSecretsBeforePrompt]
  );

  const liveValidation = useMemo(
    () =>
      validateProjectRule({
        name: draftName,
        filePattern: draftPattern,
        description: draftDesc,
      }),
    [draftName, draftPattern, draftDesc]
  );

  const openNewRuleModal = () => {
    setEditingRule(null);
    setDraftName('');
    setDraftCategory('security');
    setDraftSeverity('high');
    setDraftPattern('src/**/*.ts');
    setDraftDesc('');
    setDraftRationale('');
    setEditorOpen(true);
  };

  const openEditRuleModal = (rule: ProjectRule) => {
    setEditingRule(rule);
    setDraftName(rule.name);
    setDraftCategory(rule.category);
    setDraftSeverity(rule.severity);
    setDraftPattern(rule.filePattern);
    setDraftDesc(rule.description);
    setDraftRationale(rule.rationale);
    setEditorOpen(true);
  };

  if (!activeProject) {
    return (
      <div className="h-full flex items-center justify-center p-6 bg-[var(--crs-bg)]">
        <div className="max-w-md w-full">
          <EmptyState
            title="No project selected for rule management"
            description="Import a local Git repository first to discover rules from SECURITY.md, ARCHITECTURE.md, CONTRIBUTING.md, or tsconfig.json."
            actionLabel="Go to Projects"
            onAction={() => setActiveScreen('projects')}
          />
        </div>
      </div>
    );
  }

  const saveRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (liveValidation.status === 'invalid') return;

    upsertRule({
      id: editingRule?.id ?? `rule-${Date.now()}`,
      projectId: activeProject.id,
      name: draftName.trim(),
      category: draftCategory,
      severity: draftSeverity,
      source: editingRule?.source ?? 'custom',
      sourcePath: editingRule?.sourcePath,
      enabled: editingRule?.enabled ?? true,
      filePattern: draftPattern.trim(),
      description: draftDesc.trim(),
      rationale: draftRationale.trim() || 'Enforces project engineering standards.',
      validationStatus: liveValidation.status,
      validationMessage: liveValidation.message,
    });
    setEditorOpen(false);
  };

  const handleDiscoverRules = async () => {
    setDiscovering(true);
    try {
      const found = await discoverRepositoryRules(activeProject.id);
      if (workspaceMode === 'demo') {
        setDiscoveredCandidates(found);
      }
      pushToast(
        found.length > 0
          ? `Discovered ${found.length} repository rule(s) from ${activeProject.name}.`
          : 'No additional markdown or config rule files found in repository root.',
        'info'
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : String(err), 'error');
    } finally {
      setDiscovering(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-[var(--crs-bg)] overflow-hidden">
      {/* Pajamas Page Header */}
      <div className="px-6 py-4 bg-[var(--crs-surface)] border-b border-[var(--crs-border)] shrink-0">
        <PageHeader
          breadcrumbs={[activeProject.name, 'Project Rules']}
          title="Project Rules"
          subtitle={`${promptPreview.activeRuleCount} of ${projectRules.length} rules enabled · Compiled prompt uses ~${promptPreview.estimatedTokens} tokens`}
          bordered={false}
          actions={
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleDiscoverRules}
                disabled={discovering}
              >
                <FileSearch className="w-3.5 h-3.5" />
                <span>{discovering ? 'Scanning repository…' : 'Discover Repository Rules'}</span>
              </Button>
              <Button variant="primary" size="sm" onClick={openNewRuleModal}>
                <Plus className="w-3.5 h-3.5" />
                <span>New Rule</span>
              </Button>
            </>
          }
        />
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 xl:grid-cols-12 overflow-hidden">
        {/* Left: Rule Catalog & Discovery */}
        <div className="xl:col-span-7 border-r border-[var(--crs-border)] flex flex-col min-h-0 overflow-hidden">
          {/* Discovered Rules Drawer */}
          {discoveredCandidates.length > 0 && (
            <div className="p-4 border-b border-[var(--crs-border)] bg-[var(--crs-bg)] shrink-0">
              <AlertBanner
                tone="info"
                title={`Discovered ${discoveredCandidates.length} rules from repository files (.eslintrc.json, .codereview/, CODEOWNERS)`}
                actions={
                  <>
                    <Button
                      variant="primary"
                      size="xs"
                      onClick={() => {
                        importRules(discoveredCandidates);
                        setDiscoveredCandidates([]);
                      }}
                    >
                      Import all
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => setDiscoveredCandidates([])}
                    >
                      Dismiss
                    </Button>
                  </>
                }
              >
                <div className="mt-2 space-y-1">
                  {discoveredCandidates.map((c) => (
                    <div
                      key={c.id}
                      className="text-[11.5px] text-[var(--crs-text-secondary)] flex items-center justify-between gap-2"
                    >
                      <span className="truncate">
                        <span className="font-medium text-[var(--crs-text-primary)]">{c.name}</span>{' '}
                        · <span className="font-mono-code text-[11px]">{c.sourcePath}</span>
                      </span>
                      <SeverityLabel severity={c.severity} compact />
                    </div>
                  ))}
                </div>
              </AlertBanner>
            </div>
          )}

          {/* Filters */}
          <div className="px-5 py-2.5 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-3.5 h-3.5 text-[var(--crs-text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search rules or glob patterns…"
                aria-label="Search project rules"
                className="w-full h-8 pl-8 pr-2.5 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] text-[12px] text-[var(--crs-text-primary)]"
              />
            </div>

            <select
              aria-label="Filter rules by category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as ProjectRule['category'] | 'all')
              }
              className="h-8 px-2.5 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] text-[12px] text-[var(--crs-text-primary)]"
            >
              <option value="all">All Categories</option>
              <option value="security">Security</option>
              <option value="architecture">Architecture</option>
              <option value="domain-logic">Domain Logic</option>
              <option value="reliability">Reliability</option>
              <option value="style">Style</option>
              <option value="testing">Testing</option>
            </select>
          </div>

          {/* Rule Rows */}
          <div className="flex-1 overflow-y-auto divide-y divide-[var(--crs-border)] bg-[var(--crs-surface)]">
            {filteredRules.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  title="No rules match your filter"
                  description="Create a custom project rule or scan repository files to import existing guidelines."
                  actionLabel="Create New Rule"
                  onAction={openNewRuleModal}
                />
              </div>
            ) : (
              filteredRules.map((rule) => (
                <div
                  key={rule.id}
                  className={`px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-[var(--crs-hover)] transition-colors ${
                    !rule.enabled ? 'opacity-60' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => openEditRuleModal(rule)}
                        className="text-[13px] font-semibold text-[var(--crs-text-primary)] hover:text-[var(--crs-accent)] text-left cursor-pointer"
                      >
                        {rule.name}
                      </button>
                      <SeverityLabel severity={rule.severity} compact />
                    </div>

                    <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-1 leading-relaxed">
                      {rule.description}
                    </p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--crs-text-muted)]">
                      <span className="capitalize">{rule.category.replace('-', ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-code">{rule.filePattern}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Source:{' '}
                        {rule.sourcePath ? (
                          <span className="font-mono-code">{rule.sourcePath}</span>
                        ) : (
                          <span className="capitalize">{rule.source}</span>
                        )}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[var(--crs-success)] font-medium">
                        <CheckCircle2 className="w-3 h-3" />
                        Valid
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0 pt-0.5">
                    <label className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--crs-text-secondary)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rule.enabled}
                        onChange={() => toggleRule(rule.id)}
                        aria-label={`Toggle rule ${rule.name}`}
                        className="accent-[var(--crs-accent-btn)]"
                      />
                      <span>{rule.enabled ? 'Enabled' : 'Off'}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => deleteRule(rule.id)}
                      aria-label={`Delete rule ${rule.name}`}
                      className="p-1.5 rounded-[4px] text-[var(--crs-text-muted)] hover:text-[var(--crs-error)] hover:bg-[var(--crs-bg)] cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Custom Instructions & Live System Prompt Preview */}
        <div className="xl:col-span-5 flex flex-col min-w-0 min-h-0 bg-[var(--crs-bg)] overflow-hidden">
          <div className="px-4 bg-[var(--crs-nav-bg)] border-b border-[var(--crs-border)] flex flex-wrap items-center justify-between shrink-0">
            <div className="flex items-center gap-1 -mb-px max-w-full overflow-x-auto" aria-label="Rule details" role="tablist" onKeyDown={handleTabKeyDown}>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'prompt'}
                tabIndex={rightTab === 'prompt' ? 0 : -1}
                onClick={() => setRightTab('prompt')}
                className={`h-10 px-3 text-[12.5px] border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  rightTab === 'prompt'
                    ? 'border-[var(--crs-accent)] text-[var(--crs-text-primary)] font-semibold'
                    : 'border-transparent text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)]'
                }`}
              >
                System Prompt Preview
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={rightTab === 'instructions'}
                tabIndex={rightTab === 'instructions' ? 0 : -1}
                onClick={() => setRightTab('instructions')}
                className={`h-10 px-3 text-[12.5px] border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  rightTab === 'instructions'
                    ? 'border-[var(--crs-accent)] text-[var(--crs-text-primary)] font-semibold'
                    : 'border-transparent text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)]'
                }`}
              >
                Custom Instructions
              </button>
            </div>

            {rightTab === 'prompt' && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  if (navigator.clipboard) {
                    navigator.clipboard.writeText(promptPreview.prompt).catch(() => {});
                  }
                  pushToast('System prompt copied to clipboard.', 'success');
                }}
              >
                <Copy className="w-3 h-3" />
                <span>Copy</span>
              </Button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4" role="region" aria-label={rightTab === 'prompt' ? 'System prompt preview' : 'Custom instructions'} tabIndex={rightTab === 'prompt' ? 0 : undefined}>
            {rightTab === 'prompt' ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-[11.5px] text-[var(--crs-text-secondary)] tabular-nums">
                  <span>Assembled dynamically from enabled rules and instructions</span>
                  <span className="font-mono-code">~{promptPreview.estimatedTokens} tokens</span>
                </div>
                <pre className="p-3.5 rounded-[4px] bg-[var(--crs-code-bg)] border border-[var(--crs-border)] font-mono-code text-[11.5px] leading-relaxed text-[var(--crs-text-primary)] whitespace-pre-wrap">
                  {promptPreview.prompt}
                </pre>
              </div>
            ) : (
              <div className="space-y-3">
                <label
                  htmlFor="custom-instructions-textarea"
                  className="block text-[12.5px] font-semibold text-[var(--crs-text-primary)]"
                >
                  Custom Review Instructions for {activeProject.name}
                </label>
                <p className="text-[12px] text-[var(--crs-text-secondary)] leading-relaxed">
                  These instructions are prepended to every review prompt for this project. Changes reflect live in System Prompt Preview.
                </p>
                <textarea
                  id="custom-instructions-textarea"
                  rows={10}
                  value={activeProject.customInstructions}
                  onChange={(e) =>
                    updateProjectInstructions(activeProject.id, e.target.value)
                  }
                  className="w-full p-3 rounded-[4px] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] font-mono-code text-[12px] text-[var(--crs-text-primary)] leading-relaxed"
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Rule Editor Modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingRule ? 'Edit Project Rule' : 'Create Project Rule'}
        subtitle="Define verifiable engineering rules evaluated during every pull request review."
      >
        <form onSubmit={saveRule} className="space-y-3.5">
          <div>
            <label
              htmlFor="rule-name-input"
              className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
            >
              Rule Name
            </label>
            <input
              id="rule-name-input"
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="Require explicit timeout on outbound HTTP calls"
              className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12.5px] text-[var(--crs-text-primary)]"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="rule-cat-select"
                className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
              >
                Category
              </label>
              <select
                id="rule-cat-select"
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value as ProjectRule['category'])}
                className="w-full h-8 px-2 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12px] text-[var(--crs-text-primary)]"
              >
                <option value="security">Security</option>
                <option value="architecture">Architecture</option>
                <option value="domain-logic">Domain Logic</option>
                <option value="reliability">Reliability</option>
                <option value="style">Style</option>
                <option value="testing">Testing</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="rule-sev-select"
                className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
              >
                Severity
              </label>
              <select
                id="rule-sev-select"
                value={draftSeverity}
                onChange={(e) => setDraftSeverity(e.target.value as Severity)}
                className="w-full h-8 px-2 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12px] text-[var(--crs-text-primary)]"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="rule-glob-input"
                className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
              >
                File Pattern
              </label>
              <input
                id="rule-glob-input"
                type="text"
                value={draftPattern}
                onChange={(e) => setDraftPattern(e.target.value)}
                className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12px] font-mono-code text-[var(--crs-text-primary)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="rule-desc-input"
              className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
            >
              Rule Guidance
            </label>
            <textarea
              id="rule-desc-input"
              rows={3}
              value={draftDesc}
              onChange={(e) => setDraftDesc(e.target.value)}
              placeholder="Describe the concrete invariant or pattern the reviewer must enforce…"
              className="w-full p-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12.5px] text-[var(--crs-text-primary)]"
            />
          </div>

          <div>
            <label
              htmlFor="rule-rat-input"
              className="block text-[12px] font-medium text-[var(--crs-text-secondary)] mb-1"
            >
              Rationale (optional)
            </label>
            <input
              id="rule-rat-input"
              type="text"
              value={draftRationale}
              onChange={(e) => setDraftRationale(e.target.value)}
              placeholder="Why this rule matters in production"
              className="w-full h-8 px-2.5 rounded-[4px] bg-[var(--crs-bg)] border border-[var(--crs-border-strong)] text-[12.5px] text-[var(--crs-text-primary)]"
            />
          </div>

          {/* Live Rule Validation Status */}
          <div
            className={`px-3 py-2.5 rounded-[4px] border text-[12px] flex items-center gap-2 ${
              liveValidation.status === 'invalid'
                ? 'bg-[var(--crs-error-bg)] border-[var(--crs-error-border)] text-[var(--crs-error)]'
                : liveValidation.status === 'warning'
                ? 'bg-[var(--crs-warning-bg)] border-[var(--crs-warning-border)] text-[var(--crs-warning)]'
                : 'bg-[var(--crs-success-bg)] border-[var(--crs-success-border)] text-[var(--crs-success)]'
            }`}
          >
            {liveValidation.status === 'invalid' ? (
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            ) : liveValidation.status === 'warning' ? (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{liveValidation.message}</span>
          </div>

          <div className="pt-3 border-t border-[var(--crs-border)] flex items-center justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setEditorOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={liveValidation.status === 'invalid'}
            >
              Save Rule
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
