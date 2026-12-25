import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasRole } from '@/lib/rbac';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import {
  ComplaintsListClient,
  type ComplaintCategoryOption,
  type ComplaintCustomerOption,
} from '@/components/complaints/complaints-list-client';

export const metadata: Metadata = {
  title: 'Keluhan Pelanggan & Tindak Lanjut',
};

export const dynamic = 'force-dynamic';

function pickFirstParam(val: string | string[] | undefined): string | undefined {
  if (Array.isArray(val)) return val[0]?.trim() || undefined;
  return val?.trim() || undefined;
}

export default async function ComplaintsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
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
        resourceName="Keluhan Pelanggan & Tindak Lanjut"
      />
    );
  }

  const resolvedParams = await searchParams;
  const isOfficer = session.user.roleCode === 'PETUGAS_L2T';
  const baseWhere = isOfficer ? { assignedTo: session.user.id } : {};
  const now = new Date();

  const [
    openCount,
    highUrgentOpenCount,
    overdueCount,
    closedCount,
    categoriesRaw,
    customersRaw,
  ] = await Promise.all([
    prisma.complaints.count({
      where: { ...baseWhere, status: { not: 'SELESAI' } },
    }),
    prisma.complaints.count({
      where: {
        ...baseWhere,
        status: { not: 'SELESAI' },
        priority: { in: ['TINGGI', 'DARURAT'] },
      },
    }),
    prisma.complaints.count({
      where: {
        ...baseWhere,
        status: { not: 'SELESAI' },
        dueAt: { not: null, lt: now },
      },
    }),
    prisma.complaints.count({
      where: { ...baseWhere, status: 'SELESAI' },
    }),
    prisma.complaintCategories.findMany({
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
      select: {
        id: true,
        code: true,
        name: true,
        defaultPriority: true,
        slaHours: true,
        isActive: true,
      },
    }),
    session.user.roleCode === 'CS'
      ? prisma.customers.findMany({
          where: { isActive: true, customerStatus: { not: 'NONAKTIF' } },
          orderBy: { customerCode: 'asc' },
          take: 150,
          select: {
            id: true,
            customerCode: true,
            fullName: true,
            customerStatus: true,
            serviceType: true,
          },
        })
      : Promise.resolve([]),
  ]);

  return (
    <ComplaintsListClient
      user={session.user}
      initialStats={{
        openCount,
        highUrgentOpenCount,
        overdueCount,
        closedCount,
      }}
      categories={categoriesRaw as ComplaintCategoryOption[]}
      initialCustomers={customersRaw as ComplaintCustomerOption[]}
      initialQuery={{
        status: pickFirstParam(resolvedParams.status),
        priority: pickFirstParam(resolvedParams.priority),
        complaintCategoryId: pickFirstParam(resolvedParams.complaintCategoryId),
        dateFrom: pickFirstParam(resolvedParams.dateFrom),
        dateTo: pickFirstParam(resolvedParams.dateTo),
        overdue: pickFirstParam(resolvedParams.overdue),
      }}
    />
  );
}
