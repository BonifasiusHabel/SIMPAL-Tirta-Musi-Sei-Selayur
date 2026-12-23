import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { serializeData } from '@/lib/api-response';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import { listSystemSettings } from '@/services/system-settings.service';
import {
  SystemSettingsClient,
  type SystemSettingRow,
} from '@/components/admin/system-settings-client';

export const metadata: Metadata = {
  title: 'Pengaturan Sistem',
};

export const dynamic = 'force-dynamic';

export default async function SystemSettingsPage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  if (session.user.roleCode !== 'ADMIN') {
    return (
      <ForbiddenAccess
        currentRole={session.user.roleCode}
        requiredRoles={['ADMIN']}
        resourceName="Pengaturan Sistem"
      />
    );
  }

  const rawSettings = await listSystemSettings();
  const initialSettings = serializeData(rawSettings) as SystemSettingRow[];

  return <SystemSettingsClient initialSettings={initialSettings} />;
}
