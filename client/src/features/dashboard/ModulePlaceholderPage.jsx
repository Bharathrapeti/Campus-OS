import { Link } from 'react-router-dom';
import { Layers } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../../components/common/Card.jsx';
import { EmptyState } from '../../components/feedback/EmptyState.jsx';
import { AppShell } from '../../components/layout/AppShell.jsx';

export function ModulePlaceholderPage({ title, phase, description }) {
  return (
    <AppShell
      title={title}
      breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: title }]}
    >
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={Layers}
            title={`Scheduled for ${phase}`}
            description="This workspace route is scaffolded in the role-aware shell. Real PostgreSQL workflows and API endpoints for this module will be enabled when this phase is implemented."
            action={
              <Link
                to="/dashboard"
                className="inline-flex h-9 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Return to Dashboard
              </Link>
            }
          />
        </CardContent>
      </Card>
    </AppShell>
  );
}
