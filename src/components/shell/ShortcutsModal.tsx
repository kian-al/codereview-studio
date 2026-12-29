import React from 'react';
import { useApp } from '../../state/AppContext';
import { Modal } from '../ui/Primitives';

const SHORTCUTS = [
  { keys: '⌘ K / Ctrl K', action: 'Open Command Palette & global search' },
  { keys: '[', action: 'Toggle left navigation sidebar' },
  { keys: ']', action: 'Toggle right findings inspector in Review Workspace' },
  { keys: 'U', action: 'Switch code diff to Unified mode (in Workspace)' },
  { keys: 'S', action: 'Switch code diff to Split mode (in Workspace)' },
  { keys: '?', action: 'Show or hide Keyboard Shortcuts reference' },
  { keys: 'Esc', action: 'Close active dialog or command palette' },
];

export const ShortcutsModal: React.FC = () => {
  const { shortcutsOpen, setShortcutsOpen } = useApp();

  return (
    <Modal
      open={shortcutsOpen}
      onClose={() => setShortcutsOpen(false)}
      title="Keyboard Shortcuts"
      subtitle="Desktop navigation and code review triage shortcuts."
      maxWidthClass="max-w-md"
    >
      <div className="divide-y divide-[var(--crs-border)]">
        {SHORTCUTS.map((item) => (
          <div key={item.keys} className="py-2.5 flex items-center justify-between gap-4">
            <span className="text-[13px] text-[var(--crs-text-primary)]">{item.action}</span>
            <kbd className="px-2 py-0.5 rounded-[3px] bg-[var(--crs-elevated)] border border-[var(--crs-border-strong)] text-[11px] font-mono-code text-[var(--crs-text-primary)] whitespace-nowrap shrink-0">
              {item.keys}
            </kbd>
          </div>
        ))}
      </div>
    </Modal>
  );
};
