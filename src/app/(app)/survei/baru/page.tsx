import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasRole } from '@/lib/rbac';
import { AppError, serializeData } from '@/lib/api-response';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import { getSurveyDetail } from '@/services/surveys.service';
import {
  SurveyFormClient,
  type CandidateSelectOption,
  type ExistingSurveyEditData,
  type ServiceAreaOption,
} from '@/components/surveys/survey-form-client';

export const metadata: Metadata = {
  title: 'Formulir Survei Calon Pelanggan',
};

export const dynamic = 'force-dynamic';

export default async function NewSurveyPage({
  searchParams,
}: {
  searchParams: Promise<{ surveyId?: string; offlineDraftId?: string }>;
}) {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const allowedRoles = ['SURVEYOR'] as const;
  if (!hasRole(session.user.roleCode, allowedRoles)) {
    return (
      <ForbiddenAccess
        currentRole={session.user.roleCode}
        requiredRoles={allowedRoles}
        resourceName="Formulir Survei Lapangan"
      />
    );
  }

  const sp = await searchParams;
  let existingSurvey: ExistingSurveyEditData | null = null;

  if (sp.surveyId) {
    try {
      const raw = await getSurveyDetail(session.user, sp.surveyId);
      existingSurvey = serializeData(raw) as ExistingSurveyEditData;
    } catch (error) {
      if (error instanceof AppError && error.status === 404) {
        notFound();
      }
      throw error;
    }
  }

  const [candidatesRaw, serviceAreasRaw] = await Promise.all([
    prisma.customers.findMany({
      where: {
        isActive: true,
        customerStatus: { not: 'NONAKTIF' },
      },
      orderBy: [{ customerStatus: 'asc' }, { createdAt: 'desc' }],
      take: 200,
      select: {
        id: true,
        customerCode: true,
        fullName: true,
        address: true,
        customerStatus: true,
      },
    }),
    prisma.serviceAreas.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
      },
    }),
  ]);

  return (
    <SurveyFormClient
      candidates={candidatesRaw as CandidateSelectOption[]}
      serviceAreas={serviceAreasRaw as ServiceAreaOption[]}
      existingSurvey={existingSurvey}
      initialOfflineDraftId={sp.offlineDraftId ?? null}
    />
  );
}
