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
import { assertActiveMasterCustomer } from '@/services/customers.service';
import { createNotificationInTx } from '@/services/notifications.service';

export const L2T_SERVICE_TYPES = ['L2T2', 'L2T3'] as const;
export type L2tServiceType = (typeof L2T_SERVICE_TYPES)[number];

export const SERVICE_REQUEST_VERIFICATION_STATUSES = [
  'MENUNGGU',
  'DISETUJUI',
  'DITOLAK',
  'PERLU_SURVEI',
] as const;

export const SERVICE_REQUEST_STATUSES = [
  'BARU',
  'TERVERIFIKASI',
  'TERJADWAL',
  'BERLANGSUNG',
  'SELESAI',
  'BATAL',
] as const;

export const DESLUDGING_SCHEDULE_STATUSES = [
  'TERJADWAL',
  'BERANGKAT',
  'BERLANGSUNG',
  'SELESAI_MENUNGGU_KONFIRMASI',
  'SELESAI',
  'BATAL',
  'JADWAL_ULANG',
] as const;

export const OFFICER_PROGRESS_STATUSES = [
  'BERANGKAT',
  'BERLANGSUNG',
  'SELESAI_MENUNGGU_KONFIRMASI',
] as const;

const DEFAULT_SCHEDULE_DURATION_MS = 2 * 60 * 60 * 1000; // 2 jam bila scheduledEnd tidak diisi

const UUID_SCHEMA = z
  .string({ required_error: 'ID wajib diisi.' })
  .uuid('Format UUID tidak valid.');

const isoDateTimeSchema = (fieldLabel: string) =>
  z
    .string({
      required_error: `${fieldLabel} wajib diisi.`,
      invalid_type_error: `${fieldLabel} harus berupa format tanggal-waktu ISO.`,
    })
    .trim()
    .refine((val) => !Number.isNaN(Date.parse(val)), {
      message: `Format ${fieldLabel} tidak valid.`,
    })
    .transform((val) => new Date(val));

export const serviceRequestCreateSchema = z.object({
  customerId: z
    .string({
      required_error: 'Data induk pelanggan wajib dipilih.',
      invalid_type_error: 'ID pelanggan harus berupa teks UUID.',
    })
    .trim()
    .uuid('Format ID pelanggan tidak valid.'),
  serviceType: z.enum(L2T_SERVICE_TYPES, {
    errorMap: () => ({
      message: 'Jenis layanan lumpur tinja wajib L2T2 atau L2T3.',
    }),
  }),
  channel: z
    .union([
      z.string().trim().max(50, 'Kanal pengajuan maksimal 50 karakter.'),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === '' || v === undefined ? 'KANTOR' : v)),
  description: z
    .union([
      z.string().trim().max(2000, 'Keterangan pengajuan maksimal 2000 karakter.'),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
});

export const serviceRequestVerifySchema = z
  .object({
    decision: z.enum(['DISETUJUI', 'DITOLAK', 'PERLU_SURVEI'], {
      errorMap: () => ({
        message: 'Keputusan verifikasi wajib DISETUJUI, DITOLAK, atau PERLU_SURVEI.',
      }),
    }),
    notes: z
      .union([
        z.string().trim().max(2000, 'Catatan verifikasi maksimal 2000 karakter.'),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
  })
  .superRefine((val, ctx) => {
    if (val.decision === 'DITOLAK' && (!val.notes || val.notes.length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['notes'],
        message:
          'Alasan penolakan verifikasi wajib diisi minimal 5 karakter (BR-02).',
      });
    }
    if (val.decision === 'PERLU_SURVEI' && (!val.notes || val.notes.length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['notes'],
        message:
          'Catatan permintaan survei wajib diisi minimal 5 karakter.',
      });
    }
  });

export const desludgingScheduleCreateSchema = z
  .object({
    serviceRequestId: z
      .string({
        required_error: 'Pengajuan penyedotan wajib dipilih.',
        invalid_type_error: 'ID pengajuan harus berupa teks UUID.',
      })
      .trim()
      .uuid('Format ID pengajuan penyedotan tidak valid.'),
    vehicleFleetId: z
      .union([
        z.string().trim().uuid('Format ID armada tidak valid.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    scheduledStart: isoDateTimeSchema('Waktu mulai jadwal (scheduledStart)'),
    scheduledEnd: isoDateTimeSchema('Waktu selesai jadwal (scheduledEnd)').optional(),
    officerIds: z
      .array(
        z.string().trim().uuid('Format ID petugas pelaksana tidak valid.'),
        {
          required_error: 'Minimal satu petugas pelaksana wajib ditetapkan.',
          invalid_type_error: 'Daftar petugas pelaksana harus berupa array UUID.',
        }
      )
      .min(1, 'Minimal satu petugas pelaksana wajib ditetapkan.'),
  })
  .superRefine((val, ctx) => {
    if (
      val.scheduledEnd &&
      val.scheduledEnd.getTime() <= val.scheduledStart.getTime()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduledEnd'],
        message: 'Waktu selesai jadwal harus lebih besar dari waktu mulai jadwal.',
      });
    }
  });

export const desludgingScheduleStatusSchema = z.object({
  status: z.enum(OFFICER_PROGRESS_STATUSES, {
    errorMap: () => ({
      message:
        'Status pekerjaan petugas wajib BERANGKAT, BERLANGSUNG, atau SELESAI_MENUNGGU_KONFIRMASI.',
    }),
  }),
  volumeLiter: z
    .union([
      z.coerce
        .number({ invalid_type_error: 'Volume lumpur tinja harus berupa angka.' })
        .positive('Volume lumpur tinja harus lebih besar dari 0 liter.')
        .max(100000, 'Volume lumpur tinja melebihi batas wajar.'),
      z.null(),
    ])
    .optional(),
  officerNotes: z
    .union([
      z.string().trim().max(2000, 'Catatan petugas maksimal 2000 karakter.'),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  clientDraftId: z
    .string()
    .trim()
    .uuid('Format clientDraftId harus berupa UUID yang sah.')
    .optional(),
});

export const desludgingScheduleConfirmSchema = z
  .object({
    approved: z.boolean({
      required_error: 'Keputusan konfirmasi (approved) wajib diisi.',
      invalid_type_error: 'Keputusan konfirmasi harus berupa boolean.',
    }),
    notes: z
      .union([
        z.string().trim().max(2000, 'Catatan konfirmasi maksimal 2000 karakter.'),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
  })
  .superRefine((val, ctx) => {
    if (!val.approved && (!val.notes || val.notes.length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['notes'],
        message:
          'Penolakan konfirmasi hasil penyedotan wajib disertai alasan minimal 5 karakter.',
      });
    }
  });

export const desludgingScheduleRescheduleSchema = z
  .object({
    action: z.enum(['JADWAL_ULANG', 'BATAL'], {
      errorMap: () => ({
        message: 'Tindakan perubahan jadwal wajib JADWAL_ULANG atau BATAL.',
      }),
    }),
    reason: z
      .string({
        required_error: 'Alasan perubahan/pembatalan jadwal wajib diisi.',
        invalid_type_error: 'Alasan harus berupa teks.',
      })
      .trim()
      .min(5, 'Alasan perubahan/pembatalan jadwal minimal 5 karakter.')
      .max(1000, 'Alasan maksimal 1000 karakter.'),
    scheduledStart: isoDateTimeSchema('Waktu mulai jadwal baru').optional(),
    scheduledEnd: isoDateTimeSchema('Waktu selesai jadwal baru').optional(),
    vehicleFleetId: z
      .union([
        z.string().trim().uuid('Format ID armada tidak valid.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' ? null : v)),
    officerIds: z
      .array(z.string().trim().uuid('Format ID petugas tidak valid.'))
      .min(1, 'Minimal satu petugas pelaksana wajib dipilih.')
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.action === 'JADWAL_ULANG' && !val.scheduledStart) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduledStart'],
        message: 'Waktu mulai baru (scheduledStart) wajib diisi untuk penjadwalan ulang.',
      });
    }
    if (
      val.scheduledStart &&
      val.scheduledEnd &&
      val.scheduledEnd.getTime() <= val.scheduledStart.getTime()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduledEnd'],
        message: 'Waktu selesai jadwal baru harus lebih besar dari waktu mulai.',
      });
    }
  });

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
  latitude: true,
  longitude: true,
  customerStatus: true,
  serviceType: true,
  serviceAreaRel: {
    select: {
      id: true,
      code: true,
      name: true,
    },
  },
} as const;

