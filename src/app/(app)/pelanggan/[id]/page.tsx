import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { AppError, serializeData } from '@/lib/api-response';
import { getCustomerDetailWithHistory } from '@/services/customers.service';
import {
  CustomerDetailClient,
  type CustomerDetailView,
} from '@/components/customers/customer-detail-client';

export const metadata: Metadata = {
  title: 'Rincian Data Pelanggan',
};

export const dynamic = 'force-dynamic';

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const { id } = await params;

  let detailRaw;
  try {
    detailRaw = await getCustomerDetailWithHistory(session.user, id);
  } catch (err) {
    if (err instanceof AppError && (err.status === 404 || err.status === 400)) {
      notFound();
    }
    throw err;
  }

  const serviceAreas = await prisma.serviceAreas.findMany({
    where: { isActive: true },
    orderBy: { code: 'asc' },
    select: { id: true, code: true, name: true },
  });

  const initialCustomer = serializeData(detailRaw) as CustomerDetailView;

  return (
    <CustomerDetailClient
      userRole={session.user.roleCode}
      serviceAreas={serviceAreas}
      initialCustomer={initialCustomer}
    />
  );
}
