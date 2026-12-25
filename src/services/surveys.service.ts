import ExcelJS from 'exceljs';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma, type PrismaTransactionClient } from '@/lib/prisma';
import { AppError } from '@/lib/api-response';
import {
  applyPiiMasking,
  canViewFullPii,
  maskAddress,
  maskIdentityNumber,
  maskPhoneNumber,
} from '@/lib/pii';
import type { AuthenticatedUser } from '@/lib/rbac';
import { writeAuditLog, type ClientRequestMeta } from '@/lib/audit';
import {
  buildDateRangeFilter,
  parseSortOrder,
  type ListQueryParams,
} from '@/lib/pagination';
import { assertActiveMasterCustomer } from '@/services/customers.service';
import { createNotificationInTx } from '@/services/notifications.service';

export const SURVEY_STATUSES = [
  'DRAF',
  'DIKIRIM',
  'DIPERIKSA',
  'DITERIMA',
  'DITOLAK',
  'SURVEI_ULANG',
] as const;
export type SurveyStatus = (typeof SURVEY_STATUSES)[number];

export const SURVEY_SUBMIT_STATUSES = ['DRAF', 'DIKIRIM'] as const;
export const SURVEY_REVIEW_DECISIONS = [
  'DITERIMA',
  'DITOLAK',
  'SURVEI_ULANG',
] as const;
export type SurveyReviewDecision = (typeof SURVEY_REVIEW_DECISIONS)[number];

export const SURVEY_SOURCE_SYSTEMS = ['SISTEM', 'MWATER', 'EXCEL'] as const;
export type SurveySourceSystem = (typeof SURVEY_SOURCE_SYSTEMS)[number];

const ISO_DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const CLIENT_DRAFT_REF_PREFIX = 'CLIENT_DRAFT:';

const UUID_SCHEMA = z
  .string({ required_error: 'ID wajib diisi.' })
  .trim()
  .uuid('Format ID harus berupa UUID yang sah.');

const SAFE_USER_SUMMARY_SELECT = {
  id: true,
  username: true,
  fullName: true,
  roleCode: true,
} as const;

const CUSTOMER_SUMMARY_SELECT = {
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
  isActive: true,
  serviceAreaRel: {
    select: {
      id: true,
      code: true,
      name: true,
    },
  },
} as const;

const SURVEY_DETAIL_SELECT = {
  id: true,
  surveyCode: true,
  customerId: true,
  surveyorId: true,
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
  reviewerId: true,
  reviewedAt: true,
  reviewNotes: true,
  sourceSystem: true,
  sourceReference: true,
  createdAt: true,
  updatedAt: true,
  customerRel: {
    select: CUSTOMER_SUMMARY_SELECT,
  },
  surveyorRel: {
    select: SAFE_USER_SUMMARY_SELECT,
  },
  reviewerRel: {
    select: SAFE_USER_SUMMARY_SELECT,
  },
} as const satisfies Prisma.CustomerSurveysSelect;

type SurveyPayloadRow = Prisma.CustomerSurveysGetPayload<{
  select: typeof SURVEY_DETAIL_SELECT;
}>;

const optionalStringToNull = (maxLen: number, label: string) =>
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

const latitudeSchema = z
  .union([
    z.coerce
      .number({
        invalid_type_error: 'Koordinat lintang (latitude) harus berupa angka.',
      })
      .min(-90, 'Koordinat lintang (latitude) minimal -90.')
      .max(90, 'Koordinat lintang (latitude) maksimal 90.')
      .transform((v) => Number(v.toFixed(7))),
    z.null(),
  ])
  .optional();

const longitudeSchema = z
  .union([
    z.coerce
      .number({
        invalid_type_error: 'Koordinat bujur (longitude) harus berupa angka.',
      })
      .min(-180, 'Koordinat bujur (longitude) minimal -180.')
      .max(180, 'Koordinat bujur (longitude) maksimal 180.')
      .transform((v) => Number(v.toFixed(7))),
    z.null(),
  ])
  .optional();

const optionalDateOnlySchema = (label: string) =>
  z
    .union([
      z
        .string({ invalid_type_error: `${label} harus berupa tanggal YYYY-MM-DD.` })
        .trim()
        .refine((v) => v === '' || ISO_DATE_ONLY_REGEX.test(v), {
          message: `Format ${label} harus YYYY-MM-DD.`,
        }),
      z.null(),
    ])
    .optional()
    .transform((v) => {
      if (v === undefined) return undefined;
      if (v === '' || v === null) return null;
      return new Date(`${v}T00:00:00.000Z`);
    });

