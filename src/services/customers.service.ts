import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma, type PrismaTransactionClient } from '@/lib/prisma';
import { AppError } from '@/lib/api-response';
import { applyPiiMasking, canViewFullPii } from '@/lib/pii';
import type { AuthenticatedUser } from '@/lib/rbac';
import { writeAuditLog, type ClientRequestMeta } from '@/lib/audit';
import {
  buildDateRangeFilter,
  parseSortOrder,
  type ListQueryParams,
} from '@/lib/pagination';
import { createNotificationInTx } from '@/services/notifications.service';

export const CUSTOMER_STATUSES = ['CALON', 'PELANGGAN', 'NONAKTIF'] as const;
export type CustomerStatus = (typeof CUSTOMER_STATUSES)[number];

export const CUSTOMER_SERVICE_TYPES = ['L2T2', 'L2T3'] as const;

const UUID_SCHEMA = z
  .string({ required_error: 'ID pelanggan wajib diisi.' })
  .uuid('Format ID pelanggan tidak valid.');

const optionalStringToNull = (maxLen: number, label: string) =>
  z
    .union([
      z.string({ invalid_type_error: `${label} harus berupa teks.` }).trim().max(maxLen, `${label} maksimal ${maxLen} karakter.`),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v));

const latitudeFieldSchema = z
  .union([
    z.coerce
      .number({ invalid_type_error: 'Koordinat lintang (latitude) harus berupa angka.' })
      .min(-90, 'Koordinat lintang (latitude) minimal -90.')
      .max(90, 'Koordinat lintang (latitude) maksimal 90.')
      .transform((v) => Number(v.toFixed(7))),
    z.null(),
  ])
  .optional();

const longitudeFieldSchema = z
  .union([
    z.coerce
      .number({ invalid_type_error: 'Koordinat bujur (longitude) harus berupa angka.' })
      .min(-180, 'Koordinat bujur (longitude) minimal -180.')
      .max(180, 'Koordinat bujur (longitude) maksimal 180.')
      .transform((v) => Number(v.toFixed(7))),
    z.null(),
  ])
  .optional();

