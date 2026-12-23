import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getServerSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { ForbiddenAccess } from '@/components/shared/forbidden-access';
import { UsersManagementClient } from '@/components/admin/users-management-client';

export const metadata: Metadata = {
  title: 'Manajemen Pengguna',
};

export const dynamic = 'force-dynamic';

export default async function UsersManagementPage() {
  const session = await getServerSession();
  if (!session) {
    redirect('/login');
  }

  if (session.user.roleCode !== 'ADMIN') {
    return (
      <ForbiddenAccess
        currentRole={session.user.roleCode}
        requiredRoles={['ADMIN']}
        resourceName="Manajemen Pengguna"
      />
    );
  }

  const now = new Date();
  const [totalUsers, activeUsers, inactiveUsers, activeSessions] =
    await Promise.all([
      prisma.users.count(),
      prisma.users.count({ where: { isActive: true } }),
      prisma.users.count({ where: { isActive: false } }),
      prisma.userSessions.count({
        where: {
          revokedAt: null,
          expiresAt: { gt: now },
        },
      }),
    ]);

  return (
    <UsersManagementClient
      currentUserId={session.user.id}
      initialStats={{
        totalUsers,
        activeUsers,
        inactiveUsers,
        activeSessions,
      }}
    />
  );
}
