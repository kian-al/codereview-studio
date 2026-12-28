import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  INITIAL_ACTIVITY,
  INITIAL_DEPENDENCY_EDGES,
  INITIAL_DEPENDENCY_NODES,
  INITIAL_FINDINGS,
  INITIAL_KNOWLEDGE,
  INITIAL_PROJECTS,
  INITIAL_PROVIDERS,
  INITIAL_PULL_REQUESTS,
  INITIAL_RULES,
  INITIAL_SECURITY_HISTORY,
  INITIAL_SETTINGS,
} from '../services/mockData';
import {
  INDEXING_STAGES,
  REVIEW_STAGES,
  mockPreferencesService,
  mockProviderService,
  mockReviewService,
  mockRuleDiscoveryService,
} from '../services/mockServices';
import { isTauriRuntime, rpcCall } from '../services/rpcClient';
import type {
  AIProviderConfig,
  AIProviderId,
  ActivityEvent,
  DependencyEdge,
  DependencyNode,
  FindingStatus,
  GitHost,
  KnowledgeItem,
  Project,
  ProjectRule,
  PullRequest,
  ReviewFinding,
  ReviewSettings,
  ScreenId,
  SecurityScanRecord,
  UIPreferences,
  WorkspaceTab,
} from '../types/models';

export type WorkspaceMode = 'live' | 'demo';

export interface BackendRuntimeInfo {
  mode: 'local-backend' | 'demo';
  backend: string;
  dbPath: string;
  migrationsApplied: number;
  geminiEnvConfigured: boolean;
  isTauri: boolean;
}

export interface BackgroundJobRecord {
  id: string;
  projectId: string | null;
  jobType: string;
  status: string;
  progress: number;
  stageLabel: string;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

interface WorkspaceBootstrapResponse {
  runtime: Omit<BackendRuntimeInfo, 'isTauri'>;
  projects: Project[];
  pullRequests: PullRequest[];
  findings: ReviewFinding[];
  rules: ProjectRule[];
  knowledge: KnowledgeItem[];
  dependencyNodes: DependencyNode[];
  dependencyEdges: DependencyEdge[];
  securityHistory: SecurityScanRecord[];
  providers: AIProviderConfig[];
  settings: ReviewSettings;
  activities: ActivityEvent[];
  jobs: BackgroundJobRecord[];
}

export interface ToastNotice {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

export interface ReviewSimulationState {
  prId: string;
  stageLabel: string;
  progress: number;
}

export interface IndexingSimulationState {
  projectId: string;
  stageLabel: string;
  progress: number;
}

interface AppContextValue {
  // Runtime & Mode
  workspaceMode: WorkspaceMode;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  backendRuntime: BackendRuntimeInfo;
  isLoadingWorkspace: boolean;
  backendError: string | null;
  jobs: BackgroundJobRecord[];
  refreshWorkspace: () => Promise<void>;

  // Navigation
  activeScreen: ScreenId;
  setActiveScreen: (screen: ScreenId) => void;
  workspaceTab: WorkspaceTab;
  setWorkspaceTab: (tab: WorkspaceTab) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (open: boolean) => void;

  // Preferences
  preferences: UIPreferences;
  updatePreferences: (patch: Partial<UIPreferences>) => void;
  resetPreferences: () => void;

  // Projects
  projects: Project[];
  activeProject: Project | null;
  setActiveProjectId: (projectId: string) => void;
  addProject: (input: {
    name: string;
    fullName: string;
    host: GitHost;
    repoUrl: string;
    language: string;
    framework: string;
    targetBranch: string;
    description: string;
  }) => Promise<Project | null>;
  importLocalProject: (repoPath: string, description?: string) => Promise<{ projectId: string; prId: string }>;
  createAndImportFixtureRepo: () => Promise<{ projectId: string; prId: string }>;
  refreshProjectDiff: (projectId: string) => Promise<void>;
  syncRemoteProject: (projectId: string) => Promise<number>;
  updateProjectBranch: (projectId: string, branch: string) => void;
  updateProjectInstructions: (projectId: string, instructions: string) => void;
  triggerProjectReindex: (projectId: string) => void;
  indexingSimulation: IndexingSimulationState | null;

  // Pull Requests & Review Workspace
  pullRequests: PullRequest[];
  activePrId: string;
  activePr: PullRequest | null;
  openPrInWorkspace: (
    prId: string,
    options?: { filePath?: string; lineNumber?: number; findingId?: string; tab?: WorkspaceTab }
  ) => void;
  selectedFilePath: string;
  setSelectedFilePath: (path: string) => void;
  highlightedLine: number | null;
  setHighlightedLine: (line: number | null) => void;
  selectedFindingId: string | null;
  setSelectedFindingId: (id: string | null) => void;
  navigateToFinding: (finding: ReviewFinding) => void;
  addInlineComment: (prId: string, filePath: string, lineNumber: number, body: string) => void;
  startReviewSimulation: (prId: string) => void;
  reviewSimulation: ReviewSimulationState | null;