const SCHEDULE_DETAIL_SELECT = {
  id: true,
  scheduleCode: true,
  serviceRequestId: true,
  vehicleFleetId: true,
  scheduledStart: true,
  scheduledEnd: true,
  status: true,
  startedAt: true,
  completedAt: true,
  volumeLiter: true,
  officerNotes: true,
  confirmedBy: true,
  confirmedAt: true,
  confirmationNotes: true,
  cancelReason: true,
  nextDueDate: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true,
  vehicleFleetRel: {
    select: {
      id: true,
      code: true,
      plateNumber: true,
      vehicleType: true,
      capacityLiter: true,
      status: true,
    },
  },
  confirmedByRel: {
    select: SAFE_USER_SUMMARY_SELECT,
  },
  scheduleOfficersDesludgingScheduleId: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      userId: true,
      assignmentRole: true,
      userRel: {
        select: SAFE_USER_SUMMARY_SELECT,
      },
    },
  },
} as const satisfies Prisma.DesludgingSchedulesSelect;

async function generateUniqueRequestCode(
  tx: PrismaTransactionClient
): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `L2T-${year}-`;

  const latest = await tx.serviceRequests.findFirst({
    where: { requestCode: { startsWith: prefix } },
    orderBy: { requestCode: 'desc' },
    select: { requestCode: true },
  });

  let nextSeq = 1;
  if (latest?.requestCode) {
    const parsed = Number.parseInt(latest.requestCode.slice(prefix.length), 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextSeq = parsed + 1;
    }
  }

  for (let i = 0; i < 10; i += 1) {
    const candidate = `${prefix}${String(nextSeq + i).padStart(4, '0')}`;
    const exists = await tx.serviceRequests.findUnique({
      where: { requestCode: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
  }

  return `${prefix}${Date.now().toString().slice(-6)}`;
}

async function generateUniqueScheduleCode(
  tx: PrismaTransactionClient
): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `JDW-${year}-`;

  const latest = await tx.desludgingSchedules.findFirst({
    where: { scheduleCode: { startsWith: prefix } },
    orderBy: { scheduleCode: 'desc' },
    select: { scheduleCode: true },
  });

  let nextSeq = 1;
  if (latest?.scheduleCode) {
    const parsed = Number.parseInt(latest.scheduleCode.slice(prefix.length), 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextSeq = parsed + 1;
    }
  }

  for (let i = 0; i < 10; i += 1) {
    const candidate = `${prefix}${String(nextSeq + i).padStart(4, '0')}`;
    const exists = await tx.desludgingSchedules.findUnique({
      where: { scheduleCode: candidate },
      select: { id: true },
    });
    if (!exists) return candidate;
  }

  return `${prefix}${Date.now().toString().slice(-6)}`;
}

function getEffectiveEndTime(start: Date, end: Date | null | undefined): Date {
  if (end && end.getTime() > start.getTime()) {
    return end;
  }
  return new Date(start.getTime() + DEFAULT_SCHEDULE_DURATION_MS);
}

function intervalsOverlap(
  startA: Date,
  endA: Date,
  startB: Date,
  endB: Date
): boolean {
  return startA.getTime() < endB.getTime() && endA.getTime() > startB.getTime();
}

function formatWibShort(date: Date): string {
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date) + ' WIB'
    );
  } catch {
    return date.toISOString();
  }
}

/**
 * BR-03: Memeriksa bentrok jadwal untuk armada DAN setiap petugas di dalam transaksi Prisma
 * pada seluruh jadwal aktif (status NOT IN ('BATAL', 'SELESAI', 'JADWAL_ULANG')).
 */
async function assertNoScheduleConflictInTx(
  tx: PrismaTransactionClient,
  params: {
    vehicleFleetId: string | null;
    officerIds: string[];
    scheduledStart: Date;
    scheduledEnd: Date;
    excludeScheduleId?: string;
  }
): Promise<void> {
  const activeStatusesExcluded = ['BATAL', 'SELESAI', 'JADWAL_ULANG'];

  if (params.vehicleFleetId) {
    const fleet = await tx.vehicleFleets.findUnique({
      where: { id: params.vehicleFleetId },
      select: { id: true, code: true, plateNumber: true, status: true, isActive: true },
    });

    if (!fleet || !fleet.isActive || fleet.status !== 'AKTIF') {
      throw new AppError(
        'FLEET_UNAVAILABLE',
        `Armada yang dipilih tidak ditemukan atau tidak berstatus AKTIF (${fleet?.status ?? 'TIDAK_ADA'}).`,
        422,
        [{ field: 'vehicleFleetId', message: 'Pilih armada berstatus AKTIF.' }]
      );
    }

    const fleetCandidates = await tx.desludgingSchedules.findMany({
      where: {
        vehicleFleetId: params.vehicleFleetId,
        status: { notIn: activeStatusesExcluded },
        ...(params.excludeScheduleId
          ? { id: { not: params.excludeScheduleId } }
          : {}),
      },
      select: {
        id: true,
        scheduleCode: true,
        scheduledStart: true,
        scheduledEnd: true,
      },
    });

    for (const existing of fleetCandidates) {
      const existingEnd = getEffectiveEndTime(
        existing.scheduledStart,
        existing.scheduledEnd
      );
      if (
        intervalsOverlap(
          params.scheduledStart,
          params.scheduledEnd,
          existing.scheduledStart,
          existingEnd
        )
      ) {
        throw new AppError(
          'SCHEDULE_FLEET_CONFLICT',
          `Bentrok jadwal armada (BR-03): Armada ${fleet.plateNumber} (${fleet.code}) sudah terjadwal pada ${existing.scheduleCode} (${formatWibShort(existing.scheduledStart)} s.d. ${formatWibShort(existingEnd)}).`,
          409,
          [
            {
              field: 'vehicleFleetId',
              message: `Armada bentrok waktu dengan jadwal ${existing.scheduleCode}.`,
            },
          ]
        );
      }
    }
  }

  // Validasi petugas & cek bentrok jadwal tiap petugas
  const officers = await tx.users.findMany({
    where: {
      id: { in: params.officerIds },
    },
    select: {
      id: true,
      username: true,
      fullName: true,
      roleCode: true,
      isActive: true,
    },
  });

  if (officers.length !== params.officerIds.length) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Satu atau lebih petugas pelaksana tidak ditemukan.',
      400,
      [{ field: 'officerIds', message: 'Pilih petugas yang terdaftar.' }]
    );
  }

  for (const officer of officers) {
    if (!officer.isActive || officer.roleCode !== 'PETUGAS_L2T') {
      throw new AppError(
        'INVALID_OFFICER_ROLE',
        `Pengguna ${officer.fullName} (@${officer.username}) bukan petugas L2T aktif.`,
        422,
        [
          {
            field: 'officerIds',
            message: `Petugas ${officer.fullName} harus berperan PETUGAS_L2T dan berstatus aktif.`,
          },
        ]
      );
    }
  }

  const officerSchedules = await tx.desludgingSchedules.findMany({
    where: {
      status: { notIn: activeStatusesExcluded },
      ...(params.excludeScheduleId
        ? { id: { not: params.excludeScheduleId } }
        : {}),
      scheduleOfficersDesludgingScheduleId: {
        some: {
          userId: { in: params.officerIds },
        },
      },
    },
    select: {
      id: true,
      scheduleCode: true,
      scheduledStart: true,
      scheduledEnd: true,
      scheduleOfficersDesludgingScheduleId: {
        where: { userId: { in: params.officerIds } },
        select: {
          userId: true,
          userRel: {
            select: { fullName: true, username: true },
          },
        },
      },
    },
  });

  for (const existing of officerSchedules) {
    const existingEnd = getEffectiveEndTime(
      existing.scheduledStart,
      existing.scheduledEnd
    );
    if (
      intervalsOverlap(
        params.scheduledStart,
        params.scheduledEnd,
        existing.scheduledStart,
        existingEnd
      )
    ) {
      const conflictingOfficer =
        existing.scheduleOfficersDesludgingScheduleId[0]?.userRel;
      const officerName = conflictingOfficer
        ? `${conflictingOfficer.fullName} (@${conflictingOfficer.username})`
        : 'Petugas terpilih';
      throw new AppError(
        'SCHEDULE_OFFICER_CONFLICT',
        `Bentrok jadwal petugas (BR-03): ${officerName} sudah ditugaskan pada jadwal ${existing.scheduleCode} (${formatWibShort(existing.scheduledStart)} s.d. ${formatWibShort(existingEnd)}).`,
        409,
        [
          {
            field: 'officerIds',
            message: `${officerName} bentrok waktu dengan jadwal ${existing.scheduleCode}.`,
          },
        ]
      );
    }
  }
}

