import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { AppError } from '@/lib/api-response';
import type { AuthenticatedUser } from '@/lib/rbac';
import { writeAuditLog, type AuditAction, type ClientRequestMeta } from '@/lib/audit';
import {
  buildDateRangeFilter,
  parseSortOrder,
  type ListQueryParams,
} from '@/lib/pagination';

export const REFERENCE_TYPES = [
  'service-areas',
  'vehicle-fleets',
  'waste-types',
  'complaint-categories',
] as const;

export type ReferenceType = (typeof REFERENCE_TYPES)[number];

export const VEHICLE_FLEET_STATUSES = ['AKTIF', 'PERAWATAN', 'NONAKTIF'] as const;
export const COMPLAINT_PRIORITIES = ['RENDAH', 'SEDANG', 'TINGGI', 'DARURAT'] as const;

const UUID_SCHEMA = z
  .string({ required_error: 'ID data referensi wajib diisi.' })
  .uuid('Format ID data referensi tidak valid.');

export function parseReferenceType(type: string): ReferenceType {
  if ((REFERENCE_TYPES as readonly string[]).includes(type)) {
    return type as ReferenceType;
  }
  throw new AppError(
    'INVALID_REFERENCE_TYPE',
    `Tipe data referensi '${type}' tidak dikenali.`,
    404,
    [
      {
        field: 'type',
        message: `Gunakan salah satu dari: ${REFERENCE_TYPES.join(', ')}.`,
      },
    ]
  );
}

const baseReferenceCreateSchema = z.object({
  code: z
    .string({
      required_error: 'Kode referensi wajib diisi.',
      invalid_type_error: 'Kode referensi harus berupa teks.',
    })
    .trim()
    .min(2, 'Kode referensi minimal 2 karakter.')
    .max(100, 'Kode referensi maksimal 100 karakter.')
    .transform((v) => v.toUpperCase()),
  name: z
    .string({
      required_error: 'Nama referensi wajib diisi.',
      invalid_type_error: 'Nama referensi harus berupa teks.',
    })
    .trim()
    .min(2, 'Nama referensi minimal 2 karakter.')
    .max(255, 'Nama referensi maksimal 255 karakter.'),
  description: z
    .union([z.string().trim().max(2000, 'Deskripsi maksimal 2000 karakter.'), z.null()])
    .optional(),
  isActive: z
    .boolean({ invalid_type_error: 'Status aktif harus berupa boolean.' })
    .optional()
    .default(true),
  // Kolom khusus vehicle-fleets & complaint-categories (dapat dikirim langsung atau di dalam extra)
  plateNumber: z.string().trim().max(50, 'Nomor polisi maksimal 50 karakter.').optional(),
  vehicleType: z
    .union([z.string().trim().max(255, 'Jenis armada maksimal 255 karakter.'), z.null()])
    .optional(),
  capacityLiter: z
    .union([
      z.coerce
        .number({ invalid_type_error: 'Kapasitas liter harus berupa angka.' })
        .positive('Kapasitas liter harus lebih besar dari 0.'),
      z.null(),
    ])
    .optional(),
  status: z
    .enum(VEHICLE_FLEET_STATUSES, {
      errorMap: () => ({
        message: `Status armada wajib salah satu dari: ${VEHICLE_FLEET_STATUSES.join(', ')}.`,
      }),
    })
    .optional(),
  defaultPriority: z
    .enum(COMPLAINT_PRIORITIES, {
      errorMap: () => ({
        message: `Prioritas bawaan wajib salah satu dari: ${COMPLAINT_PRIORITIES.join(', ')}.`,
      }),
    })
    .optional(),
  slaHours: z
    .union([
      z.coerce
        .number({ invalid_type_error: 'Batas SLA (jam) harus berupa angka bulat.' })
        .int('Batas SLA (jam) harus berupa angka bulat.')
        .min(1, 'Batas SLA minimal 1 jam.')
        .max(8760, 'Batas SLA terlalu besar.'),
      z.null(),
    ])
    .optional(),
  extra: z.record(z.unknown()).optional(),
});

