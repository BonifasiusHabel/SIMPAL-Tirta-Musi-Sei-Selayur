import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasRole } from '@/lib/rbac';
import { serializeData } from '@/lib/api-response';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import {
  DesludgingModuleClient,
  type CustomerSelectOption,
  type FleetSelectOption,
  type OfficerSelectOption,
} from '@/components/desludging/desludging-module-client';

export const metadata: Metadata = {
  title: 'Layanan Lumpur Tinja L2T2 & L2T3',
};

export const dynamic = 'force-dynamic';

export default async function DesludgingPage() {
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
        resourceName="Layanan Lumpur Tinja L2T2 & L2T3"
      />
    );
  }

  const isOfficer = session.user.roleCode === 'PETUGAS_L2T';
  const officerScheduleFilter = isOfficer
    ? {
        scheduleOfficersDesludgingScheduleId: {
          some: { userId: session.user.id },
        },
      }
    : {};

  const [
    awaitingVerificationCount,
    activeSchedulesCount,
    awaitingConfirmationCount,
    completedSchedulesCount,
    fleetsRaw,
    officersRaw,
    customersRaw,
    periodicSetting,
  ] = await Promise.all([
    prisma.serviceRequests.count({
      where: {
        status: 'BARU',
        verificationStatus: { in: ['MENUNGGU', 'PERLU_SURVEI'] },
      },
    }),
    prisma.desludgingSchedules.count({
      where: {
        ...officerScheduleFilter,
        status: { in: ['TERJADWAL', 'BERANGKAT', 'BERLANGSUNG'] },
      },
    }),
    prisma.desludgingSchedules.count({
      where: {
        ...officerScheduleFilter,
        status: 'SELESAI_MENUNGGU_KONFIRMASI',
      },
    }),
    prisma.desludgingSchedules.count({
      where: {
        ...officerScheduleFilter,
        status: 'SELESAI',
      },
    }),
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
    session.user.roleCode === 'CS'
      ? prisma.customers.findMany({
          where: { isActive: true, customerStatus: { not: 'NONAKTIF' } },
          orderBy: { customerCode: 'asc' },
          take: 200,
          select: {
            id: true,
            customerCode: true,
            fullName: true,
            customerStatus: true,
            serviceType: true,
          },
        })
      : Promise.resolve([]),
    prisma.systemSettings.findUnique({
      where: { settingKey: 'l2t_periodic_months' },
      select: { settingValue: true },
    }),
  ]);

  const parsedMonths = periodicSetting?.settingValue
    ? Number.parseInt(periodicSetting.settingValue, 10)
    : null;
  const periodicMonths =
    parsedMonths && Number.isFinite(parsedMonths) && parsedMonths > 0
      ? parsedMonths
      : null;

  return (
    <DesludgingModuleClient
      user={session.user}
      initialStats={{
        awaitingVerificationCount,
        activeSchedulesCount,
        awaitingConfirmationCount,
        completedSchedulesCount,
      }}
      fleets={serializeData(fleetsRaw) as FleetSelectOption[]}
      officers={officersRaw as OfficerSelectOption[]}
      customers={customersRaw as CustomerSelectOption[]}
      periodicMonths={periodicMonths}
    />
  );
}