export const customerCreateSchema = z
  .object({
    fullName: z
      .string({
        required_error: 'Nama lengkap pelanggan wajib diisi.',
        invalid_type_error: 'Nama lengkap pelanggan harus berupa teks.',
      })
      .trim()
      .min(2, 'Nama lengkap pelanggan minimal 2 karakter.')
      .max(255, 'Nama lengkap pelanggan maksimal 255 karakter.'),
    identityNumber: z
      .union([
        z
          .string({ invalid_type_error: 'Nomor identitas (NIK) harus berupa teks.' })
          .trim()
          .min(4, 'Nomor identitas (NIK) minimal 4 karakter.')
          .max(100, 'Nomor identitas (NIK) maksimal 100 karakter.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    phoneNumber: z
      .union([
        z
          .string({ invalid_type_error: 'Nomor telepon harus berupa teks.' })
          .trim()
          .min(6, 'Nomor telepon minimal 6 karakter.')
          .max(100, 'Nomor telepon maksimal 100 karakter.')
          .regex(
            /^[0-9+() -]+$/,
            'Nomor telepon hanya boleh memuat angka, spasi, tanda tambah, atau tanda hubung.'
          ),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    address: z
      .string({
        required_error: 'Alamat lengkap wajib diisi.',
        invalid_type_error: 'Alamat lengkap harus berupa teks.',
      })
      .trim()
      .min(5, 'Alamat lengkap minimal 5 karakter.')
      .max(2000, 'Alamat lengkap maksimal 2000 karakter.'),
    serviceAreaId: z
      .union([
        z.string().trim().uuid('Format wilayah layanan (serviceAreaId) tidak valid.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    latitude: latitudeFieldSchema,
    longitude: longitudeFieldSchema,
    customerStatus: z.enum(CUSTOMER_STATUSES, {
      errorMap: () => ({
        message: `Status pelanggan wajib salah satu dari: ${CUSTOMER_STATUSES.join(', ')}.`,
      }),
    }),
    serviceType: z
      .union([
        z.enum(CUSTOMER_SERVICE_TYPES, {
          errorMap: () => ({
            message: 'Jenis layanan harus L2T2 atau L2T3.',
          }),
        }),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    septicTankInfo: optionalStringToNull(2000, 'Informasi tangki septik'),
    notes: optionalStringToNull(2000, 'Catatan pelanggan'),
  })
  .superRefine((val, ctx) => {
    const hasLat = val.latitude !== undefined && val.latitude !== null;
    const hasLng = val.longitude !== undefined && val.longitude !== null;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [hasLat ? 'longitude' : 'latitude'],
        message: 'Koordinat latitude dan longitude wajib diisi berpasangan.',
      });
    }
  });

export const customerUpdateSchema = z
  .object({
    fullName: z
      .string({ invalid_type_error: 'Nama lengkap pelanggan harus berupa teks.' })
      .trim()
      .min(2, 'Nama lengkap pelanggan minimal 2 karakter.')
      .max(255, 'Nama lengkap pelanggan maksimal 255 karakter.')
      .optional(),
    identityNumber: z
      .union([
        z
          .string({ invalid_type_error: 'Nomor identitas (NIK) harus berupa teks.' })
          .trim()
          .min(4, 'Nomor identitas (NIK) minimal 4 karakter.')
          .max(100, 'Nomor identitas (NIK) maksimal 100 karakter.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    phoneNumber: z
      .union([
        z
          .string({ invalid_type_error: 'Nomor telepon harus berupa teks.' })
          .trim()
          .min(6, 'Nomor telepon minimal 6 karakter.')
          .max(100, 'Nomor telepon maksimal 100 karakter.')
          .regex(
            /^[0-9+() -]+$/,
            'Nomor telepon hanya boleh memuat angka, spasi, tanda tambah, atau tanda hubung.'
          ),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    address: z
      .string({ invalid_type_error: 'Alamat lengkap harus berupa teks.' })
      .trim()
      .min(5, 'Alamat lengkap minimal 5 karakter.')
      .max(2000, 'Alamat lengkap maksimal 2000 karakter.')
      .optional(),
    serviceAreaId: z
      .union([
        z.string().trim().uuid('Format wilayah layanan (serviceAreaId) tidak valid.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    latitude: latitudeFieldSchema,
    longitude: longitudeFieldSchema,
    serviceType: z
      .union([
        z.enum(CUSTOMER_SERVICE_TYPES, {
          errorMap: () => ({
            message: 'Jenis layanan harus L2T2 atau L2T3.',
          }),
        }),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    septicTankInfo: z
      .union([
        z.string().trim().max(2000, 'Informasi tangki septik maksimal 2000 karakter.'),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    notes: z
      .union([
        z.string().trim().max(2000, 'Catatan pelanggan maksimal 2000 karakter.'),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
  })
  .superRefine((val, ctx) => {
    const latProvided = val.latitude !== undefined;
    const lngProvided = val.longitude !== undefined;
    if (latProvided || lngProvided) {
      const latIsNumber = typeof val.latitude === 'number';
      const lngIsNumber = typeof val.longitude === 'number';
      const latIsNull = val.latitude === null;
      const lngIsNull = val.longitude === null;
      if (!(latIsNumber && lngIsNumber) && !(latIsNull && lngIsNull)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [latProvided ? 'longitude' : 'latitude'],
          message:
            'Pembaruan koordinat wajib menyertakan pasangan latitude dan longitude secara lengkap.',
        });
      }
    }
  })
  .refine(
    (val) =>
      Object.values(val).some((v) => v !== undefined),
    {
      message: 'Minimal satu kolom perubahan wajib dikirim.',
    }
  );

export const customerDeactivateSchema = z.object({
  reason: z
    .string({
      required_error: 'Alasan penonaktifan wajib diisi.',
      invalid_type_error: 'Alasan penonaktifan harus berupa teks.',
    })
    .trim()
    .min(5, 'Alasan penonaktifan minimal 5 karakter.')
    .max(500, 'Alasan penonaktifan maksimal 500 karakter.'),
});

export const customerConvertSchema = z.object({
  surveyId: z
    .string({ invalid_type_error: 'ID survei harus berupa teks UUID.' })
    .trim()
    .uuid('Format ID survei (surveyId) tidak valid.')
    .optional(),
  serviceType: z
    .union([
      z.enum(CUSTOMER_SERVICE_TYPES, {
        errorMap: () => ({
          message: 'Jenis layanan harus L2T2 atau L2T3.',
        }),
      }),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  notes: z
    .union([z.string().trim().max(2000, 'Catatan maksimal 2000 karakter.'), z.null()])
    .optional(),
});

const CUSTOMER_BASE_SELECT = {
  id: true,
  customerCode: true,
  fullName: true,
  identityNumber: true,
  phoneNumber: true,
  address: true,
  serviceAreaId: true,
  latitude: true,
  longitude: true,
  customerStatus: true,
  serviceType: true,
  septicTankInfo: true,
  notes: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true,
  updatedBy: true,
  serviceAreaRel: {
    select: {
      id: true,
      code: true,
      name: true,
    },
  },
} as const satisfies Prisma.CustomersSelect;

const CUSTOMER_SORT_FIELDS = [
  'createdAt',
  'customerCode',
  'fullName',
  'customerStatus',
] as const;

function normalizePhoneDigits(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('62')) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

function normalizeIdentity(nik: string): string {
  return nik.replace(/[\s.-]/g, '').toUpperCase();
}

function normalizeAddressForSimilarity(addr: string): string {
  return addr
    .toLowerCase()
    .replace(/\b(jalan|jln|jl\.?)\b/g, 'jl')
    .replace(/\b(nomor|no\.?)\b/g, 'no')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function generateUniqueCustomerCode(tx: PrismaTransactionClient): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `PLG-${year}-`;

  const latest = await tx.customers.findFirst({
    where: {
      customerCode: {
        startsWith: prefix,
      },
    },
    orderBy: {
      customerCode: 'desc',
    },
    select: {
      customerCode: true,
    },
  });

  let nextNumber = 1;
  if (latest?.customerCode) {
    const suffix = latest.customerCode.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextNumber = parsed + 1;
    }
  }

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `${prefix}${String(nextNumber + attempt).padStart(4, '0')}`;
    const exists = await tx.customers.findUnique({
      where: { customerCode: candidate },
      select: { id: true },
    });
    if (!exists) {
      return candidate;
    }
  }

  return `${prefix}${Date.now().toString().slice(-6)}`;
}

async function syncCustomerGeography(
  tx: PrismaTransactionClient,
  customerId: string,
  latitude: number | null,
  longitude: number | null
): Promise<void> {
  if (latitude !== null && longitude !== null) {
    await tx.$executeRaw`
      UPDATE dbo.customers
      SET location = geography::Point(CAST(${latitude} AS float), CAST(${longitude} AS float), 4326)
      WHERE id = CAST(${customerId} AS uniqueidentifier)
    `;
  } else {
    await tx.$executeRaw`
      UPDATE dbo.customers
      SET location = NULL
      WHERE id = CAST(${customerId} AS uniqueidentifier)
    `;
  }
}

async function verifyServiceAreaIfPresent(serviceAreaId: string | null | undefined) {
  if (!serviceAreaId) return;
  const area = await prisma.serviceAreas.findUnique({
    where: { id: serviceAreaId },
    select: { id: true, isActive: true },
  });
  if (!area || !area.isActive) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Wilayah layanan yang dipilih tidak ditemukan atau sudah nonaktif.',
      400,
      [
        {
          field: 'serviceAreaId',
          message: 'Pilih wilayah layanan referensi yang terdaftar dan aktif.',
        },
      ]
    );
  }
}

/**
 * BR-01: Satu pelanggan hanya memiliki satu data induk.
 * Menolak pembuatan/pengubahan NIK yang sama persis dengan pelanggan aktif lain.
 */
async function assertUniqueActiveIdentityNumber(
  identityNumber: string | null | undefined,
  excludeCustomerId?: string
) {
  if (!identityNumber) return;
  const normalizedTarget = normalizeIdentity(identityNumber);
  if (!normalizedTarget) return;

  const existingActive = await prisma.customers.findFirst({
    where: {
      isActive: true,
      customerStatus: { not: 'NONAKTIF' },
      ...(excludeCustomerId ? { id: { not: excludeCustomerId } } : {}),
      OR: [
        { identityNumber },
        { identityNumber: normalizedTarget },
      ],
    },
    select: {
      id: true,
      customerCode: true,
      fullName: true,
    },
  });

  if (existingActive) {
    throw new AppError(
      'DUPLICATE_CUSTOMER_IDENTITY',
      `Pelanggaran BR-01: Satu pelanggan hanya boleh memiliki satu data induk. Nomor identitas '${identityNumber}' sudah terdaftar pada ${existingActive.customerCode} (${existingActive.fullName}).`,
      409,
      [
        {
          field: 'identityNumber',
          message: `Nomor identitas sudah terdaftar pada data induk ${existingActive.customerCode}.`,
        },
      ]
    );
  }
}

/**
 * BR-01: Memastikan entitas operasional (pengajuan layanan, survei, keluhan)
 * terhubung ke data induk pelanggan yang sah dan aktif.
 */
export async function assertActiveMasterCustomer(
  customerId: string,
  tx: PrismaTransactionClient | typeof prisma = prisma
) {
  const validId = z
    .string({ required_error: 'ID data induk pelanggan wajib diisi (BR-01).' })
    .uuid('Format ID data induk pelanggan tidak valid.')
    .parse(customerId);

  const customer = await tx.customers.findUnique({
    where: { id: validId },
    select: {
      id: true,
      customerCode: true,
      fullName: true,
      customerStatus: true,
      isActive: true,
    },
  });

  if (!customer) {
    throw new AppError(
      'MASTER_CUSTOMER_NOT_FOUND',
      'Pelanggaran BR-01: Data induk pelanggan tidak ditemukan. Layanan, survei, dan keluhan wajib terhubung ke data induk pelanggan.',
      404,
      [{ field: 'customerId', message: 'Data induk pelanggan tidak ditemukan.' }]
    );
  }

  if (!customer.isActive || customer.customerStatus === 'NONAKTIF') {
    throw new AppError(
      'MASTER_CUSTOMER_INACTIVE',
      `Pelanggaran BR-01: Data induk pelanggan ${customer.customerCode} berstatus NONAKTIF dan tidak dapat menerima transaksi baru.`,
      422,
      [{ field: 'customerId', message: 'Data induk pelanggan berstatus NONAKTIF.' }]
    );
  }

  return customer;
}

async function getAssignedCustomerIdsForActor(
  actor: AuthenticatedUser,
  candidateIds: string[]
): Promise<Set<string>> {
  if (candidateIds.length === 0) {
    return new Set();
  }

  if (actor.roleCode === 'SURVEYOR') {
    const surveys = await prisma.customerSurveys.findMany({
      where: {
        surveyorId: actor.id,
        customerId: { in: candidateIds },
      },
      select: { customerId: true },
    });
    return new Set(
      surveys.map((s) => s.customerId).filter((id): id is string => Boolean(id))
    );
  }

  if (actor.roleCode === 'PETUGAS_L2T') {
    const [schedules, complaints] = await Promise.all([
      prisma.desludgingSchedules.findMany({
        where: {
          serviceRequestRel: { customerId: { in: candidateIds } },
          scheduleOfficersDesludgingScheduleId: {
            some: { userId: actor.id },
          },
        },
        select: {
          serviceRequestRel: { select: { customerId: true } },
        },
      }),
      prisma.complaints.findMany({
        where: {
          assignedTo: actor.id,
          customerId: { in: candidateIds },
        },
        select: { customerId: true },
      }),
    ]);

    const assigned = new Set<string>();
    for (const s of schedules) {
      assigned.add(s.serviceRequestRel.customerId);
    }
    for (const c of complaints) {
      if (c.customerId) assigned.add(c.customerId);
    }
    return assigned;
  }

  return new Set();
}

function formatCustomerOutput<
  T extends {
    id: string;
    identityNumber: string | null;
    phoneNumber: string | null;
    address: string;
  },
>(record: T, actor: AuthenticatedUser, isAssignedTask: boolean) {
  const fullPii = canViewFullPii(actor.roleCode, { isAssignedTask });
  const masked = applyPiiMasking(record, actor.roleCode, { isAssignedTask });
  return {
    ...masked,
    piiMasked: !fullPii,
  };
}

export interface CustomerListFilterParams extends ListQueryParams {
  serviceAreaId?: string;
  serviceType?: string;
}

export async function listCustomers(
  actor: AuthenticatedUser,
  query: CustomerListFilterParams
) {
  const where: Prisma.CustomersWhereInput = {};

  if (query.search) {
    const allowSearchSensitive = canViewFullPii(actor.roleCode);
    where.OR = [
      { customerCode: { contains: query.search } },
      { fullName: { contains: query.search } },
      ...(allowSearchSensitive
        ? [
            { identityNumber: { contains: query.search } },
            { phoneNumber: { contains: query.search } },
            { address: { contains: query.search } },
          ]
        : []),
    ];
  }

  if (query.status) {
    const normalized = query.status.toUpperCase();
    if ((CUSTOMER_STATUSES as readonly string[]).includes(normalized)) {
      where.customerStatus = normalized;
    } else if (normalized === 'AKTIF') {
      where.isActive = true;
    } else {
      throw new AppError(
        'VALIDATION_ERROR',
        `Status pelanggan '${query.status}' tidak dikenali.`,
        400,
        [
          {
            field: 'status',
            message: 'Gunakan CALON, PELANGGAN, atau NONAKTIF.',
          },
        ]
      );
    }
  }

  if (query.serviceAreaId) {
    where.serviceAreaId = z
      .string()
      .uuid('Format serviceAreaId tidak valid.')
      .parse(query.serviceAreaId);
  }

  if (query.serviceType) {
    const st = query.serviceType.toUpperCase();
    if ((CUSTOMER_SERVICE_TYPES as readonly string[]).includes(st)) {
      where.serviceType = st;
    }
  }

  const createdAtRange = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (createdAtRange) {
    where.createdAt = createdAtRange;
  }

  const orderBy = parseSortOrder(
    query.sort,
    CUSTOMER_SORT_FIELDS,
    'createdAt',
    'desc'
  );
  const skip = (query.page - 1) * query.pageSize;

  const [rows, totalItems] = await Promise.all([
    prisma.customers.findMany({
      where,
      select: CUSTOMER_BASE_SELECT,
      orderBy,
      skip,
      take: query.pageSize,
    }),
    prisma.customers.count({ where }),
  ]);

  const assignedSet = await getAssignedCustomerIdsForActor(
    actor,
    rows.map((r) => r.id)
  );

  const items = rows.map((row) =>
    formatCustomerOutput(row, actor, assignedSet.has(row.id))
  );

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
  };
}

export async function createCustomer(
  actor: AuthenticatedUser,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const input = customerCreateSchema.parse(rawInput);

  await verifyServiceAreaIfPresent(input.serviceAreaId);
  await assertUniqueActiveIdentityNumber(input.identityNumber);

  const created = await prisma.$transaction(async (tx) => {
    const customerCode = await generateUniqueCustomerCode(tx);
    const isActive = input.customerStatus !== 'NONAKTIF';

    const saved = await tx.customers.create({
      data: {
        customerCode,
        fullName: input.fullName,
        identityNumber: input.identityNumber ?? null,
        phoneNumber: input.phoneNumber ?? null,
        address: input.address,
        serviceAreaId: input.serviceAreaId ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        customerStatus: input.customerStatus,
        serviceType: input.serviceType ?? null,
        septicTankInfo: input.septicTankInfo ?? null,
        notes: input.notes ?? null,
        isActive,
        createdBy: actor.id,
        updatedBy: actor.id,
      },
      select: CUSTOMER_BASE_SELECT,
    });

    if (input.latitude !== undefined && input.latitude !== null && input.longitude !== undefined && input.longitude !== null) {
      await syncCustomerGeography(tx, saved.id, input.latitude, input.longitude);
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'CUSTOMER',
      entityId: saved.id,
      oldValues: null,
      newValues: saved,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return saved;
  });

  return formatCustomerOutput(created, actor, false);
}

export async function getCustomerDetailWithHistory(
  actor: AuthenticatedUser,
  customerIdParam: string
) {
  const validId = UUID_SCHEMA.parse(customerIdParam);

  const customer = await prisma.customers.findUnique({
    where: { id: validId },
    select: {
      ...CUSTOMER_BASE_SELECT,
      customerSurveysCustomerId: {
        where:
          actor.roleCode === 'SURVEYOR'
            ? {
                OR: [{ status: { not: 'DRAF' } }, { surveyorId: actor.id }],
              }
            : actor.roleCode === 'ADMIN'
              ? {}
              : { status: { not: 'DRAF' } },
        orderBy: { surveyDate: 'desc' },
        select: {
          id: true,
          surveyCode: true,
          surveyDate: true,
          status: true,
          houseCondition: true,
          septicTankCondition: true,
          septicTankCapacityLiter: true,
          lastDesludgingDate: true,
          willingToSubscribe: true,
          latitude: true,
          longitude: true,
          conclusion: true,
          reviewedAt: true,
          reviewNotes: true,
          sourceSystem: true,
          surveyorId: true,
          surveyorRel: {
            select: {
              id: true,
              username: true,
              fullName: true,
            },
          },
          reviewerRel: {
            select: {
              id: true,
              username: true,
              fullName: true,
            },
          },
        },
      },
      serviceRequestsCustomerId: {
        orderBy: { requestedAt: 'desc' },
        select: {
          id: true,
          requestCode: true,
          serviceType: true,
          requestedAt: true,
          channel: true,
          description: true,
          verificationStatus: true,
          verifiedAt: true,
          verificationNotes: true,
          status: true,
          cancelReason: true,
          desludgingSchedulesServiceRequestId: {
            orderBy: { scheduledStart: 'desc' },
            select: {
              id: true,
              scheduleCode: true,
              scheduledStart: true,
              scheduledEnd: true,
              status: true,
              completedAt: true,
              volumeLiter: true,
              nextDueDate: true,
              vehicleFleetRel: {
                select: {
                  id: true,
                  code: true,
                  plateNumber: true,
                },
              },
            },
          },
        },
      },
      complaintsCustomerId: {
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          ticketCode: true,
          channel: true,
          priority: true,
          title: true,
          description: true,
          status: true,
          assignedUnit: true,
          dueAt: true,
          resolvedAt: true,
          closedAt: true,
          createdAt: true,
          complaintCategoryRel: {
            select: {
              id: true,
              code: true,
              name: true,
            },
          },
          assignedToRel: {
            select: {
              id: true,
              username: true,
              fullName: true,
            },
          },
        },
      },
    },
  });

  if (!customer) {
    throw new AppError('NOT_FOUND', 'Data pelanggan tidak ditemukan.', 404);
  }

  const assignedSet = await getAssignedCustomerIdsForActor(actor, [customer.id]);
  const isAssignedTask = assignedSet.has(customer.id);

  const {
    customerSurveysCustomerId,
    serviceRequestsCustomerId,
    complaintsCustomerId,
    ...baseCustomer
  } = customer;

  const scheduleIds = serviceRequestsCustomerId.flatMap((sr) =>
    sr.desludgingSchedulesServiceRequestId.map((sc) => sc.id)
  );

  const scheduleAttachments =
    scheduleIds.length > 0
      ? await prisma.attachments.findMany({
          where: {
            entityType: 'SCHEDULE',
            entityId: { in: scheduleIds },
            isActive: true,
          },
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            entityId: true,
            fileName: true,
            mimeType: true,
            fileSizeBytes: true,
            createdAt: true,
          },
        })
      : [];

  const attachmentsByScheduleId = new Map<
    string,
    Array<{
      id: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: bigint;
      createdAt: Date;
      downloadUrl: string;
    }>
  >();

  for (const att of scheduleAttachments) {
    const list = attachmentsByScheduleId.get(att.entityId) ?? [];
    list.push({
      id: att.id,
      fileName: att.fileName,
      mimeType: att.mimeType,
      fileSizeBytes: att.fileSizeBytes,
      createdAt: att.createdAt,
      downloadUrl: `/api/attachments/${att.id}`,
    });
    attachmentsByScheduleId.set(att.entityId, list);
  }

  const enrichedServiceRequests = serviceRequestsCustomerId.map((sr) => ({
    ...sr,
    desludgingSchedulesServiceRequestId:
      sr.desludgingSchedulesServiceRequestId.map((sc) => ({
        ...sc,
        attachments: attachmentsByScheduleId.get(sc.id) ?? [],
      })),
  }));

  const maskedBase = formatCustomerOutput(baseCustomer, actor, isAssignedTask);

  return {
    ...maskedBase,
    surveys: customerSurveysCustomerId,
    serviceRequests: enrichedServiceRequests,
    complaints: complaintsCustomerId,
  };
}

export async function updateCustomer(
  actor: AuthenticatedUser,
  customerIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(customerIdParam);
  const input = customerUpdateSchema.parse(rawInput);

  const existing = await prisma.customers.findUnique({
    where: { id: validId },
    select: CUSTOMER_BASE_SELECT,
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Data pelanggan tidak ditemukan.', 404);
  }

  if (input.serviceAreaId !== undefined) {
    await verifyServiceAreaIfPresent(input.serviceAreaId);
  }

  if (
    input.identityNumber !== undefined &&
    input.identityNumber !== null &&
    input.identityNumber !== existing.identityNumber
  ) {
    await assertUniqueActiveIdentityNumber(input.identityNumber, existing.id);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const saved = await tx.customers.update({
      where: { id: existing.id },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.identityNumber !== undefined
          ? { identityNumber: input.identityNumber }
          : {}),
        ...(input.phoneNumber !== undefined ? { phoneNumber: input.phoneNumber } : {}),
        ...(input.address !== undefined ? { address: input.address } : {}),
        ...(input.serviceAreaId !== undefined
          ? { serviceAreaId: input.serviceAreaId }
          : {}),
        ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
        ...(input.longitude !== undefined ? { longitude: input.longitude } : {}),
        ...(input.serviceType !== undefined ? { serviceType: input.serviceType } : {}),
        ...(input.septicTankInfo !== undefined
          ? { septicTankInfo: input.septicTankInfo }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedBy: actor.id,
      },
      select: CUSTOMER_BASE_SELECT,
    });

    if (input.latitude !== undefined && input.longitude !== undefined) {
      await syncCustomerGeography(tx, saved.id, input.latitude, input.longitude);
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'CUSTOMER',
      entityId: existing.id,
      oldValues: existing,
      newValues: saved,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return saved;
  });

  return formatCustomerOutput(updated, actor, false);
}

export async function deactivateCustomer(
  actor: AuthenticatedUser,
  customerIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(customerIdParam);
  const input = customerDeactivateSchema.parse(rawInput);

  const existing = await prisma.customers.findUnique({
    where: { id: validId },
    select: CUSTOMER_BASE_SELECT,
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Data pelanggan tidak ditemukan.', 404);
  }

  if (!existing.isActive || existing.customerStatus === 'NONAKTIF') {
    throw new AppError(
      'ALREADY_INACTIVE',
      `Data pelanggan ${existing.customerCode} sudah berstatus NONAKTIF.`,
      422
    );
  }

  const deactivated = await prisma.$transaction(async (tx) => {
    const saved = await tx.customers.update({
      where: { id: existing.id },
      data: {
        customerStatus: 'NONAKTIF',
        isActive: false,
        updatedBy: actor.id,
      },
      select: CUSTOMER_BASE_SELECT,
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'VOID',
      entityType: 'CUSTOMER',
      entityId: existing.id,
      oldValues: existing,
      newValues: {
        ...saved,
        reason: input.reason,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return saved;
  });

  return formatCustomerOutput(deactivated, actor, false);
}

/**
 * FR-PLG-06 & BR-08: Mengubah status CALON -> PELANGGAN tanpa mengisi ulang data,
 * hanya diizinkan apabila calon pelanggan memiliki survei berstatus DITERIMA.
 */
export async function convertCandidateToCustomer(
  actor: AuthenticatedUser,
  customerIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(customerIdParam);
  const input = customerConvertSchema.parse(rawInput ?? {});

  const existing = await prisma.customers.findUnique({
    where: { id: validId },
    select: CUSTOMER_BASE_SELECT,
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Data calon pelanggan tidak ditemukan.', 404);
  }

  if (!existing.isActive || existing.customerStatus === 'NONAKTIF') {
    throw new AppError(
      'INVALID_CUSTOMER_STATUS',
      'Data pelanggan berstatus NONAKTIF tidak dapat dikonversi.',
      422
    );
  }

  if (existing.customerStatus === 'PELANGGAN') {
    throw new AppError(
      'ALREADY_CONVERTED',
      `Data ${existing.customerCode} sudah berstatus PELANGGAN.`,
      422
    );
  }

  const acceptedSurvey = input.surveyId
    ? await prisma.customerSurveys.findUnique({
        where: { id: input.surveyId },
      })
    : await prisma.customerSurveys.findFirst({
        where: {
          customerId: existing.id,
          status: 'DITERIMA',
        },
        orderBy: { reviewedAt: 'desc' },
      });

  if (!acceptedSurvey || acceptedSurvey.customerId !== existing.id) {
    throw new AppError(
      'SURVEY_NOT_APPROVED',
      'Pelanggaran BR-08: Calon pelanggan hanya dapat diubah menjadi pelanggan setelah memiliki hasil survei yang terhubung dan berstatus DITERIMA oleh pengawas.',
      422,
      [
        {
          field: 'surveyId',
          message: 'Survei berstatus DITERIMA untuk calon pelanggan ini belum ditemukan.',
        },
      ]
    );
  }

  if (acceptedSurvey.status !== 'DITERIMA') {
    throw new AppError(
      'SURVEY_NOT_APPROVED',
      `Pelanggaran BR-08: Survei ${acceptedSurvey.surveyCode} masih berstatus ${acceptedSurvey.status} (wajib DITERIMA sebelum konversi).`,
      422,
      [
        {
          field: 'surveyId',
          message: 'Status survei wajib DITERIMA.',
        },
      ]
    );
  }

  const shouldCopyCoords =
    existing.latitude === null &&
    existing.longitude === null &&
    acceptedSurvey.latitude !== null &&
    acceptedSurvey.longitude !== null;

  const nextLat = shouldCopyCoords ? Number(acceptedSurvey.latitude) : null;
  const nextLng = shouldCopyCoords ? Number(acceptedSurvey.longitude) : null;

  const converted = await prisma.$transaction(async (tx) => {
    const saved = await tx.customers.update({
      where: { id: existing.id },
      data: {
        customerStatus: 'PELANGGAN',
        ...(input.serviceType ? { serviceType: input.serviceType } : {}),
        ...(input.notes !== undefined && input.notes !== null
          ? { notes: input.notes }
          : {}),
        ...(shouldCopyCoords
          ? {
              latitude: nextLat,
              longitude: nextLng,
            }
          : {}),
        ...(!existing.septicTankInfo && acceptedSurvey.septicTankCondition
          ? { septicTankInfo: acceptedSurvey.septicTankCondition }
          : {}),
        updatedBy: actor.id,
      },
      select: CUSTOMER_BASE_SELECT,
    });

    if (shouldCopyCoords && nextLat !== null && nextLng !== null) {
      await syncCustomerGeography(tx, saved.id, nextLat, nextLng);
    }

    if (acceptedSurvey.surveyorId && acceptedSurvey.surveyorId !== actor.id) {
      await createNotificationInTx(tx, {
        userId: acceptedSurvey.surveyorId,
        title: `Calon Pelanggan ${saved.customerCode} Resmi Menjadi Pelanggan`,
        message: `Hasil survei ${acceptedSurvey.surveyCode} atas nama ${saved.fullName} telah dilanjutkan menjadi pelanggan aktif.`,
        entityType: 'CUSTOMER',
        entityId: saved.id,
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'CUSTOMER',
      entityId: existing.id,
      oldValues: existing,
      newValues: {
        ...saved,
        convertedFromSurveyId: acceptedSurvey.id,
        convertedFromSurveyCode: acceptedSurvey.surveyCode,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return saved;
  });

  return formatCustomerOutput(converted, actor, false);
}

export interface DuplicateCheckQuery {
  search?: string;
  identityNumber?: string;
  phoneNumber?: string;
  address?: string;
  fullName?: string;
  excludeId?: string;
}

export interface DuplicateMatchItem {
  id: string;
  customerCode: string;
  fullName: string;
  identityNumber: string | null;
  phoneNumber: string | null;
  address: string;
  customerStatus: string;
  isActive: boolean;
  matchReasons: string[];
  matchLevel: 'TINGGI' | 'SEDANG';
}

/**
 * FR-PLG-03: Memeriksa kemiripan data pelanggan berdasarkan identitas (NIK),
 * nomor telepon, dan alamat sebelum penyimpanan dilanjutkan.
 */
export async function checkCustomerDuplicates(
  urlOrQuery: URL | DuplicateCheckQuery
): Promise<{
  hasDuplicates: boolean;
  hasExactIdentityMatch: boolean;
  count: number;
  items: DuplicateMatchItem[];
}> {
  const q: DuplicateCheckQuery =
    urlOrQuery instanceof URL
      ? {
          search: urlOrQuery.searchParams.get('search')?.trim() || undefined,
          identityNumber:
            urlOrQuery.searchParams.get('identityNumber')?.trim() || undefined,
          phoneNumber:
            urlOrQuery.searchParams.get('phoneNumber')?.trim() || undefined,
          address: urlOrQuery.searchParams.get('address')?.trim() || undefined,
          fullName: urlOrQuery.searchParams.get('fullName')?.trim() || undefined,
          excludeId: urlOrQuery.searchParams.get('excludeId')?.trim() || undefined,
        }
      : urlOrQuery;

  if (q.excludeId) {
    UUID_SCHEMA.parse(q.excludeId);
  }

  const identityInput = q.identityNumber?.trim() || '';
  const phoneInput = q.phoneNumber?.trim() || '';
  const addressInput = q.address?.trim() || '';
  const nameInput = q.fullName?.trim() || '';
  const searchInput = q.search?.trim() || '';

  const orConditions: Prisma.CustomersWhereInput[] = [];

  if (identityInput.length >= 4) {
    orConditions.push({ identityNumber: { contains: identityInput } });
    const normNik = normalizeIdentity(identityInput);
    if (normNik.length >= 4 && normNik !== identityInput) {
      orConditions.push({ identityNumber: { contains: normNik } });
    }
  }

  if (phoneInput.length >= 6) {
    orConditions.push({ phoneNumber: { contains: phoneInput } });
    const digits = normalizePhoneDigits(phoneInput);
    if (digits.length >= 6) {
      const tail = digits.slice(-6);
      orConditions.push({ phoneNumber: { contains: tail } });
    }
  }

  if (addressInput.length >= 5) {
    const normAddr = normalizeAddressForSimilarity(addressInput);
    const streetClause = addressInput.split(',')[0]?.trim() || '';
    if (streetClause.length >= 5) {
      orConditions.push({ address: { contains: streetClause } });
    } else if (normAddr.length >= 5) {
      orConditions.push({ address: { contains: addressInput.slice(0, 25) } });
    }
  }

  if (nameInput.length >= 4) {
    orConditions.push({ fullName: { contains: nameInput } });
  }

  if (searchInput.length >= 3) {
    orConditions.push(
      { identityNumber: { contains: searchInput } },
      { phoneNumber: { contains: searchInput } },
      { address: { contains: searchInput } },
      { fullName: { contains: searchInput } }
    );
  }

  if (orConditions.length === 0) {
    return {
      hasDuplicates: false,
      hasExactIdentityMatch: false,
      count: 0,
      items: [],
    };
  }

  const candidates = await prisma.customers.findMany({
    where: {
      ...(q.excludeId ? { id: { not: q.excludeId } } : {}),
      OR: orConditions,
    },
    select: {
      id: true,
      customerCode: true,
      fullName: true,
      identityNumber: true,
      phoneNumber: true,
      address: true,
      customerStatus: true,
      isActive: true,
    },
    take: 25,
    orderBy: { createdAt: 'desc' },
  });

  const normInputNik = identityInput ? normalizeIdentity(identityInput) : '';
  const normInputPhone = phoneInput ? normalizePhoneDigits(phoneInput) : '';
  const normInputAddr = addressInput
    ? normalizeAddressForSimilarity(addressInput)
    : '';
  const normSearch = searchInput.toLowerCase();

  let hasExactIdentityMatch = false;
  const items: DuplicateMatchItem[] = [];

  for (const c of candidates) {
    const reasons: string[] = [];
    let level: 'TINGGI' | 'SEDANG' = 'SEDANG';

    if (c.identityNumber) {
      const cNik = normalizeIdentity(c.identityNumber);
      if (normInputNik && cNik === normInputNik) {
        reasons.push('Nomor identitas (NIK) sama persis');
        level = 'TINGGI';
        if (c.isActive && c.customerStatus !== 'NONAKTIF') {
          hasExactIdentityMatch = true;
        }
      } else if (
        (normInputNik.length >= 6 && cNik.includes(normInputNik)) ||
        (normSearch.length >= 4 && c.identityNumber.toLowerCase().includes(normSearch))
      ) {
        reasons.push('Kemiripan nomor identitas (NIK)');
        level = 'TINGGI';
      }
    }

    if (c.phoneNumber) {
      const cPhone = normalizePhoneDigits(c.phoneNumber);
      if (normInputPhone.length >= 6 && cPhone === normInputPhone) {
        reasons.push('Nomor telepon sama');
        level = 'TINGGI';
      } else if (
        (normInputPhone.length >= 7 &&
          cPhone.length >= 7 &&
          cPhone.slice(-7) === normInputPhone.slice(-7)) ||
        (normSearch.length >= 5 &&
          (c.phoneNumber.toLowerCase().includes(normSearch) ||
            cPhone.includes(normalizePhoneDigits(searchInput))))
      ) {
        reasons.push('Kemiripan nomor telepon');
      }
    }

    const cAddr = normalizeAddressForSimilarity(c.address);
    if (normInputAddr.length >= 5) {
      const inputStreet = normInputAddr.split(' ').slice(0, 4).join(' ');
      if (cAddr === normInputAddr) {
        reasons.push('Alamat sama persis');
        level = 'TINGGI';
      } else if (
        cAddr.includes(normInputAddr) ||
        normInputAddr.includes(cAddr) ||
        (inputStreet.length >= 6 && cAddr.includes(inputStreet))
      ) {
        reasons.push('Kemiripan alamat lokasi');
      }
    } else if (normSearch.length >= 4 && c.address.toLowerCase().includes(normSearch)) {
      reasons.push('Kemiripan alamat lokasi');
    }

    if (
      (nameInput.length >= 4 &&
        c.fullName.toLowerCase() === nameInput.toLowerCase()) ||
      (normSearch.length >= 3 && c.fullName.toLowerCase().includes(normSearch))
    ) {
      reasons.push('Kemiripan nama pelanggan');
    }

    if (reasons.length > 0) {
      items.push({
        ...c,
        matchReasons: reasons,
        matchLevel: level,
      });
    }
  }

  items.sort((a, b) => {
    if (a.matchLevel !== b.matchLevel) {
      return a.matchLevel === 'TINGGI' ? -1 : 1;
    }
    return b.matchReasons.length - a.matchReasons.length;
  });

  return {
    hasDuplicates: items.length > 0,
    hasExactIdentityMatch,
    count: items.length,
    items,
  };
}
