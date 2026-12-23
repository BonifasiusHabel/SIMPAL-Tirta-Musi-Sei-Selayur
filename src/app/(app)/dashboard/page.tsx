import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { serializeData } from '@/lib/api-response';
import { hasRole } from '@/lib/rbac';
import {
  getDashboardSummary,
  getDashboardTrends,
} from '@/services/dashboard.service';
import { getTodayAndUpcomingSchedules } from '@/services/desludging.service';
import {
  DashboardOverviewClient,
  type DashboardSchedulesTodayData,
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

  const canViewDesludging = hasRole(session.user.roleCode, [
    'ADMIN',
    'OPERATOR',
    'PETUGAS_L2T',
    'CS',
    'PENGAWAS',
    'PIMPINAN',
  ]);

  const defaultRange = { dateFrom: '', dateTo: '' };
  const [rawSummary, rawTrends, rawTodaySchedules] = await Promise.all([
    getDashboardSummary(session.user, defaultRange),
    canViewTrends ? getDashboardTrends(defaultRange) : Promise.resolve(null),
    canViewDesludging
      ? getTodayAndUpcomingSchedules(session.user)
      : Promise.resolve({
          todayDate: '',
          todaySchedules: [],
          upcomingSchedules: [],
        }),
  ]);

  const initialSummary = serializeData(rawSummary) as DashboardSummaryData;
  const initialTrends = rawTrends
    ? (serializeData(rawTrends) as DashboardTrendsData)
    : null;
  const initialSchedulesToday = serializeData(
    rawTodaySchedules
  ) as DashboardSchedulesTodayData;

  return (
    <DashboardOverviewClient
      user={session.user}
      canViewTrends={canViewTrends}
      canViewDesludging={canViewDesludging}
      initialSummary={initialSummary}
      initialTrends={initialTrends}
      initialSchedulesToday={initialSchedulesToday}
    />
  );
}
