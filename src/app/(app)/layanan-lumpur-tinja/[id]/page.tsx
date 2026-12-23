import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasRole } from '@/lib/rbac';
import { AppError, serializeData } from '@/lib/api-response';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import { getServiceRequestDetail } from '@/services/desludging.service';
import {
  DesludgingDetailClient,
  type ServiceRequestDetailView,
} from '@/components/desludging/desludging-detail-client';
import type {
  FleetSelectOption,
  OfficerSelectOption,
} from '@/components/desludging/desludging-module-client';

export const metadata: Metadata = {
  title: 'Rincian Layanan Lumpur Tinja',
};

export const dynamic = 'force-dynamic';

export default async function DesludgingDetailPage({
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
        resourceName="Rincian Layanan Lumpur Tinja"
      />
    );
  }

  const { id } = await params;

  let rawDetail;
  try {
    rawDetail = await getServiceRequestDetail(session.user, id, {
      allowScheduleIdLookup: true,
    });
  } catch (err) {
    if (err instanceof AppError) {
      if (err.status === 403) {
        return (
          <ForbiddenAccess
            currentRole={session.user.roleCode}
            requiredRoles={['PENGAWAS', 'CS', 'ADMIN']}
            resourceName="Rincian Tugas Penyedotan Petugas Lain"
          />
        );
      }
      if (err.status === 404 || err.status === 400) {
        notFound();
      }
    }
    throw err;
  }

  const [fleetsRaw, officersRaw] = await Promise.all([
    prisma.vehicleFleets.findMany({
      where: { isActive: true, status: 'AKTIF' },
      orderBy: { code: 'asc' },
      select: {
        id: true,
        code: true,
        plateNumber: true,
        capacityLiter: true,
      },
    }),
    prisma.users.findMany({
      where: { isActive: true, roleCode: 'PETUGAS_L2T' },
      orderBy: { fullName: 'asc' },
      select: {
        id: true,
        username: true,
        fullName: true,
      },
    }),
  ]);

  return (
    <DesludgingDetailClient
      user={session.user}
      initialDetail={serializeData(rawDetail) as ServiceRequestDetailView}
      fleets={serializeData(fleetsRaw) as FleetSelectOption[]}
      officers={officersRaw as OfficerSelectOption[]}
    />
  );
}