function maskCustomerInRelation<
  T extends {
    identityNumber: string | null;
    phoneNumber: string | null;
    address: string;
  },
>(customer: T, actor: AuthenticatedUser, isAssignedTask: boolean) {
  const fullPii = canViewFullPii(actor.roleCode, { isAssignedTask });
  return {
    ...applyPiiMasking(customer, actor.roleCode, { isAssignedTask }),
    piiMasked: !fullPii,
  };
}

function addCalendarMonths(baseDate: Date, months: number): Date {
  const result = new Date(
    Date.UTC(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth() + months,
      baseDate.getUTCDate()
    )
  );
  return result;
}

async function readPeriodicMonthsSetting(
  tx: PrismaTransactionClient | typeof prisma = prisma
): Promise<number | null> {
  const setting = await tx.systemSettings.findUnique({
    where: { settingKey: 'l2t_periodic_months' },
    select: { settingValue: true },
  });
  if (!setting?.settingValue) {
    return null;
  }
  const parsed = Number.parseInt(setting.settingValue.trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export interface ServiceRequestListFilter extends ListQueryParams {
  serviceType?: string;
  verificationStatus?: string;
  customerId?: string;
}

const SERVICE_REQUEST_SORT_FIELDS = [
  'requestedAt',
  'requestCode',
  'status',
  'serviceType',
  'createdAt',
] as const;

export async function listServiceRequests(
  actor: AuthenticatedUser,
  query: ServiceRequestListFilter
) {
  const where: Prisma.ServiceRequestsWhereInput = {};

  if (actor.roleCode === 'PETUGAS_L2T') {
    where.desludgingSchedulesServiceRequestId = {
      some: {
        scheduleOfficersDesludgingScheduleId: {
          some: { userId: actor.id },
        },
      },
    };
  }

  if (query.search) {
    where.OR = [
      { requestCode: { contains: query.search } },
      { description: { contains: query.search } },
      { customerRel: { customerCode: { contains: query.search } } },
      { customerRel: { fullName: { contains: query.search } } },
    ];
  }

  if (query.status) {
    const st = query.status.toUpperCase();
    if ((SERVICE_REQUEST_STATUSES as readonly string[]).includes(st)) {
      where.status = st;
    } else if (
      (SERVICE_REQUEST_VERIFICATION_STATUSES as readonly string[]).includes(st)
    ) {
      where.verificationStatus = st;
    } else {
      throw new AppError(
        'VALIDATION_ERROR',
        `Status pengajuan '${query.status}' tidak dikenali.`,
        400,
        [{ field: 'status', message: 'Status pengajuan tidak valid.' }]
      );
    }
  }

  if (query.verificationStatus) {
    const vs = query.verificationStatus.toUpperCase();
    if (
      !(SERVICE_REQUEST_VERIFICATION_STATUSES as readonly string[]).includes(vs)
    ) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Status verifikasi '${query.verificationStatus}' tidak dikenali.`,
        400,
        [{ field: 'verificationStatus', message: 'Status verifikasi tidak valid.' }]
      );
    }
    where.verificationStatus = vs;
  }

  if (query.serviceType) {
    const srvType = query.serviceType.toUpperCase();
    if (!(L2T_SERVICE_TYPES as readonly string[]).includes(srvType)) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Jenis layanan '${query.serviceType}' harus L2T2 atau L2T3.`,
        400,
        [{ field: 'serviceType', message: 'Jenis layanan harus L2T2 atau L2T3.' }]
      );
    }
    where.serviceType = srvType;
  }

  if (query.customerId) {
    where.customerId = UUID_SCHEMA.parse(query.customerId);
  }

  const requestedRange = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (requestedRange) {
    where.requestedAt = requestedRange;
  }

  const orderBy = parseSortOrder(
    query.sort,
    SERVICE_REQUEST_SORT_FIELDS,
    'requestedAt',
    'desc'
  );
  const skip = (query.page - 1) * query.pageSize;

  const [rows, totalItems] = await Promise.all([
    prisma.serviceRequests.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
      select: {
        id: true,
        requestCode: true,
        customerId: true,
        serviceType: true,
        requestedAt: true,
        channel: true,
        description: true,
        verificationStatus: true,
        verifiedBy: true,
        verifiedAt: true,
        verificationNotes: true,
        status: true,
        cancelReason: true,
        createdAt: true,
        updatedAt: true,
        customerRel: {
          select: CUSTOMER_SUMMARY_SELECT,
        },
        verifiedByRel: {
          select: SAFE_USER_SUMMARY_SELECT,
        },
        desludgingSchedulesServiceRequestId: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            scheduleCode: true,
            scheduledStart: true,
            scheduledEnd: true,
            status: true,
            vehicleFleetRel: {
              select: {
                id: true,
                code: true,
                plateNumber: true,
              },
            },
            scheduleOfficersDesludgingScheduleId: {
              select: {
                userId: true,
                userRel: { select: SAFE_USER_SUMMARY_SELECT },
              },
            },
          },
        },
      },
    }),
    prisma.serviceRequests.count({ where }),
  ]);

  const items = rows.map((row) => {
    const latestSchedule = row.desludgingSchedulesServiceRequestId[0] ?? null;
    const isAssignedToActor =
      actor.roleCode === 'PETUGAS_L2T' &&
      Boolean(
        latestSchedule?.scheduleOfficersDesludgingScheduleId.some(
          (o) => o.userId === actor.id
        )
      );

    return {
      ...row,
      customerRel: maskCustomerInRelation(
        row.customerRel,
        actor,
        isAssignedToActor
      ),
      latestSchedule,
    };
  });

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
  };
}

