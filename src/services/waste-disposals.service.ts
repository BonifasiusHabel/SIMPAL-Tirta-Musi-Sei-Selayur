import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma, type PrismaTransactionClient } from '@/lib/prisma';
import { AppError } from '@/lib/api-response';
import { canViewFullPii, maskPhoneNumber } from '@/lib/pii';
import type { AuthenticatedUser } from '@/lib/rbac';
import { writeAuditLog, type AuditAction, type ClientRequestMeta } from '@/lib/audit';
import {
  buildDateRangeFilter,
  parseSortOrder,
  type ListQueryParams,
} from '@/lib/pagination';
import { createNotificationInTx } from '@/services/notifications.service';

export const TARIFF_SERVICE_TYPES = ['L2T2', 'L2T3', 'PIHAK_KETIGA'] as const;
export type TariffServiceType = (typeof TARIFF_SERVICE_TYPES)[number];

export const TARIFF_CONFIG_STATUSES = [
  'MENUNGGU_VALIDASI',
  'AKTIF',
  'NONAKTIF',
] as const;
export type TariffConfigStatus = (typeof TARIFF_CONFIG_STATUSES)[number];

export const TARIFF_CALCULATION_BASES = [
  'PER_TRANSAKSI',
  'PER_RITASE',
  'PER_M3',
  'PER_LITER',
] as const;
export type TariffCalculationBasis = (typeof TARIFF_CALCULATION_BASES)[number];

export const WASTE_DISPOSAL_PAYMENT_STATUSES = [
  'BELUM_BAYAR',
  'LUNAS',
  'BATAL',
] as const;
export type WasteDisposalPaymentStatus =
  (typeof WASTE_DISPOSAL_PAYMENT_STATUSES)[number];

export const WASTE_DISPOSAL_STATUSES = [
  'TERCATAT',
  'SELESAI',
  'BATAL',
] as const;
export type WasteDisposalStatus = (typeof WASTE_DISPOSAL_STATUSES)[number];

export const RECEIPT_STATUSES = ['AKTIF', 'BATAL'] as const;
export type ReceiptStatus = (typeof RECEIPT_STATUSES)[number];

export const RECEIPT_TEMPLATE_NOTICE = 'CONTOH - MENUNGGU VALIDASI' as const;

const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const UUID_SCHEMA = z
  .string({ required_error: 'ID wajib diisi.' })
  .trim()
  .uuid('Format ID harus berupa UUID yang sah.');

const optionalTrimmedString = (maxLen: number, label: string) =>
  z
    .union([
      z
        .string({ invalid_type_error: `${label} harus berupa teks.` })
        .trim()
        .max(maxLen, `${label} maksimal ${maxLen} karakter.`),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v));

const optionalIsoDateSchema = (label: string) =>
  z
    .union([
      z
        .string({ invalid_type_error: `${label} harus berupa teks tanggal YYYY-MM-DD.` })
        .trim()
        .refine((v) => v === '' || ISO_DATE_ONLY_REGEX.test(v), {
          message: `Format ${label} harus YYYY-MM-DD.`,
        }),
      z.null(),
    ])
    .optional()
    .transform((v) => {
      if (v === '' || v === undefined || v === null) return null;
      return new Date(`${v}T00:00:00.000Z`);
    });

const bigIntRupiahInputSchema = (label: string) =>
  z
    .union([
      z
        .bigint()
        .refine((v) => v >= 0n, { message: `${label} tidak boleh bernilai negatif.` }),
      z
        .number({ invalid_type_error: `${label} harus berupa bilangan bulat rupiah.` })
        .int(`${label} harus berupa bilangan bulat rupiah (tanpa desimal).`)
        .min(0, `${label} tidak boleh bernilai negatif.`)
        .transform((v) => BigInt(v)),
      z
        .string()
        .trim()
        .refine((v) => v === '' || /^\d+$/.test(v), {
          message: `${label} harus berupa angka bulat rupiah non-negatif.`,
        })
        .transform((v) => (v === '' ? null : BigInt(v))),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === undefined ? undefined : v));

const SAFE_USER_SUMMARY_SELECT = {
  id: true,
  username: true,
  fullName: true,
  roleCode: true,
} as const;

/* ============================================================================
 * PURE BIGINT & FIXED-POINT DECIMAL ARITHMETIC (NO FLOAT FOR MONEY)
 * ============================================================================ */

/**
 * Mengurai nilai desimal (Prisma.Decimal, string, atau number) menjadi BigInt berskala 10^decimals
 * murni melalui pemisahan string titik desimal (tanpa perkalian floating-point).
 */