export const surveyCreateSchema = z
  .object({
    customerId: z
      .union([
        z.string().trim().uuid('Format ID calon pelanggan (customerId) tidak valid.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    // Kolom opsional pembuatan data induk CALON pelanggan baru langsung dari lapangan
    candidateFullName: optionalStringToNull(255, 'Nama calon pelanggan'),
    candidateIdentityNumber: optionalStringToNull(100, 'NIK calon pelanggan'),
    candidatePhoneNumber: z
      .union([
        z
          .string()
          .trim()
          .min(6, 'Nomor telepon calon pelanggan minimal 6 karakter.')
          .max(100, 'Nomor telepon calon pelanggan maksimal 100 karakter.')
          .regex(
            /^[0-9+() -]+$/,
            'Nomor telepon hanya boleh memuat angka, spasi, tanda tambah, atau tanda hubung.'
          ),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    candidateAddress: optionalStringToNull(2000, 'Alamat calon pelanggan'),
    candidateServiceAreaId: z
      .union([
        z.string().trim().uuid('Format wilayah layanan tidak valid.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    clientDraftId: z
      .union([
        z.string().trim().uuid('Format clientDraftId harus berupa UUID yang sah.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    status: z.enum(SURVEY_SUBMIT_STATUSES, {
      errorMap: () => ({
        message: 'Status pengiriman survei wajib DRAF atau DIKIRIM.',
      }),
    }),
    surveyDate: z
      .union([
        z
          .string()
          .trim()
          .refine((v) => v === '' || !Number.isNaN(Date.parse(v)), {
            message: 'Format tanggal survei tidak valid.',
          }),
        z.null(),
      ])
      .optional()
      .transform((v) => (v ? new Date(v) : new Date())),
    houseCondition: optionalStringToNull(2000, 'Kondisi rumah'),
    septicTankCondition: optionalStringToNull(2000, 'Kondisi tangki septik'),
    septicTankCapacityLiter: z
      .union([
        z.coerce
          .number({
            invalid_type_error:
              'Kapasitas tangki septik (liter) harus berupa angka.',
          })
          .positive('Kapasitas tangki septik harus lebih besar dari 0 liter.')
          .max(100000, 'Kapasitas tangki septik melebihi batas wajar.'),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === undefined ? null : v)),
    lastDesludgingDate: optionalDateOnlySchema('Tanggal penyedotan terakhir'),
    willingToSubscribe: z
      .union([
        z.boolean({
          invalid_type_error: 'Kesediaan berlangganan harus berupa boolean.',
        }),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === undefined ? null : v)),
    latitude: latitudeSchema,
    longitude: longitudeSchema,
    conclusion: optionalStringToNull(2000, 'Kesimpulan survei'),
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

    if (val.candidateFullName && !val.candidateAddress) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['candidateAddress'],
        message:
          'Alamat lengkap calon pelanggan wajib diisi apabila mendaftarkan calon pelanggan baru.',
      });
    }

    if (
      val.candidateAddress &&
      val.candidateAddress.length < 5 &&
      val.candidateFullName
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['candidateAddress'],
        message: 'Alamat calon pelanggan minimal 5 karakter.',
      });
    }
  });

export const surveyUpdateSchema = z
  .object({
    customerId: z
      .union([
        z.string().trim().uuid('Format ID pelanggan tidak valid.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    candidateFullName: optionalStringToNull(255, 'Nama calon pelanggan'),
    candidateIdentityNumber: optionalStringToNull(100, 'NIK calon pelanggan'),
    candidatePhoneNumber: z
      .union([
        z
          .string()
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
    candidateAddress: optionalStringToNull(2000, 'Alamat calon pelanggan'),
    candidateServiceAreaId: z
      .union([
        z.string().trim().uuid('Format wilayah layanan tidak valid.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    clientDraftId: z
      .union([
        z.string().trim().uuid('Format clientDraftId tidak valid.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    status: z
      .enum(['DRAF', 'DIKIRIM', 'DIPERIKSA'] as const, {
        errorMap: () => ({
          message: 'Status pembaruan survei harus DRAF, DIKIRIM, atau DIPERIKSA.',
        }),
      })
      .optional(),
    houseCondition: z
      .union([z.string().trim().max(2000), z.null()])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    septicTankCondition: z
      .union([z.string().trim().max(2000), z.null()])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    septicTankCapacityLiter: z
      .union([
        z.coerce
          .number({ invalid_type_error: 'Kapasitas liter harus berupa angka.' })
          .positive('Kapasitas tangki septik harus lebih besar dari 0 liter.')
          .max(100000, 'Kapasitas tangki septik melebihi batas wajar.'),
        z.null(),
      ])
      .optional(),
    lastDesludgingDate: optionalDateOnlySchema('Tanggal penyedotan terakhir'),
    willingToSubscribe: z.union([z.boolean(), z.null()]).optional(),
    latitude: latitudeSchema,
    longitude: longitudeSchema,
    conclusion: z
      .union([z.string().trim().max(2000), z.null()])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    surveyorId: z
      .string()
      .trim()
      .uuid('Format ID surveyor tidak valid.')
      .optional(),
  })
  .superRefine((val, ctx) => {
    const latSent = val.latitude !== undefined;
    const lngSent = val.longitude !== undefined;
    if (latSent || lngSent) {
      const bothNum =
        typeof val.latitude === 'number' && typeof val.longitude === 'number';
      const bothNull = val.latitude === null && val.longitude === null;
      if (!bothNum && !bothNull) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [latSent ? 'longitude' : 'latitude'],
          message:
            'Pembaruan koordinat wajib menyertakan pasangan latitude dan longitude.',
        });
      }
    }
  });

export const surveyReviewSchema = z
  .object({
    decision: z.enum(SURVEY_REVIEW_DECISIONS, {
      errorMap: () => ({
        message:
          'Keputusan pemeriksaan survei wajib DITERIMA, DITOLAK, atau SURVEI_ULANG.',
      }),
    }),
    reviewNotes: z
      .union([
        z
          .string({ invalid_type_error: 'Catatan pemeriksaan harus berupa teks.' })
          .trim()
          .max(2000, 'Catatan pemeriksaan maksimal 2000 karakter.'),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    assignedSurveyorId: z
      .union([
        z.string().trim().uuid('Format ID surveyor penugasan ulang tidak valid.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
  })
  .superRefine((val, ctx) => {
    if (
      (val.decision === 'DITOLAK' || val.decision === 'SURVEI_ULANG') &&
      (!val.reviewNotes || val.reviewNotes.length < 5)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reviewNotes'],
        message:
          'Catatan pemeriksaan (reviewNotes) wajib diisi minimal 5 karakter untuk keputusan DITOLAK atau SURVEI_ULANG.',
      });
    }
  });

async function acquireSequenceLock(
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
      THROW 50002, 'Gagal memperoleh kunci urutan nomor dokumen survei.', 1;
    END
  `;
}

async function generateAtomicSurveyCode(
  tx: PrismaTransactionClient,
  surveyDate: Date
): Promise<string> {
  await acquireSequenceLock(tx, 'simpal_survey_code_seq');
  const year = surveyDate.getFullYear();
  const prefix = `SRV-${year}-`;

  const latest = await tx.customerSurveys.findFirst({
    where: { surveyCode: { startsWith: prefix } },
    orderBy: { surveyCode: 'desc' },
    select: { surveyCode: true },
  });

  let nextSeq = 1;
  if (latest?.surveyCode) {
    const parsed = Number.parseInt(
      latest.surveyCode.slice(prefix.length),
      10
    );
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextSeq = parsed + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

async function generateAtomicCandidateCodeInTx(
  tx: PrismaTransactionClient
): Promise<string> {
  await acquireSequenceLock(tx, 'simpal_customer_code_seq');
  const year = new Date().getFullYear();
  const prefix = `PLG-${year}-`;

  const latest = await tx.customers.findFirst({
    where: { customerCode: { startsWith: prefix } },
    orderBy: { customerCode: 'desc' },
    select: { customerCode: true },
  });

  let nextSeq = 1;
  if (latest?.customerCode) {
    const parsed = Number.parseInt(
      latest.customerCode.slice(prefix.length),
      10
    );
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextSeq = parsed + 1;
    }
  }

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = `${prefix}${String(nextSeq + attempt).padStart(4, '0')}`;
    const exists = await tx.customers.findUnique({
      where: { customerCode: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
  }

  return `${prefix}${Date.now().toString().slice(-6)}`;
}

async function createInlineCandidateCustomerInTx(
  tx: PrismaTransactionClient,
  actorId: string,
  params: {
    fullName: string;
    identityNumber?: string | null;
    phoneNumber?: string | null;
    address: string;
    serviceAreaId?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    septicTankInfo?: string | null;
  }
): Promise<string> {
  // Bila NIK sama persis dengan pelanggan aktif yang sudah ada, hubungkan ke data induk tersebut (BR-01)
  if (params.identityNumber) {
    const existingByNik = await tx.customers.findFirst({
      where: {
        identityNumber: params.identityNumber,
        isActive: true,
        customerStatus: { not: 'NONAKTIF' },
      },
      select: { id: true },
    });
    if (existingByNik) {
      return existingByNik.id;
    }
  }

  const customerCode = await generateAtomicCandidateCodeInTx(tx);
  const created = await tx.customers.create({
    data: {
      customerCode,
      fullName: params.fullName.trim(),
      identityNumber: params.identityNumber ?? null,
      phoneNumber: params.phoneNumber ?? null,
      address: params.address.trim(),
      serviceAreaId: params.serviceAreaId ?? null,
      latitude: params.latitude ?? null,
      longitude: params.longitude ?? null,
      customerStatus: 'CALON',
      septicTankInfo: params.septicTankInfo ?? null,
      isActive: true,
      createdBy: actorId,
      updatedBy: actorId,
    },
    select: { id: true },
  });

  if (
    params.latitude !== undefined &&
    params.latitude !== null &&
    params.longitude !== undefined &&
    params.longitude !== null
  ) {
    await tx.$executeRaw`
      UPDATE dbo.customers
      SET location = geography::Point(CAST(${params.latitude} AS float), CAST(${params.longitude} AS float), 4326)
      WHERE id = CAST(${created.id} AS uniqueidentifier)
    `;
  }

  return created.id;
}

function formatSurveyRow(
  row: SurveyPayloadRow,
  actor: AuthenticatedUser,
  attachments: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: bigint;
    createdAt: Date;
  }> = []
) {
  const isAssignedSurveyor =
    actor.roleCode === 'SURVEYOR' && row.surveyorId === actor.id;
  const fullPii = canViewFullPii(actor.roleCode, {
    isAssignedTask: isAssignedSurveyor,
  });

  const maskedCustomer = row.customerRel
    ? {
        ...applyPiiMasking(row.customerRel, actor.roleCode, {
          isAssignedTask: isAssignedSurveyor,
        }),
        piiMasked: !fullPii,
      }
    : null;

  const canFollowUpToCustomerConversion = Boolean(
    row.status === 'DITERIMA' &&
      row.willingToSubscribe === true &&
      row.customerRel &&
      row.customerRel.isActive &&
      row.customerRel.customerStatus === 'CALON'
  );

  return {
    ...row,
    customerRel: maskedCustomer,
    attachments: attachments.map((att) => ({
      ...att,
      downloadUrl: `/api/attachments/${att.id}`,
    })),
    canFollowUpToCustomerConversion,
  };
}

async function notifySupervisorsOnSurveySubmitted(
  tx: PrismaTransactionClient,
  survey: { id: string; surveyCode: string },
  actorFullName: string
) {
  const supervisors = await tx.users.findMany({
    where: { isActive: true, roleCode: 'PENGAWAS' },
    select: { id: true },
  });

  for (const sup of supervisors) {
    await createNotificationInTx(tx, {
      userId: sup.id,
      title: `Hasil Survei Baru ${survey.surveyCode}`,
      message: `Surveyor ${actorFullName} telah mengirim hasil survei ${survey.surveyCode} untuk diperiksa.`,
      entityType: 'SURVEY',
      entityId: survey.id,
    });
  }
}

/* ============================================================================
 * 1. DAFTAR, BUAT, RINCIAN, UBAH & PERIKSA SURVEI (FR-SRV-01..04, FR-SRV-06)
 * ============================================================================ */

const SURVEY_SORT_FIELDS = [
  'surveyDate',
  'surveyCode',
  'status',
  'createdAt',
  'reviewedAt',
] as const;

export interface SurveyListFilter extends ListQueryParams {
  sourceSystem?: string;
  willingToSubscribe?: string;
  customerId?: string;
}

export async function listSurveys(
  actor: AuthenticatedUser,
  query: SurveyListFilter
) {
  const where: Prisma.CustomerSurveysWhereInput = {};

  if (actor.roleCode === 'SURVEYOR') {
    // Surveyor terbatas hanya melihat tugas/draf survei miliknya sendiri
    where.surveyorId = actor.id;
  } else {
    // GUARDRAIL FR-SRV-06: Draf (status = 'DRAF') TIDAK BOLEH muncul di antrean pemeriksaan PENGAWAS / peran lain!
    where.status = { not: 'DRAF' };
  }

  if (query.status) {
    const st = query.status.toUpperCase();
    if (!(SURVEY_STATUSES as readonly string[]).includes(st)) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Status survei '${query.status}' tidak dikenali.`,
        400,
        [
          {
            field: 'status',
            message: `Gunakan salah satu dari: ${SURVEY_STATUSES.join(', ')}.`,
          },
        ]
      );
    }

    if (st === 'DRAF' && actor.roleCode !== 'SURVEYOR') {
      // Non-surveyor tidak pernah boleh melihat DRAF meskipun menyaring status=DRAF
      return {
        items: [],
        page: query.page,
        pageSize: query.pageSize,
        totalItems: 0,
      };
    }

    where.status = st;
  }

  if (query.sourceSystem) {
    const src = query.sourceSystem.toUpperCase();
    if (!(SURVEY_SOURCE_SYSTEMS as readonly string[]).includes(src)) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Sumber data survei '${query.sourceSystem}' tidak dikenali.`,
        400,
        [
          {
            field: 'sourceSystem',
            message: `Gunakan salah satu dari: ${SURVEY_SOURCE_SYSTEMS.join(', ')}.`,
          },
        ]
      );
    }
    where.sourceSystem = src;
  }

  if (
    query.willingToSubscribe === 'true' ||
    query.willingToSubscribe === 'false'
  ) {
    where.willingToSubscribe = query.willingToSubscribe === 'true';
  }

  if (query.customerId) {
    where.customerId = UUID_SCHEMA.parse(query.customerId);
  }

  if (query.search) {
    where.OR = [
      { surveyCode: { contains: query.search } },
      { houseCondition: { contains: query.search } },
      { septicTankCondition: { contains: query.search } },
      { conclusion: { contains: query.search } },
      { sourceReference: { contains: query.search } },
      { customerRel: { customerCode: { contains: query.search } } },
      { customerRel: { fullName: { contains: query.search } } },
    ];
  }

  const surveyDateRange = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (surveyDateRange) {
    where.surveyDate = surveyDateRange;
  }

  const orderBy = parseSortOrder(
    query.sort,
    SURVEY_SORT_FIELDS,
    'surveyDate',
    'desc'
  );
  const skip = (query.page - 1) * query.pageSize;

  const [rows, totalItems] = await Promise.all([
    prisma.customerSurveys.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
      select: SURVEY_DETAIL_SELECT,
    }),
    prisma.customerSurveys.count({ where }),
  ]);

  const surveyIds = rows.map((r) => r.id);
  const attachments =
    surveyIds.length > 0
      ? await prisma.attachments.findMany({
          where: {
            entityType: 'SURVEY',
            entityId: { in: surveyIds },
            isActive: true,
          },
          orderBy: { createdAt: 'asc' },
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

  const attMap = new Map<
    string,
    Array<{
      id: string;
      fileName: string;
      mimeType: string;
      fileSizeBytes: bigint;
      createdAt: Date;
    }>
  >();

  for (const att of attachments) {
    const bucket = attMap.get(att.entityId) ?? [];
    bucket.push(att);
    attMap.set(att.entityId, bucket);
  }

  return {
    items: rows.map((row) =>
      formatSurveyRow(row, actor, attMap.get(row.id) ?? [])
    ),
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
  };
}

export async function createSurvey(
  actor: AuthenticatedUser,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const input = surveyCreateSchema.parse(rawInput);

  const clientDraftRef = input.clientDraftId
    ? `${CLIENT_DRAFT_REF_PREFIX}${input.clientDraftId}`
    : null;

  const result = await prisma.$transaction(async (tx) => {
    if (clientDraftRef) {
      await acquireSequenceLock(tx, `simpal_draft_${input.clientDraftId}`);
      const existingByDraft = await tx.customerSurveys.findFirst({
        where: {
          surveyorId: actor.id,
          sourceSystem: 'SISTEM',
          sourceReference: clientDraftRef,
        },
        select: SURVEY_DETAIL_SELECT,
      });

      // Idempotensi clientDraftId: jika retry offline terjadi setelah baris tersimpan, kembalikan/perbarui baris yang sama tanpa menggandakan!
      if (existingByDraft) {
        if (
          existingByDraft.status === 'DRAF' &&
          input.status === 'DIKIRIM'
        ) {
          const promoted = await tx.customerSurveys.update({
            where: { id: existingByDraft.id },
            data: {
              status: 'DIKIRIM',
              houseCondition:
                input.houseCondition ?? existingByDraft.houseCondition,
              septicTankCondition:
                input.septicTankCondition ??
                existingByDraft.septicTankCondition,
              septicTankCapacityLiter:
                input.septicTankCapacityLiter ??
                existingByDraft.septicTankCapacityLiter,
              lastDesludgingDate:
                input.lastDesludgingDate !== undefined
                  ? input.lastDesludgingDate
                  : existingByDraft.lastDesludgingDate,
              willingToSubscribe:
                input.willingToSubscribe ?? existingByDraft.willingToSubscribe,
              latitude: input.latitude ?? existingByDraft.latitude,
              longitude: input.longitude ?? existingByDraft.longitude,
              conclusion: input.conclusion ?? existingByDraft.conclusion,
            },
            select: SURVEY_DETAIL_SELECT,
          });
          await notifySupervisorsOnSurveySubmitted(
            tx,
            promoted,
            actor.fullName
          );
          return promoted;
        }
        return existingByDraft;
      }
    }

    let resolvedCustomerId: string | null = input.customerId ?? null;

    if (resolvedCustomerId) {
      await assertActiveMasterCustomer(resolvedCustomerId, tx);
    } else if (input.candidateFullName && input.candidateAddress) {
      resolvedCustomerId = await createInlineCandidateCustomerInTx(
        tx,
        actor.id,
        {
          fullName: input.candidateFullName,
          identityNumber: input.candidateIdentityNumber,
          phoneNumber: input.candidatePhoneNumber,
          address: input.candidateAddress,
          serviceAreaId: input.candidateServiceAreaId,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          septicTankInfo: input.septicTankCondition ?? null,
        }
      );
    }

    const surveyCode = await generateAtomicSurveyCode(tx, input.surveyDate);

    const created = await tx.customerSurveys.create({
      data: {
        surveyCode,
        customerId: resolvedCustomerId,
        surveyorId: actor.id,
        surveyDate: input.surveyDate,
        status: input.status,
        houseCondition: input.houseCondition ?? null,
        septicTankCondition: input.septicTankCondition ?? null,
        septicTankCapacityLiter: input.septicTankCapacityLiter ?? null,
        lastDesludgingDate: input.lastDesludgingDate ?? null,
        willingToSubscribe: input.willingToSubscribe ?? null,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        conclusion: input.conclusion ?? null,
        sourceSystem: 'SISTEM',
        sourceReference: clientDraftRef,
      },
      select: SURVEY_DETAIL_SELECT,
    });

    if (input.clientDraftId) {
      await tx.attachments.updateMany({
        where: {
          entityType: 'SURVEY',
          entityId: input.clientDraftId,
        },
        data: {
          entityId: created.id,
        },
      });
    }

    if (created.status === 'DIKIRIM') {
      await notifySupervisorsOnSurveySubmitted(tx, created, actor.fullName);
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'SURVEY',
      entityId: created.id,
      oldValues: null,
      newValues: {
        id: created.id,
        surveyCode: created.surveyCode,
        customerId: created.customerId,
        status: created.status,
        willingToSubscribe: created.willingToSubscribe,
        latitude: created.latitude,
        longitude: created.longitude,
        sourceSystem: created.sourceSystem,
        clientDraftId: input.clientDraftId ?? null,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return created;
  });

  const attachments = await prisma.attachments.findMany({
    where: {
      entityType: 'SURVEY',
      entityId: result.id,
      isActive: true,
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      fileName: true,
      mimeType: true,
      fileSizeBytes: true,
      createdAt: true,
    },
  });

  return formatSurveyRow(result, actor, attachments);
}

export async function getSurveyDetail(
  actor: AuthenticatedUser,
  surveyIdParam: string
) {
  const validId = UUID_SCHEMA.parse(surveyIdParam);

  const row = await prisma.customerSurveys.findUnique({
    where: { id: validId },
    select: SURVEY_DETAIL_SELECT,
  });

  if (!row) {
    throw new AppError('NOT_FOUND', 'Data survei tidak ditemukan.', 404);
  }

  if (actor.roleCode === 'SURVEYOR' && row.surveyorId !== actor.id) {
    throw new AppError(
      'FORBIDDEN',
      'Surveyor hanya berhak mengakses data survei miliknya sendiri.',
      403
    );
  }

  // GUARDRAIL FR-SRV-06: Draf yang belum dikirim tidak tampil sebagai hasil survei bagi pengawas/peran lain
  if (row.status === 'DRAF' && row.surveyorId !== actor.id) {
    throw new AppError(
      'DRAFT_PRIVATE_TO_SURVEYOR',
      'Draf survei belum dikirim oleh surveyor dan tidak dapat diakses untuk pemeriksaan.',
      403
    );
  }

  const attachments = await prisma.attachments.findMany({
    where: {
      entityType: 'SURVEY',
      entityId: row.id,
      isActive: true,
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      fileName: true,
      mimeType: true,
      fileSizeBytes: true,
      createdAt: true,
    },
  });

  return formatSurveyRow(row, actor, attachments);
}

export async function updateSurvey(
  actor: AuthenticatedUser,
  surveyIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(surveyIdParam);
  const input = surveyUpdateSchema.parse(rawInput);

  const existing = await prisma.customerSurveys.findUnique({
    where: { id: validId },
    select: SURVEY_DETAIL_SELECT,
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Data survei tidak ditemukan.', 404);
  }

  if (actor.roleCode === 'SURVEYOR') {
    if (existing.surveyorId !== actor.id) {
      throw new AppError(
        'FORBIDDEN',
        'Surveyor hanya berhak memperbarui data survei miliknya sendiri.',
        403
      );
    }

    if (existing.status !== 'DRAF' && existing.status !== 'SURVEI_ULANG') {
      throw new AppError(
        'SURVEY_LOCKED_FOR_SURVEYOR',
        `Survei ${existing.surveyCode} berstatus ${existing.status} dan tidak dapat diubah lagi oleh surveyor kecuali ditugaskan SURVEI_ULANG.`,
        422
      );
    }

    if (input.status === 'DIPERIKSA') {
      throw new AppError(
        'FORBIDDEN_STATUS_TRANSITION',
        'Hanya Pengawas yang dapat menandai status survei menjadi DIPERIKSA.',
        422
      );
    }

    if (existing.status === 'SURVEI_ULANG' && input.status === 'DRAF') {
      throw new AppError(
        'INVALID_SURVEY_TRANSITION',
        'Tugas SURVEI_ULANG hanya dapat dipertahankan atau dikirim kembali sebagai DIKIRIM.',
        422
      );
    }
  } else if (actor.roleCode === 'PENGAWAS') {
    if (existing.status === 'DRAF') {
      throw new AppError(
        'DRAFT_PRIVATE_TO_SURVEYOR',
        'Draf survei belum dikirim oleh surveyor dan belum dapat diubah oleh Pengawas.',
        403
      );
    }
    if (input.status === 'DRAF') {
      throw new AppError(
        'INVALID_SURVEY_TRANSITION',
        'Pengawas tidak dapat mengembalikan survei terkirim menjadi DRAF.',
        422
      );
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    let nextCustomerId: string | null | undefined = input.customerId;

    if (nextCustomerId) {
      await assertActiveMasterCustomer(nextCustomerId, tx);
    } else if (
      !existing.customerId &&
      input.candidateFullName &&
      input.candidateAddress
    ) {
      nextCustomerId = await createInlineCandidateCustomerInTx(tx, actor.id, {
        fullName: input.candidateFullName,
        identityNumber: input.candidateIdentityNumber,
        phoneNumber: input.candidatePhoneNumber,
        address: input.candidateAddress,
        serviceAreaId: input.candidateServiceAreaId,
        latitude: input.latitude ?? null,
        longitude: input.longitude ?? null,
        septicTankInfo: input.septicTankCondition ?? null,
      });
    }

    if (input.surveyorId) {
      const targetSurveyor = await tx.users.findUnique({
        where: { id: input.surveyorId },
        select: { id: true, roleCode: true, isActive: true },
      });
      if (
        !targetSurveyor ||
        !targetSurveyor.isActive ||
        targetSurveyor.roleCode !== 'SURVEYOR'
      ) {
        throw new AppError(
          'INVALID_SURVEYOR',
          'Pengguna yang dipilih bukan Surveyor aktif.',
          422,
          [{ field: 'surveyorId', message: 'Pilih akun SURVEYOR aktif.' }]
        );
      }
    }

    const nextStatus = input.status ?? existing.status;

    const saved = await tx.customerSurveys.update({
      where: { id: existing.id },
      data: {
        ...(nextCustomerId !== undefined ? { customerId: nextCustomerId } : {}),
        ...(input.surveyorId !== undefined
          ? { surveyorId: input.surveyorId }
          : {}),
        ...(input.status !== undefined ? { status: nextStatus } : {}),
        ...(input.houseCondition !== undefined
          ? { houseCondition: input.houseCondition }
          : {}),
        ...(input.septicTankCondition !== undefined
          ? { septicTankCondition: input.septicTankCondition }
          : {}),
        ...(input.septicTankCapacityLiter !== undefined
          ? { septicTankCapacityLiter: input.septicTankCapacityLiter }
          : {}),
        ...(input.lastDesludgingDate !== undefined
          ? { lastDesludgingDate: input.lastDesludgingDate }
          : {}),
        ...(input.willingToSubscribe !== undefined
          ? { willingToSubscribe: input.willingToSubscribe }
          : {}),
        ...(input.latitude !== undefined ? { latitude: input.latitude } : {}),
        ...(input.longitude !== undefined
          ? { longitude: input.longitude }
          : {}),
        ...(input.conclusion !== undefined
          ? { conclusion: input.conclusion }
          : {}),
      },
      select: SURVEY_DETAIL_SELECT,
    });

    if (existing.status !== 'DIKIRIM' && saved.status === 'DIKIRIM') {
      await notifySupervisorsOnSurveySubmitted(tx, saved, actor.fullName);
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'SURVEY',
      entityId: existing.id,
      oldValues: {
        status: existing.status,
        customerId: existing.customerId,
        willingToSubscribe: existing.willingToSubscribe,
        latitude: existing.latitude,
        longitude: existing.longitude,
      },
      newValues: {
        status: saved.status,
        customerId: saved.customerId,
        willingToSubscribe: saved.willingToSubscribe,
        latitude: saved.latitude,
        longitude: saved.longitude,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return saved;
  });

  const attachments = await prisma.attachments.findMany({
    where: {
      entityType: 'SURVEY',
      entityId: updated.id,
      isActive: true,
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      fileName: true,
      mimeType: true,
      fileSizeBytes: true,
      createdAt: true,
    },
  });

  return formatSurveyRow(updated, actor, attachments);
}

export async function reviewSurvey(
  actor: AuthenticatedUser,
  surveyIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(surveyIdParam);
  const input = surveyReviewSchema.parse(rawInput);

  const existing = await prisma.customerSurveys.findUnique({
    where: { id: validId },
    select: SURVEY_DETAIL_SELECT,
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Data survei tidak ditemukan.', 404);
  }

  if (existing.status === 'DRAF') {
    throw new AppError(
      'SURVEY_STILL_DRAFT',
      'Draf survei yang belum dikirim oleh surveyor tidak dapat diperiksa.',
      422
    );
  }

  if (input.decision === 'DITERIMA' && !existing.customerId) {
    throw new AppError(
      'CUSTOMER_LINK_REQUIRED',
      'Survei wajib terhubung ke data induk calon pelanggan sebelum dinyatakan DITERIMA (BR-01 & BR-08).',
      422,
      [
        {
          field: 'customerId',
          message: 'Hubungkan survei ke data induk calon pelanggan terlebih dahulu.',
        },
      ]
    );
  }

  let reassignedSurveyorId = existing.surveyorId;
  if (input.decision === 'SURVEI_ULANG' && input.assignedSurveyorId) {
    const targetSurveyor = await prisma.users.findUnique({
      where: { id: input.assignedSurveyorId },
      select: { id: true, fullName: true, roleCode: true, isActive: true },
    });
    if (
      !targetSurveyor ||
      !targetSurveyor.isActive ||
      targetSurveyor.roleCode !== 'SURVEYOR'
    ) {
      throw new AppError(
        'INVALID_SURVEYOR',
        'Petugas yang ditugaskan survei ulang harus berperan SURVEYOR dan berstatus aktif.',
        422,
        [
          {
            field: 'assignedSurveyorId',
            message: 'Pilih akun SURVEYOR aktif untuk penugasan survei ulang.',
          },
        ]
      );
    }
    reassignedSurveyorId = targetSurveyor.id;
  }

  const reviewed = await prisma.$transaction(async (tx) => {
    const now = new Date();
    const saved = await tx.customerSurveys.update({
      where: { id: existing.id },
      data: {
        status: input.decision,
        reviewerId: actor.id,
        reviewedAt: now,
        reviewNotes: input.reviewNotes ?? null,
        ...(reassignedSurveyorId !== existing.surveyorId
          ? { surveyorId: reassignedSurveyorId }
          : {}),
      },
      select: SURVEY_DETAIL_SELECT,
    });

    if (saved.surveyorId) {
      const titleMap: Record<SurveyReviewDecision, string> = {
        DITERIMA: `Survei ${saved.surveyCode} Diterima`,
        DITOLAK: `Survei ${saved.surveyCode} Ditolak`,
        SURVEI_ULANG: `Penugasan Survei Ulang ${saved.surveyCode}`,
      };
      await createNotificationInTx(tx, {
        userId: saved.surveyorId,
        title: titleMap[input.decision],
        message: `Pengawas ${actor.fullName} menetapkan status ${input.decision} pada survei ${saved.surveyCode}.${
          input.reviewNotes ? ` Catatan: ${input.reviewNotes}` : ''
        }`,
        entityType: 'SURVEY',
        entityId: saved.id,
      });
    }

    if (
      input.decision === 'DITERIMA' &&
      saved.willingToSubscribe === true &&
      saved.customerRel?.customerStatus === 'CALON'
    ) {
      const csUsers = await tx.users.findMany({
        where: { isActive: true, roleCode: 'CS' },
        select: { id: true },
      });
      for (const cs of csUsers) {
        await createNotificationInTx(tx, {
          userId: cs.id,
          title: `Calon Pelanggan ${saved.customerRel.customerCode} Siap Dikonversi`,
          message: `Survei ${saved.surveyCode} atas nama ${saved.customerRel.fullName} telah DITERIMA dan bersedia berlangganan. Lanjutkan konversi pelanggan (FR-PLG-06).`,
          entityType: 'CUSTOMER',
          entityId: saved.customerRel.id,
        });
      }
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'SURVEY',
      entityId: existing.id,
      oldValues: {
        status: existing.status,
        reviewerId: existing.reviewerId,
        reviewNotes: existing.reviewNotes,
        surveyorId: existing.surveyorId,
      },
      newValues: {
        status: saved.status,
        reviewerId: saved.reviewerId,
        reviewedAt: saved.reviewedAt,
        reviewNotes: saved.reviewNotes,
        surveyorId: saved.surveyorId,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return saved;
  });

  const attachments = await prisma.attachments.findMany({
    where: {
      entityType: 'SURVEY',
      entityId: reviewed.id,
      isActive: true,
    },
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      fileName: true,
      mimeType: true,
      fileSizeBytes: true,
      createdAt: true,
    },
  });

  return formatSurveyRow(reviewed, actor, attachments);
}

/* ============================================================================
 * 2. IMPOR DATA SURVEI MWATER 2 TAHAP: PREVIEW & COMMIT (FR-SRV-05)
 * ============================================================================ */

export interface MwaterColumnMapping {
  sourceReference?: string;
  surveyDate?: string;
  customerCode?: string;
  customerFullName?: string;
  identityNumber?: string;
  phoneNumber?: string;
  address?: string;
  latitude?: string;
  longitude?: string;
  houseCondition?: string;
  septicTankCondition?: string;
  septicTankCapacityLiter?: string;
  lastDesludgingDate?: string;
  willingToSubscribe?: string;
  conclusion?: string;
}

const DEFAULT_MWATER_HEADER_ALIASES: Record<
  keyof MwaterColumnMapping,
  readonly string[]
> = {
  sourceReference: [
    'response_id',
    'mwater_id',
    'source_reference',
    'id_mwater',
    'kode_sumber',
    'submission_id',
    'id',
  ],
  surveyDate: [
    'submitted_on',
    'survey_date',
    'tanggal_survei',
    'tgl_survei',
    'date_submitted',
    'recorded_on',
  ],
  customerCode: ['customer_code', 'kode_pelanggan', 'no_pelanggan'],
  customerFullName: [
    'respondent_name',
    'customer_full_name',
    'full_name',
    'nama_pelanggan',
    'nama_calon_pelanggan',
    'nama_responden',
    'nama',
  ],
  identityNumber: ['identity_number', 'nik', 'no_ktp', 'nomor_identitas'],
  phoneNumber: ['phone_number', 'phone', 'no_hp', 'telepon', 'nomor_telepon'],
  address: ['address', 'alamat', 'alamat_lengkap', 'lokasi_rumah'],
  latitude: ['latitude', 'lat', 'gps_latitude', 'koordinat_lat', 'lintang'],
  longitude: [
    'longitude',
    'lng',
    'lon',
    'gps_longitude',
    'koordinat_lng',
    'bujur',
  ],
  houseCondition: [
    'house_condition',
    'kondisi_rumah',
    'jenis_bangunan',
    'status_rumah',
  ],
  septicTankCondition: [
    'septic_tank_condition',
    'kondisi_tangki_septik',
    'kondisi_septictank',
    'tangki_septik',
  ],
  septicTankCapacityLiter: [
    'septic_tank_capacity_liter',
    'kapasitas_liter',
    'kapasitas_tangki_liter',
    'volume_tangki_liter',
    'capacity_liter',
  ],
  lastDesludgingDate: [
    'last_desludging_date',
    'tanggal_sedot_terakhir',
    'tgl_penyedotan_terakhir',
  ],
  willingToSubscribe: [
    'willing_to_subscribe',
    'bersedia_berlangganan',
    'kesediaan_berlangganan',
    'minat_berlangganan',
  ],
  conclusion: ['conclusion', 'kesimpulan', 'catatan_survei', 'rekomendasi'],
};

function normalizeHeaderKey(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function resolveMwaterColumnMapping(
  detectedHeaders: string[],
  customMapping?: MwaterColumnMapping | null
): Required<Record<keyof MwaterColumnMapping, string | null>> {
  const normalizedHeaderLookup = new Map<string, string>();
  for (const h of detectedHeaders) {
    normalizedHeaderLookup.set(normalizeHeaderKey(h), h);
    normalizedHeaderLookup.set(h.trim().toLowerCase(), h);
  }

  const resolved = {} as Required<
    Record<keyof MwaterColumnMapping, string | null>
  >;

  for (const field of Object.keys(DEFAULT_MWATER_HEADER_ALIASES) as Array<
    keyof MwaterColumnMapping
  >) {
    const customCol = customMapping?.[field]?.trim();
    if (customCol) {
      const exactMatch =
        detectedHeaders.find((h) => h.trim() === customCol) ??
        normalizedHeaderLookup.get(normalizeHeaderKey(customCol)) ??
        customCol;
      resolved[field] = exactMatch;
      continue;
    }

    let matchedHeader: string | null = null;
    for (const alias of DEFAULT_MWATER_HEADER_ALIASES[field]) {
      const found = normalizedHeaderLookup.get(normalizeHeaderKey(alias));
      if (found) {
        matchedHeader = found;
        break;
      }
    }
    resolved[field] = matchedHeader;
  }

  return resolved;
}

/**
 * Parser CSV RFC-4180 mendukung pembatas koma (,) maupun titik-koma (;) dan tanda kutip ganda.
 */
function parseCsvText(rawCsv: string): {
  headers: string[];
  rows: Array<{ rowNumber: number; record: Record<string, string> }>;
} {
  const cleaned = rawCsv.replace(/^\uFEFF/, '');
  if (!cleaned.trim()) {
    return { headers: [], rows: [] };
  }

  const firstLineEnd = cleaned.indexOf('\n');
  const firstLine =
    firstLineEnd === -1 ? cleaned : cleaned.slice(0, firstLineEnd);
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const delimiter = semiCount > commaCount ? ';' : ',';

  const parsedLines: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = '';
    } else if (ch === '\r') {
      // Lewati CR sebelum LF
    } else if (ch === '\n') {
      currentRow.push(currentCell.trim());
      parsedLines.push(currentRow);
      currentRow = [];
      currentCell = '';
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    parsedLines.push(currentRow);
  }

  const nonEmptyLines = parsedLines.filter((line) =>
    line.some((cell) => cell.trim() !== '')
  );

  if (nonEmptyLines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = nonEmptyLines[0].map((h, idx) =>
    h.trim() ? h.trim() : `column_${idx + 1}`
  );
  const rows: Array<{ rowNumber: number; record: Record<string, string> }> = [];

  for (let idx = 1; idx < nonEmptyLines.length; idx += 1) {
    const cells = nonEmptyLines[idx];
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      record[headers[c]] = (cells[c] ?? '').trim();
    }
    rows.push({
      rowNumber: idx + 1,
      record,
    });
  }

  return { headers, rows };
}

async function parseXlsxBuffer(buffer: Buffer): Promise<{
  headers: string[];
  rows: Array<{ rowNumber: number; record: Record<string, string> }>;
}> {
  const workbook = new ExcelJS.Workbook();
  const arrayBuf = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength
  ) as ArrayBuffer;
  await workbook.xlsx.load(arrayBuf);
  const sheet = workbook.worksheets[0];
  if (!sheet) {
    return { headers: [], rows: [] };
  }

  const headers: string[] = [];
  const headerRow = sheet.getRow(1);
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const text = cell.text?.trim() || String(cell.value ?? '').trim();
    headers[colNumber - 1] = text || `column_${colNumber}`;
  });

  const cleanHeaders = headers.map((h, i) => h || `column_${i + 1}`);
  if (cleanHeaders.length === 0) {
    return { headers: [], rows: [] };
  }

  const rows: Array<{ rowNumber: number; record: Record<string, string> }> = [];
  for (let r = 2; r <= sheet.rowCount; r += 1) {
    const row = sheet.getRow(r);
    const record: Record<string, string> = {};
    let hasValue = false;

    for (let c = 0; c < cleanHeaders.length; c += 1) {
      const cell = row.getCell(c + 1);
      let strVal = '';
      if (cell.value instanceof Date) {
        strVal = cell.value.toISOString();
      } else if (cell.value !== null && cell.value !== undefined) {
        strVal = (cell.text ?? String(cell.value)).trim();
      }
      if (strVal !== '') hasValue = true;
      record[cleanHeaders[c]] = strVal;
    }

    if (hasValue) {
      rows.push({ rowNumber: r, record });
    }
  }

  return { headers: cleanHeaders, rows };
}

function parseBooleanFlexible(raw: string): boolean | 'INVALID' | null {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (['ya', 'yes', 'true', '1', 'bersedia', 'y'].includes(trimmed)) {
    return true;
  }
  if (['tidak', 'no', 'false', '0', 'tidak bersedia', 'n', 'tdk'].includes(trimmed)) {
    return false;
  }
  return 'INVALID';
}

interface ParsedMwaterValidRow {
  rowNumber: number;
  sourceReference: string | null;
  surveyDate: Date;
  existingCustomerId: string | null;
  customerCode: string | null;
  customerFullName: string | null;
  identityNumber: string | null;
  phoneNumber: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  houseCondition: string | null;
  septicTankCondition: string | null;
  septicTankCapacityLiter: number | null;
  lastDesludgingDate: Date | null;
  willingToSubscribe: boolean | null;
  conclusion: string | null;
}

interface ParsedMwaterErrorRow {
  rowNumber: number;
  fieldName: string;
  errorMessage: string;
  rawDataMasked: string;
}

function buildMaskedRawRowJson(
  rawRecord: Record<string, string>,
  mapping: Required<Record<keyof MwaterColumnMapping, string | null>>
): string {
  const safeCopy: Record<string, string | null> = { ...rawRecord };
  if (mapping.identityNumber && safeCopy[mapping.identityNumber]) {
    safeCopy[mapping.identityNumber] = maskIdentityNumber(
      safeCopy[mapping.identityNumber]
    );
  }
  if (mapping.phoneNumber && safeCopy[mapping.phoneNumber]) {
    safeCopy[mapping.phoneNumber] = maskPhoneNumber(
      safeCopy[mapping.phoneNumber]
    );
  }
  if (mapping.address && safeCopy[mapping.address]) {
    safeCopy[mapping.address] = maskAddress(safeCopy[mapping.address]);
  }
  return JSON.stringify(safeCopy);
}

export async function importMwaterSurveys(
  actor: AuthenticatedUser,
  request: Request,
  meta: ClientRequestMeta
) {
  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();

  let mode: 'preview' | 'commit' = 'preview';
  let fileName = 'mwater-import.csv';
  let customMapping: MwaterColumnMapping | null = null;
  let previewBatchId: string | null = null;
  let detectedHeaders: string[] = [];
  let rawRows: Array<{ rowNumber: number; record: Record<string, string> }> =
    [];

  const urlMode = new URL(request.url).searchParams.get('mode')?.trim();
  if (urlMode === 'preview' || urlMode === 'commit') {
    mode = urlMode;
  }

  if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData();
    const rawMode = formData.get('mode');
    if (typeof rawMode === 'string' && rawMode.trim()) {
      const m = rawMode.trim().toLowerCase();
      if (m !== 'preview' && m !== 'commit') {
        throw new AppError(
          'VALIDATION_ERROR',
          "Parameter mode wajib 'preview' atau 'commit'.",
          400,
          [{ field: 'mode', message: "Gunakan 'preview' atau 'commit'." }]
        );
      }
      mode = m;
    }

    const rawBatchId = formData.get('previewBatchId') ?? formData.get('batchId');
    if (typeof rawBatchId === 'string' && rawBatchId.trim()) {
      previewBatchId = UUID_SCHEMA.parse(rawBatchId.trim());
    }

    const rawMapping = formData.get('columnMapping');
    if (typeof rawMapping === 'string' && rawMapping.trim()) {
      try {
        customMapping = JSON.parse(rawMapping) as MwaterColumnMapping;
      } catch {
        throw new AppError(
          'VALIDATION_ERROR',
          'Format JSON pemetaan kolom (columnMapping) tidak valid.',
          400,
          [
            {
              field: 'columnMapping',
              message: 'columnMapping harus berupa objek JSON yang sah.',
            },
          ]
        );
      }
    }

    const fileEntry = formData.get('file');
    if (
      !fileEntry ||
      typeof fileEntry === 'string' ||
      typeof fileEntry.arrayBuffer !== 'function'
    ) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Berkas ekspor mWater wajib disertakan pada kolom file.',
        400,
        [{ field: 'file', message: 'Pilih berkas CSV, XLSX, atau JSON mWater.' }]
      );
    }

    fileName = (fileEntry.name || 'mwater-export.csv').slice(0, 255);
    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const lowerName = fileName.toLowerCase();

    if (
      lowerName.endsWith('.xlsx') ||
      fileEntry.type.includes('spreadsheetml')
    ) {
      const parsed = await parseXlsxBuffer(buffer);
      detectedHeaders = parsed.headers;
      rawRows = parsed.rows;
    } else if (
      lowerName.endsWith('.json') ||
      fileEntry.type.includes('application/json')
    ) {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(buffer.toString('utf-8'));
      } catch {
        throw new AppError(
          'VALIDATION_ERROR',
          'Isi berkas JSON mWater tidak valid.',
          400,
          [{ field: 'file', message: 'Format JSON tidak dapat dibaca.' }]
        );
      }
      const arr = Array.isArray(parsedJson)
        ? parsedJson
        : typeof parsedJson === 'object' &&
            parsedJson !== null &&
            Array.isArray((parsedJson as { rows?: unknown[] }).rows)
          ? (parsedJson as { rows: unknown[] }).rows
          : null;
      if (!arr) {
        throw new AppError(
          'VALIDATION_ERROR',
          'Berkas JSON mWater harus berupa array objek baris survei.',
          400
        );
      }
      const headerSet = new Set<string>();
      rawRows = arr.map((item, idx) => {
        const rec: Record<string, string> = {};
        if (typeof item === 'object' && item !== null) {
          for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
            headerSet.add(k);
            rec[k] = v === null || v === undefined ? '' : String(v).trim();
          }
        }
        return { rowNumber: idx + 1, record: rec };
      });
      detectedHeaders = Array.from(headerSet);
    } else {
      const parsed = parseCsvText(buffer.toString('utf-8'));
      detectedHeaders = parsed.headers;
      rawRows = parsed.rows;
    }
  } else {
    // Dukungan payload JSON langsung untuk adapter / pengujian terstruktur
    const body = (await request.json()) as {
      mode?: string;
      fileName?: string;
      previewBatchId?: string;
      columnMapping?: MwaterColumnMapping;
      rows?: Array<Record<string, unknown>>;
    };
    if (body.mode) {
      if (body.mode !== 'preview' && body.mode !== 'commit') {
        throw new AppError(
          'VALIDATION_ERROR',
          "Parameter mode wajib 'preview' atau 'commit'.",
          400,
          [{ field: 'mode', message: "Gunakan 'preview' atau 'commit'." }]
        );
      }
      mode = body.mode;
    }
    if (body.fileName) fileName = body.fileName.slice(0, 255);
    if (body.previewBatchId) {
      previewBatchId = UUID_SCHEMA.parse(body.previewBatchId);
    }
    if (body.columnMapping) customMapping = body.columnMapping;

    if (!Array.isArray(body.rows)) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Daftar baris survei mWater (rows) wajib dikirim.',
        400,
        [{ field: 'rows', message: 'Kirim berkas file atau array rows.' }]
      );
    }

    const headerSet = new Set<string>();
    rawRows = body.rows.map((item, idx) => {
      const rec: Record<string, string> = {};
      for (const [k, v] of Object.entries(item ?? {})) {
        headerSet.add(k);
        rec[k] = v === null || v === undefined ? '' : String(v).trim();
      }
      return { rowNumber: idx + 1, record: rec };
    });
    detectedHeaders = Array.from(headerSet);
  }

  if (rawRows.length === 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Berkas ekspor mWater kosong atau tidak memuat baris data.',
      400,
      [{ field: 'file', message: 'Berkas tidak memuat baris data survei.' }]
    );
  }

  const appliedMapping = resolveMwaterColumnMapping(
    detectedHeaders,
    customMapping
  );

  // Pramuatan kode pelanggan & referensi mWater yang sudah ada di DB untuk validasi cepat
  const getMappedCell = (
    record: Record<string, string>,
    key: keyof MwaterColumnMapping
  ): string => {
    const col = appliedMapping[key];
    return col ? (record[col] ?? '').trim() : '';
  };

  const candidateCodes = Array.from(
    new Set(
      rawRows
        .map((r) => getMappedCell(r.record, 'customerCode').toUpperCase())
        .filter(Boolean)
    )
  );
  const candidateSourceRefs = Array.from(
    new Set(
      rawRows
        .map((r) => getMappedCell(r.record, 'sourceReference'))
        .filter(Boolean)
    )
  );

  const [existingCustomers, existingMwaterSurveys] = await Promise.all([
    candidateCodes.length > 0
      ? prisma.customers.findMany({
          where: { customerCode: { in: candidateCodes } },
          select: {
            id: true,
            customerCode: true,
            isActive: true,
            customerStatus: true,
          },
        })
      : Promise.resolve([]),
    candidateSourceRefs.length > 0
      ? prisma.customerSurveys.findMany({
          where: {
            sourceSystem: 'MWATER',
            sourceReference: { in: candidateSourceRefs },
          },
          select: { sourceReference: true, surveyCode: true },
        })
      : Promise.resolve([]),
  ]);

  const customerByCode = new Map(
    existingCustomers.map((c) => [c.customerCode.toUpperCase(), c])
  );
  const existingSourceRefMap = new Map(
    existingMwaterSurveys
      .filter((s): s is { sourceReference: string; surveyCode: string } =>
        Boolean(s.sourceReference)
      )
      .map((s) => [s.sourceReference, s.surveyCode])
  );

  const seenSourceRefsInFile = new Set<string>();
  const validRows: ParsedMwaterValidRow[] = [];
  const errorRows: ParsedMwaterErrorRow[] = [];

  for (const row of rawRows) {
    const rowErrors: Array<{ field: string; message: string }> = [];
    const maskedRaw = buildMaskedRawRowJson(row.record, appliedMapping);

    const sourceReference =
      getMappedCell(row.record, 'sourceReference') || null;
    if (sourceReference) {
      if (seenSourceRefsInFile.has(sourceReference)) {
        rowErrors.push({
          field: 'sourceReference',
          message: `ID respons mWater '${sourceReference}' ganda di dalam berkas yang sama.`,
        });
      } else if (existingSourceRefMap.has(sourceReference)) {
        rowErrors.push({
          field: 'sourceReference',
          message: `ID respons mWater '${sourceReference}' sudah pernah diimpor sebelumnya (${existingSourceRefMap.get(sourceReference)}).`,
        });
      } else {
        seenSourceRefsInFile.add(sourceReference);
      }
    }

    const customerCodeRaw = getMappedCell(
      row.record,
      'customerCode'
    ).toUpperCase();
    const customerFullName =
      getMappedCell(row.record, 'customerFullName') || null;
    const identityNumber = getMappedCell(row.record, 'identityNumber') || null;
    const phoneNumber = getMappedCell(row.record, 'phoneNumber') || null;
    const address = getMappedCell(row.record, 'address') || null;

    let existingCustomerId: string | null = null;
    if (customerCodeRaw) {
      const matchedCust = customerByCode.get(customerCodeRaw);
      if (!matchedCust) {
        rowErrors.push({
          field: 'customerCode',
          message: `Kode pelanggan '${customerCodeRaw}' tidak ditemukan di data induk.`,
        });
      } else if (
        !matchedCust.isActive ||
        matchedCust.customerStatus === 'NONAKTIF'
      ) {
        rowErrors.push({
          field: 'customerCode',
          message: `Data induk pelanggan '${customerCodeRaw}' berstatus NONAKTIF.`,
        });
      } else {
        existingCustomerId = matchedCust.id;
      }
    } else {
      if (!customerFullName || customerFullName.length < 2) {
        rowErrors.push({
          field: 'customerFullName',
          message:
            'Nama calon pelanggan/responden wajib diisi (minimal 2 karakter) bila kode pelanggan belum ada.',
        });
      }
      if (!address || address.length < 5) {
        rowErrors.push({
          field: 'address',
          message:
            'Alamat rumah wajib diisi (minimal 5 karakter) bila kode pelanggan belum ada.',
        });
      }
    }

    // Validasi tanggal survei
    const surveyDateRaw = getMappedCell(row.record, 'surveyDate');
    let surveyDate = new Date();
    if (surveyDateRaw) {
      const parsedTime = Date.parse(surveyDateRaw);
      if (Number.isNaN(parsedTime)) {
        rowErrors.push({
          field: 'surveyDate',
          message: `Format tanggal survei '${surveyDateRaw}' tidak valid.`,
        });
      } else {
        surveyDate = new Date(parsedTime);
      }
    }

    // Validasi koordinat GPS decimal(10,7)
    const latRaw = getMappedCell(row.record, 'latitude');
    const lngRaw = getMappedCell(row.record, 'longitude');
    let latitude: number | null = null;
    let longitude: number | null = null;

    if (latRaw || lngRaw) {
      if (!latRaw || !lngRaw) {
        rowErrors.push({
          field: !latRaw ? 'latitude' : 'longitude',
          message:
            'Koordinat GPS latitude dan longitude harus terisi berpasangan.',
        });
      } else {
        const latNum = Number(latRaw.replace(',', '.'));
        const lngNum = Number(lngRaw.replace(',', '.'));
        if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
          rowErrors.push({
            field: 'latitude',
            message: `Nilai latitude '${latRaw}' berada di luar rentang valid (-90..90).`,
          });
        } else {
          latitude = Number(latNum.toFixed(7));
        }

        if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
          rowErrors.push({
            field: 'longitude',
            message: `Nilai longitude '${lngRaw}' berada di luar rentang valid (-180..180).`,
          });
        } else {
          longitude = Number(lngNum.toFixed(7));
        }
      }
    }

    // Validasi kapasitas tangki septik
    const capRaw = getMappedCell(row.record, 'septicTankCapacityLiter');
    let septicTankCapacityLiter: number | null = null;
    if (capRaw) {
      const capNum = Number(capRaw.replace(',', '.'));
      if (!Number.isFinite(capNum) || capNum <= 0 || capNum > 100000) {
        rowErrors.push({
          field: 'septicTankCapacityLiter',
          message: `Kapasitas tangki septik '${capRaw}' harus berupa angka positif (1..100000 liter).`,
        });
      } else {
        septicTankCapacityLiter = capNum;
      }
    }

    // Validasi tanggal penyedotan terakhir
    const lastDesludgingRaw = getMappedCell(row.record, 'lastDesludgingDate');
    let lastDesludgingDate: Date | null = null;
    if (lastDesludgingRaw) {
      const ts = Date.parse(lastDesludgingRaw);
      if (Number.isNaN(ts)) {
        rowErrors.push({
          field: 'lastDesludgingDate',
          message: `Tanggal sedot terakhir '${lastDesludgingRaw}' tidak valid.`,
        });
      } else {
        lastDesludgingDate = new Date(ts);
      }
    }

    // Validasi kesediaan berlangganan
    const willingRaw = getMappedCell(row.record, 'willingToSubscribe');
    const parsedWilling = parseBooleanFlexible(willingRaw);
    let willingToSubscribe: boolean | null = null;
    if (parsedWilling === 'INVALID') {
      rowErrors.push({
        field: 'willingToSubscribe',
        message: `Nilai kesediaan berlangganan '${willingRaw}' tidak dikenali (gunakan Ya/Tidak atau true/false).`,
      });
    } else {
      willingToSubscribe = parsedWilling;
    }

    if (rowErrors.length > 0) {
      for (const err of rowErrors) {
        errorRows.push({
          rowNumber: row.rowNumber,
          fieldName: err.field,
          errorMessage: err.message,
          rawDataMasked: maskedRaw,
        });
      }
      continue;
    }

    validRows.push({
      rowNumber: row.rowNumber,
      sourceReference,
      surveyDate,
      existingCustomerId,
      customerCode: customerCodeRaw || null,
      customerFullName,
      identityNumber,
      phoneNumber,
      address,
      latitude,
      longitude,
      houseCondition: getMappedCell(row.record, 'houseCondition') || null,
      septicTankCondition:
        getMappedCell(row.record, 'septicTankCondition') || null,
      septicTankCapacityLiter,
      lastDesludgingDate,
      willingToSubscribe,
      conclusion: getMappedCell(row.record, 'conclusion') || null,
    });
  }

  const invalidRowNumbers = new Set(errorRows.map((e) => e.rowNumber));
  const totalRows = rawRows.length;
  const validRowCount = validRows.length;
  const failedRowCount = invalidRowNumbers.size;

  // TAHAP 1: MODE PREVIEW (Simpan batch PRATINJAU + import_errors, TIDAK menulis ke customer_surveys)
  if (mode === 'preview') {
    const previewBatch = await prisma.$transaction(async (tx) => {
      const batch = await tx.importBatches.create({
        data: {
          sourceSystem: 'MWATER',
          entityType: 'SURVEY',
          fileName,
          status: 'PRATINJAU',
          totalRows,
          successRows: validRowCount,
          failedRows: failedRowCount,
          createdBy: actor.id,
        },
      });

      if (errorRows.length > 0) {
        await tx.importErrors.createMany({
          data: errorRows.map((err) => ({
            importBatchId: batch.id,
            rowNumber: err.rowNumber,
            fieldName: err.fieldName,
            errorMessage: err.errorMessage,
            rawData: err.rawDataMasked,
          })),
        });
      }

      await writeAuditLog(tx, {
        actorId: actor.id,
        action: 'CREATE',
        entityType: 'IMPORT_BATCH',
        entityId: batch.id,
        oldValues: null,
        newValues: {
          id: batch.id,
          mode: 'preview',
          sourceSystem: 'MWATER',
          entityType: 'SURVEY',
          fileName,
          status: batch.status,
          totalRows,
          validRows: validRowCount,
          failedRows: failedRowCount,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return batch;
    });

    return {
      mode: 'preview' as const,
      batch: previewBatch,
      detectedHeaders,
      appliedMapping,
      summary: {
        totalRows,
        validRows: validRowCount,
        failedRows: failedRowCount,
      },
      previewRows: validRows.slice(0, 25).map((r) => ({
        rowNumber: r.rowNumber,
        sourceReference: r.sourceReference,
        surveyDate: r.surveyDate,
        customerCode: r.customerCode,
        customerFullName: r.customerFullName,
        address: r.address,
        latitude: r.latitude,
        longitude: r.longitude,
        houseCondition: r.houseCondition,
        septicTankCondition: r.septicTankCondition,
        septicTankCapacityLiter: r.septicTankCapacityLiter,
        willingToSubscribe: r.willingToSubscribe,
      })),
      errors: errorRows.map((e) => ({
        rowNumber: e.rowNumber,
        fieldName: e.fieldName,
        errorMessage: e.errorMessage,
      })),
    };
  }

  // TAHAP 2: MODE COMMIT (Hanya baris valid yang masuk ke customer_surveys)
  if (validRows.length === 0) {
    await prisma.$transaction(async (tx) => {
      if (previewBatchId) {
        await tx.importBatches.updateMany({
          where: { id: previewBatchId, sourceSystem: 'MWATER' },
          data: {
            status: 'GAGAL',
            successRows: 0,
            failedRows: failedRowCount,
            completedAt: new Date(),
          },
        });
      } else {
        const failedBatch = await tx.importBatches.create({
          data: {
            sourceSystem: 'MWATER',
            entityType: 'SURVEY',
            fileName,
            status: 'GAGAL',
            totalRows,
            successRows: 0,
            failedRows: failedRowCount,
            createdBy: actor.id,
            completedAt: new Date(),
          },
        });
        if (errorRows.length > 0) {
          await tx.importErrors.createMany({
            data: errorRows.map((err) => ({
              importBatchId: failedBatch.id,
              rowNumber: err.rowNumber,
              fieldName: err.fieldName,
              errorMessage: err.errorMessage,
              rawData: err.rawDataMasked,
            })),
          });
        }
      }
    });

    throw new AppError(
      'NO_VALID_IMPORT_ROWS',
      'Tidak ada baris data survei mWater yang valid untuk diimpor.',
      422,
      errorRows.slice(0, 10).map((e) => ({
        field: `baris_${e.rowNumber}.${e.fieldName}`,
        message: e.errorMessage,
      }))
    );
  }

  const commitResult = await prisma.$transaction(async (tx) => {
    const importedSurveyIds: string[] = [];
    const importedSurveyCodes: string[] = [];

    for (const row of validRows) {
      let customerId = row.existingCustomerId;
      if (!customerId && row.customerFullName && row.address) {
        customerId = await createInlineCandidateCustomerInTx(tx, actor.id, {
          fullName: row.customerFullName,
          identityNumber: row.identityNumber,
          phoneNumber: row.phoneNumber,
          address: row.address,
          latitude: row.latitude,
          longitude: row.longitude,
          septicTankInfo: row.septicTankCondition,
        });
      }

      const surveyCode = await generateAtomicSurveyCode(tx, row.surveyDate);
      const createdSurvey = await tx.customerSurveys.create({
        data: {
          surveyCode,
          customerId,
          surveyDate: row.surveyDate,
          status: 'DIKIRIM',
          houseCondition: row.houseCondition,
          septicTankCondition: row.septicTankCondition,
          septicTankCapacityLiter: row.septicTankCapacityLiter,
          lastDesludgingDate: row.lastDesludgingDate,
          willingToSubscribe: row.willingToSubscribe,
          latitude: row.latitude,
          longitude: row.longitude,
          conclusion: row.conclusion,
          sourceSystem: 'MWATER',
          sourceReference: row.sourceReference,
        },
        select: { id: true, surveyCode: true },
      });

      importedSurveyIds.push(createdSurvey.id);
      importedSurveyCodes.push(createdSurvey.surveyCode);
    }

    const finalStatus = failedRowCount === 0 ? 'BERHASIL' : 'SEBAGIAN';
    const now = new Date();
    let batchRecord;

    if (previewBatchId) {
      const existingBatch = await tx.importBatches.findFirst({
        where: {
          id: previewBatchId,
          sourceSystem: 'MWATER',
          status: 'PRATINJAU',
        },
      });
      if (existingBatch) {
        await tx.importErrors.deleteMany({
          where: { importBatchId: existingBatch.id },
        });
        batchRecord = await tx.importBatches.update({
          where: { id: existingBatch.id },
          data: {
            fileName,
            status: finalStatus,
            totalRows,
            successRows: importedSurveyIds.length,
            failedRows: failedRowCount,
            completedAt: now,
          },
        });
      }
    }

    if (!batchRecord) {
      batchRecord = await tx.importBatches.create({
        data: {
          sourceSystem: 'MWATER',
          entityType: 'SURVEY',
          fileName,
          status: finalStatus,
          totalRows,
          successRows: importedSurveyIds.length,
          failedRows: failedRowCount,
          createdBy: actor.id,
          completedAt: now,
        },
      });
    }

    if (errorRows.length > 0) {
      await tx.importErrors.createMany({
        data: errorRows.map((err) => ({
          importBatchId: batchRecord.id,
          rowNumber: err.rowNumber,
          fieldName: err.fieldName,
          errorMessage: err.errorMessage,
          rawData: err.rawDataMasked,
        })),
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'IMPORT_BATCH',
      entityId: batchRecord.id,
      oldValues: null,
      newValues: {
        id: batchRecord.id,
        mode: 'commit',
        sourceSystem: 'MWATER',
        entityType: 'SURVEY',
        fileName,
        status: batchRecord.status,
        totalRows,
        successRows: importedSurveyIds.length,
        failedRows: failedRowCount,
        importedSurveyCodes,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      batch: batchRecord,
      importedSurveyIds,
      importedSurveyCodes,
    };
  });

  return {
    mode: 'commit' as const,
    batch: commitResult.batch,
    appliedMapping,
    summary: {
      totalRows,
      importedRows: commitResult.importedSurveyIds.length,
      failedRows: failedRowCount,
    },
    importedSurveyIds: commitResult.importedSurveyIds,
    importedSurveyCodes: commitResult.importedSurveyCodes,
    errors: errorRows.map((e) => ({
      rowNumber: e.rowNumber,
      fieldName: e.fieldName,
      errorMessage: e.errorMessage,
    })),
  };
}