export async function createServiceRequest(
  actor: AuthenticatedUser,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const input = serviceRequestCreateSchema.parse(rawInput);

  return prisma.$transaction(async (tx) => {
    const masterCustomer = await assertActiveMasterCustomer(input.customerId, tx);
    const requestCode = await generateUniqueRequestCode(tx);

    const created = await tx.serviceRequests.create({
      data: {
        requestCode,
        customerId: masterCustomer.id,
        serviceType: input.serviceType,
        channel: input.channel,
        description: input.description,
        verificationStatus: 'MENUNGGU',
        status: 'BARU',
        createdBy: actor.id,
      },
      select: {
        id: true,
        requestCode: true,
        customerId: true,
        serviceType: true,
        requestedAt: true,
        channel: true,
        description: true,
        verificationStatus: true,
        status: true,
        createdAt: true,
        customerRel: {
          select: CUSTOMER_SUMMARY_SELECT,
        },
      },
    });

    const supervisors = await tx.users.findMany({
      where: { roleCode: 'PENGAWAS', isActive: true },
      select: { id: true },
    });

    for (const sup of supervisors) {
      await createNotificationInTx(tx, {
        userId: sup.id,
        title: `Pengajuan ${created.serviceType} Baru (${created.requestCode})`,
        message: `Pengajuan penyedotan untuk ${masterCustomer.fullName} (${masterCustomer.customerCode}) menunggu verifikasi pengawas.`,
        entityType: 'SERVICE_REQUEST',
        entityId: created.id,
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'SERVICE_REQUEST',
      entityId: created.id,
      oldValues: null,
      newValues: {
        id: created.id,
        requestCode: created.requestCode,
        customerId: created.customerId,
        serviceType: created.serviceType,
        verificationStatus: created.verificationStatus,
        status: created.status,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      ...created,
      customerRel: maskCustomerInRelation(created.customerRel, actor, false),
    };
  });
}

export async function getServiceRequestDetail(
  actor: AuthenticatedUser,
  idOrScheduleIdParam: string,
  options?: { allowScheduleIdLookup?: boolean }
) {
  const validId = UUID_SCHEMA.parse(idOrScheduleIdParam);

  let targetRequestId = validId;
  if (options?.allowScheduleIdLookup) {
    const directExists = await prisma.serviceRequests.findUnique({
      where: { id: validId },
      select: { id: true },
    });
    if (!directExists) {
      const bySchedule = await prisma.desludgingSchedules.findUnique({
        where: { id: validId },
        select: { serviceRequestId: true },
      });
      if (bySchedule) {
        targetRequestId = bySchedule.serviceRequestId;
      }
    }
  }

  const record = await prisma.serviceRequests.findUnique({
    where: { id: targetRequestId },
    select: {
      id: true,
      requestCode: true,
      customerId: true,
      serviceType: true,
      requestedAt: true,
      channel: true,
      description: true,
      verificationStatus: true,
      verifiedBy: true,
      verifiedAt: true,
      verificationNotes: true,
      status: true,
      cancelReason: true,
      createdAt: true,
      updatedAt: true,
      createdBy: true,
      customerRel: {
        select: CUSTOMER_SUMMARY_SELECT,
      },
      verifiedByRel: {
        select: SAFE_USER_SUMMARY_SELECT,
      },
      createdByRel: {
        select: SAFE_USER_SUMMARY_SELECT,
      },
      desludgingSchedulesServiceRequestId: {
        orderBy: { createdAt: 'desc' },
        select: SCHEDULE_DETAIL_SELECT,
      },
    },
  });

  if (!record) {
    throw new AppError(
      'NOT_FOUND',
      'Data pengajuan layanan lumpur tinja tidak ditemukan.',
      404
    );
  }

  const isAssignedOfficer = record.desludgingSchedulesServiceRequestId.some(
    (sched) =>
      sched.scheduleOfficersDesludgingScheduleId.some(
        (off) => off.userId === actor.id
      )
  );

  if (actor.roleCode === 'PETUGAS_L2T' && !isAssignedOfficer) {
    throw new AppError(
      'FORBIDDEN',
      'Petugas L2T hanya berhak mengakses rincian pengajuan pada tugas miliknya sendiri.',
      403
    );
  }

  const scheduleIds = record.desludgingSchedulesServiceRequestId.map((s) => s.id);
  const attachments =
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
            uploadedByRel: {
              select: SAFE_USER_SUMMARY_SELECT,
            },
          },
        })
      : [];

  const attachmentsBySchedule = new Map<string, typeof attachments>();
  for (const att of attachments) {
    const list = attachmentsBySchedule.get(att.entityId) ?? [];
    list.push(att);
    attachmentsBySchedule.set(att.entityId, list);
  }

  const schedules = record.desludgingSchedulesServiceRequestId.map((sched) => ({
    ...sched,
    officers: sched.scheduleOfficersDesludgingScheduleId.map((o) => ({
      id: o.id,
      userId: o.userId,
      assignmentRole: o.assignmentRole,
      user: o.userRel,
    })),
    attachments: (attachmentsBySchedule.get(sched.id) ?? []).map((att) => ({
      ...att,
      downloadUrl: `/api/attachments/${att.id}`,
    })),
  }));

  const { desludgingSchedulesServiceRequestId: _omit, ...rest } = record;
  void _omit;

  return {
    ...rest,
    customerRel: maskCustomerInRelation(
      record.customerRel,
      actor,
      isAssignedOfficer
    ),
    schedules,
  };
}

export async function verifyServiceRequest(
  actor: AuthenticatedUser,
  requestIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(requestIdParam);
  const input = serviceRequestVerifySchema.parse(rawInput);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.serviceRequests.findUnique({
      where: { id: validId },
    });

    if (!existing) {
      throw new AppError(
        'NOT_FOUND',
        'Pengajuan penyedotan tidak ditemukan.',
        404
      );
    }

    if (
      existing.status !== 'BARU' ||
      (existing.verificationStatus !== 'MENUNGGU' &&
        existing.verificationStatus !== 'PERLU_SURVEI')
    ) {
      throw new AppError(
        'INVALID_STATUS_TRANSITION',
        `Pengajuan ${existing.requestCode} berstatus ${existing.status} (${existing.verificationStatus}) tidak dapat diverifikasi ulang.`,
        422
      );
    }

    let nextStatus = existing.status;
    let cancelReason: string | null = existing.cancelReason;

    if (input.decision === 'DISETUJUI') {
      nextStatus = 'TERVERIFIKASI';
      cancelReason = null;
    } else if (input.decision === 'DITOLAK') {
      nextStatus = 'BATAL';
      cancelReason = input.notes;
    } else {
      // PERLU_SURVEI
      nextStatus = 'BARU';
    }

    const now = new Date();
    const updated = await tx.serviceRequests.update({
      where: { id: existing.id },
      data: {
        verificationStatus: input.decision,
        verifiedBy: actor.id,
        verifiedAt: now,
        verificationNotes: input.notes,
        status: nextStatus,
        cancelReason,
      },
      select: {
        id: true,
        requestCode: true,
        customerId: true,
        serviceType: true,
        verificationStatus: true,
        verifiedBy: true,
        verifiedAt: true,
        verificationNotes: true,
        status: true,
        cancelReason: true,
        createdBy: true,
      },
    });

    if (existing.createdBy && existing.createdBy !== actor.id) {
      await createNotificationInTx(tx, {
        userId: existing.createdBy,
        title: `Verifikasi Pengajuan ${updated.requestCode}: ${input.decision}`,
        message: input.notes
          ? `Keputusan pengawas: ${input.decision}. Catatan: ${input.notes}`
          : `Pengajuan ${updated.requestCode} telah diverifikasi dengan keputusan ${input.decision}.`,
        entityType: 'SERVICE_REQUEST',
        entityId: updated.id,
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: input.decision === 'DITOLAK' ? 'VOID' : 'UPDATE',
      entityType: 'SERVICE_REQUEST',
      entityId: existing.id,
      oldValues: {
        verificationStatus: existing.verificationStatus,
        status: existing.status,
      },
      newValues: {
        verificationStatus: updated.verificationStatus,
        status: updated.status,
        verificationNotes: updated.verificationNotes,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return updated;
  });
}

export interface DesludgingScheduleListFilter extends ListQueryParams {
  serviceType?: string;
  vehicleFleetId?: string;
  officerId?: string;
}

const SCHEDULE_SORT_FIELDS = [
  'scheduledStart',
  'scheduleCode',
  'status',
  'createdAt',
] as const;

export async function listDesludgingSchedules(
  actor: AuthenticatedUser,
  query: DesludgingScheduleListFilter
) {
  const where: Prisma.DesludgingSchedulesWhereInput = {};

  if (actor.roleCode === 'PETUGAS_L2T') {
    where.scheduleOfficersDesludgingScheduleId = {
      some: { userId: actor.id },
    };
  } else if (query.officerId) {
    where.scheduleOfficersDesludgingScheduleId = {
      some: { userId: UUID_SCHEMA.parse(query.officerId) },
    };
  }

  if (query.vehicleFleetId) {
    where.vehicleFleetId = UUID_SCHEMA.parse(query.vehicleFleetId);
  }

  if (query.serviceType) {
    const st = query.serviceType.toUpperCase();
    if (!(L2T_SERVICE_TYPES as readonly string[]).includes(st)) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Jenis layanan '${query.serviceType}' harus L2T2 atau L2T3.`,
        400,
        [{ field: 'serviceType', message: 'Jenis layanan harus L2T2 atau L2T3.' }]
      );
    }
    where.serviceRequestRel = { serviceType: st };
  }

  if (query.status) {
    const st = query.status.toUpperCase();
    if (!(DESLUDGING_SCHEDULE_STATUSES as readonly string[]).includes(st)) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Status jadwal '${query.status}' tidak dikenali.`,
        400,
        [{ field: 'status', message: 'Status jadwal penyedotan tidak valid.' }]
      );
    }
    where.status = st;
  }

  if (query.search) {
    where.OR = [
      { scheduleCode: { contains: query.search } },
      { serviceRequestRel: { requestCode: { contains: query.search } } },
      {
        serviceRequestRel: {
          customerRel: { fullName: { contains: query.search } },
        },
      },
      {
        serviceRequestRel: {
          customerRel: { customerCode: { contains: query.search } },
        },
      },
      { vehicleFleetRel: { plateNumber: { contains: query.search } } },
    ];
  }

  const startRange = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (startRange) {
    where.scheduledStart = startRange;
  }

  const orderBy = parseSortOrder(
    query.sort,
    SCHEDULE_SORT_FIELDS,
    'scheduledStart',
    'desc'
  );
  const skip = (query.page - 1) * query.pageSize;

  const [rows, totalItems] = await Promise.all([
    prisma.desludgingSchedules.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
      select: {
        ...SCHEDULE_DETAIL_SELECT,
        serviceRequestRel: {
          select: {
            id: true,
            requestCode: true,
            serviceType: true,
            status: true,
            verificationStatus: true,
            customerRel: {
              select: CUSTOMER_SUMMARY_SELECT,
            },
          },
        },
      },
    }),
    prisma.desludgingSchedules.count({ where }),
  ]);

  const scheduleIds = rows.map((r) => r.id);
  const attachmentCounts =
    scheduleIds.length > 0
      ? await prisma.attachments.groupBy({
          by: ['entityId'],
          where: {
            entityType: 'SCHEDULE',
            entityId: { in: scheduleIds },
            isActive: true,
          },
          _count: { _all: true },
        })
      : [];

  const attCountMap = new Map<string, number>();
  for (const row of attachmentCounts) {
    attCountMap.set(row.entityId, row._count._all);
  }

  const items = rows.map((row) => {
    const isAssigned = row.scheduleOfficersDesludgingScheduleId.some(
      (o) => o.userId === actor.id
    );
    return {
      ...row,
      officers: row.scheduleOfficersDesludgingScheduleId.map((o) => ({
        id: o.id,
        userId: o.userId,
        assignmentRole: o.assignmentRole,
        user: o.userRel,
      })),
      evidenceCount: attCountMap.get(row.id) ?? 0,
      serviceRequestRel: {
        ...row.serviceRequestRel,
        customerRel: maskCustomerInRelation(
          row.serviceRequestRel.customerRel,
          actor,
          isAssigned
        ),
      },
    };
  });

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
  };
}