  // Findings
  findings: ReviewFinding[];
  updateFindingStatus: (findingId: string, status: FindingStatus) => void;

  // Rules
  rules: ProjectRule[];
  toggleRule: (ruleId: string) => void;
  upsertRule: (rule: ProjectRule) => void;
  deleteRule: (ruleId: string) => void;
  importRules: (newRules: ProjectRule[]) => void;
  discoverRepositoryRules: (projectId: string) => Promise<ProjectRule[]>;

  // Intelligence
  knowledge: KnowledgeItem[];
  dependencyNodes: DependencyNode[];
  dependencyEdges: DependencyEdge[];

  // Security
  securityHistory: SecurityScanRecord[];

  // Providers & Settings
  providers: AIProviderConfig[];
  settings: ReviewSettings;
  updateProvider: (providerId: AIProviderId, patch: Partial<AIProviderConfig>) => void;
  setProviderSecret: (providerId: string, secret: string) => Promise<{ ok: boolean; hint?: string }>;
  deleteProviderSecret: (providerId: string) => Promise<void>;
  testProviderConnection: (providerId: AIProviderId) => Promise<{ ok: boolean; message: string }>;
  updateSettings: (patch: Partial<ReviewSettings>) => void;

  // Activity & Toasts
  activities: ActivityEvent[];
  toasts: ToastNotice[];
  pushToast: (message: string, tone?: ToastNotice['tone']) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function resolveInitialScreen(): ScreenId {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return 'overview';
    const screen = params.get('screen') as ScreenId | null;
    const valid: ScreenId[] = [
      'overview',
      'inbox',
      'workspace',
      'projects',
      'intelligence',
      'rules',
      'security',
      'settings',
      'onboarding',
    ];
    if (screen && valid.includes(screen)) return screen;
  } catch {
    // Ignore
  }
  return 'overview';
}

function resolveInitialMode(): WorkspaceMode {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'demo') return 'demo';
  } catch {
    // Ignore
  }
  return 'live';
}

