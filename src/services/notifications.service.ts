import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma, type PrismaTransactionClient } from '@/lib/prisma';
import { AppError } from '@/lib/api-response';
import type { AuthenticatedUser } from '@/lib/rbac';
import {
  buildDateRangeFilter,
  parseSortOrder,
  type ListQueryParams,
} from '@/lib/pagination';

const UUID_SCHEMA = z
  .string({ required_error: 'ID pemberitahuan wajib diisi.' })
  .uuid('Format ID pemberitahuan tidak valid.');

const NOTIFICATION_SORT_FIELDS = ['createdAt', 'isRead', 'title'] as const;

export interface CreateNotificationInput {
  userId: string;
  title: string;
  message: string;
  entityType?: string | null;
  entityId?: string | null;
}

export function resolveNotificationTargetHref(
  entityType: string | null | undefined,
  entityId: string | null | undefined
): string {
  const type = (entityType ?? '').toUpperCase();
  if (type === 'CUSTOMER' && entityId) {
    return `/pelanggan/${entityId}`;
  }
  if (type === 'SURVEY') {
    return entityId ? `/survei/${entityId}` : '/survei';
  }
  if (type === 'SCHEDULE' || type === 'SERVICE_REQUEST') {
    return entityId ? `/layanan-lumpur-tinja/${entityId}` : '/layanan-lumpur-tinja';
  }
  if (type === 'COMPLAINT') {
    return entityId ? `/keluhan/${entityId}` : '/keluhan';
  }
  if (type === 'DISPOSAL' || type === 'RECEIPT') {
    return '/limbah-pihak-ketiga';
  }
  if (type === 'ASSET' || type === 'SCADA') {
    return entityId ? `/aset-scada/${entityId}` : '/aset-scada';
  }
  if (type === 'MANHOLE' || type === 'PIPE') {
    return '/peta';
  }
  if (type === 'USER') {
    return '/pengguna';
  }
  return '/dashboard';
}

export async function createNotificationInTx(
  tx: PrismaTransactionClient,
  input: CreateNotificationInput
) {
  return tx.notifications.create({
    data: {
      userId: input.userId,
      title: input.title.trim().slice(0, 255),
      message: input.message.trim(),
      entityType: input.entityType ? input.entityType.trim().toUpperCase().slice(0, 50) : null,
      entityId: input.entityId ?? null,
      isRead: false,
    },
  });
}

export async function listUserNotifications(
  actor: AuthenticatedUser,
  query: ListQueryParams
) {
  const where: Prisma.NotificationsWhereInput = {
    userId: actor.id,
  };

  if (query.search) {
    where.OR = [
      { title: { contains: query.search } },
      { message: { contains: query.search } },
      { entityType: { contains: query.search } },
    ];
  }

  if (query.status) {
    const normalized = query.status.toUpperCase();
    if (normalized === 'BELUM_DIBACA' || normalized === 'UNREAD') {
      where.isRead = false;
    } else if (normalized === 'SUDAH_DIBACA' || normalized === 'READ') {
      where.isRead = true;
    } else {
      throw new AppError(
        'VALIDATION_ERROR',
        `Nilai saringan status pemberitahuan '${query.status}' tidak dikenali.`,
        400,
        [
          {
            field: 'status',
            message: 'Gunakan BELUM_DIBACA atau SUDAH_DIBACA.',
          },
        ]
      );
    }
  }

  const createdAtRange = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (createdAtRange) {
    where.createdAt = createdAtRange;
  }

  const orderBy = parseSortOrder(
    query.sort,
    NOTIFICATION_SORT_FIELDS,
    'createdAt',
    'desc'
  );
  const skip = (query.page - 1) * query.pageSize;

  const [rows, totalItems] = await Promise.all([
    prisma.notifications.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
    }),
    prisma.notifications.count({ where }),
  ]);

  const items = rows.map((n) => ({
    ...n,
    targetHref: resolveNotificationTargetHref(n.entityType, n.entityId),
  }));

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
  };
}

export async function markNotificationAsRead(
  actor: AuthenticatedUser,
  notificationIdParam: string
) {
  const validId = UUID_SCHEMA.parse(notificationIdParam);

  const existing = await prisma.notifications.findUnique({
    where: { id: validId },
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Pemberitahuan tidak ditemukan.', 404);
  }

  if (existing.userId !== actor.id) {
    throw new AppError(
      'FORBIDDEN',
      'Anda tidak memiliki hak akses untuk memperbarui pemberitahuan milik pengguna lain.',
      403
    );
  }

  const updated = existing.isRead
    ? existing
    : await prisma.notifications.update({
        where: { id: existing.id },
        data: {
          isRead: true,
          readAt: new Date(),
        },
      });

  return {
    ...updated,
    targetHref: resolveNotificationTargetHref(updated.entityType, updated.entityId),
  };
}