const baseReferenceUpdateSchema = z.object({
  code: z
    .string({ invalid_type_error: 'Kode referensi harus berupa teks.' })
    .trim()
    .min(2, 'Kode referensi minimal 2 karakter.')
    .max(100, 'Kode referensi maksimal 100 karakter.')
    .transform((v) => v.toUpperCase())
    .optional(),
  name: z
    .string({ invalid_type_error: 'Nama referensi harus berupa teks.' })
    .trim()
    .min(2, 'Nama referensi minimal 2 karakter.')
    .max(255, 'Nama referensi maksimal 255 karakter.')
    .optional(),
  description: z
    .union([z.string().trim().max(2000, 'Deskripsi maksimal 2000 karakter.'), z.null()])
    .optional(),
  isActive: z
    .boolean({ invalid_type_error: 'Status aktif harus berupa boolean.' })
    .optional(),
  reason: z
    .string({ invalid_type_error: 'Alasan harus berupa teks.' })
    .trim()
    .max(500, 'Alasan maksimal 500 karakter.')
    .optional(),
  plateNumber: z.string().trim().max(50, 'Nomor polisi maksimal 50 karakter.').optional(),
  vehicleType: z
    .union([z.string().trim().max(255, 'Jenis armada maksimal 255 karakter.'), z.null()])
    .optional(),
  capacityLiter: z
    .union([
      z.coerce
        .number({ invalid_type_error: 'Kapasitas liter harus berupa angka.' })
        .positive('Kapasitas liter harus lebih besar dari 0.'),
      z.null(),
    ])
    .optional(),
  status: z
    .enum(VEHICLE_FLEET_STATUSES, {
      errorMap: () => ({
        message: `Status armada wajib salah satu dari: ${VEHICLE_FLEET_STATUSES.join(', ')}.`,
      }),
    })
    .optional(),
  defaultPriority: z
    .enum(COMPLAINT_PRIORITIES, {
      errorMap: () => ({
        message: `Prioritas bawaan wajib salah satu dari: ${COMPLAINT_PRIORITIES.join(', ')}.`,
      }),
    })
    .optional(),
  slaHours: z
    .union([
      z.coerce
        .number({ invalid_type_error: 'Batas SLA (jam) harus berupa angka bulat.' })
        .int('Batas SLA (jam) harus berupa angka bulat.')
        .min(1, 'Batas SLA minimal 1 jam.')
        .max(8760, 'Batas SLA terlalu besar.'),
      z.null(),
    ])
    .optional(),
  extra: z.record(z.unknown()).optional(),
});

function mergeExtraInput(rawInput: unknown): unknown {
  if (typeof rawInput !== 'object' || rawInput === null) {
    return rawInput;
  }
  const obj = rawInput as Record<string, unknown>;
  if (typeof obj.extra === 'object' && obj.extra !== null) {
    return {
      ...(obj.extra as Record<string, unknown>),
      ...obj,
    };
  }
  return obj;
}

function assertDeactivationReason(
  wasActive: boolean,
  nextIsActive: boolean | undefined,
  reason: string | undefined
) {
  if (wasActive && nextIsActive === false && (!reason || reason.trim().length < 5)) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Penonaktifan data referensi wajib disertai alasan minimal 5 karakter.',
      400,
      [
        {
          field: 'reason',
          message: 'Alasan penonaktifan wajib diisi minimal 5 karakter.',
        },
      ]
    );
  }
}

