import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasRole } from '@/lib/rbac';
import { AppError, serializeData } from '@/lib/api-response';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import { getSurveyDetail } from '@/services/surveys.service';
import {
  SurveyDetailClient,
  type ActiveSurveyorOption,
  type SurveyDetailData,
} from '@/components/surveys/survey-detail-client';

export const metadata: Metadata = {
  title: 'Rincian Hasil Survei Pelanggan',
};

export const dynamic = 'force-dynamic';

export default async function SurveyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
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
        resourceName="Rincian Hasil Survei Pelanggan"
      />
    );
  }

  const { id } = await params;

  try {
    const [rawSurvey, surveyorsRaw] = await Promise.all([
      getSurveyDetail(session.user, id),
      session.user.roleCode === 'PENGAWAS'
        ? prisma.users.findMany({
            where: { isActive: true, roleCode: 'SURVEYOR' },
            orderBy: { fullName: 'asc' },
            select: {
              id: true,
              username: true,
              fullName: true,
            },
          })
        : Promise.resolve([]),
    ]);

    return (
      <SurveyDetailClient
        user={session.user}
        initialSurvey={serializeData(rawSurvey) as SurveyDetailData}
        surveyors={surveyorsRaw as ActiveSurveyorOption[]}
      />
    );
  } catch (error) {
    if (error instanceof AppError && error.status === 404) {
      notFound();
    }
    if (error instanceof AppError && error.status === 403) {
      return (
        <ForbiddenAccess
          currentRole={session.user.roleCode}
          requiredRoles={['SURVEYOR']}
          resourceName="Data Survei Terbatas / Draf Belum Dikirim"
        />
      );
    }
    throw error;
  }
}