export function parseDecimalToScaledBigInt(
  raw: Prisma.Decimal | string | number | null | undefined,
  decimals = 4
): bigint {
  if (raw === null || raw === undefined) {
    return 0n;
  }

  let str: string;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Nilai angka desimal tidak valid.',
        400
      );
    }
    str = raw.toFixed(decimals);
  } else if (typeof raw === 'string') {
    str = raw.trim();
  } else {
    str = raw.toString().trim();
  }

  if (!str) {
    return 0n;
  }

  const isNegative = str.startsWith('-');
  const unsigned = isNegative || str.startsWith('+') ? str.slice(1) : str;

  if (!/^\d+(\.\d+)?$/.test(unsigned)) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Format angka desimal '${str}' tidak valid.`,
      400
    );
  }

  const [intPartRaw = '0', fracPartRaw = ''] = unsigned.split('.');
  const scaleFactor = 10n ** BigInt(decimals);
  const intBig = BigInt(intPartRaw);

  const paddedFrac = (fracPartRaw + '0'.repeat(decimals + 1)).slice(
    0,
    decimals + 1
  );
  const mainFrac = BigInt(paddedFrac.slice(0, decimals) || '0');
  const roundDigit = Number.parseInt(paddedFrac[decimals] ?? '0', 10);

  let totalScaled = intBig * scaleFactor + mainFrac;
  if (roundDigit >= 5) {
    totalScaled += 1n;
  }

  return isNegative ? -totalScaled : totalScaled;
}

/**
 * Mengubah BigInt berskala 10^4 kembali menjadi string desimal presisi hingga 4 angka di belakang koma
 * (atau angka yang rapi) tanpa kehilangan akurasi floating-point saat penjumlahan banyak baris.
 */
export function scaledBigInt4ToNumber(scaled: bigint): number {
  const isNeg = scaled < 0n;
  const abs = isNeg ? -scaled : scaled;
  const intPart = abs / 10_000n;
  const fracPart = abs % 10_000n;
  const combined = `${isNeg ? '-' : ''}${intPart.toString()}.${fracPart
    .toString()
    .padStart(4, '0')}`;
  return Number(combined);
}

export interface CalculateDisposalAmountsInput {
  baseAmount: bigint;
  taxPercent: Prisma.Decimal | string | number | null | undefined;
  calculationBasis: string | null | undefined;
  volumeLiter: Prisma.Decimal | string | number | null | undefined;
}

export interface CalculatedDisposalAmounts {
  baseAmount: bigint;
  taxAmount: bigint;
  totalAmount: bigint;
}

/**
 * Menghitung baseAmount, taxAmount, dan totalAmount secara murni memakai aritmetika integer BigInt
 * (pembulatan half-up ke rupiah terdekat, DILARANG memakai float).
 */
export function calculateDisposalAmountsBigInt(
  params: CalculateDisposalAmountsInput
): CalculatedDisposalAmounts {
  if (params.baseAmount < 0n) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Nilai tarif dasar tidak boleh negatif.',
      422
    );
  }

  const basis = (params.calculationBasis ?? 'PER_TRANSAKSI')
    .trim()
    .toUpperCase();

  let computedBase: bigint;

  if (basis === 'PER_LITER') {
    const volScaled4 = parseDecimalToScaledBigInt(params.volumeLiter, 4);
    if (volScaled4 <= 0n) {
      throw new AppError(
        'VOLUME_REQUIRED_FOR_TARIFF',
        'Volume pembuangan (volumeLiter) wajib diisi lebih besar dari 0 untuk perhitungan tarif PER_LITER.',
        422,
        [{ field: 'volumeLiter', message: 'Volume liter wajib lebih besar dari 0.' }]
      );
    }
    // 1 liter = 10_000 unit skala-4 -> pembulatan half-up (+ 5_000n) / 10_000n
    computedBase = (params.baseAmount * volScaled4 + 5_000n) / 10_000n;
  } else if (basis === 'PER_M3') {
    const volScaled4 = parseDecimalToScaledBigInt(params.volumeLiter, 4);
    if (volScaled4 <= 0n) {
      throw new AppError(
        'VOLUME_REQUIRED_FOR_TARIFF',
        'Volume pembuangan (volumeLiter) wajib diisi lebih besar dari 0 untuk perhitungan tarif PER_M3.',
        422,
        [{ field: 'volumeLiter', message: 'Volume liter wajib lebih besar dari 0.' }]
      );
    }
    // 1 m3 = 1.000 liter = 10_000_000 unit skala-4 -> pembulatan half-up (+ 5_000_000n) / 10_000_000n
    computedBase = (params.baseAmount * volScaled4 + 5_000_000n) / 10_000_000n;
  } else {
    // PER_TRANSAKSI / PER_RITASE / default tetap per pembuangan
    computedBase = params.baseAmount;
  }

  // Pajak: taxPercent disimpan Decimal(18,4). 100% = 100 * 10_000 = 1_000_000 unit skala-4.
  const taxPercentScaled4 = parseDecimalToScaledBigInt(params.taxPercent, 4);
  if (taxPercentScaled4 < 0n) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Persentase pajak tidak boleh bernilai negatif.',
      422
    );
  }

  const computedTax =
    taxPercentScaled4 === 0n
      ? 0n
      : (computedBase * taxPercentScaled4 + 500_000n) / 1_000_000n;

  const computedTotal = computedBase + computedTax;

  return {
    baseAmount: computedBase,
    taxAmount: computedTax,
    totalAmount: computedTotal,
  };
}

/* ============================================================================
 * 1. PERUSAHAAN PIHAK KETIGA & KENDARAANNYA (FR-LPK-06)
 * ============================================================================ */

export const thirdPartyCompanyCreateSchema = z.object({
  companyCode: z
    .string({
      required_error: 'Kode perusahaan wajib diisi.',
      invalid_type_error: 'Kode perusahaan harus berupa teks.',
    })
    .trim()
    .min(2, 'Kode perusahaan minimal 2 karakter.')
    .max(100, 'Kode perusahaan maksimal 100 karakter.')
    .transform((v) => v.toUpperCase()),
  name: z
    .string({
      required_error: 'Nama perusahaan pihak ketiga wajib diisi.',
      invalid_type_error: 'Nama perusahaan harus berupa teks.',
    })
    .trim()
    .min(2, 'Nama perusahaan minimal 2 karakter.')
    .max(255, 'Nama perusahaan maksimal 255 karakter.'),
  contactPerson: optionalTrimmedString(255, 'Nama narahubung (contact person)'),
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
  address: optionalTrimmedString(2000, 'Alamat perusahaan'),
});

export const companyVehicleCreateSchema = z.object({
  plateNumber: z
    .string({
      required_error: 'Nomor polisi kendaraan wajib diisi.',
      invalid_type_error: 'Nomor polisi harus berupa teks.',
    })
    .trim()
    .min(3, 'Nomor polisi kendaraan minimal 3 karakter.')
    .max(50, 'Nomor polisi kendaraan maksimal 50 karakter.')
    .transform((v) => v.toUpperCase()),
  vehicleType: optionalTrimmedString(255, 'Jenis kendaraan'),
  capacityLiter: z
    .union([
      z.coerce
        .number({ invalid_type_error: 'Kapasitas tangki (liter) harus berupa angka.' })
        .positive('Kapasitas tangki (liter) harus lebih besar dari 0.')
        .max(100000, 'Kapasitas tangki melebihi batas wajar.'),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === undefined ? null : v)),
});

export const companyVehicleUpdateSchema = z
  .object({
    plateNumber: z
      .string({ invalid_type_error: 'Nomor polisi harus berupa teks.' })
      .trim()
      .min(3, 'Nomor polisi kendaraan minimal 3 karakter.')
      .max(50, 'Nomor polisi kendaraan maksimal 50 karakter.')
      .transform((v) => v.toUpperCase())
      .optional(),
    vehicleType: z
      .union([
        z.string().trim().max(255, 'Jenis kendaraan maksimal 255 karakter.'),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    capacityLiter: z
      .union([
        z.coerce
          .number({ invalid_type_error: 'Kapasitas tangki (liter) harus berupa angka.' })
          .positive('Kapasitas tangki (liter) harus lebih besar dari 0.')
          .max(100000, 'Kapasitas tangki melebihi batas wajar.'),
        z.null(),
      ])
      .optional(),
    isActive: z
      .boolean({ invalid_type_error: 'Status aktif harus berupa boolean.' })
      .optional(),
    reason: z
      .string({ invalid_type_error: 'Alasan harus berupa teks.' })
      .trim()
      .max(500, 'Alasan maksimal 500 karakter.')
      .optional(),
  })
  .refine(
    (data) =>
      data.plateNumber !== undefined ||
      data.vehicleType !== undefined ||
      data.capacityLiter !== undefined ||
      data.isActive !== undefined,
    {
      message: 'Minimal satu kolom perubahan kendaraan wajib dikirim.',
    }
  );

function canViewCompanyPhoneUnmasked(actor: AuthenticatedUser): boolean {
  return (
    canViewFullPii(actor.roleCode) || actor.roleCode === 'OPERATOR'
  );
}

function formatCompanyRecord<
  T extends {
    phoneNumber: string | null;
  },
>(company: T, actor: AuthenticatedUser): T & { phoneMasked: boolean } {
  const unmasked = canViewCompanyPhoneUnmasked(actor);
  if (unmasked) {
    return {
      ...company,
      phoneMasked: false,
    };
  }
  return {
    ...company,
    phoneNumber: maskPhoneNumber(company.phoneNumber),
    phoneMasked: true,
  };
}

const COMPANY_SORT_FIELDS = ['createdAt', 'companyCode', 'name'] as const;

export async function listThirdPartyCompanies(
  actor: AuthenticatedUser,
  query: ListQueryParams
) {
  const where: Prisma.ThirdPartyCompaniesWhereInput = {};

  if (query.search) {
    where.OR = [
      { companyCode: { contains: query.search } },
      { name: { contains: query.search } },
      { contactPerson: { contains: query.search } },
    ];
  }

  if (query.status) {
    const st = query.status.toUpperCase();
    if (st === 'AKTIF') {
      where.isActive = true;
    } else if (st === 'NONAKTIF') {
      where.isActive = false;
    } else {
      throw new AppError(
        'VALIDATION_ERROR',
        `Status perusahaan '${query.status}' tidak dikenali.`,
        400,
        [{ field: 'status', message: 'Gunakan AKTIF atau NONAKTIF.' }]
      );
    }
  }

  const createdRange = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (createdRange) {
    where.createdAt = createdRange;
  }

  const orderBy = parseSortOrder(
    query.sort,
    COMPANY_SORT_FIELDS,
    'companyCode',
    'asc'
  );
  const skip = (query.page - 1) * query.pageSize;

  const [rows, totalItems] = await Promise.all([
    prisma.thirdPartyCompanies.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
      include: {
        companyVehiclesThirdPartyCompanyId: {
          orderBy: { plateNumber: 'asc' },
          select: {
            id: true,
            plateNumber: true,
            vehicleType: true,
            capacityLiter: true,
            isActive: true,
          },
        },
        _count: {
          select: {
            companyVehiclesThirdPartyCompanyId: true,
            wasteDisposalsThirdPartyCompanyId: true,
          },
        },
      },
    }),
    prisma.thirdPartyCompanies.count({ where }),
  ]);

  const items = rows.map((row) => {
    const formatted = formatCompanyRecord(row, actor);
    return {
      id: formatted.id,
      companyCode: formatted.companyCode,
      name: formatted.name,
      contactPerson: formatted.contactPerson,
      phoneNumber: formatted.phoneNumber,
      phoneMasked: formatted.phoneMasked,
      address: formatted.address,
      isActive: formatted.isActive,
      createdAt: formatted.createdAt,
      updatedAt: formatted.updatedAt,
      vehicles: row.companyVehiclesThirdPartyCompanyId,
      vehicleCount: row._count.companyVehiclesThirdPartyCompanyId,
      disposalCount: row._count.wasteDisposalsThirdPartyCompanyId,
    };
  });

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
  };
}

export async function createThirdPartyCompany(
  actor: AuthenticatedUser,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const input = thirdPartyCompanyCreateSchema.parse(rawInput);

  const duplicate = await prisma.thirdPartyCompanies.findUnique({
    where: { companyCode: input.companyCode },
    select: { id: true, name: true },
  });

  if (duplicate) {
    throw new AppError(
      'DUPLICATE_COMPANY_CODE',
      `Kode perusahaan '${input.companyCode}' sudah terdaftar pada ${duplicate.name}.`,
      409,
      [
        {
          field: 'companyCode',
          message: 'Kode perusahaan pihak ketiga sudah digunakan.',
        },
      ]
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const saved = await tx.thirdPartyCompanies.create({
      data: {
        companyCode: input.companyCode,
        name: input.name,
        contactPerson: input.contactPerson ?? null,
        phoneNumber: input.phoneNumber ?? null,
        address: input.address ?? null,
        isActive: true,
      },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'THIRD_PARTY_COMPANY',
      entityId: saved.id,
      oldValues: null,
      newValues: saved,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return saved;
  });

  return formatCompanyRecord(created, actor);
}

const VEHICLE_SORT_FIELDS = ['createdAt', 'plateNumber'] as const;

export async function listCompanyVehicles(
  _actor: AuthenticatedUser,
  companyIdParam: string,
  query: ListQueryParams
) {
  const companyId = UUID_SCHEMA.parse(companyIdParam);

  const company = await prisma.thirdPartyCompanies.findUnique({
    where: { id: companyId },
    select: { id: true, companyCode: true, name: true, isActive: true },
  });

  if (!company) {
    throw new AppError(
      'NOT_FOUND',
      'Perusahaan pihak ketiga tidak ditemukan.',
      404
    );
  }

  const where: Prisma.CompanyVehiclesWhereInput = {
    thirdPartyCompanyId: company.id,
  };

  if (query.search) {
    where.OR = [
      { plateNumber: { contains: query.search } },
      { vehicleType: { contains: query.search } },
    ];
  }

  if (query.status) {
    const st = query.status.toUpperCase();
    if (st === 'AKTIF') where.isActive = true;
    else if (st === 'NONAKTIF') where.isActive = false;
    else {
      throw new AppError(
        'VALIDATION_ERROR',
        `Status kendaraan '${query.status}' tidak dikenali.`,
        400,
        [{ field: 'status', message: 'Gunakan AKTIF atau NONAKTIF.' }]
      );
    }
  }

  const createdRange = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (createdRange) {
    where.createdAt = createdRange;
  }

  const orderBy = parseSortOrder(
    query.sort,
    VEHICLE_SORT_FIELDS,
    'plateNumber',
    'asc'
  );
  const skip = (query.page - 1) * query.pageSize;

  const [items, totalItems] = await Promise.all([
    prisma.companyVehicles.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
    }),
    prisma.companyVehicles.count({ where }),
  ]);

  return {
    company,
    items,
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
  };
}

export async function createCompanyVehicle(
  actor: AuthenticatedUser,
  companyIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const companyId = UUID_SCHEMA.parse(companyIdParam);
  const input = companyVehicleCreateSchema.parse(rawInput);

  const company = await prisma.thirdPartyCompanies.findUnique({
    where: { id: companyId },
    select: { id: true, companyCode: true, name: true, isActive: true },
  });

  if (!company) {
    throw new AppError(
      'NOT_FOUND',
      'Perusahaan pihak ketiga tidak ditemukan.',
      404
    );
  }

  if (!company.isActive) {
    throw new AppError(
      'COMPANY_INACTIVE',
      `Perusahaan ${company.name} (${company.companyCode}) berstatus nonaktif dan tidak dapat ditambah kendaraan baru.`,
      422
    );
  }

  const duplicatePlate = await prisma.companyVehicles.findFirst({
    where: {
      thirdPartyCompanyId: company.id,
      plateNumber: input.plateNumber,
    },
    select: { id: true },
  });

  if (duplicatePlate) {
    throw new AppError(
      'DUPLICATE_VEHICLE_PLATE',
      `Kendaraan bernomor polisi '${input.plateNumber}' sudah terdaftar pada perusahaan ${company.name}.`,
      409,
      [
        {
          field: 'plateNumber',
          message: 'Nomor polisi kendaraan sudah terdaftar pada perusahaan ini.',
        },
      ]
    );
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.companyVehicles.create({
      data: {
        thirdPartyCompanyId: company.id,
        plateNumber: input.plateNumber,
        vehicleType: input.vehicleType ?? null,
        capacityLiter: input.capacityLiter ?? null,
        isActive: true,
      },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'COMPANY_VEHICLE',
      entityId: created.id,
      oldValues: null,
      newValues: created,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return created;
  });
}

export async function updateCompanyVehicle(
  actor: AuthenticatedUser,
  vehicleIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const vehicleId = UUID_SCHEMA.parse(vehicleIdParam);
  const input = companyVehicleUpdateSchema.parse(rawInput);

  const existing = await prisma.companyVehicles.findUnique({
    where: { id: vehicleId },
  });

  if (!existing) {
    throw new AppError(
      'NOT_FOUND',
      'Data kendaraan pihak ketiga tidak ditemukan.',
      404
    );
  }

  if (
    input.plateNumber !== undefined &&
    input.plateNumber !== existing.plateNumber
  ) {
    const dup = await prisma.companyVehicles.findFirst({
      where: {
        thirdPartyCompanyId: existing.thirdPartyCompanyId,
        plateNumber: input.plateNumber,
        id: { not: existing.id },
      },
      select: { id: true },
    });
    if (dup) {
      throw new AppError(
        'DUPLICATE_VEHICLE_PLATE',
        `Nomor polisi '${input.plateNumber}' sudah digunakan pada perusahaan yang sama.`,
        409,
        [{ field: 'plateNumber', message: 'Nomor polisi sudah terdaftar.' }]
      );
    }
  }

  if (
    input.reason !== undefined &&
    existing.isActive &&
    input.isActive === false &&
    input.reason.trim().length > 0 &&
    input.reason.trim().length < 5
  ) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Alasan penonaktifan kendaraan minimal 5 karakter.',
      400,
      [{ field: 'reason', message: 'Alasan penonaktifan minimal 5 karakter.' }]
    );
  }

  const isDeactivating = existing.isActive && input.isActive === false;
  const auditAction: AuditAction = isDeactivating ? 'VOID' : 'UPDATE';

  return prisma.$transaction(async (tx) => {
    const updated = await tx.companyVehicles.update({
      where: { id: existing.id },
      data: {
        ...(input.plateNumber !== undefined
          ? { plateNumber: input.plateNumber }
          : {}),
        ...(input.vehicleType !== undefined
          ? { vehicleType: input.vehicleType }
          : {}),
        ...(input.capacityLiter !== undefined
          ? { capacityLiter: input.capacityLiter }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: auditAction,
      entityType: 'COMPANY_VEHICLE',
      entityId: existing.id,
      oldValues: existing,
      newValues: {
        ...updated,
        ...(isDeactivating
          ? {
              reason:
                input.reason && input.reason.trim().length >= 5
                  ? input.reason.trim()
                  : 'Penonaktifan kendaraan pihak ketiga',
            }
          : {}),
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return updated;
  });
}

/* ============================================================================
 * 2. KONFIGURASI TARIF & PAJAK (FR-LPK-02, BR-06)
 * ============================================================================ */

const calculationBasisFieldSchema = z
  .union([
    z
      .string({ invalid_type_error: 'Dasar perhitungan tarif harus berupa teks.' })
      .trim()
      .toUpperCase()
      .refine(
        (v) =>
          v === '' ||
          (TARIFF_CALCULATION_BASES as readonly string[]).includes(v),
        {
          message: `Dasar perhitungan (calculationBasis) wajib salah satu dari: ${TARIFF_CALCULATION_BASES.join(', ')}.`,
        }
      ),
    z.null(),
  ])
  .optional()
  .transform((v) => (v === '' || v === undefined ? null : v));

const taxPercentFieldSchema = z
  .union([
    z.coerce
      .number({ invalid_type_error: 'Persentase pajak harus berupa angka.' })
      .min(0, 'Persentase pajak minimal 0%.')
      .max(100, 'Persentase pajak maksimal 100%.'),
    z.null(),
  ])
  .optional();

export const tariffConfigCreateSchema = z
  .object({
    code: z
      .string({
        required_error: 'Kode konfigurasi tarif wajib diisi.',
        invalid_type_error: 'Kode tarif harus berupa teks.',
      })
      .trim()
      .min(2, 'Kode konfigurasi tarif minimal 2 karakter.')
      .max(100, 'Kode konfigurasi tarif maksimal 100 karakter.')
      .transform((v) => v.toUpperCase()),
    name: z
      .string({
        required_error: 'Nama konfigurasi tarif wajib diisi.',
        invalid_type_error: 'Nama konfigurasi tarif harus berupa teks.',
      })
      .trim()
      .min(2, 'Nama konfigurasi tarif minimal 2 karakter.')
      .max(255, 'Nama konfigurasi tarif maksimal 255 karakter.'),
    serviceType: z.enum(TARIFF_SERVICE_TYPES, {
      errorMap: () => ({
        message: `Jenis layanan tarif wajib salah satu dari: ${TARIFF_SERVICE_TYPES.join(', ')}.`,
      }),
    }),
    calculationBasis: calculationBasisFieldSchema,
    baseAmount: bigIntRupiahInputSchema('Tarif dasar (baseAmount)'),
    taxPercent: taxPercentFieldSchema,
    effectiveFrom: optionalIsoDateSchema('Tanggal mulai berlaku (effectiveFrom)'),
    effectiveTo: optionalIsoDateSchema('Tanggal akhir berlaku (effectiveTo)'),
    status: z.enum(TARIFF_CONFIG_STATUSES, {
      errorMap: () => ({
        message: `Status tarif wajib salah satu dari: ${TARIFF_CONFIG_STATUSES.join(', ')}.`,
      }),
    }),
    sourceDocument: optionalTrimmedString(255, 'Nama dokumen resmi'),
  })
  .superRefine((val, ctx) => {
    if (
      val.effectiveFrom &&
      val.effectiveTo &&
      val.effectiveFrom.getTime() > val.effectiveTo.getTime()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['effectiveFrom'],
        message:
          'Tanggal mulai berlaku (effectiveFrom) tidak boleh melebihi tanggal akhir berlaku (effectiveTo).',
      });
    }
  });

export const tariffConfigUpdateSchema = z
  .object({
    name: z
      .string({ invalid_type_error: 'Nama tarif harus berupa teks.' })
      .trim()
      .min(2, 'Nama konfigurasi tarif minimal 2 karakter.')
      .max(255, 'Nama konfigurasi tarif maksimal 255 karakter.')
      .optional(),
    calculationBasis: z
      .union([
        z
          .string()
          .trim()
          .toUpperCase()
          .refine(
            (v) =>
              v === '' ||
              (TARIFF_CALCULATION_BASES as readonly string[]).includes(v),
            {
              message: `Dasar perhitungan wajib salah satu dari: ${TARIFF_CALCULATION_BASES.join(', ')}.`,
            }
          ),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    baseAmount: bigIntRupiahInputSchema('Tarif dasar (baseAmount)'),
    taxPercent: taxPercentFieldSchema,
    effectiveFrom: z
      .union([
        z
          .string()
          .trim()
          .refine((v) => v === '' || ISO_DATE_ONLY_REGEX.test(v), {
            message: 'Format effectiveFrom harus YYYY-MM-DD.',
          }),
        z.null(),
      ])
      .optional()
      .transform((v) => {
        if (v === undefined) return undefined;
        if (v === '' || v === null) return null;
        return new Date(`${v}T00:00:00.000Z`);
      }),
    effectiveTo: z
      .union([
        z
          .string()
          .trim()
          .refine((v) => v === '' || ISO_DATE_ONLY_REGEX.test(v), {
            message: 'Format effectiveTo harus YYYY-MM-DD.',
          }),
        z.null(),
      ])
      .optional()
      .transform((v) => {
        if (v === undefined) return undefined;
        if (v === '' || v === null) return null;
        return new Date(`${v}T00:00:00.000Z`);
      }),
    status: z
      .enum(TARIFF_CONFIG_STATUSES, {
        errorMap: () => ({
          message: `Status tarif wajib salah satu dari: ${TARIFF_CONFIG_STATUSES.join(', ')}.`,
        }),
      })
      .optional(),
    sourceDocument: z
      .union([
        z.string().trim().max(255, 'Nama dokumen resmi maksimal 255 karakter.'),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    reason: z
      .string()
      .trim()
      .max(500, 'Catatan alasan maksimal 500 karakter.')
      .optional(),
  })
  .refine(
    (val) =>
      val.name !== undefined ||
      val.calculationBasis !== undefined ||
      val.baseAmount !== undefined ||
      val.taxPercent !== undefined ||
      val.effectiveFrom !== undefined ||
      val.effectiveTo !== undefined ||
      val.status !== undefined ||
      val.sourceDocument !== undefined,
    {
      message: 'Minimal satu kolom perubahan konfigurasi tarif wajib dikirim.',
    }
  );

const TARIFF_SORT_FIELDS = ['createdAt', 'code', 'name', 'status'] as const;

export interface TariffListFilter extends ListQueryParams {
  serviceType?: string;
}

export async function listTariffConfigs(
  _actor: AuthenticatedUser,
  query: TariffListFilter
) {
  const where: Prisma.TariffConfigsWhereInput = {};

  if (query.search) {
    where.OR = [
      { code: { contains: query.search } },
      { name: { contains: query.search } },
      { sourceDocument: { contains: query.search } },
    ];
  }

  if (query.status) {
    const st = query.status.toUpperCase();
    if (!(TARIFF_CONFIG_STATUSES as readonly string[]).includes(st)) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Status tarif '${query.status}' tidak dikenali.`,
        400,
        [
          {
            field: 'status',
            message: `Gunakan salah satu dari: ${TARIFF_CONFIG_STATUSES.join(', ')}.`,
          },
        ]
      );
    }
    where.status = st;
  }

  if (query.serviceType) {
    const srv = query.serviceType.toUpperCase();
    if (!(TARIFF_SERVICE_TYPES as readonly string[]).includes(srv)) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Jenis layanan tarif '${query.serviceType}' tidak dikenali.`,
        400,
        [
          {
            field: 'serviceType',
            message: `Gunakan salah satu dari: ${TARIFF_SERVICE_TYPES.join(', ')}.`,
          },
        ]
      );
    }
    where.serviceType = srv;
  }

  const createdRange = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (createdRange) {
    where.createdAt = createdRange;
  }

  const orderBy = parseSortOrder(
    query.sort,
    TARIFF_SORT_FIELDS,
    'createdAt',
    'desc'
  );
  const skip = (query.page - 1) * query.pageSize;

  const [items, totalItems] = await Promise.all([
    prisma.tariffConfigs.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
      include: {
        createdByRel: {
          select: SAFE_USER_SUMMARY_SELECT,
        },
      },
    }),
    prisma.tariffConfigs.count({ where }),
  ]);

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
  };
}

export async function createTariffConfig(
  actor: AuthenticatedUser,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const input = tariffConfigCreateSchema.parse(rawInput);

  if (
    input.status === 'AKTIF' &&
    (input.baseAmount === null || input.baseAmount === undefined)
  ) {
    throw new AppError(
      'TARIFF_INCOMPLETE',
      'Konfigurasi tarif berstatus AKTIF wajib mencantumkan nilai tarif dasar (baseAmount) resmi.',
      422,
      [
        {
          field: 'baseAmount',
          message: 'Tarif dasar (baseAmount) wajib diisi sebelum status diaktifkan.',
        },
      ]
    );
  }

  const dup = await prisma.tariffConfigs.findUnique({
    where: { code: input.code },
    select: { id: true },
  });

  if (dup) {
    throw new AppError(
      'DUPLICATE_TARIFF_CODE',
      `Kode konfigurasi tarif '${input.code}' sudah terdaftar.`,
      409,
      [{ field: 'code', message: 'Kode tarif sudah digunakan.' }]
    );
  }

  return prisma.$transaction(async (tx) => {
    const created = await tx.tariffConfigs.create({
      data: {
        code: input.code,
        name: input.name,
        serviceType: input.serviceType,
        calculationBasis: input.calculationBasis ?? null,
        baseAmount: input.baseAmount ?? null,
        taxPercent: input.taxPercent ?? null,
        effectiveFrom: input.effectiveFrom ?? null,
        effectiveTo: input.effectiveTo ?? null,
        status: input.status,
        sourceDocument: input.sourceDocument ?? null,
        createdBy: actor.id,
      },
      include: {
        createdByRel: {
          select: SAFE_USER_SUMMARY_SELECT,
        },
      },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'TARIFF_CONFIG',
      entityId: created.id,
      oldValues: null,
      newValues: created,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return created;
  });
}

export async function updateTariffConfig(
  actor: AuthenticatedUser,
  tariffIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const tariffId = UUID_SCHEMA.parse(tariffIdParam);
  const input = tariffConfigUpdateSchema.parse(rawInput);

  const existing = await prisma.tariffConfigs.findUnique({
    where: { id: tariffId },
  });

  if (!existing) {
    throw new AppError(
      'NOT_FOUND',
      'Konfigurasi tarif tidak ditemukan.',
      404
    );
  }

  const nextStatus = input.status ?? existing.status;
  const nextBaseAmount =
    input.baseAmount !== undefined ? input.baseAmount : existing.baseAmount;
  const nextEffectiveFrom =
    input.effectiveFrom !== undefined
      ? input.effectiveFrom
      : existing.effectiveFrom;
  const nextEffectiveTo =
    input.effectiveTo !== undefined ? input.effectiveTo : existing.effectiveTo;

  if (
    nextEffectiveFrom &&
    nextEffectiveTo &&
    nextEffectiveFrom.getTime() > nextEffectiveTo.getTime()
  ) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Rentang tanggal berlaku tarif tidak valid: effectiveFrom melebihi effectiveTo.',
      400,
      [
        {
          field: 'effectiveFrom',
          message: 'Tanggal mulai berlaku tidak boleh melebihi tanggal akhir.',
        },
      ]
    );
  }

  if (nextStatus === 'AKTIF' && nextBaseAmount === null) {
    throw new AppError(
      'TARIFF_INCOMPLETE',
      'Konfigurasi tarif tidak dapat diubah ke status AKTIF sebelum tarif dasar (baseAmount) resmi diisi.',
      422,
      [
        {
          field: 'baseAmount',
          message: 'Isi nilai tarif dasar resmi sebelum mengaktifkan tarif.',
        },
      ]
    );
  }

  const isDeactivating =
    existing.status !== 'NONAKTIF' && nextStatus === 'NONAKTIF';
  const auditAction: AuditAction = isDeactivating ? 'VOID' : 'UPDATE';

  return prisma.$transaction(async (tx) => {
    const updated = await tx.tariffConfigs.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.calculationBasis !== undefined
          ? { calculationBasis: input.calculationBasis }
          : {}),
        ...(input.baseAmount !== undefined
          ? { baseAmount: input.baseAmount }
          : {}),
        ...(input.taxPercent !== undefined
          ? { taxPercent: input.taxPercent }
          : {}),
        ...(input.effectiveFrom !== undefined
          ? { effectiveFrom: input.effectiveFrom }
          : {}),
        ...(input.effectiveTo !== undefined
          ? { effectiveTo: input.effectiveTo }
          : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.sourceDocument !== undefined
          ? { sourceDocument: input.sourceDocument }
          : {}),
      },
      include: {
        createdByRel: {
          select: SAFE_USER_SUMMARY_SELECT,
        },
      },
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: auditAction,
      entityType: 'TARIFF_CONFIG',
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

/**
 * Mengambil konfigurasi tarif PIHAK_KETIGA yang AKTIF dan berlaku pada tanggal pembuangan.
 */
async function findApplicableActiveThirdPartyTariff(
  tx: PrismaTransactionClient | typeof prisma,
  disposedAt: Date
) {
  const dayOnly = new Date(
    Date.UTC(
      disposedAt.getUTCFullYear(),
      disposedAt.getUTCMonth(),
      disposedAt.getUTCDate()
    )
  );

  return tx.tariffConfigs.findFirst({
    where: {
      serviceType: 'PIHAK_KETIGA',
      status: 'AKTIF',
      baseAmount: { not: null },
      AND: [
        {
          OR: [{ effectiveFrom: null }, { effectiveFrom: { lte: dayOnly } }],
        },
        {
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: dayOnly } }],
        },
      ],
    },
    orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
  });
}

/* ============================================================================
 * 3. TRANSAKSI PEMBUANGAN LIMBAH PIHAK KETIGA (FR-LPK-01, FR-LPK-02, FR-LPK-04)
 * ============================================================================ */

const FORBIDDEN_MANUAL_TARIFF_FIELDS = [
  'baseAmount',
  'base_amount',
  'taxAmount',
  'tax_amount',
  'totalAmount',
  'total_amount',
  'taxPercent',
  'tax_percent',
  'tariffRate',
  'tariff_rate',
] as const;

export const wasteDisposalCreateSchema = z.object({
  thirdPartyCompanyId: z
    .string({
      required_error: 'Perusahaan pihak ketiga wajib dipilih.',
      invalid_type_error: 'ID perusahaan pihak ketiga harus berupa UUID.',
    })
    .trim()
    .uuid('Format ID perusahaan pihak ketiga tidak valid.'),
  companyVehicleId: z
    .union([
      z.string().trim().uuid('Format ID kendaraan pihak ketiga tidak valid.'),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  wasteTypeId: z
    .union([
      z.string().trim().uuid('Format ID jenis limbah tidak valid.'),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  wasteOrigin: optionalTrimmedString(255, 'Asal limbah'),
  volumeLiter: z
    .union([
      z.coerce
        .number({ invalid_type_error: 'Volume limbah (liter) harus berupa angka.' })
        .positive('Volume limbah (liter) harus lebih besar dari 0.')
        .max(1000000, 'Volume limbah melebihi batas maksimum.'),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === undefined ? null : v)),
  disposedAt: z
    .union([
      z
        .string()
        .trim()
        .refine((v) => v === '' || !Number.isNaN(Date.parse(v)), {
          message: 'Format waktu pembuangan (disposedAt) tidak valid.',
        }),
      z.null(),
    ])
    .optional()
    .transform((v) => {
      if (!v) return new Date();
      return new Date(v);
    }),
  notes: optionalTrimmedString(2000, 'Catatan pembuangan'),
});

export const wasteDisposalCancelSchema = z.object({
  reason: z
    .string({
      required_error: 'Alasan pembatalan transaksi wajib diisi.',
      invalid_type_error: 'Alasan pembatalan harus berupa teks.',
    })
    .trim()
    .min(5, 'Alasan pembatalan transaksi minimal 5 karakter.')
    .max(1000, 'Alasan pembatalan maksimal 1000 karakter.'),
  approvedBy: z
    .string({
      required_error:
        'Persetujuan Pengawas (approvedBy) wajib dipilih untuk membatalkan transaksi (FR-LPK-04).',
      invalid_type_error: 'ID Pengawas penyetuju harus berupa teks UUID.',
    })
    .trim()
    .uuid('Format ID Pengawas penyetuju (approvedBy) harus berupa UUID yang sah.'),
});

const WASTE_DISPOSAL_DETAIL_SELECT = {
  id: true,
  transactionCode: true,
  thirdPartyCompanyId: true,
  companyVehicleId: true,
  wasteTypeId: true,
  wasteOrigin: true,
  volumeLiter: true,
  tariffConfigId: true,
  baseAmount: true,
  taxAmount: true,
  totalAmount: true,
  paymentStatus: true,
  status: true,
  disposedAt: true,
  notes: true,
  cancelReason: true,
  cancelApprovedBy: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true,
  thirdPartyCompanyRel: {
    select: {
      id: true,
      companyCode: true,
      name: true,
      contactPerson: true,
      phoneNumber: true,
      address: true,
    },
  },
  companyVehicleRel: {
    select: {
      id: true,
      plateNumber: true,
      vehicleType: true,
      capacityLiter: true,
    },
  },
  wasteTypeRel: {
    select: {
      id: true,
      code: true,
      name: true,
    },
  },
  tariffConfigRel: {
    select: {
      id: true,
      code: true,
      name: true,
      serviceType: true,
      calculationBasis: true,
      baseAmount: true,
      taxPercent: true,
      status: true,
      sourceDocument: true,
    },
  },
  cancelApprovedByRel: {
    select: SAFE_USER_SUMMARY_SELECT,
  },
  createdByRel: {
    select: SAFE_USER_SUMMARY_SELECT,
  },
  receiptsWasteDisposalId: {
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      receiptNumber: true,
      issuedBy: true,
      issuedAt: true,
      totalAmount: true,
      status: true,
      cancelReason: true,
      cancelApprovedBy: true,
      reprintCount: true,
      createdAt: true,
      issuedByRel: {
        select: SAFE_USER_SUMMARY_SELECT,
      },
      cancelApprovedByRel: {
        select: SAFE_USER_SUMMARY_SELECT,
      },
    },
  },
} as const satisfies Prisma.WasteDisposalsSelect;

type WasteDisposalPayloadRow = Prisma.WasteDisposalsGetPayload<{
  select: typeof WASTE_DISPOSAL_DETAIL_SELECT;
}>;

function formatWasteDisposalOutput(
  row: WasteDisposalPayloadRow,
  actor: AuthenticatedUser
) {
  const activeReceipt =
    row.receiptsWasteDisposalId.find((r) => r.status === 'AKTIF') ?? null;

  const tariffStatus: TariffConfigStatus =
    row.totalAmount !== null
      ? 'AKTIF'
      : (row.tariffConfigRel?.status as TariffConfigStatus | undefined) ??
        'MENUNGGU_VALIDASI';

  const formattedCompany = formatCompanyRecord(row.thirdPartyCompanyRel, actor);

  return {
    ...row,
    thirdPartyCompanyRel: formattedCompany,
    tariffStatus,
    activeReceipt,
  };
}

/**
 * Mengakuisisi kunci aplikasi transaksi SQL Server (sp_getapplock) agar penomoran dokumen
 * berurutan 100% atomik dan bebas race condition pada request bersamaan.
 */
async function acquireTransactionSequenceLock(
  tx: PrismaTransactionClient,
  resourceName: string
): Promise<void> {
  await tx.$executeRaw`
    DECLARE @lockRes INT;
    EXEC @lockRes = sp_getapplock
      @Resource = ${resourceName},
      @LockMode = N'Exclusive',
      @LockOwner = N'Transaction',
      @LockTimeout = 15000;
    IF @lockRes < 0
    BEGIN
      THROW 50001, 'Gagal memperoleh kunci urutan nomor dokumen transaksi.', 1;
    END
  `;
}

async function generateAtomicTransactionCode(
  tx: PrismaTransactionClient,
  disposedAt: Date
): Promise<string> {
  await acquireTransactionSequenceLock(tx, 'simpal_waste_disposal_code_seq');

  const year = disposedAt.getFullYear();
  const prefix = `LPK-${year}-`;

  const latest = await tx.wasteDisposals.findFirst({
    where: {
      transactionCode: { startsWith: prefix },
    },
    orderBy: { transactionCode: 'desc' },
    select: { transactionCode: true },
  });

  let nextSeq = 1;
  if (latest?.transactionCode) {
    const parsed = Number.parseInt(
      latest.transactionCode.slice(prefix.length),
      10
    );
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextSeq = parsed + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

async function generateAtomicReceiptNumber(
  tx: PrismaTransactionClient,
  issuedAt: Date
): Promise<string> {
  await acquireTransactionSequenceLock(tx, 'simpal_receipt_number_seq');

  const year = issuedAt.getFullYear();
  const prefix = `KW-${year}-`;

  // Memeriksa seluruh kwitansi (termasuk yang BATAL) agar nomor kwitansi tidak pernah dipakai ulang (BR-07)
  const latest = await tx.receipts.findFirst({
    where: {
      receiptNumber: { startsWith: prefix },
    },
    orderBy: { receiptNumber: 'desc' },
    select: { receiptNumber: true },
  });

  let nextSeq = 1;
  if (latest?.receiptNumber) {
    const parsed = Number.parseInt(
      latest.receiptNumber.slice(prefix.length),
      10
    );
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextSeq = parsed + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

const WASTE_DISPOSAL_SORT_FIELDS = [
  'disposedAt',
  'transactionCode',
  'status',
  'paymentStatus',
  'totalAmount',
  'volumeLiter',
  'createdAt',
] as const;

export interface WasteDisposalListFilter extends ListQueryParams {
  thirdPartyCompanyId?: string;
  wasteTypeId?: string;
  paymentStatus?: string;
}

export async function listWasteDisposals(
  actor: AuthenticatedUser,
  query: WasteDisposalListFilter
) {
  const where: Prisma.WasteDisposalsWhereInput = {};

  if (query.search) {
    where.OR = [
      { transactionCode: { contains: query.search } },
      { wasteOrigin: { contains: query.search } },
      { notes: { contains: query.search } },
      { thirdPartyCompanyRel: { name: { contains: query.search } } },
      { thirdPartyCompanyRel: { companyCode: { contains: query.search } } },
      { companyVehicleRel: { plateNumber: { contains: query.search } } },
      {
        receiptsWasteDisposalId: {
          some: { receiptNumber: { contains: query.search } },
        },
      },
    ];
  }

  if (query.status) {
    const st = query.status.toUpperCase();
    if ((WASTE_DISPOSAL_STATUSES as readonly string[]).includes(st)) {
      where.status = st;
    } else if (
      (WASTE_DISPOSAL_PAYMENT_STATUSES as readonly string[]).includes(st)
    ) {
      where.paymentStatus = st;
    } else if (st === 'MENUNGGU_VALIDASI') {
      where.totalAmount = null;
      where.status = { not: 'BATAL' };
    } else {
      throw new AppError(
        'VALIDATION_ERROR',
        `Status pembuangan '${query.status}' tidak dikenali.`,
        400,
        [
          {
            field: 'status',
            message:
              'Gunakan TERCATAT, SELESAI, BATAL, BELUM_BAYAR, LUNAS, atau MENUNGGU_VALIDASI.',
          },
        ]
      );
    }
  }

  if (query.paymentStatus) {
    const ps = query.paymentStatus.toUpperCase();
    if (!(WASTE_DISPOSAL_PAYMENT_STATUSES as readonly string[]).includes(ps)) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Status pembayaran '${query.paymentStatus}' tidak dikenali.`,
        400,
        [
          {
            field: 'paymentStatus',
            message: 'Gunakan BELUM_BAYAR, LUNAS, atau BATAL.',
          },
        ]
      );
    }
    where.paymentStatus = ps;
  }

  if (query.thirdPartyCompanyId) {
    where.thirdPartyCompanyId = UUID_SCHEMA.parse(query.thirdPartyCompanyId);
  }

  if (query.wasteTypeId) {
    where.wasteTypeId = UUID_SCHEMA.parse(query.wasteTypeId);
  }

  const disposedRange = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (disposedRange) {
    where.disposedAt = disposedRange;
  }

  const orderBy = parseSortOrder(
    query.sort,
    WASTE_DISPOSAL_SORT_FIELDS,
    'disposedAt',
    'desc'
  );
  const skip = (query.page - 1) * query.pageSize;

  const [rows, totalItems] = await Promise.all([
    prisma.wasteDisposals.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
      select: WASTE_DISPOSAL_DETAIL_SELECT,
    }),
    prisma.wasteDisposals.count({ where }),
  ]);

  return {
    items: rows.map((row) => formatWasteDisposalOutput(row, actor)),
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
  };
}