const DEFAULT_DEMO_RUNTIME: BackendRuntimeInfo = {
  mode: 'demo',
  backend: 'in-memory-demo-mode',
  dbPath: 'Demo Mode (in-memory sample dataset)',
  migrationsApplied: 0,
  geminiEnvConfigured: false,
  isTauri: isTauriRuntime(),
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [workspaceMode, setWorkspaceModeState] = useState<WorkspaceMode>(() => resolveInitialMode());
  const [backendRuntime, setBackendRuntime] = useState<BackendRuntimeInfo>(() =>
    resolveInitialMode() === 'demo'
      ? DEFAULT_DEMO_RUNTIME
      : {
          mode: 'local-backend',
          backend: isTauriRuntime() ? 'tauri-dotnet-stdio-rpc' : 'node-sqlite-rpc',
          dbPath: 'Connecting…',
          migrationsApplied: 0,
          geminiEnvConfigured: false,
          isTauri: isTauriRuntime(),
        }
  );
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState<boolean>(
    () => resolveInitialMode() === 'live'
  );
  const [backendError, setBackendError] = useState<string | null>(null);
  const [jobs, setJobs] = useState<BackgroundJobRecord[]>([]);

  const [preferences, setPreferences] = useState<UIPreferences>(() => mockPreferencesService.load());
  const [activeScreen, setActiveScreen] = useState<ScreenId>(() => resolveInitialScreen());
  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('files');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const [projects, setProjects] = useState<Project[]>(() =>
    resolveInitialMode() === 'demo' ? INITIAL_PROJECTS : []
  );
  const [pullRequests, setPullRequests] = useState<PullRequest[]>(() =>
    resolveInitialMode() === 'demo' ? INITIAL_PULL_REQUESTS : []
  );
  const [findings, setFindings] = useState<ReviewFinding[]>(() =>
    resolveInitialMode() === 'demo' ? INITIAL_FINDINGS : []
  );
  const [rules, setRules] = useState<ProjectRule[]>(() =>
    resolveInitialMode() === 'demo' ? INITIAL_RULES : []
  );
  const [knowledge, setKnowledge] = useState<KnowledgeItem[]>(() =>
    resolveInitialMode() === 'demo' ? INITIAL_KNOWLEDGE : []
  );
  const [dependencyNodes, setDependencyNodes] = useState<DependencyNode[]>(() =>
    resolveInitialMode() === 'demo' ? INITIAL_DEPENDENCY_NODES : []
  );
  const [dependencyEdges, setDependencyEdges] = useState<DependencyEdge[]>(() =>
    resolveInitialMode() === 'demo' ? INITIAL_DEPENDENCY_EDGES : []
  );
  const [providers, setProviders] = useState<AIProviderConfig[]>(() =>
    resolveInitialMode() === 'demo'
      ? INITIAL_PROVIDERS
      : INITIAL_PROVIDERS.map((p) => ({ ...p, mockApiKey: '', connectionStatus: 'untested' }))
  );
  const [settings, setSettings] = useState<ReviewSettings>(INITIAL_SETTINGS);
  const [activities, setActivities] = useState<ActivityEvent[]>(() =>
    resolveInitialMode() === 'demo' ? INITIAL_ACTIVITY : []
  );
  const [securityHistory, setSecurityHistory] = useState<SecurityScanRecord[]>(() =>
    resolveInitialMode() === 'demo' ? INITIAL_SECURITY_HISTORY : []
  );

  const [activePrId, setActivePrId] = useState<string>(() =>
    resolveInitialMode() === 'demo' ? INITIAL_PULL_REQUESTS[0].id : ''
  );
  const [selectedFilePath, setSelectedFilePath] = useState<string>(() =>
    resolveInitialMode() === 'demo' ? INITIAL_PULL_REQUESTS[0].files[0].path : ''
  );
  const [highlightedLine, setHighlightedLine] = useState<number | null>(() =>
    resolveInitialMode() === 'demo' ? 39 : null
  );
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(() =>
    resolveInitialMode() === 'demo' ? INITIAL_FINDINGS[0].id : null
  );

  const [indexingSimulation, setIndexingSimulation] = useState<IndexingSimulationState | null>(null);
  const [reviewSimulation, setReviewSimulation] = useState<ReviewSimulationState | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const timersRef = useRef<number[]>([]);

  const pushToast = useCallback((message: string, tone: ToastNotice['tone'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    const timer = window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
    timersRef.current.push(timer);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  // Sync dark/light class & density attribute to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-density', preferences.density);
    mockPreferencesService.save(preferences);
  }, [preferences]);

  const updatePreferences = useCallback((patch: Partial<UIPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetPreferences = useCallback(() => {
    const fresh = mockPreferencesService.reset();
    setPreferences(fresh);
    pushToast('UI preferences reset to defaults.', 'info');
  }, [pushToast]);

  const applyBootstrapPayload = useCallback((data: WorkspaceBootstrapResponse) => {
    setBackendRuntime({ ...data.runtime, isTauri: isTauriRuntime() });
    setProjects(data.projects);
    setPullRequests(data.pullRequests);
    setFindings(data.findings);
    setRules(data.rules);
    setKnowledge(data.knowledge);
    setDependencyNodes(data.dependencyNodes);
    setDependencyEdges(data.dependencyEdges);
    setSecurityHistory(data.securityHistory);
    setProviders(data.providers);
    setSettings(data.settings);
    setActivities(data.activities);
    setJobs(data.jobs);
    setBackendError(null);

    setActivePrId((prevPrId) => {
      if (prevPrId && data.pullRequests.some((pr) => pr.id === prevPrId)) {
        return prevPrId;
      }
      return data.pullRequests[0]?.id ?? '';
    });

    setSelectedFilePath((prevFile) => {
      if (prevFile && data.pullRequests.some((pr) => pr.files.some((f) => f.path === prevFile))) {
        return prevFile;
      }
      return data.pullRequests[0]?.files[0]?.path ?? '';
    });
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (workspaceMode !== 'live') return;
    setIsLoadingWorkspace(true);
    try {
      const data = await rpcCall<WorkspaceBootstrapResponse>('workspace.bootstrap');
      applyBootstrapPayload(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setBackendError(message);
    } finally {
      setIsLoadingWorkspace(false);
    }
  }, [workspaceMode, applyBootstrapPayload]);

  const setWorkspaceMode = useCallback(
    (mode: WorkspaceMode) => {
      setWorkspaceModeState(mode);
      if (mode === 'demo') {
        setBackendRuntime(DEFAULT_DEMO_RUNTIME);
        setBackendError(null);
        setIsLoadingWorkspace(false);
        setProjects(INITIAL_PROJECTS);
        setPullRequests(INITIAL_PULL_REQUESTS);
        setFindings(INITIAL_FINDINGS);
        setRules(INITIAL_RULES);
        setKnowledge(INITIAL_KNOWLEDGE);
        setDependencyNodes(INITIAL_DEPENDENCY_NODES);
        setDependencyEdges(INITIAL_DEPENDENCY_EDGES);
        setSecurityHistory(INITIAL_SECURITY_HISTORY);
        setProviders(INITIAL_PROVIDERS);
        setSettings(INITIAL_SETTINGS);
        setActivities(INITIAL_ACTIVITY);
        setJobs([]);
        setActivePrId(INITIAL_PULL_REQUESTS[0].id);
        setSelectedFilePath(INITIAL_PULL_REQUESTS[0].files[0].path);
        setSelectedFindingId(INITIAL_FINDINGS[0].id);
        setHighlightedLine(39);
        pushToast('Switched to Demo Mode (sample in-memory dataset).', 'warning');
      } else {
        setProjects([]);
        setPullRequests([]);
        setFindings([]);
        setRules([]);
        setKnowledge([]);
        setDependencyNodes([]);
        setDependencyEdges([]);
        setSecurityHistory([]);
        setActivities([]);
        setJobs([]);
        setActivePrId('');
        setSelectedFilePath('');
        setSelectedFindingId(null);
        setHighlightedLine(null);
        pushToast('Switched to Live Local SQLite Backend.', 'info');
      }
    },
    [pushToast]
  );

  useEffect(() => {
    if (workspaceMode === 'live') {
      void refreshWorkspace();
    }
  }, [workspaceMode, refreshWorkspace]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === preferences.activeProjectId) ?? projects[0] ?? null,
    [projects, preferences.activeProjectId]
  );

  const activePr = useMemo(
    () => pullRequests.find((pr) => pr.id === activePrId) ?? pullRequests[0] ?? null,
    [pullRequests, activePrId]
  );

  const setActiveProjectId = useCallback(
    (projectId: string) => {
      updatePreferences({ activeProjectId: projectId });
      const matchingPr = pullRequests.find((pr) => pr.projectId === projectId);
      if (matchingPr) {
        setActivePrId(matchingPr.id);
        setSelectedFilePath(matchingPr.files[0]?.path ?? '');
        const firstFinding = findings.find((f) => f.prId === matchingPr.id);
        setSelectedFindingId(firstFinding?.id ?? null);
        setHighlightedLine(firstFinding?.lineNumber ?? null);
      }
    },
    [updatePreferences, pullRequests, findings]
  );

  const importLocalProject = useCallback(
    async (repoPath: string, description?: string) => {
      if (workspaceMode !== 'live') {
        throw new Error('Switch to Live SQLite Backend to import a real local Git repository.');
      }
      setIndexingSimulation({
        projectId: 'importing',
        stageLabel: 'Inspecting local Git repository and indexing files into SQLite…',
        progress: 45,
      });
      try {
        const res = await rpcCall<{ projectId: string; prId: string; discoveredRulesCount: number }>(
          'projects.importLocal',
          { repoPath, description }
        );
        await refreshWorkspace();
        updatePreferences({ activeProjectId: res.projectId });
        setActivePrId(res.prId);
        pushToast(
          `Imported local Git repository (${res.discoveredRulesCount} rules discovered).`,
          'success'
        );
        return { projectId: res.projectId, prId: res.prId };
      } finally {
        setIndexingSimulation(null);
      }
    },
    [workspaceMode, refreshWorkspace, updatePreferences, pushToast]
  );

  const createAndImportFixtureRepo = useCallback(async () => {
    if (workspaceMode !== 'live') {
      throw new Error('Switch to Live SQLite Backend to create the local Git fixture repository.');
    }
    setIndexingSimulation({
      projectId: 'fixture',
      stageLabel: 'Initializing local Git fixture repository and indexing into SQLite…',
      progress: 50,
    });
    try {
      const res = await rpcCall<{ projectId: string; prId: string; discoveredRulesCount: number }>(
        'projects.createFixtureRepo'
      );
      await refreshWorkspace();
      updatePreferences({ activeProjectId: res.projectId });
      setActivePrId(res.prId);
      pushToast(
        `Local Git fixture repository indexed (${res.discoveredRulesCount} rules discovered).`,
        'success'
      );
      return { projectId: res.projectId, prId: res.prId };
    } finally {
      setIndexingSimulation(null);
    }
  }, [workspaceMode, refreshWorkspace, updatePreferences, pushToast]);

  const addProject = useCallback(
    async (input: {
      name: string;
      fullName: string;
      host: GitHost;
      repoUrl: string;
      language: string;
      framework: string;
      targetBranch: string;
      description: string;
    }): Promise<Project | null> => {
      if (workspaceMode === 'live') {
        const res = await importLocalProject(input.repoUrl, input.description);
        return projects.find((p) => p.id === res.projectId) ?? null;
      }

      const newProject: Project = {
        id: `proj-${Date.now()}`,
        name: input.name,
        fullName: input.fullName,
        host: input.host,
        repoUrl: input.repoUrl,
        language: input.language,
        framework: input.framework,
        targetBranch: input.targetBranch,
        availableBranches: [input.targetBranch, 'develop'],
        indexingStatus: 'indexed',
        indexingProgress: 100,
        lastIndexedCommit: Math.random().toString(16).slice(2, 9),
        lastIndexedAt: 'Just now',
        indexedFilesCount: 86,
        symbolsCount: 640,
        staleFilesCount: 0,
        description: input.description || 'Connected repository workspace (Demo Mode).',
        customInstructions: 'Verify architecture boundaries, error handling, and security regressions.',
      };
      setProjects((prev) => [newProject, ...prev]);
      updatePreferences({ activeProjectId: newProject.id });
      setActivities((prev) => [
        {
          id: `act-${Date.now()}`,
          projectId: newProject.id,
          title: `Connected repository ${newProject.name} (Demo)`,
          detail: `Indexed ${newProject.indexedFilesCount} files on branch ${newProject.targetBranch}.`,
          timestamp: 'Just now',
          kind: 'index',
        },
        ...prev,
      ]);
      return newProject;
    },
    [workspaceMode, importLocalProject, projects, updatePreferences]
  );

  const refreshProjectDiff = useCallback(
    async (projectId: string) => {
      if (workspaceMode !== 'live') return;
      const res = await rpcCall<{ prId: string; changedFiles: number }>('projects.refreshDiff', {
        projectId,
      });
      await refreshWorkspace();
      pushToast(`Refreshed Git diff (${res.changedFiles} changed files).`, 'info');
    },
    [workspaceMode, refreshWorkspace, pushToast]
  );

  const syncRemoteProject = useCallback(
    async (projectId: string) => {
      if (workspaceMode !== 'live') {
        pushToast('Remote PR/MR sync requires Live SQLite Backend mode.', 'warning');
        return 0;
      }
      const res = await rpcCall<{ importedCount: number }>('projects.syncRemote', { projectId });
      await refreshWorkspace();
      pushToast(`Synced ${res.importedCount} remote Pull/Merge Request(s).`, 'success');
      return res.importedCount;
    },
    [workspaceMode, refreshWorkspace, pushToast]
  );

  const updateProjectBranch = useCallback(
    (projectId: string, branch: string) => {
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, targetBranch: branch } : p))
      );
      if (workspaceMode === 'live') {
        void rpcCall('projects.updateBranch', { projectId, branch })
          .then(() => refreshWorkspace())
          .catch((err) => pushToast(String(err), 'error'));
      }
      pushToast(`Target branch updated to ${branch}.`, 'info');
    },
    [workspaceMode, refreshWorkspace, pushToast]
  );

  const updateProjectInstructions = useCallback(
    (projectId: string, instructions: string) => {
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? { ...p, customInstructions: instructions } : p))
      );
      if (workspaceMode === 'live') {
        void rpcCall('projects.updateInstructions', { projectId, instructions }).catch((err) =>
          pushToast(String(err), 'error')
        );
      }
    },
    [workspaceMode, pushToast]
  );

  const triggerProjectReindex = useCallback(
    (projectId: string) => {
      if (indexingSimulation) return;
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;

      if (workspaceMode === 'live') {
        setIndexingSimulation({
          projectId,
          stageLabel: 'Running SHA-256 incremental Git indexing into SQLite…',
          progress: 55,
        });
        void rpcCall<{
          addedFiles: number;
          modifiedFiles: number;
          unchangedFiles: number;
          removedFiles: number;
          totalSymbols: number;
        }>('projects.reindex', { projectId })
          .then(async (report) => {
            await refreshWorkspace();
            pushToast(
              `Incremental index synced: +${report.addedFiles} added, ${report.modifiedFiles} modified, ${report.unchangedFiles} unchanged (${report.totalSymbols} symbols).`,
              'success'
            );
          })
          .catch((err) => {
            pushToast(err instanceof Error ? err.message : String(err), 'error');
          })
          .finally(() => {
            setIndexingSimulation(null);
          });
        return;
      }

      // Demo Mode simulation
      setProjects((prev) =>
        prev.map((p) =>
          p.id === projectId ? { ...p, indexingStatus: 'indexing', indexingProgress: 10 } : p
        )
      );
      setIndexingSimulation({
        projectId,
        stageLabel: `${INDEXING_STAGES[0].label} (Demo)`,
        progress: INDEXING_STAGES[0].progress,
      });

      INDEXING_STAGES.forEach((stage, idx) => {
        const timer = window.setTimeout(() => {
          setIndexingSimulation({
            projectId,
            stageLabel: `${stage.label} (Demo)`,
            progress: stage.progress,
          });
          setProjects((prev) =>
            prev.map((p) =>
              p.id === projectId ? { ...p, indexingProgress: stage.progress } : p
            )
          );

          if (idx === INDEXING_STAGES.length - 1) {
            const newCommit = Math.random().toString(16).slice(2, 9);
            setProjects((prev) =>
              prev.map((p) =>
                p.id === projectId
                  ? {
                      ...p,
                      indexingStatus: 'indexed',
                      indexingProgress: 100,
                      lastIndexedCommit: newCommit,
                      lastIndexedAt: 'Just now',
                      staleFilesCount: 0,
                      symbolsCount: p.symbolsCount + 14,
                    }
                  : p
              )
            );
            setKnowledge((prev) =>
              prev.map((k) =>
                k.projectId === projectId
                  ? { ...k, stale: false, staleReason: undefined, lastSyncedAt: 'Just now' }
                  : k
              )
            );
            setDependencyNodes((prev) =>
              prev.map((n) => (n.projectId === projectId ? { ...n, stale: false } : n))
            );
            setIndexingSimulation(null);
            pushToast(`Demo project intelligence synced for ${target.name}.`, 'success');
          }
        }, (idx + 1) * 420);
        timersRef.current.push(timer);
      });
    },
    [indexingSimulation, projects, workspaceMode, refreshWorkspace, pushToast]
  );

  const openPrInWorkspace = useCallback(
    (
      prId: string,
      options?: { filePath?: string; lineNumber?: number; findingId?: string; tab?: WorkspaceTab }
    ) => {
      const targetPr = pullRequests.find((pr) => pr.id === prId);
      if (!targetPr) return;
      setActivePrId(targetPr.id);
      updatePreferences({ activeProjectId: targetPr.projectId });
      const targetFile = options?.filePath ?? targetPr.files[0]?.path ?? '';
      setSelectedFilePath(targetFile);
      setHighlightedLine(options?.lineNumber ?? null);
      if (options?.findingId !== undefined) {
        setSelectedFindingId(options.findingId);
      } else {
        const firstFinding = findings.find((f) => f.prId === targetPr.id);
        setSelectedFindingId(firstFinding?.id ?? null);
        if (!options?.lineNumber && firstFinding) {
          setSelectedFilePath(firstFinding.filePath);
          setHighlightedLine(firstFinding.lineNumber);
        }
      }
      setWorkspaceTab(options?.tab ?? 'files');
      setActiveScreen('workspace');
    },
    [pullRequests, findings, updatePreferences]
  );

  const navigateToFinding = useCallback(
    (finding: ReviewFinding) => {
      openPrInWorkspace(finding.prId, {
        filePath: finding.filePath,
        lineNumber: finding.lineNumber,
        findingId: finding.id,
        tab: 'files',
      });
    },
    [openPrInWorkspace]
  );

  const updateFindingStatus = useCallback(
    (findingId: string, status: FindingStatus) => {
      setFindings((prev) => prev.map((f) => (f.id === findingId ? { ...f, status } : f)));
      if (workspaceMode === 'live') {
        void rpcCall('findings.updateStatus', { findingId, status })
          .then(() => refreshWorkspace())
          .catch((err) => pushToast(String(err), 'error'));
      }
      const labelMap: Record<FindingStatus, string> = {
        open: 'reopened',
        accepted: 'accepted',
        dismissed: 'dismissed',
        'false-positive': 'marked as false positive',
      };
      pushToast(`Finding ${labelMap[status]}.`, status === 'accepted' ? 'success' : 'info');
    },
    [workspaceMode, refreshWorkspace, pushToast]
  );

  const addInlineComment = useCallback(
    (prId: string, filePath: string, lineNumber: number, body: string) => {
      const trimmed = body.trim();
      if (!trimmed) return;
      if (workspaceMode === 'live') {
        void rpcCall('comments.add', { prId, filePath, lineNumber, body: trimmed })
          .then(() => refreshWorkspace())
          .then(() => pushToast(`Inline comment saved to SQLite at line ${lineNumber}.`, 'success'))
          .catch((err) => pushToast(String(err), 'error'));
        return;
      }

      setPullRequests((prev) =>
        prev.map((pr) =>
          pr.id === prId
            ? {
                ...pr,
                inlineComments: [
                  ...pr.inlineComments,
                  {
                    id: `cmt-${Date.now()}`,
                    filePath,
                    lineNumber,
                    author: 'You',
                    role: 'developer',
                    createdAt: 'Just now',
                    body: trimmed,
                  },
                ],
              }
            : pr
        )
      );
      pushToast(`Inline comment added at line ${lineNumber} (Demo Mode).`, 'info');
    },
    [workspaceMode, refreshWorkspace, pushToast]
  );

  const startReviewSimulation = useCallback(
    (prId: string) => {
      if (reviewSimulation) return;
      const targetPr = pullRequests.find((pr) => pr.id === prId);
      if (!targetPr) return;

      if (workspaceMode === 'live') {
        setReviewSimulation({
          prId,
          stageLabel: 'Running real static security scan + AI review + source evidence validation…',
          progress: 50,
        });
        void rpcCall<{
          run: { findingsCount: number; summary: string };
          findings: ReviewFinding[];
          rejectedFindingsCount: number;
          aiError?: string;
        }>('reviews.run', { prId })
          .then(async (res) => {
            await refreshWorkspace();
            if (res.findings.length > 0) {
              setSelectedFindingId(res.findings[0].id);
              setSelectedFilePath(res.findings[0].filePath);
              setHighlightedLine(res.findings[0].lineNumber);
            }
            const note = res.aiError
              ? ` (${res.aiError})`
              : res.rejectedFindingsCount > 0
              ? ` (${res.rejectedFindingsCount} unverified AI finding(s) rejected)`
              : '';
            pushToast(
              `Review complete: ${res.findings.length} verified finding(s) saved to SQLite.${note}`,
              res.aiError ? 'warning' : 'success'
            );
          })
          .catch((err) => {
            pushToast(err instanceof Error ? err.message : String(err), 'error');
          })
          .finally(() => {
            setReviewSimulation(null);
          });
        return;
      }

      // Demo Mode simulated review
      const provider = providers.find((p) => p.id === settings.activeProvider) ?? providers[0];
      setPullRequests((prev) =>
        prev.map((pr) => (pr.id === prId ? { ...pr, status: 'in-review' } : pr))
      );
      setReviewSimulation({
        prId,
        stageLabel: `${REVIEW_STAGES[0].label} (Demo)`,
        progress: REVIEW_STAGES[0].progress,
      });

      REVIEW_STAGES.forEach((stage, idx) => {
        const timer = window.setTimeout(() => {
          setReviewSimulation({
            prId,
            stageLabel: `${stage.label} (Demo)`,
            progress: stage.progress,
          });
          if (idx === REVIEW_STAGES.length - 1) {
            const existing = findings.filter((f) => f.prId === prId);
            const result = mockReviewService.generateSimulatedReviewResult({
              prId,
              projectId: targetPr.projectId,
              commitSha: targetPr.commitSha,
              provider,
              mode: settings.reviewMode,
              existingFindingsCount: existing.length,
              firstFilePath: targetPr.files[0]?.path ?? 'src/index.ts',
            });

            if (result.newFindings.length > 0) {
              setFindings((prev) => [...result.newFindings, ...prev]);
              setSelectedFindingId(result.newFindings[0].id);
              setSelectedFilePath(result.newFindings[0].filePath);
              setHighlightedLine(result.newFindings[0].lineNumber);
            }

            const hasCriticalOrHigh = [...existing, ...result.newFindings].some(
              (f) =>
                (f.severity === 'critical' || f.severity === 'high') &&
                f.status !== 'dismissed' &&
                f.status !== 'false-positive'
            );

            setPullRequests((prev) =>
              prev.map((pr) =>
                pr.id === prId
                  ? {
                      ...pr,
                      status: hasCriticalOrHigh ? 'changes-requested' : 'reviewed',
                      updatedAt: 'Just now',
                      aiSummary: result.summary,
                      reviewHistory: [result.run, ...pr.reviewHistory],
                    }
                  : pr
              )
            );
            setReviewSimulation(null);
            pushToast(`Demo review completed for #${targetPr.number}.`, 'success');
          }
        }, (idx + 1) * 460);
        timersRef.current.push(timer);
      });
    },
    [reviewSimulation, pullRequests, workspaceMode, refreshWorkspace, providers, settings, findings, pushToast]
  );

  const toggleRule = useCallback(
    (ruleId: string) => {
      setRules((prev) => prev.map((r) => (r.id === ruleId ? { ...r, enabled: !r.enabled } : r)));
      if (workspaceMode === 'live') {
        void rpcCall('rules.toggle', { ruleId })
          .then(() => refreshWorkspace())
          .catch((err) => pushToast(String(err), 'error'));
      }
    },
    [workspaceMode, refreshWorkspace, pushToast]
  );

  const upsertRule = useCallback(
    (rule: ProjectRule) => {
      setRules((prev) => {
        const exists = prev.some((r) => r.id === rule.id);
        return exists ? prev.map((r) => (r.id === rule.id ? rule : r)) : [rule, ...prev];
      });
      if (workspaceMode === 'live') {
        void rpcCall('rules.upsert', { rule })
          .then(() => refreshWorkspace())
          .catch((err) => pushToast(String(err), 'error'));
      }
      pushToast(`Saved rule "${rule.name}".`, 'success');
    },
    [workspaceMode, refreshWorkspace, pushToast]
  );

  const deleteRule = useCallback(
    (ruleId: string) => {
      setRules((prev) => prev.filter((r) => r.id !== ruleId));
      if (workspaceMode === 'live') {
        void rpcCall('rules.delete', { ruleId })
          .then(() => refreshWorkspace())
          .catch((err) => pushToast(String(err), 'error'));
      }
      pushToast('Rule removed.', 'info');
    },
    [workspaceMode, refreshWorkspace, pushToast]
  );

  const importRules = useCallback(
    (newRules: ProjectRule[]) => {
      if (workspaceMode === 'live') {
        void Promise.all(newRules.map((rule) => rpcCall('rules.upsert', { rule })))
          .then(() => refreshWorkspace())
          .then(() => pushToast(`Saved ${newRules.length} rule(s) to SQLite.`, 'success'))
          .catch((err) => pushToast(String(err), 'error'));
        return;
      }

      setRules((prev) => {
        const existingNames = new Set(prev.map((r) => r.name.toLowerCase()));
        const unique = newRules.filter((r) => !existingNames.has(r.name.toLowerCase()));
        return [...unique, ...prev];
      });
      pushToast(`Imported ${newRules.length} discovered rule(s) (Demo Mode).`, 'success');
    },
    [workspaceMode, refreshWorkspace, pushToast]
  );

  const discoverRepositoryRules = useCallback(
    async (projectId: string): Promise<ProjectRule[]> => {
      if (workspaceMode === 'live') {
        const res = await rpcCall<{ rules: ProjectRule[] }>('rules.discover', { projectId });
        await refreshWorkspace();
        return res.rules;
      }
      return mockRuleDiscoveryService.discoverFromRepository(projectId);
    },
    [workspaceMode, refreshWorkspace]
  );

  const updateProvider = useCallback(
    (providerId: AIProviderId, patch: Partial<AIProviderConfig>) => {
      setProviders((prev) => prev.map((p) => (p.id === providerId ? { ...p, ...patch } : p)));
      if (workspaceMode === 'live') {
        void rpcCall('providers.update', { providerId, patch }).catch((err) =>
          pushToast(String(err), 'error')
        );
      }
    },
    [workspaceMode, pushToast]
  );

  const setProviderSecret = useCallback(
    async (providerId: string, secret: string) => {
      if (workspaceMode !== 'live') {
        pushToast('Encrypted credential vault is available in Live SQLite Backend mode.', 'warning');
        return { ok: false };
      }
      const res = await rpcCall<{ ok: boolean; hint: string }>('providers.setSecret', {
        providerId,
        secret,
      });
      await refreshWorkspace();
      pushToast(`Encrypted credential saved to local vault (${res.hint}).`, 'success');
      return res;
    },
    [workspaceMode, refreshWorkspace, pushToast]
  );

  const deleteProviderSecret = useCallback(
    async (providerId: string) => {
      if (workspaceMode !== 'live') return;
      await rpcCall('providers.deleteSecret', { providerId });
      await refreshWorkspace();
      pushToast('Removed stored credential from local vault.', 'info');
    },
    [workspaceMode, refreshWorkspace, pushToast]
  );

  const testProviderConnection = useCallback(
    async (providerId: AIProviderId) => {
      const target = providers.find((p) => p.id === providerId);
      if (!target) return { ok: false, message: 'Provider not found.' };

      setProviders((prev) =>
        prev.map((p) =>
          p.id === providerId ? { ...p, connectionStatus: 'testing', lastError: undefined } : p
        )
      );

      if (workspaceMode === 'live') {
        try {
          const res = await rpcCall<{ ok: boolean; message: string; latencyMs: number }>(
            'providers.testConnection',
            { providerId }
          );
          await refreshWorkspace();
          pushToast(res.message, res.ok ? 'success' : 'error');
          return { ok: res.ok, message: res.message };
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          await refreshWorkspace();
          pushToast(msg, 'error');
          return { ok: false, message: msg };
        }
      }

      const res = await mockProviderService.testConnection(target);
      setProviders((prev) =>
        prev.map((p) =>
          p.id === providerId
            ? {
                ...p,
                connectionStatus: res.ok ? 'connected' : 'error',
                lastCheckedAt: 'Just now',
                lastError: res.ok ? undefined : res.message,
                latencyMs: res.latencyMs,
              }
            : p
        )
      );
      pushToast(`${res.message} (Demo Mode)`, res.ok ? 'success' : 'error');
      return { ok: res.ok, message: res.message };
    },
    [providers, workspaceMode, refreshWorkspace, pushToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<ReviewSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      if (workspaceMode === 'live') {
        void rpcCall('settings.update', { patch }).catch((err) =>
          pushToast(String(err), 'error')
        );
      }
    },
    [workspaceMode, pushToast]
  );

  // Global keyboard shortcuts (Cmd/Ctrl+K, ?, [, ], u/s in workspace)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }

      const tag = (e.target as HTMLElement | null)?.tagName;
      const isInputFocused =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (e.target as HTMLElement | null)?.isContentEditable;
      if (isInputFocused) return;

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.key === '[') {
        e.preventDefault();
        updatePreferences({ sidebarCollapsed: !preferences.sidebarCollapsed });
      } else if (e.key === ']' && activeScreen === 'workspace') {
        e.preventDefault();
        updatePreferences({ rightPanelCollapsed: !preferences.rightPanelCollapsed });
      } else if (e.key === 'u' && activeScreen === 'workspace') {
        updatePreferences({ diffViewMode: 'unified' });
      } else if (e.key === 's' && activeScreen === 'workspace') {
        updatePreferences({ diffViewMode: 'split' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [preferences.sidebarCollapsed, preferences.rightPanelCollapsed, activeScreen, updatePreferences]);

  const value: AppContextValue = {
    workspaceMode,
    setWorkspaceMode,
    backendRuntime,
    isLoadingWorkspace,
    backendError,
    jobs,
    refreshWorkspace,
    activeScreen,
    setActiveScreen,
    workspaceTab,
    setWorkspaceTab,
    commandPaletteOpen,
    setCommandPaletteOpen,
    shortcutsOpen,
    setShortcutsOpen,
    preferences,
    updatePreferences,
    resetPreferences,
    projects,
    activeProject,
    setActiveProjectId,
    addProject,
    importLocalProject,
    createAndImportFixtureRepo,
    refreshProjectDiff,
    syncRemoteProject,
    updateProjectBranch,
    updateProjectInstructions,
    triggerProjectReindex,
    indexingSimulation,
    pullRequests,
    activePrId,
    activePr,
    openPrInWorkspace,
    selectedFilePath,
    setSelectedFilePath,
    highlightedLine,
    setHighlightedLine,
    selectedFindingId,
    setSelectedFindingId,
    navigateToFinding,
    addInlineComment,
    startReviewSimulation,
    reviewSimulation,
    findings,
    updateFindingStatus,
    rules,
    toggleRule,
    upsertRule,
    deleteRule,
    importRules,
    discoverRepositoryRules,
    knowledge,
    dependencyNodes,
    dependencyEdges,
    securityHistory,
    providers,
    settings,
    updateProvider,
    setProviderSecret,
    deleteProviderSecret,
    testProviderConnection,
    updateSettings,
    activities,
    toasts,
    pushToast,
    dismissToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
