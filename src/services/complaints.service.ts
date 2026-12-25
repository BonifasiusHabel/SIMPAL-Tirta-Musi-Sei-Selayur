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

export const COMPLAINT_PRIORITIES = [
  'RENDAH',
  'SEDANG',
  'TINGGI',
  'DARURAT',
] as const;
export type ComplaintPriority = (typeof COMPLAINT_PRIORITIES)[number];

export const COMPLAINT_STATUSES = [
  'TERBUKA',
  'DITUGASKAN',
  'DIPROSES',
  'MENUNGGU_KONFIRMASI',
  'SELESAI',
  'DIBUKA_KEMBALI',
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const COMPLAINT_ACTION_TYPES = [
  'CATATAN',
  'STATUS',
  'PENUGASAN',
  'KONFIRMASI',
] as const;
export type ComplaintActionType = (typeof COMPLAINT_ACTION_TYPES)[number];

export const COMPLAINT_ACTION_ALLOWED_STATUS_AFTER = [
  'TERBUKA',
  'DITUGASKAN',
  'DIPROSES',
  'MENUNGGU_KONFIRMASI',
] as const;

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

const COMPLAINT_BASE_SELECT = {
  id: true,
  ticketCode: true,
  customerId: true,
  complaintCategoryId: true,
  channel: true,
  priority: true,
  title: true,
  description: true,
  status: true,
  assignedTo: true,
  assignedUnit: true,
  dueAt: true,
  resolvedAt: true,
  closedAt: true,
  closedBy: true,
  reopenReason: true,
  createdAt: true,
  updatedAt: true,
  createdBy: true,
  customerRel: {
    select: CUSTOMER_SUMMARY_SELECT,
  },
  complaintCategoryRel: {
    select: {
      id: true,
      code: true,
      name: true,
      defaultPriority: true,
      slaHours: true,
      isActive: true,
    },
  },
  assignedToRel: {
    select: SAFE_USER_SUMMARY_SELECT,
  },
  closedByRel: {
    select: SAFE_USER_SUMMARY_SELECT,
  },
  createdByRel: {
    select: SAFE_USER_SUMMARY_SELECT,
  },
} as const satisfies Prisma.ComplaintsSelect;

const COMPLAINT_DETAIL_SELECT = {
  ...COMPLAINT_BASE_SELECT,
  complaintActionsComplaintId: {
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      complaintId: true,
      actorId: true,
      actionType: true,
      description: true,
      statusBefore: true,
      statusAfter: true,
      createdAt: true,
      actorRel: {
        select: SAFE_USER_SUMMARY_SELECT,
      },
    },
  },
} as const satisfies Prisma.ComplaintsSelect;

type ComplaintBaseRow = Prisma.ComplaintsGetPayload<{
  select: typeof COMPLAINT_BASE_SELECT;
}>;

type ComplaintDetailRow = Prisma.ComplaintsGetPayload<{
  select: typeof COMPLAINT_DETAIL_SELECT;
}>;

export const complaintCreateSchema = z.object({
  customerId: z
    .string({
      required_error:
        'Data induk pelanggan wajib dipilih untuk mencatat tiket keluhan (BR-01 & FR-KLH-01).',
      invalid_type_error: 'ID pelanggan harus berupa teks UUID.',
    })
    .trim()
    .uuid('Format ID pelanggan (customerId) tidak valid.'),
  complaintCategoryId: z
    .union([
      z.string().trim().uuid('Format ID kategori keluhan tidak valid.'),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === '' || v === undefined ? null : v)),
  channel: z
    .string({
      required_error: 'Kanal masuk keluhan wajib diisi.',
      invalid_type_error: 'Kanal masuk keluhan harus berupa teks.',
    })
    .trim()
    .min(2, 'Kanal masuk keluhan minimal 2 karakter.')
    .max(50, 'Kanal masuk keluhan maksimal 50 karakter.')
    .transform((v) => v.toUpperCase()),
  priority: z
    .enum(COMPLAINT_PRIORITIES, {
      errorMap: () => ({
        message: `Prioritas keluhan wajib salah satu dari: ${COMPLAINT_PRIORITIES.join(', ')}.`,
      }),
    })
    .optional(),
  title: z
    .string({
      required_error: 'Judul ringkas keluhan wajib diisi.',
      invalid_type_error: 'Judul keluhan harus berupa teks.',
    })
    .trim()
    .min(3, 'Judul ringkas keluhan minimal 3 karakter.')
    .max(255, 'Judul ringkas keluhan maksimal 255 karakter.'),
  description: z
    .string({
      required_error: 'Isi/rincian keluhan pelanggan wajib diisi.',
      invalid_type_error: 'Isi keluhan harus berupa teks.',
    })
    .trim()
    .min(5, 'Isi/rincian keluhan minimal 5 karakter.')
    .max(4000, 'Isi/rincian keluhan maksimal 4000 karakter.'),
});

