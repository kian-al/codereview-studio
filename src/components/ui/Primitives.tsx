import React, { useLayoutEffect, useRef } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FolderGit2,
  Info,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { FindingStatus, GitHost, ReviewStatus, Severity } from '../../types/models';
import type { ToastNotice } from '../../state/AppContext';

export function handleTabKeyDown(event: React.KeyboardEvent<HTMLElement>) {
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)'));
  const current = tabs.findIndex(tab => tab === event.target);
  if (current < 0) return;
  const destinations: Record<string, number> = {
    ArrowRight: (current + 1) % tabs.length,
    ArrowLeft: (current + tabs.length - 1) % tabs.length,
    Home: 0,
    End: tabs.length - 1,
  };
  const target = tabs[destinations[event.key]];
  if (!target) return;
  event.preventDefault();
  target.focus();
  target.click();
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'xs' | 'sm' | 'md';
}

/**
 * Pajamas-aligned Button primitive (`confirm`, `default`, `tertiary`, `danger`).
 */
export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'sm',
  className = '',
  type = 'button',
  ...rest
}) => {
  const sizeCls =
    size === 'xs'
      ? 'h-6 px-2 text-[11.5px] gap-1'
      : size === 'sm'
      ? 'h-8 px-3 text-[12.5px] gap-1.5'
      : 'h-9 px-4 text-[13px] gap-2';

  const variantCls =
    variant === 'primary'
      ? 'bg-[var(--crs-accent-btn)] text-white hover:bg-[var(--crs-accent-btn-hover)] border border-[var(--crs-accent-btn-hover)] font-medium shadow-[var(--crs-shadow-sm)]'
      : variant === 'danger'
      ? 'bg-[var(--crs-error-bg)] text-[var(--crs-error)] border border-[var(--crs-error-border)] hover:bg-[var(--crs-error)]/20 font-medium'
      : variant === 'ghost'
      ? 'bg-transparent text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)] border border-transparent'
      : 'bg-[var(--crs-surface)] text-[var(--crs-text-primary)] border border-[var(--crs-border-strong)] hover:bg-[var(--crs-hover)] shadow-[var(--crs-shadow-sm)] font-medium';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center rounded-[var(--crs-radius-sm)] whitespace-normal sm:whitespace-nowrap max-w-full shrink-0 transition-colors duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${sizeCls} ${variantCls} ${className}`}
      {...rest}
    />
  );
};

/**
 * Pajamas Page Header with optional breadcrumb trail and right-aligned actions.
 */
export const PageHeader: React.FC<{
  breadcrumbs?: string[];
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  bordered?: boolean;
}> = ({ breadcrumbs, title, subtitle, actions, bordered = true }) => (
  <div
    className={`flex flex-wrap items-end justify-between gap-4 ${
      bordered ? 'pb-4 border-b border-[var(--crs-border)]' : ''
    }`}
  >
    <div className="min-w-0 max-w-full">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[11.5px] text-[var(--crs-text-muted)] mb-1">
          {breadcrumbs.map((crumb, idx) => (
            <React.Fragment key={`${crumb}-${idx}`}>
              {idx > 0 && <span aria-hidden="true">/</span>}
              <span className={idx === breadcrumbs.length - 1 ? 'text-[var(--crs-text-secondary)] font-medium' : ''}>
                {crumb}
              </span>
            </React.Fragment>
          ))}
        </nav>
      )}
      <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[var(--crs-text-primary)] leading-tight">
        {title}
      </h1>
      {subtitle && (
        <p className="text-[13px] text-[var(--crs-text-secondary)] mt-1 leading-normal">
          {subtitle}
        </p>
      )}
    </div>
    {actions && <div className="flex items-center gap-2 min-w-0 max-w-full flex-wrap">{actions}</div>}
  </div>
);

/**
 * Pajamas Alert Banner — 1px all-around semantic border (never thick left accent bar).
 */
export const AlertBanner: React.FC<{
  tone: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}> = ({ tone, title, children, actions, className = '' }) => {
  const styles = {
    info: {
      bg: 'bg-[var(--crs-info-bg)] border-[var(--crs-info-border)] text-[var(--crs-text-primary)]',
      iconCls: 'text-[var(--crs-info)]',
      Icon: Info,
    },
    success: {
      bg: 'bg-[var(--crs-success-bg)] border-[var(--crs-success-border)] text-[var(--crs-text-primary)]',
      iconCls: 'text-[var(--crs-success)]',
      Icon: CheckCircle2,
    },
    warning: {
      bg: 'bg-[var(--crs-warning-bg)] border-[var(--crs-warning-border)] text-[var(--crs-text-primary)]',
      iconCls: 'text-[var(--crs-warning)]',
      Icon: AlertTriangle,
    },
    error: {
      bg: 'bg-[var(--crs-error-bg)] border-[var(--crs-error-border)] text-[var(--crs-text-primary)]',
      iconCls: 'text-[var(--crs-error)]',
      Icon: AlertCircle,
    },
  }[tone];

  const Icon = styles.Icon;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`px-4 py-3 rounded-[var(--crs-radius-sm)] border flex flex-wrap items-center justify-between gap-3 ${styles.bg} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${styles.iconCls}`} aria-hidden="true" />
        <div className="min-w-0 text-[12.5px] leading-relaxed">
          {title && <div className="font-semibold text-[var(--crs-text-primary)]">{title}</div>}
          <div className="text-[var(--crs-text-secondary)]">{children}</div>
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 min-w-0 max-w-full flex-wrap">{actions}</div>}
    </div>
  );
};

/**
 * Unboxed semantic severity indicator: pairs explicit icon + label (WCAG non-hue-only, zero candy pills).
 */
export const SeverityLabel: React.FC<{ severity: Severity; compact?: boolean }> = ({
  severity,
  compact = false,
}) => {
  const config: Record<Severity, { label: string; color: string; Icon: React.FC<{ className?: string }> }> = {
    critical: { label: 'Critical', color: 'text-[var(--crs-error)]', Icon: ShieldAlert },
    high: { label: 'High', color: 'text-[var(--crs-error)]', Icon: AlertCircle },
    medium: { label: 'Medium', color: 'text-[var(--crs-warning)]', Icon: AlertTriangle },
    low: { label: 'Low', color: 'text-[var(--crs-text-secondary)]', Icon: Info },
  };
  const { label, color, Icon } = config[severity];

  return (
    <span
      className={`inline-flex items-center gap-1 font-medium whitespace-nowrap shrink-0 ${color} ${
        compact ? 'text-[11.5px]' : 'text-[12.5px]'
      }`}
    >
      <Icon className={compact ? 'w-3 h-3 shrink-0' : 'w-3.5 h-3.5 shrink-0'} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
};

export const FindingStatusText: React.FC<{ status: FindingStatus }> = ({ status }) => {
  const map: Record<FindingStatus, { label: string; cls: string }> = {
    open: { label: 'Open', cls: 'text-[var(--crs-warning)]' },
    accepted: { label: 'Accepted', cls: 'text-[var(--crs-success)]' },
    dismissed: { label: 'Dismissed', cls: 'text-[var(--crs-text-muted)]' },
    'false-positive': { label: 'False positive', cls: 'text-[var(--crs-text-muted)]' },
  };
  return <span className={`text-[11.5px] font-medium whitespace-nowrap ${map[status].cls}`}>{map[status].label}</span>;
};

export const ReviewStatusText: React.FC<{ status: ReviewStatus }> = ({ status }) => {
  const map: Record<ReviewStatus, { label: string; cls: string }> = {
    pending: { label: 'Pending review', cls: 'text-[var(--crs-text-secondary)]' },
    'in-review': { label: 'Reviewing…', cls: 'text-[var(--crs-accent)]' },
    reviewed: { label: 'Reviewed', cls: 'text-[var(--crs-success)]' },
    'changes-requested': { label: 'Changes requested', cls: 'text-[var(--crs-error)]' },
  };
  return <span className={`text-[12px] font-medium whitespace-nowrap ${map[status].cls}`}>{map[status].label}</span>;
};

export const GitHostBadge: React.FC<{ host: GitHost; showLabel?: boolean }> = ({
  host,
  showLabel = true,
}) => {
  if (host === 'github') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--crs-text-secondary)] whitespace-nowrap shrink-0">
        <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
        </svg>
        {showLabel && <span>GitHub</span>}
      </span>
    );
  }
  if (host === 'gitlab') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--crs-text-secondary)] whitespace-nowrap shrink-0">
        <svg className="w-3.5 h-3.5 shrink-0 text-[var(--crs-brand)]" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M15.97 9.058l-.895-2.756L13.3.842a.37.37 0 00-.702 0L10.82 6.302H5.18L3.402.842a.37.37 0 00-.702 0L.924 6.302.03 9.058a.74.74 0 00.269.827L8 15.48l7.701-5.595a.74.74 0 00.269-.827z" />
        </svg>
        {showLabel && <span>GitLab</span>}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--crs-text-secondary)] whitespace-nowrap shrink-0">
      <FolderGit2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      {showLabel && <span>Local Git</span>}
    </span>
  );
};

export const ProgressBar: React.FC<{ label: string; value: number; tone?: 'accent' | 'success' | 'warning'; className?: string }> = ({
  label,
  value,
  tone = 'accent',
  className = '',
}) => {
  const clamped = Math.max(0, Math.min(100, value));
  const barColor =
    tone === 'success'
      ? 'bg-[var(--crs-success)]'
      : tone === 'warning'
      ? 'bg-[var(--crs-warning)]'
      : 'bg-[var(--crs-accent-btn)]';

  return (
    <div
      className={`h-1.5 w-full rounded-[2px] bg-[var(--crs-border)] overflow-hidden ${className}`}
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full transition-all duration-200 ${barColor}`}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};

