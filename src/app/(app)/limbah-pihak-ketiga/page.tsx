import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasRole } from '@/lib/rbac';
import { serializeData } from '@/lib/api-response';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import {
  listThirdPartyCompanies,
  getWasteDisposalsRecap,
} from '@/services/waste-disposals.service';
import {
  WasteDisposalsModuleClient,
  type SupervisorOption,
  type TariffConfigItem,
  type ThirdPartyCompanyItem,
  type WasteTypeOption,
} from '@/components/waste-disposals/waste-disposals-module-client';

export const metadata: Metadata = {
  title: 'Limbah Pihak Ketiga & Kwitansi',
};

export const dynamic = 'force-dynamic';

export default async function WasteDisposalsPage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const allowedRoles = [
    'ADMIN',
    'OPERATOR',
    'CS',
    'PENGAWAS',
    'PIMPINAN',
  ] as const;

  if (!hasRole(session.user.roleCode, allowedRoles)) {
    return (
      <ForbiddenAccess
        currentRole={session.user.roleCode}
        requiredRoles={allowedRoles}
        resourceName="Limbah Pihak Ketiga & Kwitansi"
      />
    );
  }

  const [recapSummary, activeTariffRaw, companiesRaw, wasteTypesRaw, supervisorsRaw] =
    await Promise.all([
      getWasteDisposalsRecap(session.user, { dateFrom: '', dateTo: '' }),
      prisma.tariffConfigs.findFirst({
        where: {
          serviceType: 'PIHAK_KETIGA',
          status: 'AKTIF',
          baseAmount: { not: null },
        },
        orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
      }),
      listThirdPartyCompanies(session.user, {
        page: 1,
        pageSize: 100,
        search: '',
        sort: 'companyCode:asc',
        status: 'AKTIF',
        dateFrom: '',
        dateTo: '',
      }),
      prisma.wasteTypes.findMany({
        where: { isActive: true },
        orderBy: { code: 'asc' },
        select: {
          id: true,
          code: true,
          name: true,
        },
      }),
      prisma.users.findMany({
        where: { isActive: true, roleCode: 'PENGAWAS' },
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          username: true,
          fullName: true,
        },
      }),
    ]);

  const serializedTotals = serializeData(recapSummary.totals) as {
    transactionCount: number;
    totalVolumeLiter: number;
    activeReceiptCount: number;
    totalRevenueAmount: number | string;
    unpaidCount: number;
    awaitingValidationCount: number;
  };

  return (
    <WasteDisposalsModuleClient
      user={session.user}
      initialStats={serializedTotals}
      initialActiveTariff={
        activeTariffRaw
          ? (serializeData(activeTariffRaw) as TariffConfigItem)
          : null
      }
      companyOptions={
        serializeData(companiesRaw.items) as ThirdPartyCompanyItem[]
      }
      wasteTypes={wasteTypesRaw as WasteTypeOption[]}
      supervisors={supervisorsRaw as SupervisorOption[]}
    />
  );
}