export async function listReferenceData(typeParam: string, query: ListQueryParams) {
  const refType = parseReferenceType(typeParam);
  const skip = (query.page - 1) * query.pageSize;
  const createdAtRange = buildDateRangeFilter(query.dateFrom, query.dateTo);

  if (refType === 'service-areas') {
    const where: Prisma.ServiceAreasWhereInput = {};
    if (query.search) {
      where.OR = [
        { code: { contains: query.search } },
        { name: { contains: query.search } },
        { description: { contains: query.search } },
      ];
    }
    if (query.status) {
      const st = query.status.toUpperCase();
      if (st === 'AKTIF') where.isActive = true;
      else if (st === 'NONAKTIF') where.isActive = false;
    }
    if (createdAtRange) where.createdAt = createdAtRange;
    const orderBy = parseSortOrder(
      query.sort,
      ['createdAt', 'code', 'name'] as const,
      'code',
      'asc'
    );
    const [items, totalItems] = await Promise.all([
      prisma.serviceAreas.findMany({ where, orderBy, skip, take: query.pageSize }),
      prisma.serviceAreas.count({ where }),
    ]);
    return { items, page: query.page, pageSize: query.pageSize, totalItems };
  }

  if (refType === 'vehicle-fleets') {
    const where: Prisma.VehicleFleetsWhereInput = {};
    if (query.search) {
      where.OR = [
        { code: { contains: query.search } },
        { plateNumber: { contains: query.search } },
        { vehicleType: { contains: query.search } },
      ];
    }
    if (query.status) {
      const st = query.status.toUpperCase();
      if ((VEHICLE_FLEET_STATUSES as readonly string[]).includes(st)) {
        where.status = st;
      } else if (st === 'AKTIF') {
        where.isActive = true;
      } else if (st === 'NONAKTIF') {
        where.isActive = false;
      }
    }
    if (createdAtRange) where.createdAt = createdAtRange;
    const orderBy = parseSortOrder(
      query.sort,
      ['createdAt', 'code', 'plateNumber', 'status'] as const,
      'code',
      'asc'
    );
    const [items, totalItems] = await Promise.all([
      prisma.vehicleFleets.findMany({ where, orderBy, skip, take: query.pageSize }),
      prisma.vehicleFleets.count({ where }),
    ]);
    return { items, page: query.page, pageSize: query.pageSize, totalItems };
  }

  if (refType === 'waste-types') {
    const where: Prisma.WasteTypesWhereInput = {};
    if (query.search) {
      where.OR = [
        { code: { contains: query.search } },
        { name: { contains: query.search } },
        { description: { contains: query.search } },
      ];
    }
    if (query.status) {
      const st = query.status.toUpperCase();
      if (st === 'AKTIF') where.isActive = true;
      else if (st === 'NONAKTIF') where.isActive = false;
    }
    if (createdAtRange) where.createdAt = createdAtRange;
    const orderBy = parseSortOrder(
      query.sort,
      ['createdAt', 'code', 'name'] as const,
      'code',
      'asc'
    );
    const [items, totalItems] = await Promise.all([
      prisma.wasteTypes.findMany({ where, orderBy, skip, take: query.pageSize }),
      prisma.wasteTypes.count({ where }),
    ]);
    return { items, page: query.page, pageSize: query.pageSize, totalItems };
  }

  // complaint-categories
  const where: Prisma.ComplaintCategoriesWhereInput = {};
  if (query.search) {
    where.OR = [
      { code: { contains: query.search } },
      { name: { contains: query.search } },
    ];
  }
  if (query.status) {
    const st = query.status.toUpperCase();
    if (st === 'AKTIF') where.isActive = true;
    else if (st === 'NONAKTIF') where.isActive = false;
    else if ((COMPLAINT_PRIORITIES as readonly string[]).includes(st)) {
      where.defaultPriority = st;
    }
  }
  if (createdAtRange) where.createdAt = createdAtRange;
  const orderBy = parseSortOrder(
    query.sort,
    ['createdAt', 'code', 'name', 'defaultPriority'] as const,
    'code',
    'asc'
  );
  const [items, totalItems] = await Promise.all([
    prisma.complaintCategories.findMany({ where, orderBy, skip, take: query.pageSize }),
    prisma.complaintCategories.count({ where }),
  ]);
  return { items, page: query.page, pageSize: query.pageSize, totalItems };
}

