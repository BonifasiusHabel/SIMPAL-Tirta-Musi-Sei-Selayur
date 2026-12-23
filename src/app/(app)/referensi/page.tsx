import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import { getReferenceSummaryCounts } from '@/services/reference-data.service';
import { ReferenceDataClient } from '@/components/admin/reference-data-client';

export const metadata: Metadata = {
  title: 'Data Referensi',
};

export const dynamic = 'force-dynamic';

export default async function ReferenceDataPage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  if (session.user.roleCode !== 'ADMIN') {
    return (
      <ForbiddenAccess
        currentRole={session.user.roleCode}
        requiredRoles={['ADMIN']}
        resourceName="Data Referensi"
      />
    );
  }

  const initialCounts = await getReferenceSummaryCounts();

  return <ReferenceDataClient initialCounts={initialCounts} />;
}