export async function createDesludgingSchedule(
  actor: AuthenticatedUser,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const input = desludgingScheduleCreateSchema.parse(rawInput);
  const uniqueOfficerIds = Array.from(new Set(input.officerIds));
  const effectiveEnd = getEffectiveEndTime(
    input.scheduledStart,
    input.scheduledEnd
  );

  return prisma.$transaction(async (tx) => {
    const serviceRequest = await tx.serviceRequests.findUnique({
      where: { id: input.serviceRequestId },
      select: {
        id: true,
        requestCode: true,
        customerId: true,
        serviceType: true,
        verificationStatus: true,
        status: true,
        desludgingSchedulesServiceRequestId: {
          where: {
            status: { notIn: ['BATAL', 'JADWAL_ULANG'] },
          },
          select: { id: true, scheduleCode: true, status: true },
        },
      },
    });

    if (!serviceRequest) {
      throw new AppError(
        'NOT_FOUND',
        'Pengajuan layanan lumpur tinja tidak ditemukan.',
        404
      );
    }

    // BR-02: Hanya pengajuan yang sudah terverifikasi DISETUJUI yang boleh dijadwalkan
    if (
      serviceRequest.verificationStatus !== 'DISETUJUI' ||
      serviceRequest.status === 'BARU' ||
      serviceRequest.status === 'BATAL' ||
      serviceRequest.status === 'SELESAI'
    ) {
      throw new AppError(
        'REQUEST_NOT_VERIFIED',
        `Pelanggaran BR-02: Pengajuan ${serviceRequest.requestCode} belum disetujui pengawas (status verifikasi: ${serviceRequest.verificationStatus}). Penyedotan hanya dapat dijadwalkan setelah pengajuan terverifikasi.`,
        422,
        [
          {
            field: 'serviceRequestId',
            message: 'Pengajuan wajib berstatus verifikasi DISETUJUI sebelum dijadwalkan.',
          },
        ]
      );
    }

    if (serviceRequest.desludgingSchedulesServiceRequestId.length > 0) {
      const activeSched = serviceRequest.desludgingSchedulesServiceRequestId[0];
      throw new AppError(
        'ALREADY_SCHEDULED',
        `Pengajuan ${serviceRequest.requestCode} sudah memiliki jadwal aktif (${activeSched.scheduleCode}).`,
        409
      );
    }

    // BR-03: Cek bentrok armada DAN petugas di dalam transaksi (HTTP 409)
    await assertNoScheduleConflictInTx(tx, {
      vehicleFleetId: input.vehicleFleetId ?? null,
      officerIds: uniqueOfficerIds,
      scheduledStart: input.scheduledStart,
      scheduledEnd: effectiveEnd,
    });

    const scheduleCode = await generateUniqueScheduleCode(tx);

    const created = await tx.desludgingSchedules.create({
      data: {
        scheduleCode,
        serviceRequestId: serviceRequest.id,
        vehicleFleetId: input.vehicleFleetId ?? null,
        scheduledStart: input.scheduledStart,
        scheduledEnd: effectiveEnd,
        status: 'TERJADWAL',
        createdBy: actor.id,
        scheduleOfficersDesludgingScheduleId: {
          create: uniqueOfficerIds.map((uid, idx) => ({
            userId: uid,
            assignmentRole: idx === 0 ? 'KOORDINATOR_LAPANGAN' : 'ANGGOTA',
          })),
        },
      },
      select: SCHEDULE_DETAIL_SELECT,
    });

    await tx.serviceRequests.update({
      where: { id: serviceRequest.id },
      data: { status: 'TERJADWAL' },
    });

    for (const uid of uniqueOfficerIds) {
      await createNotificationInTx(tx, {
        userId: uid,
        title: `Jadwal Penyedotan Baru (${created.scheduleCode})`,
        message: `Anda ditugaskan pada jadwal penyedotan ${serviceRequest.serviceType} (${serviceRequest.requestCode}) mulai ${formatWibShort(created.scheduledStart)}.`,
        entityType: 'SCHEDULE',
        entityId: serviceRequest.id,
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'DESLUDGING_SCHEDULE',
      entityId: created.id,
      oldValues: null,
      newValues: {
        id: created.id,
        scheduleCode: created.scheduleCode,
        serviceRequestId: created.serviceRequestId,
        vehicleFleetId: created.vehicleFleetId,
        scheduledStart: created.scheduledStart,
        scheduledEnd: created.scheduledEnd,
        officerIds: uniqueOfficerIds,
        status: created.status,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      ...created,
      officers: created.scheduleOfficersDesludgingScheduleId.map((o) => ({
        id: o.id,
        userId: o.userId,
        assignmentRole: o.assignmentRole,
        user: o.userRel,
      })),
    };
  });
}

export async function updateDesludgingScheduleStatus(
  actor: AuthenticatedUser,
  scheduleIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(scheduleIdParam);

  // Tangkap percobaan bypass langsung ke SELESAI dengan kode bisnis 422 yang eksplisit (BR-04)
  if (
    typeof rawInput === 'object' &&
    rawInput !== null &&
    'status' in rawInput &&
    (rawInput as { status?: unknown }).status === 'SELESAI'
  ) {
    throw new AppError(
      'DIRECT_COMPLETE_FORBIDDEN',
      'Pelanggaran BR-04: Layanan lumpur tinja tidak dapat langsung diubah ke SELESAI oleh petugas; wajib mengunggah bukti pekerjaan lalu dikonfirmasi pengawas (/confirm).',
      422,
      [
        {
          field: 'status',
          message: 'Gunakan SELESAI_MENUNGGU_KONFIRMASI setelah foto bukti diunggah.',
        },
      ]
    );
  }

  const input = desludgingScheduleStatusSchema.parse(rawInput);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.desludgingSchedules.findUnique({
      where: { id: validId },
      select: {
        ...SCHEDULE_DETAIL_SELECT,
        serviceRequestRel: {
          select: {
            id: true,
            requestCode: true,
            serviceType: true,
            status: true,
          },
        },
      },
    });

    if (!existing) {
      throw new AppError('NOT_FOUND', 'Jadwal penyedotan tidak ditemukan.', 404);
    }

    const isAssigned = existing.scheduleOfficersDesludgingScheduleId.some(
      (o) => o.userId === actor.id
    );
    if (actor.roleCode === 'PETUGAS_L2T' && !isAssigned) {
      throw new AppError(
        'FORBIDDEN',
        'Petugas L2T hanya dapat memperbarui status jadwal tugas miliknya sendiri.',
        403
      );
    }

    // Idempotensi clientDraftId untuk sinkronisasi antrean offline PWA
    if (input.clientDraftId) {
      const priorDraftAudit = await tx.auditLogs.findFirst({
        where: {
          entityType: 'DESLUDGING_SCHEDULE',
          entityId: existing.id,
          action: 'UPDATE',
          newValues: { contains: input.clientDraftId },
        },
        select: { id: true },
      });

      if (priorDraftAudit) {
        return {
          ...existing,
          idempotentReplay: true,
          officers: existing.scheduleOfficersDesludgingScheduleId.map((o) => ({
            id: o.id,
            userId: o.userId,
            assignmentRole: o.assignmentRole,
            user: o.userRel,
          })),
        };
      }
    }

    if (['SELESAI', 'BATAL', 'JADWAL_ULANG'].includes(existing.status)) {
      throw new AppError(
        'INVALID_STATUS_TRANSITION',
        `Jadwal ${existing.scheduleCode} yang sudah berstatus ${existing.status} tidak dapat diperbarui lagi.`,
        422
      );
    }

    const allowedTransitions: Record<string, readonly string[]> = {
      TERJADWAL: ['BERANGKAT', 'BERLANGSUNG'],
      BERANGKAT: ['BERANGKAT', 'BERLANGSUNG', 'SELESAI_MENUNGGU_KONFIRMASI'],
      BERLANGSUNG: ['BERLANGSUNG', 'SELESAI_MENUNGGU_KONFIRMASI'],
      SELESAI_MENUNGGU_KONFIRMASI: ['SELESAI_MENUNGGU_KONFIRMASI'],
    };

    const allowedNext = allowedTransitions[existing.status] ?? [];
    if (!allowedNext.includes(input.status)) {
      throw new AppError(
        'INVALID_STATUS_TRANSITION',
        `Transisi status jadwal dari ${existing.status} ke ${input.status} tidak diizinkan.`,
        422,
        [
          {
            field: 'status',
            message: `Dari ${existing.status} hanya dapat menuju: ${allowedNext.join(', ')}.`,
          },
        ]
      );
    }

    // BR-04: Wajib ada minimal 1 foto bukti pada attachments sebelum SELESAI_MENUNGGU_KONFIRMASI!
    if (input.status === 'SELESAI_MENUNGGU_KONFIRMASI') {
      const evidenceCount = await tx.attachments.count({
        where: {
          entityType: 'SCHEDULE',
          entityId: existing.id,
          isActive: true,
        },
      });

      if (evidenceCount < 1) {
        throw new AppError(
          'EVIDENCE_PHOTO_REQUIRED',
          'Pelanggaran BR-04: Minimal 1 foto bukti penyedotan wajib diunggah sebelum mengajukan konfirmasi selesai kepada pengawas.',
          422,
          [
            {
              field: 'status',
              message: 'Unggah minimal 1 foto bukti pekerjaan terlebih dahulu.',
            },
          ]
        );
      }
    }

    const now = new Date();
    const updated = await tx.desludgingSchedules.update({
      where: { id: existing.id },
      data: {
        status: input.status,
        startedAt: existing.startedAt ?? now,
        ...(input.status === 'SELESAI_MENUNGGU_KONFIRMASI'
          ? { completedAt: existing.completedAt ?? now }
          : {}),
        ...(input.volumeLiter !== undefined
          ? { volumeLiter: input.volumeLiter }
          : {}),
        ...(input.officerNotes !== undefined
          ? { officerNotes: input.officerNotes }
          : {}),
      },
      select: SCHEDULE_DETAIL_SELECT,
    });

    if (existing.serviceRequestRel.status !== 'BERLANGSUNG') {
      await tx.serviceRequests.update({
        where: { id: existing.serviceRequestId },
        data: { status: 'BERLANGSUNG' },
      });
    }

    if (input.status === 'SELESAI_MENUNGGU_KONFIRMASI') {
      const supervisors = await tx.users.findMany({
        where: { roleCode: 'PENGAWAS', isActive: true },
        select: { id: true },
      });
      for (const sup of supervisors) {
        await createNotificationInTx(tx, {
          userId: sup.id,
          title: `Menunggu Konfirmasi Penyedotan (${updated.scheduleCode})`,
          message: `Petugas telah mengunggah bukti penyedotan untuk ${existing.serviceRequestRel.requestCode} dan menunggu konfirmasi pengawas.`,
          entityType: 'SCHEDULE',
          entityId: existing.serviceRequestId,
        });
      }
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'DESLUDGING_SCHEDULE',
      entityId: existing.id,
      oldValues: {
        status: existing.status,
        volumeLiter: existing.volumeLiter,
        officerNotes: existing.officerNotes,
      },
      newValues: {
        status: updated.status,
        volumeLiter: updated.volumeLiter,
        officerNotes: updated.officerNotes,
        ...(input.clientDraftId ? { clientDraftId: input.clientDraftId } : {}),
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      ...updated,
      idempotentReplay: false,
      officers: updated.scheduleOfficersDesludgingScheduleId.map((o) => ({
        id: o.id,
        userId: o.userId,
        assignmentRole: o.assignmentRole,
        user: o.userRel,
      })),
    };
  });
}

export async function confirmDesludgingSchedule(
  actor: AuthenticatedUser,
  scheduleIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(scheduleIdParam);
  const input = desludgingScheduleConfirmSchema.parse(rawInput);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.desludgingSchedules.findUnique({
      where: { id: validId },
      select: {
        ...SCHEDULE_DETAIL_SELECT,
        serviceRequestRel: {
          select: {
            id: true,
            requestCode: true,
            serviceType: true,
            status: true,
            createdBy: true,
          },
        },
      },
    });

    if (!existing) {
      throw new AppError('NOT_FOUND', 'Jadwal penyedotan tidak ditemukan.', 404);
    }

    if (existing.status !== 'SELESAI_MENUNGGU_KONFIRMASI') {
      throw new AppError(
        'INVALID_STATUS_FOR_CONFIRMATION',
        `Pelanggaran BR-04: Jadwal ${existing.scheduleCode} masih berstatus ${existing.status} dan belum siap dikonfirmasi (wajib SELESAI_MENUNGGU_KONFIRMASI).`,
        422
      );
    }

    const evidenceCount = await tx.attachments.count({
      where: {
        entityType: 'SCHEDULE',
        entityId: existing.id,
        isActive: true,
      },
    });

    if (evidenceCount < 1) {
      throw new AppError(
        'EVIDENCE_PHOTO_REQUIRED',
        'Pelanggaran BR-04: Bukti foto pekerjaan belum tersedia pada jadwal ini.',
        422
      );
    }

    const now = new Date();

    if (input.approved) {
      const completedDate = existing.completedAt ?? now;
      const periodicMonths = await readPeriodicMonthsSetting(tx);
      const nextDueDate =
        periodicMonths !== null
          ? addCalendarMonths(completedDate, periodicMonths)
          : null;

      const confirmed = await tx.desludgingSchedules.update({
        where: { id: existing.id },
        data: {
          status: 'SELESAI',
          completedAt: completedDate,
          confirmedBy: actor.id,
          confirmedAt: now,
          confirmationNotes: input.notes,
          nextDueDate,
        },
        select: SCHEDULE_DETAIL_SELECT,
      });

      await tx.serviceRequests.update({
        where: { id: existing.serviceRequestId },
        data: { status: 'SELESAI' },
      });

      for (const off of existing.scheduleOfficersDesludgingScheduleId) {
        await createNotificationInTx(tx, {
          userId: off.userId,
          title: `Penyedotan ${confirmed.scheduleCode} Dikonfirmasi Selesai`,
          message: `Pengawas telah mengonfirmasi hasil penyedotan ${existing.serviceRequestRel.requestCode}.`,
          entityType: 'SCHEDULE',
          entityId: existing.serviceRequestId,
        });
      }

      await writeAuditLog(tx, {
        actorId: actor.id,
        action: 'UPDATE',
        entityType: 'DESLUDGING_SCHEDULE',
        entityId: existing.id,
        oldValues: { status: existing.status, nextDueDate: existing.nextDueDate },
        newValues: {
          status: confirmed.status,
          approved: true,
          confirmationNotes: confirmed.confirmationNotes,
          nextDueDate: confirmed.nextDueDate,
          periodicMonthsApplied: periodicMonths,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return {
        ...confirmed,
        officers: confirmed.scheduleOfficersDesludgingScheduleId.map((o) => ({
          id: o.id,
          userId: o.userId,
          assignmentRole: o.assignmentRole,
          user: o.userRel,
        })),
      };
    }

    // Penolakan konfirmasi -> kembalikan ke BERLANGSUNG beserta catatan alasan
    const returned = await tx.desludgingSchedules.update({
      where: { id: existing.id },
      data: {
        status: 'BERLANGSUNG',
        confirmedBy: actor.id,
        confirmedAt: now,
        confirmationNotes: input.notes,
      },
      select: SCHEDULE_DETAIL_SELECT,
    });

    await tx.serviceRequests.update({
      where: { id: existing.serviceRequestId },
      data: { status: 'BERLANGSUNG' },
    });

    for (const off of existing.scheduleOfficersDesludgingScheduleId) {
      await createNotificationInTx(tx, {
        userId: off.userId,
        title: `Perlu Perbaikan Bukti Penyedotan (${returned.scheduleCode})`,
        message: `Konfirmasi ditolak pengawas: ${input.notes}`,
        entityType: 'SCHEDULE',
        entityId: existing.serviceRequestId,
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'DESLUDGING_SCHEDULE',
      entityId: existing.id,
      oldValues: { status: existing.status },
      newValues: {
        status: returned.status,
        approved: false,
        confirmationNotes: returned.confirmationNotes,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      ...returned,
      officers: returned.scheduleOfficersDesludgingScheduleId.map((o) => ({
        id: o.id,
        userId: o.userId,
        assignmentRole: o.assignmentRole,
        user: o.userRel,
      })),
    };
  });
}

export async function rescheduleOrCancelDesludging(
  actor: AuthenticatedUser,
  scheduleIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(scheduleIdParam);
  const input = desludgingScheduleRescheduleSchema.parse(rawInput);

  return prisma.$transaction(async (tx) => {
    const existing = await tx.desludgingSchedules.findUnique({
      where: { id: validId },
      select: {
        ...SCHEDULE_DETAIL_SELECT,
        serviceRequestRel: {
          select: {
            id: true,
            requestCode: true,
            serviceType: true,
            status: true,
          },
        },
      },
    });

    if (!existing) {
      throw new AppError('NOT_FOUND', 'Jadwal penyedotan tidak ditemukan.', 404);
    }

    if (['SELESAI', 'BATAL', 'JADWAL_ULANG'].includes(existing.status)) {
      throw new AppError(
        'INVALID_STATUS_TRANSITION',
        `Jadwal ${existing.scheduleCode} yang sudah berstatus ${existing.status} tidak dapat dijadwalkan ulang atau dibatalkan lagi.`,
        422
      );
    }

    if (input.action === 'BATAL') {
      const cancelled = await tx.desludgingSchedules.update({
        where: { id: existing.id },
        data: {
          status: 'BATAL',
          cancelReason: input.reason,
        },
        select: SCHEDULE_DETAIL_SELECT,
      });

      await tx.serviceRequests.update({
        where: { id: existing.serviceRequestId },
        data: {
          status: 'BATAL',
          cancelReason: input.reason,
        },
      });

      for (const off of existing.scheduleOfficersDesludgingScheduleId) {
        await createNotificationInTx(tx, {
          userId: off.userId,
          title: `Jadwal ${cancelled.scheduleCode} Dibatalkan`,
          message: `Alasan pembatalan: ${input.reason}`,
          entityType: 'SCHEDULE',
          entityId: existing.serviceRequestId,
        });
      }

      await writeAuditLog(tx, {
        actorId: actor.id,
        action: 'VOID',
        entityType: 'DESLUDGING_SCHEDULE',
        entityId: existing.id,
        oldValues: { status: existing.status },
        newValues: {
          status: 'BATAL',
          reason: input.reason,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return {
        action: 'BATAL' as const,
        previousSchedule: cancelled,
        replacementSchedule: null,
      };
    }

    // JADWAL_ULANG: Simpan riwayat pada baris lama, periksa bentrok jadwal baru, lalu buat jadwal pengganti dalam 1 transaksi atomik!
    const newStart = input.scheduledStart!;
    const newEnd = getEffectiveEndTime(newStart, input.scheduledEnd);
    const nextFleetId =
      input.vehicleFleetId !== undefined
        ? input.vehicleFleetId
        : existing.vehicleFleetId;
    const nextOfficerIds = input.officerIds
      ? Array.from(new Set(input.officerIds))
      : existing.scheduleOfficersDesludgingScheduleId.map((o) => o.userId);

    const markedOld = await tx.desludgingSchedules.update({
      where: { id: existing.id },
      data: {
        status: 'JADWAL_ULANG',
        cancelReason: input.reason,
      },
      select: SCHEDULE_DETAIL_SELECT,
    });

    // Bila cek bentrok di bawah ini melempar HTTP 409, perubahan markedOld di atas otomatis di-rollback penuh oleh SQL Server (NFR-11)!
    await assertNoScheduleConflictInTx(tx, {
      vehicleFleetId: nextFleetId ?? null,
      officerIds: nextOfficerIds,
      scheduledStart: newStart,
      scheduledEnd: newEnd,
      excludeScheduleId: existing.id,
    });

    const newScheduleCode = await generateUniqueScheduleCode(tx);
    const replacement = await tx.desludgingSchedules.create({
      data: {
        scheduleCode: newScheduleCode,
        serviceRequestId: existing.serviceRequestId,
        vehicleFleetId: nextFleetId ?? null,
        scheduledStart: newStart,
        scheduledEnd: newEnd,
        status: 'TERJADWAL',
        createdBy: actor.id,
        scheduleOfficersDesludgingScheduleId: {
          create: nextOfficerIds.map((uid, idx) => ({
            userId: uid,
            assignmentRole: idx === 0 ? 'KOORDINATOR_LAPANGAN' : 'ANGGOTA',
          })),
        },
      },
      select: SCHEDULE_DETAIL_SELECT,
    });

    await tx.serviceRequests.update({
      where: { id: existing.serviceRequestId },
      data: { status: 'TERJADWAL' },
    });

    for (const uid of nextOfficerIds) {
      await createNotificationInTx(tx, {
        userId: uid,
        title: `Penjadwalan Ulang (${replacement.scheduleCode})`,
        message: `Jadwal ${existing.scheduleCode} dijadwalkan ulang ke ${formatWibShort(replacement.scheduledStart)}. Alasan: ${input.reason}`,
        entityType: 'SCHEDULE',
        entityId: existing.serviceRequestId,
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'DESLUDGING_SCHEDULE',
      entityId: existing.id,
      oldValues: {
        status: existing.status,
        scheduledStart: existing.scheduledStart,
      },
      newValues: {
        status: 'JADWAL_ULANG',
        reason: input.reason,
        replacementScheduleId: replacement.id,
        replacementScheduleCode: replacement.scheduleCode,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'DESLUDGING_SCHEDULE',
      entityId: replacement.id,
      oldValues: { rescheduledFromId: existing.id },
      newValues: {
        scheduleCode: replacement.scheduleCode,
        scheduledStart: replacement.scheduledStart,
        scheduledEnd: replacement.scheduledEnd,
        vehicleFleetId: replacement.vehicleFleetId,
        officerIds: nextOfficerIds,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      action: 'JADWAL_ULANG' as const,
      previousSchedule: markedOld,
      replacementSchedule: {
        ...replacement,
        officers: replacement.scheduleOfficersDesludgingScheduleId.map((o) => ({
          id: o.id,
          userId: o.userId,
          assignmentRole: o.assignmentRole,
          user: o.userRel,
        })),
      },
    };
  });
}

export async function listPeriodicDesludgingReminders(
  actor: AuthenticatedUser,
  query: ListQueryParams
) {
  const periodicMonths = await readPeriodicMonthsSetting();
  const leadSetting = await prisma.systemSettings.findUnique({
    where: { settingKey: 'l2t_reminder_lead_days' },
    select: { settingValue: true },
  });
  const parsedLead = leadSetting?.settingValue
    ? Number.parseInt(leadSetting.settingValue, 10)
    : 30;
  const leadDays =
    Number.isFinite(parsedLead) && parsedLead > 0 ? parsedLead : 30;

  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const cutoffUtc = new Date(
    todayUtc.getTime() + leadDays * 24 * 60 * 60 * 1000
  );

  const where: Prisma.DesludgingSchedulesWhereInput = {
    status: 'SELESAI',
    nextDueDate: { not: null },
  };

  if (query.dateFrom || query.dateTo) {
    const dueRange: Prisma.DateTimeNullableFilter = { not: null };
    if (query.dateFrom) {
      dueRange.gte = new Date(`${query.dateFrom}T00:00:00.000Z`);
    }
    if (query.dateTo) {
      dueRange.lte = new Date(`${query.dateTo}T23:59:59.999Z`);
    }
    where.nextDueDate = dueRange;
  } else if (query.status) {
    const st = query.status.toUpperCase();
    if (st === 'TERLAMBAT') {
      where.nextDueDate = { not: null, lt: todayUtc };
    } else if (st === 'MENDEKATI_TENGGAT') {
      where.nextDueDate = { gte: todayUtc, lte: cutoffUtc };
    } else if (st === 'SEMUA' || st === 'TERJADWAL_BERKALA') {
      where.nextDueDate = { not: null };
    }
  } else {
    // Default: tampilkan yang sudah lewat tenggat atau mendekati tenggat dalam leadDays ke depan
    where.nextDueDate = { not: null, lte: cutoffUtc };
  }

  if (query.search) {
    where.OR = [
      { scheduleCode: { contains: query.search } },
      { serviceRequestRel: { requestCode: { contains: query.search } } },
      {
        serviceRequestRel: {
          customerRel: { fullName: { contains: query.search } },
        },
      },
      {
        serviceRequestRel: {
          customerRel: { customerCode: { contains: query.search } },
        },
      },
    ];
  }

  const orderBy = parseSortOrder(
    query.sort,
    ['nextDueDate', 'completedAt', 'scheduleCode'] as const,
    'nextDueDate',
    'asc'
  );
  const skip = (query.page - 1) * query.pageSize;

  const [rows, totalItems] = await Promise.all([
    prisma.desludgingSchedules.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
      select: {
        id: true,
        scheduleCode: true,
        serviceRequestId: true,
        completedAt: true,
        nextDueDate: true,
        volumeLiter: true,
        serviceRequestRel: {
          select: {
            id: true,
            requestCode: true,
            serviceType: true,
            customerRel: {
              select: CUSTOMER_SUMMARY_SELECT,
            },
          },
        },
      },
    }),
    prisma.desludgingSchedules.count({ where }),
  ]);

  const items = rows.map((row) => {
    const dueMs = row.nextDueDate ? row.nextDueDate.getTime() : todayUtc.getTime();
    const daysRemaining = Math.ceil(
      (dueMs - todayUtc.getTime()) / (24 * 60 * 60 * 1000)
    );
    const reminderStatus =
      daysRemaining < 0
        ? 'TERLAMBAT'
        : daysRemaining <= leadDays
          ? 'MENDEKATI_TENGGAT'
          : 'TERJADWAL';

    return {
      ...row,
      daysRemaining,
      reminderStatus,
      serviceRequestRel: {
        ...row.serviceRequestRel,
        customerRel: maskCustomerInRelation(
          row.serviceRequestRel.customerRel,
          actor,
          false
        ),
      },
    };
  });

  return {
    items,
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
    config: {
      periodicMonths,
      leadDays,
      status: periodicMonths !== null ? 'AKTIF' : 'MENUNGGU_VALIDASI',
    },
  };
}

export async function getTodayAndUpcomingSchedules(actor: AuthenticatedUser) {
  const now = new Date();
  const todayWibIso = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

  const startOfTodayWib = new Date(`${todayWibIso}T00:00:00.000+07:00`);
  const endOfTodayWib = new Date(`${todayWibIso}T23:59:59.999+07:00`);

  const officerFilter: Prisma.DesludgingSchedulesWhereInput =
    actor.roleCode === 'PETUGAS_L2T'
      ? {
          scheduleOfficersDesludgingScheduleId: {
            some: { userId: actor.id },
          },
        }
      : {};

  const scheduleSelect = {
    id: true,
    scheduleCode: true,
    serviceRequestId: true,
    scheduledStart: true,
    scheduledEnd: true,
    status: true,
    vehicleFleetRel: {
      select: {
        id: true,
        code: true,
        plateNumber: true,
      },
    },
    scheduleOfficersDesludgingScheduleId: {
      select: {
        userId: true,
        userRel: { select: SAFE_USER_SUMMARY_SELECT },
      },
    },
    serviceRequestRel: {
      select: {
        id: true,
        requestCode: true,
        serviceType: true,
        customerRel: {
          select: CUSTOMER_SUMMARY_SELECT,
        },
      },
    },
  } as const;

  const [todayRows, upcomingRows] = await Promise.all([
    prisma.desludgingSchedules.findMany({
      where: {
        ...officerFilter,
        scheduledStart: { gte: startOfTodayWib, lte: endOfTodayWib },
        status: { notIn: ['BATAL', 'JADWAL_ULANG'] },
      },
      orderBy: { scheduledStart: 'asc' },
      take: 20,
      select: scheduleSelect,
    }),
    prisma.desludgingSchedules.findMany({
      where: {
        ...officerFilter,
        scheduledStart: { gt: endOfTodayWib },
        status: { in: ['TERJADWAL', 'BERANGKAT', 'BERLANGSUNG'] },
      },
      orderBy: { scheduledStart: 'asc' },
      take: 8,
      select: scheduleSelect,
    }),
  ]);

  const formatRow = (row: (typeof todayRows)[number]) => {
    const isAssigned = row.scheduleOfficersDesludgingScheduleId.some(
      (o) => o.userId === actor.id
    );
    return {
      id: row.id,
      scheduleCode: row.scheduleCode,
      serviceRequestId: row.serviceRequestId,
      targetHref: `/layanan-lumpur-tinja/${row.serviceRequestId}`,
      scheduledStart: row.scheduledStart,
      scheduledEnd: row.scheduledEnd,
      status: row.status,
      vehicleFleet: row.vehicleFleetRel,
      officers: row.scheduleOfficersDesludgingScheduleId.map((o) => o.userRel),
      serviceRequest: {
        id: row.serviceRequestRel.id,
        requestCode: row.serviceRequestRel.requestCode,
        serviceType: row.serviceRequestRel.serviceType,
        customer: maskCustomerInRelation(
          row.serviceRequestRel.customerRel,
          actor,
          isAssigned
        ),
      },
    };
  };

  return {
    todayDate: todayWibIso,
    todaySchedules: todayRows.map(formatRow),
    upcomingSchedules: upcomingRows.map(formatRow),
  };
}
