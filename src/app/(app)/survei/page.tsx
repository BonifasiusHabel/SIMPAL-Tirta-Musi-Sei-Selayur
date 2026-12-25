import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasRole } from '@/lib/rbac';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import { SurveysListClient } from '@/components/surveys/surveys-list-client';

export const metadata: Metadata = {
  title: 'Survei Pelanggan Baru & Tangki Septik',
};

export const dynamic = 'force-dynamic';

export default async function SurveysPage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const allowedRoles = [
    'ADMIN',
    'OPERATOR',
    'SURVEYOR',
    'CS',
    'PENGAWAS',
    'PIMPINAN',
  ] as const;

  if (!hasRole(session.user.roleCode, allowedRoles)) {
    return (
      <ForbiddenAccess
        currentRole={session.user.roleCode}
        requiredRoles={allowedRoles}
        resourceName="Survei Pelanggan Baru & Tangki Septik"
      />
    );
  }

  const isSurveyor = session.user.roleCode === 'SURVEYOR';
  const baseWhere = isSurveyor
    ? { surveyorId: session.user.id }
    : { status: { not: 'DRAF' } };

  const [
    totalVisibleCount,
    awaitingReviewCount,
    acceptedWillingCount,
    resurveyOrDraftCount,
  ] = await Promise.all([
    prisma.customerSurveys.count({ where: baseWhere }),
    prisma.customerSurveys.count({
      where: {
        ...baseWhere,
        status: { in: ['DIKIRIM', 'DIPERIKSA'] },
      },
    }),
    prisma.customerSurveys.count({
      where: {
        ...baseWhere,
        status: 'DITERIMA',
        willingToSubscribe: true,
      },
    }),
    prisma.customerSurveys.count({
      where: {
        ...baseWhere,
        status: isSurveyor
          ? { in: ['DRAF', 'SURVEI_ULANG'] }
          : 'SURVEI_ULANG',
      },
    }),
  ]);

  return (
    <SurveysListClient
      user={session.user}
      initialStats={{
        totalVisibleCount,
        awaitingReviewCount,
        acceptedWillingCount,
        resurveyOrDraftCount,
      }}
    />
  );
}
