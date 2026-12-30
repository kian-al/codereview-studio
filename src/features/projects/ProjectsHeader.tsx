import type { ReactNode } from 'react';
import { PageHeader } from '../../components/ui/Primitives';

export function ProjectsHeader({subtitle, actions}: {subtitle: string; actions: ReactNode}) {
  return (
    <div className="px-6 py-4 bg-[var(--crs-surface)] border-b border-[var(--crs-border)] shrink-0">
      <PageHeader breadcrumbs={['Workspace', 'Projects']} title="Projects" subtitle={subtitle}
        bordered={false} actions={actions} />
    </div>
  );
}
