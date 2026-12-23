import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { AppError } from '@/lib/api-response';
import { AUDIT_ACTIONS } from '@/lib/audit';
import {
  buildDateRangeFilter,
  parseSortOrder,
  type ListQueryParams,
} from '@/lib/pagination';

export interface AuditLogFilterParams extends ListQueryParams {
  entityType?: string;
  actorId?: string;
}

const AUDIT_SORT_FIELDS = ['createdAt', 'action', 'entityType'] as const;

export async function listAuditLogs(query: AuditLogFilterParams) {
  const where: Prisma.AuditLogsWhereInput = {};

  if (query.search) {
    where.OR = [
      { action: { contains: query.search } },
      { entityType: { contains: query.search } },
      { oldValues: { contains: query.search } },
      { newValues: { contains: query.search } },
      { actorRel: { username: { contains: query.search } } },
      { actorRel: { fullName: { contains: query.search } } },
    ];
  }

  if (query.status) {
    const normalizedAction = query.status.toUpperCase();
    if (!(AUDIT_ACTIONS as readonly string[]).includes(normalizedAction)) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Jenis aksi audit '${query.status}' tidak dikenali.`,
        400,
        [
          {
            field: 'status',
            message: `Jenis aksi harus salah satu dari: ${AUDIT_ACTIONS.join(', ')}.`,
          },
        ]
      );
    }
    where.action = normalizedAction;
  }

  if (query.entityType) {
    where.entityType = query.entityType.toUpperCase();
  }

  if (query.actorId) {
    where.actorId = query.actorId;
  }

  const createdAtRange = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (createdAtRange) {
    where.createdAt = createdAtRange;
  }

  const orderBy = parseSortOrder(
    query.sort,
    AUDIT_SORT_FIELDS,
    'createdAt',
    'desc'
  );
  const skip = (query.page - 1) * query.pageSize;

  const [items, totalItems] = await Promise.all([
    prisma.auditLogs.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
      select: {
        id: true,
        actorId: true,
        action: true,
        entityType: true,
        entityId: true,
        oldValues: true,
        newValues: true,
        ipAddress: true,
        userAgent: true,
        createdAt: true,
        actorRel: {
          select: {
            id: true,
            username: true,
            fullName: true,
            roleCode: true,
          },
        },
      },
    }),
    prisma.auditLogs.count({ where }),
  ]);

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
  };
}