export function DialogSurface({ label, onClose, children, className }: {
  label: string;
  onClose: () => void;
  children: React.ReactNode;
  className: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
          'button, input, select, textarea, a[href], [tabindex]'
        )).filter((control) => control.tabIndex >= 0 && !control.matches(':disabled') && control.getClientRects().length);
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={`fixed inset-0 m-0 flex h-full w-full max-h-none max-w-none justify-center bg-transparent text-inherit backdrop:bg-black/55 ${className}`}
    >
      {children}
    </dialog>
  );
}

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, maxWidthClass = 'max-w-lg', children }) => {
  if (!open) return null;

  return (
    <DialogSurface label={title} onClose={onClose} className="items-center p-4">
      <div
        className={`w-full ${maxWidthClass} rounded-[var(--crs-radius-lg)] bg-[var(--crs-surface)] border border-[var(--crs-border-strong)] shadow-[var(--crs-shadow-popover)] max-h-[calc(100dvh-2rem)] overflow-y-auto`}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-[var(--crs-border)]">
          <div>
            <h2 className="text-[15px] font-semibold text-[var(--crs-text-primary)]">{title}</h2>
            {subtitle && (
              <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-0.5 leading-snug">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-1.5 rounded-[var(--crs-radius-sm)] text-[var(--crs-text-secondary)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)] cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </DialogSurface>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-[var(--crs-border)] rounded-[var(--crs-radius)] bg-[var(--crs-surface)]">
    <p className="text-[14px] font-semibold font-display text-[var(--crs-text-primary)]">{title}</p>
    <p className="text-[12.5px] text-[var(--crs-text-secondary)] mt-1.5 max-w-md leading-relaxed">{description}</p>
    {actionLabel && onAction && (
      <Button variant="primary" size="sm" onClick={onAction} className="mt-4">
        {actionLabel}
      </Button>
    )}
  </div>
);

export const ToastStack: React.FC<{ toasts: ToastNotice[]; onDismiss: (id: string) => void }> = ({
  toasts,
  onDismiss,
}) => {
  if (toasts.length === 0) return null;
  return (
    <div
      className="shrink-0 flex flex-col items-end gap-1 px-3 py-1 max-h-[25vh] overflow-y-auto"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const icon =
          toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[var(--crs-success)] shrink-0" />
          ) : toast.tone === 'error' ? (
            <AlertCircle className="w-4 h-4 text-[var(--crs-error)] shrink-0" />
          ) : toast.tone === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-[var(--crs-warning)] shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[var(--crs-info)] shrink-0" />
          );

        return (
          <div
            key={toast.id}
            className="flex max-w-full items-center gap-2.5 px-3.5 py-1.5 rounded-[var(--crs-radius-sm)] bg-[var(--crs-elevated)] border border-[var(--crs-border-strong)] shadow-[var(--crs-shadow-popover)] text-[12.5px] text-[var(--crs-text-primary)]"
          >
            {icon}
            <span className="flex-1 leading-snug [overflow-wrap:anywhere]">{toast.message}</span>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss notification"
              className="p-0.5 rounded-[var(--crs-radius-sm)] text-[var(--crs-text-muted)] hover:text-[var(--crs-text-primary)] hover:bg-[var(--crs-hover)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
