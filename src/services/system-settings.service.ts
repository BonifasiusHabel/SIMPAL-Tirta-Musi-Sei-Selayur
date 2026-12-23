import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import type { AuthenticatedUser } from '@/lib/rbac';
import { writeAuditLog, type ClientRequestMeta } from '@/lib/audit';

const settingKeySchema = z
  .string({ required_error: 'Kunci pengaturan wajib diisi.' })
  .trim()
  .min(2, 'Kunci pengaturan minimal 2 karakter.')
  .max(100, 'Kunci pengaturan maksimal 100 karakter.')
  .regex(
    /^[a-zA-Z0-9_.-]+$/,
    'Kunci pengaturan hanya boleh memuat huruf, angka, titik, garis bawah, atau tanda hubung.'
  );

export const systemSettingUpdateSchema = z.object({
  settingValue: z
    .union([
      z.string().trim().max(255, 'Nilai pengaturan maksimal 255 karakter.'),
      z.null(),
    ])
    .transform((v) => (v === '' ? null : v)),
  description: z
    .union([z.string().trim().max(1000, 'Deskripsi maksimal 1000 karakter.'), z.null()])
    .optional(),
});

export async function listSystemSettings() {
  return prisma.systemSettings.findMany({
    orderBy: { settingKey: 'asc' },
    select: {
      id: true,
      settingKey: true,
      settingValue: true,
      description: true,
      updatedAt: true,
      updatedBy: true,
      updatedByRel: {
        select: {
          id: true,
          username: true,
          fullName: true,
        },
      },
    },
  });
}

export async function upsertSystemSetting(
  actor: AuthenticatedUser,
  keyParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validKey = settingKeySchema.parse(keyParam);
  const input = systemSettingUpdateSchema.parse(rawInput);

  const existing = await prisma.systemSettings.findUnique({
    where: { settingKey: validKey },
    select: {
      id: true,
      settingKey: true,
      settingValue: true,
      description: true,
    },
  });

  return prisma.$transaction(async (tx) => {
    const saved = await tx.systemSettings.upsert({
      where: { settingKey: validKey },
      update: {
        settingValue: input.settingValue,
        ...(input.description !== undefined ? { description: input.description } : {}),
        updatedBy: actor.id,
      },
      create: {
        settingKey: validKey,
        settingValue: input.settingValue,
        description: input.description ?? null,
        updatedBy: actor.id,
      },
      select: {
        id: true,
        settingKey: true,
        settingValue: true,
        description: true,
        updatedAt: true,
        updatedBy: true,
        updatedByRel: {
          select: {
            id: true,
            username: true,
            fullName: true,
          },
        },
      },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: existing ? 'UPDATE' : 'CREATE',
      entityType: 'SYSTEM_SETTING',
      entityId: saved.id,
      oldValues: existing,
      newValues: {
        settingKey: saved.settingKey,
        settingValue: saved.settingValue,
        description: saved.description,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return saved;
  });
}