export async function createReferenceData(
  actor: AuthenticatedUser,
  typeParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const refType = parseReferenceType(typeParam);
  const merged = mergeExtraInput(rawInput);

  // Untuk vehicle-fleets, bila pemanggil hanya mengirim plateNumber tanpa name, isi name otomatis
  if (
    refType === 'vehicle-fleets' &&
    typeof merged === 'object' &&
    merged !== null &&
    !('name' in merged) &&
    'plateNumber' in merged
  ) {
    (merged as Record<string, unknown>).name = (merged as Record<string, unknown>).plateNumber;
  }

  const input = baseReferenceCreateSchema.parse(merged);

  if (refType === 'service-areas') {
    const dup = await prisma.serviceAreas.findUnique({ where: { code: input.code } });
    if (dup) {
      throw new AppError(
        'DUPLICATE_CODE',
        `Kode wilayah layanan '${input.code}' sudah terdaftar.`,
        409,
        [{ field: 'code', message: 'Kode wilayah layanan sudah digunakan.' }]
      );
    }
    return prisma.$transaction(async (tx) => {
      const created = await tx.serviceAreas.create({
        data: {
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          isActive: input.isActive,
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        action: 'CREATE',
        entityType: 'SERVICE_AREA',
        entityId: created.id,
        newValues: created,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return created;
    });
  }

  if (refType === 'vehicle-fleets') {
    const dup = await prisma.vehicleFleets.findUnique({ where: { code: input.code } });
    if (dup) {
      throw new AppError(
        'DUPLICATE_CODE',
        `Kode armada '${input.code}' sudah terdaftar.`,
        409,
        [{ field: 'code', message: 'Kode armada sudah digunakan.' }]
      );
    }
    const plateNumber = (input.plateNumber ?? input.name).trim();
    if (plateNumber.length < 3) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Nomor polisi armada wajib diisi.',
        400,
        [{ field: 'plateNumber', message: 'Nomor polisi minimal 3 karakter.' }]
      );
    }
    const status = input.status ?? (input.isActive ? 'AKTIF' : 'NONAKTIF');
    return prisma.$transaction(async (tx) => {
      const created = await tx.vehicleFleets.create({
        data: {
          code: input.code,
          plateNumber,
          vehicleType: input.vehicleType ?? input.description ?? null,
          capacityLiter: input.capacityLiter ?? null,
          status,
          isActive: status === 'NONAKTIF' ? false : input.isActive,
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        action: 'CREATE',
        entityType: 'VEHICLE_FLEET',
        entityId: created.id,
        newValues: created,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return created;
    });
  }

  if (refType === 'waste-types') {
    const dup = await prisma.wasteTypes.findUnique({ where: { code: input.code } });
    if (dup) {
      throw new AppError(
        'DUPLICATE_CODE',
        `Kode jenis limbah '${input.code}' sudah terdaftar.`,
        409,
        [{ field: 'code', message: 'Kode jenis limbah sudah digunakan.' }]
      );
    }
    return prisma.$transaction(async (tx) => {
      const created = await tx.wasteTypes.create({
        data: {
          code: input.code,
          name: input.name,
          description: input.description ?? null,
          isActive: input.isActive,
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        action: 'CREATE',
        entityType: 'WASTE_TYPE',
        entityId: created.id,
        newValues: created,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return created;
    });
  }

  // complaint-categories
  const dup = await prisma.complaintCategories.findUnique({ where: { code: input.code } });
  if (dup) {
    throw new AppError(
      'DUPLICATE_CODE',
      `Kode kategori keluhan '${input.code}' sudah terdaftar.`,
      409,
      [{ field: 'code', message: 'Kode kategori keluhan sudah digunakan.' }]
    );
  }
  return prisma.$transaction(async (tx) => {
    const created = await tx.complaintCategories.create({
      data: {
        code: input.code,
        name: input.name,
        defaultPriority: input.defaultPriority ?? 'SEDANG',
        slaHours: input.slaHours ?? null,
        isActive: input.isActive,
      },
    });
    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'COMPLAINT_CATEGORY',
      entityId: created.id,
      newValues: created,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return created;
  });
}

export async function updateReferenceData(
  actor: AuthenticatedUser,
  typeParam: string,
  idParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const refType = parseReferenceType(typeParam);
  const validId = UUID_SCHEMA.parse(idParam);
  const input = baseReferenceUpdateSchema.parse(mergeExtraInput(rawInput));

  if (refType === 'service-areas') {
    const existing = await prisma.serviceAreas.findUnique({ where: { id: validId } });
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Wilayah layanan tidak ditemukan.', 404);
    }
    assertDeactivationReason(existing.isActive, input.isActive, input.reason);
    const action: AuditAction =
      existing.isActive && input.isActive === false ? 'VOID' : 'UPDATE';

    return prisma.$transaction(async (tx) => {
      const updated = await tx.serviceAreas.update({
        where: { id: existing.id },
        data: {
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        action,
        entityType: 'SERVICE_AREA',
        entityId: existing.id,
        oldValues: existing,
        newValues: {
          ...updated,
          ...(input.reason ? { reason: input.reason } : {}),
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return updated;
    });
  }

  if (refType === 'vehicle-fleets') {
    const existing = await prisma.vehicleFleets.findUnique({ where: { id: validId } });
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Armada penyedotan tidak ditemukan.', 404);
    }
    const nextIsActive =
      input.status === 'NONAKTIF'
        ? false
        : input.status && input.isActive === undefined
          ? true
          : input.isActive;
    assertDeactivationReason(existing.isActive, nextIsActive, input.reason);
    const action: AuditAction =
      existing.isActive && nextIsActive === false ? 'VOID' : 'UPDATE';

    return prisma.$transaction(async (tx) => {
      const updated = await tx.vehicleFleets.update({
        where: { id: existing.id },
        data: {
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.plateNumber !== undefined
            ? { plateNumber: input.plateNumber }
            : input.name !== undefined
              ? { plateNumber: input.name }
              : {}),
          ...(input.vehicleType !== undefined
            ? { vehicleType: input.vehicleType }
            : input.description !== undefined
              ? { vehicleType: input.description }
              : {}),
          ...(input.capacityLiter !== undefined
            ? { capacityLiter: input.capacityLiter }
            : {}),
          ...(input.status !== undefined
            ? { status: input.status }
            : nextIsActive === false
              ? { status: 'NONAKTIF' }
              : nextIsActive === true && existing.status === 'NONAKTIF'
                ? { status: 'AKTIF' }
                : {}),
          ...(nextIsActive !== undefined ? { isActive: nextIsActive } : {}),
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        action,
        entityType: 'VEHICLE_FLEET',
        entityId: existing.id,
        oldValues: existing,
        newValues: {
          ...updated,
          ...(input.reason ? { reason: input.reason } : {}),
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return updated;
    });
  }

  if (refType === 'waste-types') {
    const existing = await prisma.wasteTypes.findUnique({ where: { id: validId } });
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Jenis limbah tidak ditemukan.', 404);
    }
    assertDeactivationReason(existing.isActive, input.isActive, input.reason);
    const action: AuditAction =
      existing.isActive && input.isActive === false ? 'VOID' : 'UPDATE';

    return prisma.$transaction(async (tx) => {
      const updated = await tx.wasteTypes.update({
        where: { id: existing.id },
        data: {
          ...(input.code !== undefined ? { code: input.code } : {}),
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });
      await writeAuditLog(tx, {
        actorId: actor.id,
        action,
        entityType: 'WASTE_TYPE',
        entityId: existing.id,
        oldValues: existing,
        newValues: {
          ...updated,
          ...(input.reason ? { reason: input.reason } : {}),
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return updated;
    });
  }

  // complaint-categories
  const existing = await prisma.complaintCategories.findUnique({ where: { id: validId } });
  if (!existing) {
    throw new AppError('NOT_FOUND', 'Kategori keluhan tidak ditemukan.', 404);
  }
  assertDeactivationReason(existing.isActive, input.isActive, input.reason);
  const action: AuditAction =
    existing.isActive && input.isActive === false ? 'VOID' : 'UPDATE';

  return prisma.$transaction(async (tx) => {
    const updated = await tx.complaintCategories.update({
      where: { id: existing.id },
      data: {
        ...(input.code !== undefined ? { code: input.code } : {}),
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.defaultPriority !== undefined
          ? { defaultPriority: input.defaultPriority }
          : {}),
        ...(input.slaHours !== undefined ? { slaHours: input.slaHours } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });
    await writeAuditLog(tx, {
      actorId: actor.id,
      action,
      entityType: 'COMPLAINT_CATEGORY',
      entityId: existing.id,
      oldValues: existing,
      newValues: {
        ...updated,
        ...(input.reason ? { reason: input.reason } : {}),
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return updated;
  });
}

export async function getReferenceSummaryCounts() {
  const [serviceAreas, vehicleFleets, wasteTypes, complaintCategories] =
    await Promise.all([
      prisma.serviceAreas.count({ where: { isActive: true } }),
      prisma.vehicleFleets.count({ where: { isActive: true } }),
      prisma.wasteTypes.count({ where: { isActive: true } }),
      prisma.complaintCategories.count({ where: { isActive: true } }),
    ]);

  return {
    serviceAreas,
    vehicleFleets,
    wasteTypes,
    complaintCategories,
  };
}
