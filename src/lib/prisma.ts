import { PrismaClient, Prisma } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function resolveDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  let url = raw;
  if (!/poolTimeout=/i.test(url)) {
    url = `${url.replace(/;+$/, '')};poolTimeout=30`;
  }
  if (!/loginTimeout=/i.test(url)) {
    url = `${url.replace(/;+$/, '')};loginTimeout=30`;
  }
  return url;
}

const resolvedUrl = resolveDatabaseUrl();

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(resolvedUrl ? { datasources: { db: { url: resolvedUrl } } } : {}),
    transactionOptions: {
      maxWait: 15000,
      timeout: 30000,
    },
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export type PrismaTransactionClient = Prisma.TransactionClient;

/**
 * Select eksplisit untuk model Users agar passwordHash tidak pernah bocor ke klien/API.
 */
export const USER_SAFE_SELECT = {
  id: true,
  username: true,
  fullName: true,
  email: true,
  roleCode: true,
  isActive: true,
  failedLoginAttempts: true,
  lockedUntil: true,
  lastLoginAt: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true,
  updatedBy: true,
} as const satisfies Prisma.UsersSelect;

/**
 * Select profil ringkas sesuai skema OpenAPI UserProfile (/api/auth/me).
 */
export const USER_PROFILE_SELECT = {
  id: true,
  username: true,
  fullName: true,
  email: true,
  roleCode: true,
  isActive: true,
  lastLoginAt: true,
} as const satisfies Prisma.UsersSelect;
