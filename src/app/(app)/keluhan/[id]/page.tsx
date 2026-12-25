import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { AppError, serializeData } from '@/lib/api-response';
import { prisma } from '@/lib/prisma';
import { hasRole } from '@/lib/rbac';
import { getComplaintDetail } from '@/services/complaints.service';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import {
  ComplaintDetailClient,
  type AssignableOfficerOption,
  type ComplaintDetailData,
} from '@/components/complaints/complaint-detail-client';

export const metadata: Metadata = {
  title: 'Rincian Tiket Keluhan Pelanggan',
};

export const dynamic = 'force-dynamic';

export default async function ComplaintDetailPage({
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
    'PETUGAS_L2T',
    'CS',
    'PENGAWAS',
    'PIMPINAN',
  ] as const;

  if (!hasRole(session.user.roleCode, allowedRoles)) {
    return (
      <ForbiddenAccess
        currentRole={session.user.roleCode}
        requiredRoles={allowedRoles}
        resourceName="Rincian Tiket Keluhan Pelanggan"
      />
    );
  }

  const { id } = await params;

  try {
    const canAssign = hasRole(session.user.roleCode, ['CS', 'PENGAWAS']);
    const [rawDetail, officersRaw] = await Promise.all([
      getComplaintDetail(session.user, id),
      canAssign
        ? prisma.users.findMany({
            where: {
              isActive: true,
              roleCode: { in: ['PETUGAS_L2T', 'OPERATOR', 'PENGAWAS', 'CS'] },
            },
            orderBy: [{ roleCode: 'asc' }, { fullName: 'asc' }],
            select: {
              id: true,
              username: true,
              fullName: true,
              roleCode: true,
            },
          })
        : Promise.resolve([]),
    ]);

    const initialComplaint = serializeData(rawDetail) as ComplaintDetailData;

    return (
      <ComplaintDetailClient
        user={session.user}
        initialComplaint={initialComplaint}
        assignableOfficers={officersRaw as AssignableOfficerOption[]}
      />
    );
  } catch (error) {
    if (error instanceof AppError) {
      if (error.status === 404 || error.status === 400) {
        notFound();
      }
      if (error.status === 403) {
        return (
          <ForbiddenAccess
            currentRole={session.user.roleCode}
            requiredRoles={['CS', 'PENGAWAS', 'ADMIN']}
            resourceName="Tiket Keluhan (Bukan Tugas Milik Petugas Ini)"
          />
        );
      }
    }
    throw error;
  }
}
