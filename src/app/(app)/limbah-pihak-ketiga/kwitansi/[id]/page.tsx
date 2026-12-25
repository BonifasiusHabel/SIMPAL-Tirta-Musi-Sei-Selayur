import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { hasRole } from '@/lib/rbac';
import { AppError, serializeData } from '@/lib/api-response';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import { getReceiptViewForPage } from '@/services/waste-disposals.service';
import {
  ReceiptPrintClient,
  type ReceiptPrintViewData,
} from '@/components/waste-disposals/receipt-print-client';

export const metadata: Metadata = {
  title: 'Cetak Kwitansi Pembuangan Limbah',
};

export const dynamic = 'force-dynamic';

export default async function ReceiptPrintPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  const allowedRoles = ['ADMIN', 'OPERATOR', 'PENGAWAS'] as const;
  if (!hasRole(session.user.roleCode, allowedRoles)) {
    return (
      <ForbiddenAccess
        currentRole={session.user.roleCode}
        requiredRoles={allowedRoles}
        resourceName="Cetak Kwitansi Pembuangan Limbah Pihak Ketiga"
      />
    );
  }

  const { id } = await params;

  try {
    const rawReceipt = await getReceiptViewForPage(session.user, id);
    const initialReceipt = serializeData(rawReceipt) as ReceiptPrintViewData;
    return <ReceiptPrintClient initialReceipt={initialReceipt} />;
  } catch (error) {
    if (error instanceof AppError && error.status === 404) {
      notFound();
    }
    throw error;
  }
}
