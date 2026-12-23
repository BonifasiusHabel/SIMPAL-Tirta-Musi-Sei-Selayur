import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma, USER_SAFE_SELECT } from '@/lib/prisma';
import { AppError } from '@/lib/api-response';
import { revokeAllUserSessions } from '@/lib/auth';
import {
  isValidRoleCode,
  ROLE_CODES,
  type AuthenticatedUser,
} from '@/lib/rbac';
import { writeAuditLog, type ClientRequestMeta, type AuditAction } from '@/lib/audit';
import {
  buildDateRangeFilter,
  parseSortOrder,
  type ListQueryParams,
} from '@/lib/pagination';

const UUID_SCHEMA = z
  .string({ required_error: 'ID pengguna wajib diisi.' })
  .uuid('Format ID pengguna tidak valid.');

export const userCreateSchema = z.object({
  username: z
    .string({
      required_error: 'Nama pengguna wajib diisi.',
      invalid_type_error: 'Nama pengguna harus berupa teks.',
    })
    .trim()
    .min(3, 'Nama pengguna minimal 3 karakter.')
    .max(100, 'Nama pengguna maksimal 100 karakter.')
    .regex(
      /^[a-zA-Z0-9._-]+$/,
      'Nama pengguna hanya boleh memuat huruf, angka, titik, garis bawah, atau tanda hubung.'
    ),
  fullName: z
    .string({
      required_error: 'Nama lengkap wajib diisi.',
      invalid_type_error: 'Nama lengkap harus berupa teks.',
    })
    .trim()
    .min(2, 'Nama lengkap minimal 2 karakter.')
    .max(255, 'Nama lengkap maksimal 255 karakter.'),
  email: z
    .union([
      z
        .string()
        .trim()
        .email('Format alamat surel (email) tidak valid.')
        .max(255, 'Email maksimal 255 karakter.'),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((val) => (val === '' || val === undefined ? null : val)),
  password: z
    .string({
      required_error: 'Kata sandi awal wajib diisi.',
      invalid_type_error: 'Kata sandi harus berupa teks.',
    })
    .min(8, 'Kata sandi minimal 8 karakter.')
    .max(128, 'Kata sandi maksimal 128 karakter.'),
  roleCode: z.enum(ROLE_CODES, {
    errorMap: () => ({
      message: `Peran pengguna wajib salah satu dari: ${ROLE_CODES.join(', ')}.`,
    }),
  }),
});

export const userUpdateSchema = z
  .object({
    fullName: z
      .string({ invalid_type_error: 'Nama lengkap harus berupa teks.' })
      .trim()
      .min(2, 'Nama lengkap minimal 2 karakter.')
      .max(255, 'Nama lengkap maksimal 255 karakter.')
      .optional(),
    email: z
      .union([
        z
          .string()
          .trim()
          .email('Format alamat surel (email) tidak valid.')
          .max(255, 'Email maksimal 255 karakter.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((val) => (val === '' ? null : val)),
    roleCode: z
      .enum(ROLE_CODES, {
        errorMap: () => ({
          message: `Peran pengguna wajib salah satu dari: ${ROLE_CODES.join(', ')}.`,
        }),
      })
      .optional(),
    isActive: z
      .boolean({ invalid_type_error: 'Status aktif harus berupa boolean (true/false).' })
      .optional(),
    reason: z
      .string({ invalid_type_error: 'Alasan harus berupa teks.' })
      .trim()
      .max(500, 'Alasan maksimal 500 karakter.')
      .optional(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined ||
      data.email !== undefined ||
      data.roleCode !== undefined ||
      data.isActive !== undefined,
    {
      message: 'Minimal satu kolom perubahan wajib dikirim.',
    }
  );

export const adminResetPasswordSchema = z.object({
  newPassword: z
    .string({
      required_error: 'Kata sandi baru wajib diisi.',
      invalid_type_error: 'Kata sandi baru harus berupa teks.',
    })
    .min(8, 'Kata sandi baru minimal 8 karakter.')
    .max(128, 'Kata sandi baru maksimal 128 karakter.'),
  reason: z
    .string({ invalid_type_error: 'Catatan alasan harus berupa teks.' })
    .trim()
    .max(500, 'Catatan alasan maksimal 500 karakter.')
    .optional(),
});

const USER_SORT_FIELDS = [
  'createdAt',
  'username',
  'fullName',
  'roleCode',
  'lastLoginAt',
] as const;

export async function listUsers(query: ListQueryParams) {
  const where: Prisma.UsersWhereInput = {};

  if (query.search) {
    where.OR = [
      { username: { contains: query.search } },
      { fullName: { contains: query.search } },
      { email: { contains: query.search } },
      { roleCode: { contains: query.search } },
    ];
  }

  if (query.status) {
    const normalized = query.status.toUpperCase();
    if (normalized === 'AKTIF') {
      where.isActive = true;
    } else if (normalized === 'NONAKTIF') {
      where.isActive = false;
    } else if (isValidRoleCode(normalized)) {
      where.roleCode = normalized;
    } else {
      throw new AppError(
        'VALIDATION_ERROR',
        `Nilai saringan status '${query.status}' tidak dikenali.`,
        400,
        [
          {
            field: 'status',
            message: 'Gunakan AKTIF, NONAKTIF, atau kode peran yang sah.',
          },
        ]
      );
    }
  }

  const createdAtRange = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (createdAtRange) {
    where.createdAt = createdAtRange;
  }

  const orderBy = parseSortOrder(query.sort, USER_SORT_FIELDS, 'createdAt', 'desc');
  const skip = (query.page - 1) * query.pageSize;

  const [items, totalItems] = await Promise.all([
    prisma.users.findMany({
      where,
      select: USER_SAFE_SELECT,
      orderBy,
      skip,
      take: query.pageSize,
    }),
    prisma.users.count({ where }),
  ]);

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
  };
}

export async function createUser(
  actor: AuthenticatedUser,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const input = userCreateSchema.parse(rawInput);

  const existingUsername = await prisma.users.findUnique({
    where: { username: input.username },
    select: { id: true },
  });
  if (existingUsername) {
    throw new AppError(
      'DUPLICATE_USERNAME',
      `Nama pengguna '${input.username}' sudah terdaftar.`,
      409,
      [{ field: 'username', message: 'Nama pengguna sudah dipakai akun lain.' }]
    );
  }

  if (input.email) {
    const existingEmail = await prisma.users.findFirst({
      where: { email: input.email },
      select: { id: true },
    });
    if (existingEmail) {
      throw new AppError(
        'DUPLICATE_EMAIL',
        `Alamat email '${input.email}' sudah digunakan akun lain.`,
        409,
        [{ field: 'email', message: 'Alamat email sudah dipakai akun lain.' }]
      );
    }
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  return prisma.$transaction(async (tx) => {
    const created = await tx.users.create({
      data: {
        username: input.username,
        fullName: input.fullName,
        email: input.email,
        passwordHash,
        roleCode: input.roleCode,
        isActive: true,
        createdBy: actor.id,
        updatedBy: actor.id,
      },
      select: USER_SAFE_SELECT,
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'USER',
      entityId: created.id,
      oldValues: null,
      newValues: created,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return created;
  });
}

export async function updateUser(
  actor: AuthenticatedUser,
  targetUserId: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(targetUserId);
  const input = userUpdateSchema.parse(rawInput);

  const existing = await prisma.users.findUnique({
    where: { id: validId },
    select: USER_SAFE_SELECT,
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Akun pengguna tidak ditemukan.', 404);
  }

  const isDeactivating = existing.isActive && input.isActive === false;
  const isRoleChanging =
    input.roleCode !== undefined && input.roleCode !== existing.roleCode;

  if (existing.id === actor.id && (isDeactivating || isRoleChanging)) {
    throw new AppError(
      'CANNOT_MODIFY_OWN_ACCESS',
      'Admin tidak dapat menonaktifkan atau mengubah peran akunnya sendiri yang sedang aktif.',
      422
    );
  }

  // BR-12 & FR-UMUM-05: Penonaktifan wajib disertai alasan minimal 5 karakter
  if (isDeactivating && (!input.reason || input.reason.trim().length < 5)) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Penonaktifan akun wajib disertai alasan minimal 5 karakter.',
      400,
      [
        {
          field: 'reason',
          message: 'Alasan penonaktifan wajib diisi minimal 5 karakter.',
        },
      ]
    );
  }

  if (input.email !== undefined && input.email !== null && input.email !== existing.email) {
    const emailConflict = await prisma.users.findFirst({
      where: {
        email: input.email,
        id: { not: existing.id },
      },
      select: { id: true },
    });
    if (emailConflict) {
      throw new AppError(
        'DUPLICATE_EMAIL',
        `Alamat email '${input.email}' sudah digunakan akun lain.`,
        409,
        [{ field: 'email', message: 'Alamat email sudah dipakai akun lain.' }]
      );
    }
  }

  const shouldRevokeSessions = isDeactivating || isRoleChanging;
  let auditAction: AuditAction = 'UPDATE';
  if (isDeactivating) {
    auditAction = 'VOID';
  } else if (isRoleChanging) {
    auditAction = 'ROLE_CHANGE';
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.users.update({
      where: { id: existing.id },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.roleCode !== undefined ? { roleCode: input.roleCode } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.isActive === true
          ? { failedLoginAttempts: 0, lockedUntil: null }
          : {}),
        updatedBy: actor.id,
      },
      select: USER_SAFE_SELECT,
    });

    let revokedSessions = 0;
    if (shouldRevokeSessions) {
      revokedSessions = await revokeAllUserSessions(tx, existing.id);
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: auditAction,
      entityType: 'USER',
      entityId: existing.id,
      oldValues: existing,
      newValues: {
        ...updated,
        ...(input.reason ? { reason: input.reason } : {}),
        ...(shouldRevokeSessions ? { revokedSessions } : {}),
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      ...updated,
      revokedSessions,
    };
  });
}

export async function adminResetUserPassword(
  actor: AuthenticatedUser,
  targetUserId: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(targetUserId);
  const input = adminResetPasswordSchema.parse(rawInput);

  const existing = await prisma.users.findUnique({
    where: { id: validId },
    select: {
      id: true,
      username: true,
      fullName: true,
      roleCode: true,
    },
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Akun pengguna tidak ditemukan.', 404);
  }

  const passwordHash = await bcrypt.hash(input.newPassword, 10);

  return prisma.$transaction(async (tx) => {
    await tx.users.update({
      where: { id: existing.id },
      data: {
        passwordHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedBy: actor.id,
      },
      select: { id: true },
    });

    const revokedSessions = await revokeAllUserSessions(tx, existing.id);

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'USER',
      entityId: existing.id,
      oldValues: {
        username: existing.username,
        passwordReset: false,
      },
      newValues: {
        username: existing.username,
        passwordReset: true,
        revokedSessions,
        reason: input.reason ?? 'Pengaturan ulang kata sandi oleh Admin Sistem',
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      id: existing.id,
      username: existing.username,
      revokedSessions,
      message: 'Kata sandi pengguna berhasil diatur ulang dan seluruh sesi aktif telah dicabut.',
    };
  });
}
