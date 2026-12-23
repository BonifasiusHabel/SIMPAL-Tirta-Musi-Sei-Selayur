import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { serializeData } from '@/lib/api-response';
import { hasRole } from '@/lib/rbac';
import {
  getDashboardSummary,
  getDashboardTrends,
} from '@/services/dashboard.service';
import {
  DashboardOverviewClient,
  type DashboardSummaryData,
  type DashboardTrendsData,
} from '@/components/dashboard/dashboard-overview-client';

export const metadata: Metadata = {
  title: 'Dashboard Operasional',
};

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const canViewTrends = hasRole(session.user.roleCode, [
    'PENGAWAS',
    'PIMPINAN',
    'ADMIN',
  ]);

  const defaultRange = { dateFrom: '', dateTo: '' };
  const [rawSummary, rawTrends] = await Promise.all([
    getDashboardSummary(session.user, defaultRange),
    canViewTrends ? getDashboardTrends(defaultRange) : Promise.resolve(null),
  ]);

  const initialSummary = serializeData(rawSummary) as DashboardSummaryData;
  const initialTrends = rawTrends
    ? (serializeData(rawTrends) as DashboardTrendsData)
    : null;

  return (
    <DashboardOverviewClient
      user={session.user}
      canViewTrends={canViewTrends}
      initialSummary={initialSummary}
      initialTrends={initialTrends}
    />
  );
}
