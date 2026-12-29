/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { lazy, Suspense } from 'react';
import { AppProvider, useApp } from './state/AppContext';
import { TitleBar } from './components/shell/TitleBar';
import { Sidebar } from './components/shell/Sidebar';
import { StatusBar } from './components/shell/StatusBar';
import { CommandPalette } from './components/shell/CommandPalette';
import { ShortcutsModal } from './components/shell/ShortcutsModal';
import { ToastStack } from './components/ui/Primitives';
import { OverviewView } from './features/overview/OverviewView';
import { ReviewInboxView } from './features/inbox/ReviewInboxView';
import { ReviewWorkspaceView } from './features/workspace/ReviewWorkspaceView';
import { ProjectsView } from './features/projects/ProjectsView';
import { ProjectIntelligenceView } from './features/intelligence/ProjectIntelligenceView';
import { ProjectRulesView } from './features/rules/ProjectRulesView';
import { SecurityCenterView } from './features/security/SecurityCenterView';
const SettingsView = lazy(() => import('./features/settings/SettingsView').then(module => ({ default: module.SettingsView })));
const OnboardingView = lazy(() => import('./features/onboarding/OnboardingView').then(module => ({ default: module.OnboardingView })));

const DesktopWorkspaceShell: React.FC = () => {
  const { activeScreen, toasts, dismissToast } = useApp();

  const renderScreen = () => {
    switch (activeScreen) {
      case 'overview':
        return <OverviewView />;
      case 'inbox':
        return <ReviewInboxView />;
      case 'workspace':
        return <ReviewWorkspaceView />;
      case 'projects':
        return <ProjectsView />;
      case 'intelligence':
        return <ProjectIntelligenceView />;
      case 'rules':
        return <ProjectRulesView />;
      case 'security':
        return <SecurityCenterView />;
      case 'settings':
        return <SettingsView />;
      case 'onboarding':
        return <OnboardingView />;
      default:
        return <OverviewView />;
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[var(--crs-bg)] text-[var(--crs-text-primary)]">
      <TitleBar />
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <Sidebar />
        <main className="flex-1 min-w-0 min-h-0 overflow-hidden" aria-label="Workspace content">
          <Suspense fallback={<p role="status" className="p-6">Loading screen…</p>}>
            {renderScreen()}
          </Suspense>
        </main>
      </div>
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
      <StatusBar />
      <CommandPalette />
      <ShortcutsModal />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <DesktopWorkspaceShell />
    </AppProvider>
  );
}
