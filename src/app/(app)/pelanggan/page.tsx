import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { canViewFullPii } from '@/lib/pii';
import { CustomersListClient } from '@/components/customers/customers-list-client';

export const metadata: Metadata = {
  title: 'Data Induk Pelanggan',
};

export const dynamic = 'force-dynamic';

export default async function CustomersPage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const [
    totalActive,
    pelangganCount,
    calonCount,
    nonaktifCount,
    serviceAreas,
  ] = await Promise.all([
    prisma.customers.count({ where: { isActive: true } }),
    prisma.customers.count({
      where: { isActive: true, customerStatus: 'PELANGGAN' },
    }),
    prisma.customers.count({
      where: { isActive: true, customerStatus: 'CALON' },
    }),
    prisma.customers.count({
      where: {
        OR: [{ isActive: false }, { customerStatus: 'NONAKTIF' }],
      },
    }),
    prisma.serviceAreas.findMany({
      where: { isActive: true },
      orderBy: { code: 'asc' },
      select: { id: true, code: true, name: true },
    }),
  ]);

  const roleHasFullPii = canViewFullPii(session.user.roleCode);

  return (
    <CustomersListClient
      userRole={session.user.roleCode}
      roleHasFullPii={roleHasFullPii}
      serviceAreas={serviceAreas}
      initialStats={{
        totalActive,
        pelangganCount,
        calonCount,
        nonaktifCount,
      }}
    />
  );
}