export async function createWasteDisposal(
  actor: AuthenticatedUser,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  // BR-06: Petugas pencatat dilarang mengirim/mengubah nilai tarif atau nominal bayar secara manual pada transaksi
  if (typeof rawInput === 'object' && rawInput !== null) {
    const rawRecord = rawInput as Record<string, unknown>;
    for (const forbiddenField of FORBIDDEN_MANUAL_TARIFF_FIELDS) {
      if (
        forbiddenField in rawRecord &&
        rawRecord[forbiddenField] !== undefined
      ) {
        throw new AppError(
          'TARIFF_OVERRIDE_FORBIDDEN',
          `Pelanggaran BR-06: Petugas pencatat tidak diperbolehkan mengisi atau mengubah tarif/pajak secara manual (${forbiddenField}). Sistem menghitung otomatis dari konfigurasi tarif resmi.`,
          422,
          [
            {
              field: forbiddenField,
              message:
                'Nominal tarif dan pajak dihitung otomatis oleh sistem dari konfigurasi tarif resmi.',
            },
          ]
        );
      }
    }
  }

  const input = wasteDisposalCreateSchema.parse(rawInput);

  const company = await prisma.thirdPartyCompanies.findUnique({
    where: { id: input.thirdPartyCompanyId },
    select: { id: true, companyCode: true, name: true, isActive: true },
  });

  if (!company) {
    throw new AppError(
      'NOT_FOUND',
      'Perusahaan pihak ketiga yang dipilih tidak ditemukan.',
      404,
      [{ field: 'thirdPartyCompanyId', message: 'Perusahaan tidak ditemukan.' }]
    );
  }

  if (!company.isActive) {
    throw new AppError(
      'COMPANY_INACTIVE',
      `Perusahaan ${company.name} (${company.companyCode}) berstatus nonaktif.`,
      422,
      [
        {
          field: 'thirdPartyCompanyId',
          message: 'Pilih perusahaan pihak ketiga yang berstatus aktif.',
        },
      ]
    );
  }

  if (input.companyVehicleId) {
    const vehicle = await prisma.companyVehicles.findUnique({
      where: { id: input.companyVehicleId },
      select: {
        id: true,
        thirdPartyCompanyId: true,
        plateNumber: true,
        isActive: true,
      },
    });

    if (!vehicle) {
      throw new AppError(
        'NOT_FOUND',
        'Kendaraan pihak ketiga yang dipilih tidak ditemukan.',
        404,
        [{ field: 'companyVehicleId', message: 'Kendaraan tidak ditemukan.' }]
      );
    }

    if (vehicle.thirdPartyCompanyId !== company.id) {
      throw new AppError(
        'VEHICLE_COMPANY_MISMATCH',
        `Kendaraan ${vehicle.plateNumber} tidak terdaftar di bawah perusahaan ${company.name}.`,
        422,
        [
          {
            field: 'companyVehicleId',
            message:
              'Kendaraan harus milik perusahaan pihak ketiga yang dipilih.',
          },
        ]
      );
    }

    if (!vehicle.isActive) {
      throw new AppError(
        'VEHICLE_INACTIVE',
        `Kendaraan ${vehicle.plateNumber} berstatus nonaktif.`,
        422,
        [{ field: 'companyVehicleId', message: 'Pilih kendaraan yang aktif.' }]
      );
    }
  }

  if (input.wasteTypeId) {
    const wasteType = await prisma.wasteTypes.findUnique({
      where: { id: input.wasteTypeId },
      select: { id: true, code: true, name: true, isActive: true },
    });

    if (!wasteType || !wasteType.isActive) {
      throw new AppError(
        'INVALID_WASTE_TYPE',
        'Jenis limbah yang dipilih tidak ditemukan atau sudah nonaktif.',
        422,
        [{ field: 'wasteTypeId', message: 'Pilih jenis limbah referensi yang aktif.' }]
      );
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    const transactionCode = await generateAtomicTransactionCode(
      tx,
      input.disposedAt
    );

    const activeTariff = await findApplicableActiveThirdPartyTariff(
      tx,
      input.disposedAt
    );

    let resolvedTariffId: string | null = null;
    let baseAmount: bigint | null = null;
    let taxAmount: bigint | null = null;
    let totalAmount: bigint | null = null;

    if (activeTariff && activeTariff.baseAmount !== null) {
      const calc = calculateDisposalAmountsBigInt({
        baseAmount: activeTariff.baseAmount,
        taxPercent: activeTariff.taxPercent,
        calculationBasis: activeTariff.calculationBasis,
        volumeLiter: input.volumeLiter,
      });
      resolvedTariffId = activeTariff.id;
      baseAmount = calc.baseAmount;
      taxAmount = calc.taxAmount;
      totalAmount = calc.totalAmount;
    } else {
      // Masih MENUNGGU_VALIDASI -> transaksi tetap dicatat dengan nominal null dan badge MENUNGGU_VALIDASI
      const waitingTariff = await tx.tariffConfigs.findFirst({
        where: {
          serviceType: 'PIHAK_KETIGA',
          status: 'MENUNGGU_VALIDASI',
        },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      resolvedTariffId = waitingTariff?.id ?? null;
    }

    const saved = await tx.wasteDisposals.create({
      data: {
        transactionCode,
        thirdPartyCompanyId: company.id,
        companyVehicleId: input.companyVehicleId ?? null,
        wasteTypeId: input.wasteTypeId ?? null,
        wasteOrigin: input.wasteOrigin ?? null,
        volumeLiter: input.volumeLiter ?? null,
        tariffConfigId: resolvedTariffId,
        baseAmount,
        taxAmount,
        totalAmount,
        paymentStatus: 'BELUM_BAYAR',
        status: 'TERCATAT',
        disposedAt: input.disposedAt,
        notes: input.notes ?? null,
        createdBy: actor.id,
      },
      select: WASTE_DISPOSAL_DETAIL_SELECT,
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'WASTE_DISPOSAL',
      entityId: saved.id,
      oldValues: null,
      newValues: {
        id: saved.id,
        transactionCode: saved.transactionCode,
        thirdPartyCompanyId: saved.thirdPartyCompanyId,
        companyVehicleId: saved.companyVehicleId,
        wasteTypeId: saved.wasteTypeId,
        volumeLiter: saved.volumeLiter,
        tariffConfigId: saved.tariffConfigId,
        baseAmount: saved.baseAmount,
        taxAmount: saved.taxAmount,
        totalAmount: saved.totalAmount,
        paymentStatus: saved.paymentStatus,
        status: saved.status,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return saved;
  });

  return formatWasteDisposalOutput(created, actor);
}

export async function getWasteDisposalDetail(
  actor: AuthenticatedUser,
  disposalIdParam: string
) {
  const validId = UUID_SCHEMA.parse(disposalIdParam);

  const row = await prisma.wasteDisposals.findUnique({
    where: { id: validId },
    select: WASTE_DISPOSAL_DETAIL_SELECT,
  });

  if (!row) {
    throw new AppError(
      'NOT_FOUND',
      'Data transaksi pembuangan limbah tidak ditemukan.',
      404
    );
  }

  return formatWasteDisposalOutput(row, actor);
}

export async function cancelWasteDisposal(
  actor: AuthenticatedUser,
  disposalIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(disposalIdParam);
  const input = wasteDisposalCancelSchema.parse(rawInput);

  const approver = await prisma.users.findUnique({
    where: { id: input.approvedBy },
    select: {
      id: true,
      username: true,
      fullName: true,
      roleCode: true,
      isActive: true,
    },
  });

  if (!approver || !approver.isActive || approver.roleCode !== 'PENGAWAS') {
    throw new AppError(
      'SUPERVISOR_APPROVAL_REQUIRED',
      'Pembatalan transaksi dan kwitansi wajib disetujui oleh pengguna aktif berperan PENGAWAS (FR-LPK-04).',
      422,
      [
        {
          field: 'approvedBy',
          message: 'Pilih Pengawas aktif sebagai penyetuju pembatalan.',
        },
      ]
    );
  }

  const cancelled = await prisma.$transaction(async (tx) => {
    const existing = await tx.wasteDisposals.findUnique({
      where: { id: validId },
      select: WASTE_DISPOSAL_DETAIL_SELECT,
    });

    if (!existing) {
      throw new AppError(
        'NOT_FOUND',
        'Data transaksi pembuangan limbah tidak ditemukan.',
        404
      );
    }

    if (existing.status === 'BATAL') {
      throw new AppError(
        'ALREADY_CANCELLED',
        `Transaksi ${existing.transactionCode} sudah berstatus BATAL.`,
        422
      );
    }

    const activeReceipts = existing.receiptsWasteDisposalId.filter(
      (r) => r.status === 'AKTIF'
    );

    const now = new Date();
    for (const activeReceipt of activeReceipts) {
      const cancelledReceipt = await tx.receipts.update({
        where: { id: activeReceipt.id },
        data: {
          status: 'BATAL',
          cancelReason: input.reason,
          cancelApprovedBy: approver.id,
          updatedAt: now,
        },
      });

      await writeAuditLog(tx, {
        actorId: actor.id,
        action: 'VOID',
        entityType: 'RECEIPT',
        entityId: activeReceipt.id,
        oldValues: {
          id: activeReceipt.id,
          receiptNumber: activeReceipt.receiptNumber,
          status: activeReceipt.status,
          totalAmount: activeReceipt.totalAmount,
        },
        newValues: {
          id: cancelledReceipt.id,
          receiptNumber: cancelledReceipt.receiptNumber,
          status: cancelledReceipt.status,
          cancelReason: cancelledReceipt.cancelReason,
          cancelApprovedBy: cancelledReceipt.cancelApprovedBy,
          approverUsername: approver.username,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    }

    const updatedDisposal = await tx.wasteDisposals.update({
      where: { id: existing.id },
      data: {
        status: 'BATAL',
        paymentStatus: 'BATAL',
        cancelReason: input.reason,
        cancelApprovedBy: approver.id,
      },
      select: WASTE_DISPOSAL_DETAIL_SELECT,
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'VOID',
      entityType: 'WASTE_DISPOSAL',
      entityId: existing.id,
      oldValues: {
        id: existing.id,
        transactionCode: existing.transactionCode,
        status: existing.status,
        paymentStatus: existing.paymentStatus,
        totalAmount: existing.totalAmount,
      },
      newValues: {
        id: updatedDisposal.id,
        transactionCode: updatedDisposal.transactionCode,
        status: updatedDisposal.status,
        paymentStatus: updatedDisposal.paymentStatus,
        cancelReason: updatedDisposal.cancelReason,
        cancelApprovedBy: updatedDisposal.cancelApprovedBy,
        approverUsername: approver.username,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await createNotificationInTx(tx, {
      userId: approver.id,
      title: `Pembatalan Transaksi ${existing.transactionCode}`,
      message: `Transaksi pembuangan limbah ${existing.transactionCode} telah dibatalkan oleh ${actor.fullName} atas persetujuan Anda. Alasan: ${input.reason}`,
      entityType: 'WASTE_DISPOSAL',
      entityId: existing.id,
    });

    return updatedDisposal;
  });

  return formatWasteDisposalOutput(cancelled, actor);
}

/* ============================================================================
 * 4. PENERBITAN & CETAK KWITANSI (FR-LPK-03, BR-07, NFR-11)
 * ============================================================================ */

const RECEIPT_PRINT_SELECT = {
  id: true,
  receiptNumber: true,
  wasteDisposalId: true,
  issuedBy: true,
  issuedAt: true,
  totalAmount: true,
  status: true,
  cancelReason: true,
  cancelApprovedBy: true,
  reprintCount: true,
  createdAt: true,
  updatedAt: true,
  issuedByRel: {
    select: SAFE_USER_SUMMARY_SELECT,
  },
  cancelApprovedByRel: {
    select: SAFE_USER_SUMMARY_SELECT,
  },
  wasteDisposalRel: {
    select: {
      id: true,
      transactionCode: true,
      wasteOrigin: true,
      volumeLiter: true,
      baseAmount: true,
      taxAmount: true,
      totalAmount: true,
      paymentStatus: true,
      status: true,
      disposedAt: true,
      notes: true,
      cancelReason: true,
      thirdPartyCompanyRel: {
        select: {
          id: true,
          companyCode: true,
          name: true,
          contactPerson: true,
          phoneNumber: true,
          address: true,
        },
      },
      companyVehicleRel: {
        select: {
          id: true,
          plateNumber: true,
          vehicleType: true,
          capacityLiter: true,
        },
      },
      wasteTypeRel: {
        select: {
          id: true,
          code: true,
          name: true,
        },
      },
      tariffConfigRel: {
        select: {
          id: true,
          code: true,
          name: true,
          serviceType: true,
          calculationBasis: true,
          baseAmount: true,
          taxPercent: true,
          status: true,
          sourceDocument: true,
        },
      },
      createdByRel: {
        select: SAFE_USER_SUMMARY_SELECT,
      },
    },
  },
} as const satisfies Prisma.ReceiptsSelect;

type ReceiptPrintPayloadRow = Prisma.ReceiptsGetPayload<{
  select: typeof RECEIPT_PRINT_SELECT;
}>;

function buildReceiptPrintOutput(
  receipt: ReceiptPrintPayloadRow,
  actor: AuthenticatedUser
) {
  const isCopy = receipt.reprintCount > 0;
  const copyLabel = isCopy ? 'SALINAN' : 'ASLI';
  const formattedCompany = formatCompanyRecord(
    receipt.wasteDisposalRel.thirdPartyCompanyRel,
    actor
  );

  return {
    ...receipt,
    isCopy,
    copyLabel,
    templateNotice: RECEIPT_TEMPLATE_NOTICE,
    printedAt: new Date(),
    printedBy: {
      id: actor.id,
      username: actor.username,
      fullName: actor.fullName,
      roleCode: actor.roleCode,
    },
    wasteDisposalRel: {
      ...receipt.wasteDisposalRel,
      thirdPartyCompanyRel: formattedCompany,
    },
  };
}

export interface IssueReceiptInternalOptions {
  /**
   * Hook pengujian atomisitas transaksi NFR-11 (mensimulasikan kegagalan di tengah transaksi
   * setelah status pembuangan berubah ke LUNAS/SELESAI sebelum commit).
   */
  beforeCommitTestHook?: (tx: PrismaTransactionClient) => Promise<void>;
}

export async function issueWasteDisposalReceipt(
  actor: AuthenticatedUser,
  disposalIdParam: string,
  meta: ClientRequestMeta,
  internalOptions?: IssueReceiptInternalOptions
) {
  const disposalId = UUID_SCHEMA.parse(disposalIdParam);

  const createdReceipt = await prisma.$transaction(async (tx) => {
    const issuedAt = new Date();
    // Kunci urutan penomoran kwitansi sejak awal transaksi agar anti-race-condition (BR-07)
    const receiptNumber = await generateAtomicReceiptNumber(tx, issuedAt);

    const disposal = await tx.wasteDisposals.findUnique({
      where: { id: disposalId },
      select: {
        id: true,
        transactionCode: true,
        baseAmount: true,
        taxAmount: true,
        totalAmount: true,
        paymentStatus: true,
        status: true,
        tariffConfigRel: {
          select: {
            id: true,
            code: true,
            status: true,
          },
        },
        receiptsWasteDisposalId: {
          where: { status: 'AKTIF' },
          select: {
            id: true,
            receiptNumber: true,
          },
        },
      },
    });

    if (!disposal) {
      throw new AppError(
        'NOT_FOUND',
        'Data transaksi pembuangan limbah tidak ditemukan.',
        404
      );
    }

    if (disposal.status === 'BATAL' || disposal.paymentStatus === 'BATAL') {
      throw new AppError(
        'DISPOSAL_CANCELLED',
        `Kwitansi tidak dapat diterbitkan karena transaksi ${disposal.transactionCode} telah dibatalkan.`,
        422
      );
    }

    if (disposal.receiptsWasteDisposalId.length > 0) {
      const existingNo = disposal.receiptsWasteDisposalId[0]?.receiptNumber;
      throw new AppError(
        'RECEIPT_ALREADY_ISSUED',
        `Kwitansi aktif (${existingNo}) sudah diterbitkan untuk transaksi ${disposal.transactionCode}. Gunakan fitur cetak ulang untuk menerbitkan salinan.`,
        409
      );
    }

    if (disposal.totalAmount === null || disposal.baseAmount === null) {
      throw new AppError(
        'TARIFF_AWAITING_VALIDATION',
        `Kwitansi belum dapat diterbitkan untuk transaksi ${disposal.transactionCode} karena konfigurasi tarif resmi masih berstatus MENUNGGU_VALIDASI. Hubungi Admin Sistem untuk mengaktifkan tarif resmi.`,
        422
      );
    }

    // 1. Perbarui status pembayaran & penyelesaian transaksi pembuangan terlebih dahulu
    await tx.wasteDisposals.update({
      where: { id: disposal.id },
      data: {
        paymentStatus: 'LUNAS',
        status: 'SELESAI',
      },
    });

    // Hook uji simulasi kegagalan di tengah transaksi (TC-NFR-011)
    if (internalOptions?.beforeCommitTestHook) {
      await internalOptions.beforeCommitTestHook(tx);
    }

    // 2. Buat baris kwitansi resmi bernomor urut unik
    const receipt = await tx.receipts.create({
      data: {
        receiptNumber,
        wasteDisposalId: disposal.id,
        issuedBy: actor.id,
        issuedAt,
        totalAmount: disposal.totalAmount,
        status: 'AKTIF',
        reprintCount: 0,
      },
      select: RECEIPT_PRINT_SELECT,
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'RECEIPT',
      entityId: receipt.id,
      oldValues: null,
      newValues: {
        id: receipt.id,
        receiptNumber: receipt.receiptNumber,
        wasteDisposalId: receipt.wasteDisposalId,
        transactionCode: disposal.transactionCode,
        totalAmount: receipt.totalAmount,
        status: receipt.status,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'WASTE_DISPOSAL',
      entityId: disposal.id,
      oldValues: {
        paymentStatus: disposal.paymentStatus,
        status: disposal.status,
      },
      newValues: {
        paymentStatus: 'LUNAS',
        status: 'SELESAI',
        receiptNumber: receipt.receiptNumber,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return receipt;
  });

  return buildReceiptPrintOutput(createdReceipt, actor);
}

/**
 * GET /api/receipts/{id}/print:
 * Menginkremen reprintCount secara atomik dan menandai kwitansi sebagai SALINAN (reprintCount > 0).
 */
export async function getReceiptForPrintAndIncrement(
  actor: AuthenticatedUser,
  receiptIdParam: string,
  meta: ClientRequestMeta
) {
  const receiptId = UUID_SCHEMA.parse(receiptIdParam);

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.receipts.findUnique({
      where: { id: receiptId },
      select: {
        id: true,
        receiptNumber: true,
        status: true,
        reprintCount: true,
      },
    });

    if (!existing) {
      throw new AppError('NOT_FOUND', 'Data kwitansi tidak ditemukan.', 404);
    }

    if (existing.status === 'BATAL') {
      throw new AppError(
        'RECEIPT_CANCELLED',
        `Kwitansi ${existing.receiptNumber} berstatus BATAL dan tidak dapat dicetak ulang sebagai bukti pembayaran sah.`,
        422
      );
    }

    const incremented = await tx.receipts.update({
      where: { id: existing.id },
      data: {
        reprintCount: { increment: 1 },
      },
      select: RECEIPT_PRINT_SELECT,
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'RECEIPT',
      entityId: existing.id,
      oldValues: {
        receiptNumber: existing.receiptNumber,
        reprintCount: existing.reprintCount,
      },
      newValues: {
        receiptNumber: incremented.receiptNumber,
        reprintCount: incremented.reprintCount,
        copyLabel: 'SALINAN',
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return incremented;
  });

  return buildReceiptPrintOutput(updated, actor);
}

/**
 * Membaca data kwitansi untuk halaman cetak /limbah-pihak-ketiga/kwitansi/[id] tanpa mutasi otomatis,
 * sehingga cetakan perdana (reprintCount === 0) tampil sebagai ASLI dan cetakan ulang (reprintCount > 0) tampil sebagai SALINAN.
 */
export async function getReceiptViewForPage(
  actor: AuthenticatedUser,
  receiptIdParam: string
) {
  const receiptId = UUID_SCHEMA.parse(receiptIdParam);

  const receipt = await prisma.receipts.findUnique({
    where: { id: receiptId },
    select: RECEIPT_PRINT_SELECT,
  });

  if (!receipt) {
    throw new AppError('NOT_FOUND', 'Data kwitansi tidak ditemukan.', 404);
  }

  return buildReceiptPrintOutput(receipt, actor);
}

/* ============================================================================
 * 5. REKAP PENERIMAAN HARIAN & BULANAN (FR-LPK-05)
 * ============================================================================ */

export interface WasteDisposalRecapRange {
  dateFrom: string;
  dateTo: string;
}

export function parseRecapDateRange(
  requestOrUrl: Request | URL
): WasteDisposalRecapRange {
  const url =
    requestOrUrl instanceof URL ? requestOrUrl : new URL(requestOrUrl.url);
  const dateFrom = (url.searchParams.get('dateFrom') ?? '').trim();
  const dateTo = (url.searchParams.get('dateTo') ?? '').trim();

  if (dateFrom && !ISO_DATE_ONLY_REGEX.test(dateFrom)) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Format dateFrom harus YYYY-MM-DD.',
      400,
      [{ field: 'dateFrom', message: 'Format tanggal harus YYYY-MM-DD.' }]
    );
  }

  if (dateTo && !ISO_DATE_ONLY_REGEX.test(dateTo)) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Format dateTo harus YYYY-MM-DD.',
      400,
      [{ field: 'dateTo', message: 'Format tanggal harus YYYY-MM-DD.' }]
    );
  }

  if (dateFrom && dateTo && dateFrom > dateTo) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Rentang tanggal tidak valid: dateFrom tidak boleh melebihi dateTo.',
      400,
      [
        {
          field: 'dateFrom',
          message: 'Tanggal awal tidak boleh melebihi tanggal akhir.',
        },
      ]
    );
  }

  return { dateFrom, dateTo };
}

function toWibDayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function toWibMonthKey(date: Date): string {
  return toWibDayKey(date).slice(0, 7);
}

interface MutableRecapBucket {
  transactionCount: number;
  volumeScaled4: bigint;
  baseAmount: bigint;
  taxAmount: bigint;
  billedAmount: bigint;
  activeReceiptCount: number;
  revenueAmount: bigint;
  unpaidCount: number;
  awaitingValidationCount: number;
}

function createEmptyBucket(): MutableRecapBucket {
  return {
    transactionCount: 0,
    volumeScaled4: 0n,
    baseAmount: 0n,
    taxAmount: 0n,
    billedAmount: 0n,
    activeReceiptCount: 0,
    revenueAmount: 0n,
    unpaidCount: 0,
    awaitingValidationCount: 0,
  };
}

function finalizeBucket(bucket: MutableRecapBucket) {
  return {
    transactionCount: bucket.transactionCount,
    totalVolumeLiter: scaledBigInt4ToNumber(bucket.volumeScaled4),
    totalBaseAmount: bucket.baseAmount,
    totalTaxAmount: bucket.taxAmount,
    totalBilledAmount: bucket.billedAmount,
    activeReceiptCount: bucket.activeReceiptCount,
    totalRevenueAmount: bucket.revenueAmount,
    unpaidCount: bucket.unpaidCount,
    awaitingValidationCount: bucket.awaitingValidationCount,
  };
}

export async function getWasteDisposalsRecap(
  _actor: AuthenticatedUser,
  range: WasteDisposalRecapRange
) {
  const dateFilter = buildDateRangeFilter(range.dateFrom, range.dateTo);

  const [validDisposals, activeTariffCount] = await Promise.all([
    prisma.wasteDisposals.findMany({
      where: {
        // FR-LPK-04: Transaksi BATAL wajib dikecualikan dari rekap penerimaan
        status: { not: 'BATAL' },
        ...(dateFilter ? { disposedAt: dateFilter } : {}),
      },
      orderBy: { disposedAt: 'asc' },
      select: {
        id: true,
        transactionCode: true,
        thirdPartyCompanyId: true,
        wasteTypeId: true,
        volumeLiter: true,
        baseAmount: true,
        taxAmount: true,
        totalAmount: true,
        paymentStatus: true,
        status: true,
        disposedAt: true,
        thirdPartyCompanyRel: {
          select: {
            id: true,
            companyCode: true,
            name: true,
          },
        },
        wasteTypeRel: {
          select: {
            id: true,
            code: true,
            name: true,
          },
        },
        receiptsWasteDisposalId: {
          where: { status: 'AKTIF' },
          select: {
            id: true,
            receiptNumber: true,
            totalAmount: true,
          },
        },
      },
    }),
    prisma.tariffConfigs.count({
      where: {
        serviceType: 'PIHAK_KETIGA',
        status: 'AKTIF',
        baseAmount: { not: null },
      },
    }),
  ]);

  const totalsBucket = createEmptyBucket();
  const dailyMap = new Map<string, MutableRecapBucket>();
  const monthlyMap = new Map<string, MutableRecapBucket>();
  const companyMap = new Map<
    string,
    {
      companyId: string;
      companyCode: string;
      companyName: string;
      bucket: MutableRecapBucket;
    }
  >();
  const wasteTypeMap = new Map<
    string,
    {
      wasteTypeId: string | null;
      wasteTypeCode: string;
      wasteTypeName: string;
      bucket: MutableRecapBucket;
    }
  >();

  function accumulate(
    target: MutableRecapBucket,
    row: (typeof validDisposals)[number]
  ) {
    target.transactionCount += 1;
    target.volumeScaled4 += parseDecimalToScaledBigInt(row.volumeLiter, 4);

    if (row.totalAmount === null) {
      target.awaitingValidationCount += 1;
    } else {
      target.baseAmount += row.baseAmount ?? 0n;
      target.taxAmount += row.taxAmount ?? 0n;
      target.billedAmount += row.totalAmount;
    }

    const activeReceipt = row.receiptsWasteDisposalId[0] ?? null;
    if (activeReceipt) {
      target.activeReceiptCount += 1;
      target.revenueAmount += activeReceipt.totalAmount ?? row.totalAmount ?? 0n;
    } else {
      target.unpaidCount += 1;
    }
  }

  for (const row of validDisposals) {
    accumulate(totalsBucket, row);

    const dayKey = toWibDayKey(row.disposedAt);
    let dayBucket = dailyMap.get(dayKey);
    if (!dayBucket) {
      dayBucket = createEmptyBucket();
      dailyMap.set(dayKey, dayBucket);
    }
    accumulate(dayBucket, row);

    const monthKey = toWibMonthKey(row.disposedAt);
    let monthBucket = monthlyMap.get(monthKey);
    if (!monthBucket) {
      monthBucket = createEmptyBucket();
      monthlyMap.set(monthKey, monthBucket);
    }
    accumulate(monthBucket, row);

    const compKey = row.thirdPartyCompanyId;
    let compEntry = companyMap.get(compKey);
    if (!compEntry) {
      compEntry = {
        companyId: row.thirdPartyCompanyRel.id,
        companyCode: row.thirdPartyCompanyRel.companyCode,
        companyName: row.thirdPartyCompanyRel.name,
        bucket: createEmptyBucket(),
      };
      companyMap.set(compKey, compEntry);
    }
    accumulate(compEntry.bucket, row);

    const wtKey = row.wasteTypeId ?? 'TANPA_JENIS';
    let wtEntry = wasteTypeMap.get(wtKey);
    if (!wtEntry) {
      wtEntry = {
        wasteTypeId: row.wasteTypeRel?.id ?? null,
        wasteTypeCode: row.wasteTypeRel?.code ?? 'BELUM_DITETAPKAN',
        wasteTypeName: row.wasteTypeRel?.name ?? 'Belum Ditetapkan',
        bucket: createEmptyBucket(),
      };
      wasteTypeMap.set(wtKey, wtEntry);
    }
    accumulate(wtEntry.bucket, row);
  }

  const dailyRecap = Array.from(dailyMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, bucket]) => ({
      date,
      ...finalizeBucket(bucket),
    }));

  const monthlyRecap = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([month, bucket]) => ({
      month,
      ...finalizeBucket(bucket),
    }));

  const byCompany = Array.from(companyMap.values())
    .map((entry) => ({
      companyId: entry.companyId,
      companyCode: entry.companyCode,
      companyName: entry.companyName,
      ...finalizeBucket(entry.bucket),
    }))
    .sort((a, b) => b.transactionCount - a.transactionCount);

  const byWasteType = Array.from(wasteTypeMap.values())
    .map((entry) => ({
      wasteTypeId: entry.wasteTypeId,
      wasteTypeCode: entry.wasteTypeCode,
      wasteTypeName: entry.wasteTypeName,
      ...finalizeBucket(entry.bucket),
    }))
    .sort((a, b) => b.transactionCount - a.transactionCount);

  return {
    period: {
      dateFrom: range.dateFrom || null,
      dateTo: range.dateTo || null,
    },
    tariffStatus:
      activeTariffCount > 0
        ? ('AKTIF' as const)
        : ('MENUNGGU_VALIDASI' as const),
    totals: finalizeBucket(totalsBucket),
    dailyRecap,
    monthlyRecap,
    byCompany,
    byWasteType,
  };
}
