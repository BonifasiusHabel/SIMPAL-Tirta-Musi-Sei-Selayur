import type { PrismaTransactionClient } from '@/lib/prisma';
import { serializeData } from '@/lib/api-response';

export const AUDIT_ACTIONS = [
  'LOGIN',
  'CREATE',
  'UPDATE',
  'VOID',
  'EXPORT',
  'ROLE_CHANGE',
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ClientRequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

export interface AuditLogInput {
  actorId?: string | null;
  action: AuditAction;
  entityType: string;
  entityId?: string | null;
  oldValues?: unknown;
  newValues?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Mengekstrak IP address dan User-Agent dari Request dengan pemotongan panjang aman sesuai kolom SQL Server.
 */
export function extractClientMeta(request?: Request | null): ClientRequestMeta {
  if (!request) {
    return { ipAddress: null, userAgent: null };
  }

  const forwardedFor = request.headers.get('x-forwarded-for');
  const realIp = request.headers.get('x-real-ip');
  const rawIp = forwardedFor ? forwardedFor.split(',')[0]?.trim() : realIp?.trim() ?? null;
  const rawUa = request.headers.get('user-agent')?.trim() ?? null;

  return {
    ipAddress: rawIp ? rawIp.slice(0, 100) : null,
    userAgent: rawUa ? rawUa.slice(0, 255) : null,
  };
}

function toAuditJson(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  return JSON.stringify(serializeData(value));
}

/**
 * Mencatat baris audit_logs secara atomik di dalam prisma.$transaction.
 */
export async function writeAuditLog(
  tx: PrismaTransactionClient,
  input: AuditLogInput
) {
  const safeEntityId =
    input.entityId && UUID_REGEX.test(input.entityId) ? input.entityId : null;

  return tx.auditLogs.create({
    data: {
      actorId: input.actorId ?? null,
      action: input.action,
      entityType: input.entityType.slice(0, 50),
      entityId: safeEntityId,
      oldValues: toAuditJson(input.oldValues),
      newValues: toAuditJson(input.newValues),
      ipAddress: input.ipAddress ? input.ipAddress.slice(0, 100) : null,
      userAgent: input.userAgent ? input.userAgent.slice(0, 255) : null,
    },
  });
}