export const complaintAssignSchema = z
  .object({
    assignedTo: z
      .union([
        z.string().trim().uuid('Format ID petugas penanggung jawab tidak valid.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    assignedUnit: z
      .union([
        z.string().trim().max(255, 'Nama unit penanggung jawab maksimal 255 karakter.'),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
    priority: z
      .enum(COMPLAINT_PRIORITIES, {
        errorMap: () => ({
          message: `Prioritas wajib salah satu dari: ${COMPLAINT_PRIORITIES.join(', ')}.`,
        }),
      })
      .optional(),
    notes: z
      .union([
        z.string().trim().max(2000, 'Catatan penugasan maksimal 2000 karakter.'),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === '' || v === undefined ? null : v)),
  })
  .refine(
    (data) => Boolean(data.assignedTo || data.assignedUnit),
    {
      message:
        'Minimal salah satu dari petugas pelaksana (assignedTo) atau unit penanggung jawab (assignedUnit) wajib ditetapkan.',
      path: ['assignedTo'],
    }
  );

export const complaintActionCreateSchema = z.object({
  actionType: z.enum(COMPLAINT_ACTION_TYPES, {
    errorMap: () => ({
      message: `Jenis tindakan wajib salah satu dari: ${COMPLAINT_ACTION_TYPES.join(', ')}.`,
    }),
  }),
  description: z
    .string({
      required_error: 'Catatan tindakan penanganan wajib diisi.',
      invalid_type_error: 'Catatan tindakan harus berupa teks.',
    })
    .trim()
    .min(3, 'Catatan tindakan penanganan minimal 3 karakter.')
    .max(4000, 'Catatan tindakan penanganan maksimal 4000 karakter.'),
  statusAfter: z
    .enum(COMPLAINT_ACTION_ALLOWED_STATUS_AFTER, {
      errorMap: () => ({
        message:
          'Status penanganan hanya boleh TERBUKA, DITUGASKAN, DIPROSES, atau MENUNGGU_KONFIRMASI.',
      }),
    })
    .optional(),
});

export const complaintCloseSchema = z.object({
  confirmationNotes: z
    .string({
      required_error: 'Catatan konfirmasi penyelesaian keluhan wajib diisi.',
      invalid_type_error: 'Catatan konfirmasi harus berupa teks.',
    })
    .trim()
    .min(5, 'Catatan konfirmasi penyelesaian minimal 5 karakter.')
    .max(2000, 'Catatan konfirmasi penyelesaian maksimal 2000 karakter.'),
});

export const complaintReopenSchema = z.object({
  reason: z
    .string({
      required_error: 'Alasan pembukaan kembali tiket keluhan wajib diisi.',
      invalid_type_error: 'Alasan pembukaan kembali harus berupa teks.',
    })
    .trim()
    .min(5, 'Alasan pembukaan kembali tiket minimal 5 karakter.')
    .max(1000, 'Alasan pembukaan kembali maksimal 1000 karakter.'),
});

async function acquireTicketSequenceLock(
  tx: PrismaTransactionClient
): Promise<void> {
  await tx.$executeRaw`
    DECLARE @lockRes INT;
    EXEC @lockRes = sp_getapplock
      @Resource = N'simpal_complaint_ticket_code_seq',
      @LockMode = N'Exclusive',
      @LockOwner = N'Transaction',
      @LockTimeout = 15000;
    IF @lockRes < 0
    BEGIN
      THROW 50003, 'Gagal memperoleh kunci urutan nomor tiket keluhan.', 1;
    END
  `;
}

async function generateAtomicTicketCode(
  tx: PrismaTransactionClient,
  now: Date
): Promise<string> {
  await acquireTicketSequenceLock(tx);
  const year = now.getFullYear();
  const prefix = `KLH-${year}-`;

  const latest = await tx.complaints.findFirst({
    where: { ticketCode: { startsWith: prefix } },
    orderBy: { ticketCode: 'desc' },
    select: { ticketCode: true },
  });

  let nextSeq = 1;
  if (latest?.ticketCode) {
    const parsed = Number.parseInt(
      latest.ticketCode.slice(prefix.length),
      10
    );
    if (Number.isFinite(parsed) && parsed >= 1) {
      nextSeq = parsed + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(4, '0')}`;
}

export interface ComputedComplaintSlaInfo {
  slaStatus: 'MENUNGGU_VALIDASI' | 'DALAM_BATAS' | 'MELEWATI_BATAS';
  isOverdue: boolean;
  breachedSla: boolean;
  resolutionDurationMinutes: number | null;
  resolutionDurationHours: number | null;
}

/**
 * FR-KLH-05: Menghitung durasi penyelesaian tiket & status keterlambatan SLA berdasarkan dueAt
 * tanpa pernah mengarang batas jam SLA apabila sla_hours masih null (MENUNGGU_VALIDASI).
 */
export function computeComplaintSlaMetrics(row: {
  status: string;
  createdAt: Date;
  dueAt: Date | null;
  resolvedAt: Date | null;
  closedAt: Date | null;
}): ComputedComplaintSlaInfo {
  const now = new Date();
  const effectiveFinish = row.closedAt ?? row.resolvedAt;

  let resolutionDurationMinutes: number | null = null;
  let resolutionDurationHours: number | null = null;

  if (effectiveFinish) {
    const diffMs = Math.max(
      0,
      effectiveFinish.getTime() - row.createdAt.getTime()
    );
    resolutionDurationMinutes = Math.round(diffMs / 60_000);
    resolutionDurationHours = Number((diffMs / 3_600_000).toFixed(2));
  }

  if (!row.dueAt) {
    return {
      slaStatus: 'MENUNGGU_VALIDASI',
      isOverdue: false,
      breachedSla: false,
      resolutionDurationMinutes,
      resolutionDurationHours,
    };
  }

  const isClosed = row.status === 'SELESAI';
  const comparisonTimestamp = isClosed
    ? (effectiveFinish ?? now).getTime()
    : now.getTime();
  const breachedSla = comparisonTimestamp > row.dueAt.getTime();
  const isOverdue = !isClosed && now.getTime() > row.dueAt.getTime();

  return {
    slaStatus: breachedSla ? 'MELEWATI_BATAS' : 'DALAM_BATAS',
    isOverdue,
    breachedSla,
    resolutionDurationMinutes,
    resolutionDurationHours,
  };
}

function formatComplaintBaseRow(
  row: ComplaintBaseRow,
  actor: AuthenticatedUser
) {
  const isAssignedTask =
    actor.roleCode === 'PETUGAS_L2T' && row.assignedTo === actor.id;
  const fullPii = canViewFullPii(actor.roleCode, { isAssignedTask });

  const maskedCustomer = row.customerRel
    ? {
        ...applyPiiMasking(row.customerRel, actor.roleCode, {
          isAssignedTask,
        }),
        piiMasked: !fullPii,
      }
    : null;

  const slaMetrics = computeComplaintSlaMetrics(row);

  return {
    ...row,
    customerRel: maskedCustomer,
    ...slaMetrics,
  };
}

function formatComplaintDetailRow(
  row: ComplaintDetailRow,
  actor: AuthenticatedUser,
  attachments: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: bigint;
    createdAt: Date;
  }>
) {
  const { complaintActionsComplaintId, ...basePart } = row;
  const formattedBase = formatComplaintBaseRow(basePart, actor);

  return {
    ...formattedBase,
    actions: complaintActionsComplaintId,
    attachments: attachments.map((att) => ({
      ...att,
      downloadUrl: `/api/attachments/${att.id}`,
    })),
  };
}

/* ============================================================================
 * 1. DAFTAR, PENCATATAN & RINCIAN TIKET KELUHAN (FR-KLH-01, FR-KLH-05, FR-KLH-06)
 * ============================================================================ */

const COMPLAINT_SORT_FIELDS = [
  'createdAt',
  'ticketCode',
  'priority',
  'status',
  'dueAt',
] as const;

export interface ComplaintListFilter extends ListQueryParams {
  priority?: string;
  complaintCategoryId?: string;
  customerId?: string;
  overdue?: string;
}

export async function listComplaints(
  actor: AuthenticatedUser,
  query: ComplaintListFilter
) {
  const where: Prisma.ComplaintsWhereInput = {};

  if (actor.roleCode === 'PETUGAS_L2T') {
    where.assignedTo = actor.id;
  }

  if (query.status) {
    const st = query.status.toUpperCase();
    if ((COMPLAINT_STATUSES as readonly string[]).includes(st)) {
      where.status = st;
    } else if (st === 'BELUM_SELESAI') {
      where.status = { not: 'SELESAI' };
    } else if (st === 'MELEWATI_BATAS' || st === 'OVERDUE') {
      where.status = { not: 'SELESAI' };
      where.dueAt = { not: null, lt: new Date() };
    } else {
      throw new AppError(
        'VALIDATION_ERROR',
        `Status tiket keluhan '${query.status}' tidak dikenali.`,
        400,
        [
          {
            field: 'status',
            message: `Gunakan salah satu dari: ${COMPLAINT_STATUSES.join(', ')}.`,
          },
        ]
      );
    }
  }

  if (query.priority) {
    const pr = query.priority.toUpperCase();
    if (!(COMPLAINT_PRIORITIES as readonly string[]).includes(pr)) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Prioritas keluhan '${query.priority}' tidak dikenali.`,
        400,
        [
          {
            field: 'priority',
            message: `Gunakan salah satu dari: ${COMPLAINT_PRIORITIES.join(', ')}.`,
          },
        ]
      );
    }
    where.priority = pr;
  }

  if (query.complaintCategoryId) {
    where.complaintCategoryId = UUID_SCHEMA.parse(query.complaintCategoryId);
  }

  if (query.customerId) {
    where.customerId = UUID_SCHEMA.parse(query.customerId);
  }

  if (query.overdue === 'true') {
    where.status = { not: 'SELESAI' };
    where.dueAt = { not: null, lt: new Date() };
  }

  if (query.search) {
    where.OR = [
      { ticketCode: { contains: query.search } },
      { title: { contains: query.search } },
      { description: { contains: query.search } },
      { assignedUnit: { contains: query.search } },
      { customerRel: { customerCode: { contains: query.search } } },
      { customerRel: { fullName: { contains: query.search } } },
    ];
  }

  const createdRange = buildDateRangeFilter(query.dateFrom, query.dateTo);
  if (createdRange) {
    where.createdAt = createdRange;
  }

  const orderBy = parseSortOrder(
    query.sort,
    COMPLAINT_SORT_FIELDS,
    'createdAt',
    'desc'
  );
  const skip = (query.page - 1) * query.pageSize;

  const [rows, totalItems] = await Promise.all([
    prisma.complaints.findMany({
      where,
      orderBy,
      skip,
      take: query.pageSize,
      select: COMPLAINT_BASE_SELECT,
    }),
    prisma.complaints.count({ where }),
  ]);

  return {
    items: rows.map((row) => formatComplaintBaseRow(row, actor)),
    page: query.page,
    pageSize: query.pageSize,
    totalItems,
  };
}

export async function createComplaint(
  actor: AuthenticatedUser,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const input = complaintCreateSchema.parse(rawInput);

  let categoryInfo: {
    id: string;
    code: string;
    name: string;
    defaultPriority: string;
    slaHours: number | null;
    isActive: boolean;
  } | null = null;

  if (input.complaintCategoryId) {
    categoryInfo = await prisma.complaintCategories.findUnique({
      where: { id: input.complaintCategoryId },
      select: {
        id: true,
        code: true,
        name: true,
        defaultPriority: true,
        slaHours: true,
        isActive: true,
      },
    });

    if (!categoryInfo || !categoryInfo.isActive) {
      throw new AppError(
        'INVALID_COMPLAINT_CATEGORY',
        'Kategori keluhan yang dipilih tidak ditemukan atau sudah nonaktif.',
        422,
        [
          {
            field: 'complaintCategoryId',
            message: 'Pilih kategori keluhan referensi yang aktif.',
          },
        ]
      );
    }
  }

  const resolvedPriority: ComplaintPriority =
    input.priority ??
    ((categoryInfo?.defaultPriority as ComplaintPriority | undefined) ??
      'SEDANG');

  const created = await prisma.$transaction(async (tx) => {
    await assertActiveMasterCustomer(input.customerId, tx);

    const now = new Date();
    const ticketCode = await generateAtomicTicketCode(tx, now);

    // GUARDRAIL FR-KLH-05: Hitung dueAt otomatis HANYA bila sla_hours sudah diisi resmi;
    // bila sla_hours masih null (MENUNGGU_VALIDASI), biarkan dueAt = null (jangan mengarang SLA!).
    const dueAt =
      categoryInfo &&
      categoryInfo.slaHours !== null &&
      categoryInfo.slaHours > 0
        ? new Date(now.getTime() + categoryInfo.slaHours * 60 * 60 * 1000)
        : null;

    const saved = await tx.complaints.create({
      data: {
        ticketCode,
        customerId: input.customerId,
        complaintCategoryId: categoryInfo?.id ?? null,
        channel: input.channel,
        priority: resolvedPriority,
        title: input.title,
        description: input.description,
        status: 'TERBUKA',
        dueAt,
        createdAt: now,
        createdBy: actor.id,
      },
    });

    await tx.complaintActions.create({
      data: {
        complaintId: saved.id,
        actorId: actor.id,
        actionType: 'STATUS',
        description: `Tiket keluhan baru dicatat melalui kanal ${input.channel} dengan prioritas ${resolvedPriority}.`,
        statusBefore: null,
        statusAfter: 'TERBUKA',
        createdAt: now,
      },
    });

    const supervisors = await tx.users.findMany({
      where: { isActive: true, roleCode: 'PENGAWAS' },
      select: { id: true },
    });
    for (const sup of supervisors) {
      await createNotificationInTx(tx, {
        userId: sup.id,
        title: `Tiket Keluhan Baru ${ticketCode} (${resolvedPriority})`,
        message: `${actor.fullName} mencatat keluhan baru "${input.title}" yang menunggu penugasan.`,
        entityType: 'COMPLAINT',
        entityId: saved.id,
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'CREATE',
      entityType: 'COMPLAINT',
      entityId: saved.id,
      oldValues: null,
      newValues: {
        id: saved.id,
        ticketCode: saved.ticketCode,
        customerId: saved.customerId,
        complaintCategoryId: saved.complaintCategoryId,
        channel: saved.channel,
        priority: saved.priority,
        title: saved.title,
        status: saved.status,
        dueAt: saved.dueAt,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return tx.complaints.findUniqueOrThrow({
      where: { id: saved.id },
      select: COMPLAINT_DETAIL_SELECT,
    });
  });

  return formatComplaintDetailRow(created, actor, []);
}

export async function getComplaintDetail(
  actor: AuthenticatedUser,
  complaintIdParam: string
) {
  const validId = UUID_SCHEMA.parse(complaintIdParam);

  const row = await prisma.complaints.findUnique({
    where: { id: validId },
    select: COMPLAINT_DETAIL_SELECT,
  });

  if (!row) {
    throw new AppError('NOT_FOUND', 'Data tiket keluhan tidak ditemukan.', 404);
  }

  if (actor.roleCode === 'PETUGAS_L2T' && row.assignedTo !== actor.id) {
    throw new AppError(
      'FORBIDDEN',
      'Petugas L2T hanya berhak mengakses tiket keluhan yang ditugaskan kepadanya.',
      403
    );
  }

  const attachments = await prisma.attachments.findMany({
    where: {
      entityType: 'COMPLAINT',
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

  return formatComplaintDetailRow(row, actor, attachments);
}

/* ============================================================================
 * 2. PENUGASAN, TINDAKAN BERURUTAN, KONFIRMASI TUTUP & BUKA KEMBALI (FR-KLH-02..04, BR-09)
 * ============================================================================ */

export async function assignComplaint(
  actor: AuthenticatedUser,
  complaintIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(complaintIdParam);
  const input = complaintAssignSchema.parse(rawInput);

  const existing = await prisma.complaints.findUnique({
    where: { id: validId },
    select: {
      id: true,
      ticketCode: true,
      title: true,
      priority: true,
      status: true,
      assignedTo: true,
      assignedUnit: true,
    },
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Data tiket keluhan tidak ditemukan.', 404);
  }

  if (existing.status === 'SELESAI') {
    throw new AppError(
      'COMPLAINT_ALREADY_CLOSED',
      `Tiket ${existing.ticketCode} sudah berstatus SELESAI. Buka kembali tiket terlebih dahulu bila perlu penugasan ulang.`,
      422
    );
  }

  let assigneeInfo: {
    id: string;
    username: string;
    fullName: string;
    roleCode: string;
    isActive: boolean;
  } | null = null;

  if (input.assignedTo) {
    assigneeInfo = await prisma.users.findUnique({
      where: { id: input.assignedTo },
      select: {
        id: true,
        username: true,
        fullName: true,
        roleCode: true,
        isActive: true,
      },
    });

    if (!assigneeInfo || !assigneeInfo.isActive) {
      throw new AppError(
        'ASSIGNEE_NOT_ACTIVE',
        'Petugas yang ditugaskan tidak ditemukan atau berstatus nonaktif.',
        422,
        [{ field: 'assignedTo', message: 'Pilih petugas yang terdaftar dan aktif.' }]
      );
    }

    if (
      !['PETUGAS_L2T', 'OPERATOR', 'PENGAWAS', 'CS'].includes(
        assigneeInfo.roleCode
      )
    ) {
      throw new AppError(
        'INVALID_ASSIGNEE_ROLE',
        `Peran ${assigneeInfo.roleCode} tidak dapat ditugaskan sebagai pelaksana teknis keluhan.`,
        422,
        [
          {
            field: 'assignedTo',
            message: 'Pilih petugas operasional yang berhak menangani keluhan.',
          },
        ]
      );
    }
  }

  const nextPriority = input.priority ?? existing.priority;
  const nextStatus =
    existing.status === 'TERBUKA' || existing.status === 'DIBUKA_KEMBALI'
      ? 'DITUGASKAN'
      : existing.status;

  const targetDescParts: string[] = [];
  if (assigneeInfo) {
    targetDescParts.push(
      `petugas ${assigneeInfo.fullName} (@${assigneeInfo.username})`
    );
  }
  if (input.assignedUnit) {
    targetDescParts.push(`unit ${input.assignedUnit}`);
  }
  const autoDescription = input.notes
    ? `Penugasan kepada ${targetDescParts.join(' / ')} (Prioritas: ${nextPriority}). Catatan: ${input.notes}`
    : `Penugasan keluhan kepada ${targetDescParts.join(' / ')} dengan prioritas ${nextPriority}.`;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.complaints.update({
      where: { id: existing.id },
      data: {
        ...(input.assignedTo !== undefined
          ? { assignedTo: input.assignedTo }
          : {}),
        ...(input.assignedUnit !== undefined
          ? { assignedUnit: input.assignedUnit }
          : {}),
        priority: nextPriority,
        status: nextStatus,
      },
    });

    await tx.complaintActions.create({
      data: {
        complaintId: existing.id,
        actorId: actor.id,
        actionType: 'PENUGASAN',
        description: autoDescription,
        statusBefore: existing.status,
        statusAfter: nextStatus,
      },
    });

    if (assigneeInfo) {
      await createNotificationInTx(tx, {
        userId: assigneeInfo.id,
        title: `Penugasan Keluhan ${existing.ticketCode} (${nextPriority})`,
        message: `Anda ditugaskan menangani keluhan "${existing.title}" oleh ${actor.fullName}.`,
        entityType: 'COMPLAINT',
        entityId: existing.id,
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'COMPLAINT',
      entityId: existing.id,
      oldValues: {
        priority: existing.priority,
        status: existing.status,
        assignedTo: existing.assignedTo,
        assignedUnit: existing.assignedUnit,
      },
      newValues: {
        priority: nextPriority,
        status: nextStatus,
        assignedTo:
          input.assignedTo !== undefined
            ? input.assignedTo
            : existing.assignedTo,
        assignedUnit:
          input.assignedUnit !== undefined
            ? input.assignedUnit
            : existing.assignedUnit,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return tx.complaints.findUniqueOrThrow({
      where: { id: existing.id },
      select: COMPLAINT_DETAIL_SELECT,
    });
  });

  const attachments = await prisma.attachments.findMany({
    where: {
      entityType: 'COMPLAINT',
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

  return formatComplaintDetailRow(updated, actor, attachments);
}

export async function addComplaintAction(
  actor: AuthenticatedUser,
  complaintIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(complaintIdParam);

  // GUARDRAIL BR-09: Tolak eksplisit HTTP 422 apabila pemanggil mencoba mengubah status langsung ke SELESAI atau DIBUKA_KEMBALI lewat /actions!
  if (typeof rawInput === 'object' && rawInput !== null) {
    const rawStatusAfter = (rawInput as { statusAfter?: unknown }).statusAfter;
    if (
      typeof rawStatusAfter === 'string' &&
      ['SELESAI', 'DIBUKA_KEMBALI'].includes(rawStatusAfter.trim().toUpperCase())
    ) {
      throw new AppError(
        'CLOSE_CONFIRMATION_REQUIRED',
        'Pelanggaran BR-09: Tiket keluhan tidak dapat diubah langsung ke SELESAI atau DIBUKA_KEMBALI melalui pencatatan tindakan (/actions). Penyelesaian wajib dikonfirmasi melalui /close oleh CS atau Pengawas.',
        422,
        [
          {
            field: 'statusAfter',
            message:
              'Gunakan status MENUNGGU_KONFIRMASI setelah penanganan selesai, lalu konfirmasi lewat endpoint /close.',
          },
        ]
      );
    }
  }

  const input = complaintActionCreateSchema.parse(rawInput);

  const existing = await prisma.complaints.findUnique({
    where: { id: validId },
    select: {
      id: true,
      ticketCode: true,
      title: true,
      status: true,
      assignedTo: true,
      resolvedAt: true,
      createdBy: true,
    },
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Data tiket keluhan tidak ditemukan.', 404);
  }

  if (actor.roleCode === 'PETUGAS_L2T' && existing.assignedTo !== actor.id) {
    throw new AppError(
      'FORBIDDEN',
      'Petugas L2T hanya berhak mencatat tindakan pada tiket keluhan yang ditugaskan kepadanya.',
      403
    );
  }

  if (existing.status === 'SELESAI') {
    throw new AppError(
      'COMPLAINT_ALREADY_CLOSED',
      `Tiket ${existing.ticketCode} sudah ditutup (SELESAI). Buka kembali tiket (/reopen) terlebih dahulu untuk menambah tindakan baru.`,
      422
    );
  }

  const nextStatus = input.statusAfter ?? existing.status;
  const now = new Date();
  const shouldSetResolvedAt =
    nextStatus === 'MENUNGGU_KONFIRMASI' && !existing.resolvedAt;

  const updated = await prisma.$transaction(async (tx) => {
    if (nextStatus !== existing.status || shouldSetResolvedAt) {
      await tx.complaints.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          ...(shouldSetResolvedAt ? { resolvedAt: now } : {}),
        },
      });
    }

    const createdAction = await tx.complaintActions.create({
      data: {
        complaintId: existing.id,
        actorId: actor.id,
        actionType: input.actionType,
        description: input.description,
        statusBefore: existing.status,
        statusAfter: nextStatus,
        createdAt: now,
      },
    });

    if (
      nextStatus === 'MENUNGGU_KONFIRMASI' &&
      existing.status !== 'MENUNGGU_KONFIRMASI'
    ) {
      const recipients = new Set<string>();
      if (existing.createdBy && existing.createdBy !== actor.id) {
        recipients.add(existing.createdBy);
      }
      const supervisors = await tx.users.findMany({
        where: { isActive: true, roleCode: { in: ['PENGAWAS', 'CS'] } },
        select: { id: true },
      });
      for (const sup of supervisors) {
        if (sup.id !== actor.id) recipients.add(sup.id);
      }
      for (const uid of recipients) {
        await createNotificationInTx(tx, {
          userId: uid,
          title: `Keluhan ${existing.ticketCode} Menunggu Konfirmasi Tutup`,
          message: `${actor.fullName} telah menyelesaikan penanganan lapangan pada tiket "${existing.title}" dan menunggu konfirmasi penutupan.`,
          entityType: 'COMPLAINT',
          entityId: existing.id,
        });
      }
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'COMPLAINT',
      entityId: existing.id,
      oldValues: {
        status: existing.status,
      },
      newValues: {
        status: nextStatus,
        actionId: createdAction.id,
        actionType: createdAction.actionType,
        description: createdAction.description,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return tx.complaints.findUniqueOrThrow({
      where: { id: existing.id },
      select: COMPLAINT_DETAIL_SELECT,
    });
  });

  const attachments = await prisma.attachments.findMany({
    where: {
      entityType: 'COMPLAINT',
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

  return formatComplaintDetailRow(updated, actor, attachments);
}

export async function closeComplaint(
  actor: AuthenticatedUser,
  complaintIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(complaintIdParam);
  const input = complaintCloseSchema.parse(rawInput);

  const existing = await prisma.complaints.findUnique({
    where: { id: validId },
    select: {
      id: true,
      ticketCode: true,
      title: true,
      status: true,
      assignedTo: true,
      resolvedAt: true,
    },
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Data tiket keluhan tidak ditemukan.', 404);
  }

  if (existing.status === 'SELESAI') {
    throw new AppError(
      'COMPLAINT_ALREADY_CLOSED',
      `Tiket keluhan ${existing.ticketCode} sudah berstatus SELESAI.`,
      422
    );
  }

  const now = new Date();

  const closed = await prisma.$transaction(async (tx) => {
    await tx.complaints.update({
      where: { id: existing.id },
      data: {
        status: 'SELESAI',
        resolvedAt: existing.resolvedAt ?? now,
        closedAt: now,
        closedBy: actor.id,
      },
    });

    await tx.complaintActions.create({
      data: {
        complaintId: existing.id,
        actorId: actor.id,
        actionType: 'KONFIRMASI',
        description: `Konfirmasi penutupan tiket: ${input.confirmationNotes}`,
        statusBefore: existing.status,
        statusAfter: 'SELESAI',
        createdAt: now,
      },
    });

    if (existing.assignedTo && existing.assignedTo !== actor.id) {
      await createNotificationInTx(tx, {
        userId: existing.assignedTo,
        title: `Tiket Keluhan ${existing.ticketCode} Dikonfirmasi Selesai`,
        message: `${actor.fullName} telah mengonfirmasi dan menutup tiket keluhan "${existing.title}".`,
        entityType: 'COMPLAINT',
        entityId: existing.id,
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'COMPLAINT',
      entityId: existing.id,
      oldValues: {
        status: existing.status,
        closedAt: null,
        closedBy: null,
      },
      newValues: {
        status: 'SELESAI',
        closedAt: now,
        closedBy: actor.id,
        confirmationNotes: input.confirmationNotes,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return tx.complaints.findUniqueOrThrow({
      where: { id: existing.id },
      select: COMPLAINT_DETAIL_SELECT,
    });
  });

  const attachments = await prisma.attachments.findMany({
    where: {
      entityType: 'COMPLAINT',
      entityId: closed.id,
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

  return formatComplaintDetailRow(closed, actor, attachments);
}

export async function reopenComplaint(
  actor: AuthenticatedUser,
  complaintIdParam: string,
  rawInput: unknown,
  meta: ClientRequestMeta
) {
  const validId = UUID_SCHEMA.parse(complaintIdParam);
  const input = complaintReopenSchema.parse(rawInput);

  const existing = await prisma.complaints.findUnique({
    where: { id: validId },
    select: {
      id: true,
      ticketCode: true,
      title: true,
      status: true,
      assignedTo: true,
      closedAt: true,
      closedBy: true,
    },
  });

  if (!existing) {
    throw new AppError('NOT_FOUND', 'Data tiket keluhan tidak ditemukan.', 404);
  }

  if (existing.status !== 'SELESAI') {
    throw new AppError(
      'COMPLAINT_NOT_CLOSED',
      `Tiket keluhan ${existing.ticketCode} masih berstatus ${existing.status} dan belum ditutup.`,
      422
    );
  }

  const now = new Date();

  const reopened = await prisma.$transaction(async (tx) => {
    // BR-09: Melanjutkan riwayat pada tiket yang SAMA (tidak membuat tiket baru)
    await tx.complaints.update({
      where: { id: existing.id },
      data: {
        status: 'DIBUKA_KEMBALI',
        reopenReason: input.reason,
        resolvedAt: null,
        closedAt: null,
        closedBy: null,
      },
    });

    await tx.complaintActions.create({
      data: {
        complaintId: existing.id,
        actorId: actor.id,
        actionType: 'STATUS',
        description: `Tiket dibuka kembali oleh ${actor.fullName}. Alasan: ${input.reason}`,
        statusBefore: 'SELESAI',
        statusAfter: 'DIBUKA_KEMBALI',
        createdAt: now,
      },
    });

    if (existing.assignedTo && existing.assignedTo !== actor.id) {
      await createNotificationInTx(tx, {
        userId: existing.assignedTo,
        title: `Tiket Keluhan ${existing.ticketCode} Dibuka Kembali`,
        message: `Tiket "${existing.title}" dibuka kembali oleh ${actor.fullName}. Alasan: ${input.reason}`,
        entityType: 'COMPLAINT',
        entityId: existing.id,
      });
    }

    await writeAuditLog(tx, {
      actorId: actor.id,
      action: 'UPDATE',
      entityType: 'COMPLAINT',
      entityId: existing.id,
      oldValues: {
        status: existing.status,
        closedAt: existing.closedAt,
        closedBy: existing.closedBy,
      },
      newValues: {
        status: 'DIBUKA_KEMBALI',
        reopenReason: input.reason,
        closedAt: null,
        closedBy: null,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return tx.complaints.findUniqueOrThrow({
      where: { id: existing.id },
      select: COMPLAINT_DETAIL_SELECT,
    });
  });

  const attachments = await prisma.attachments.findMany({
    where: {
      entityType: 'COMPLAINT',
      entityId: reopened.id,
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

  return formatComplaintDetailRow(reopened, actor, attachments);
}
