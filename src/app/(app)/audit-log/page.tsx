import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import { AuditLogsClient } from '@/components/admin/audit-logs-client';

export const metadata: Metadata = {
  title: 'Audit Log Sistem',
};

export const dynamic = 'force-dynamic';

export default async function AuditLogsPage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  if (
    session.user.roleCode !== 'ADMIN' &&
    session.user.roleCode !== 'PENGAWAS'
  ) {
    return (
      <ForbiddenAccess
        currentRole={session.user.roleCode}
        requiredRoles={['ADMIN', 'PENGAWAS']}
        resourceName="Audit Log Sistem"
      />
    );
  }

  const startOfTodayWib = new Date();
  startOfTodayWib.setHours(0, 0, 0, 0);

  const [totalLogs, todayLogs, criticalActionLogs] = await Promise.all([
    prisma.auditLogs.count(),
    prisma.auditLogs.count({
      where: {
        createdAt: { gte: startOfTodayWib },
      },
    }),
    prisma.auditLogs.count({
      where: {
        action: { in: ['VOID', 'ROLE_CHANGE', 'EXPORT'] },
      },
    }),
  ]);

  return (
    <AuditLogsClient
      initialStats={{
        totalLogs,
        todayLogs,
        criticalActionLogs,
      }}
    />
  );
}
