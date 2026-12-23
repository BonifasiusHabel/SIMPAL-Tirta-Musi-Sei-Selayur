import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { AppError } from '@/lib/api-response';
import {
  ATTACHMENT_ENTITY_TYPES,
  canUploadAttachmentForEntity,
  canViewAttachmentForEntity,
  type AttachmentEntityType,
  type AuthenticatedUser,
} from '@/lib/rbac';
import { writeAuditLog, type ClientRequestMeta } from '@/lib/audit';

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const attachmentMetaSchema = z.object({
  entityType: z.enum(ATTACHMENT_ENTITY_TYPES, {
    errorMap: () => ({
      message: `Tipe entitas berkas wajib salah satu dari: ${ATTACHMENT_ENTITY_TYPES.join(', ')}.`,
    }),
  }),
  entityId: z
    .string({
      required_error: 'ID entitas terkait wajib diisi.',
      invalid_type_error: 'ID entitas harus berupa UUID.',
    })
    .uuid('Format entityId harus berupa UUID yang sah.'),
});

const attachmentIdSchema = z
  .string({ required_error: 'ID lampiran wajib diisi.' })
  .uuid('Format ID lampiran tidak valid.');

function getMaxFileSizeBytes(): { maxMb: number; maxBytes: number } {
  const parsed = Number.parseFloat(process.env.FILE_MAX_SIZE_MB ?? '10');
  const maxMb = Number.isFinite(parsed) && parsed > 0 ? parsed : 10;
  return {
    maxMb,
    maxBytes: Math.floor(maxMb * 1024 * 1024),
  };
}

/**
 * Menentukan direktori penyimpanan berkas terproteksi di luar folder `public/`.
 */
export function resolveProtectedStorageRoot(): string {
  const publicDir = path.resolve(process.cwd(), 'public');
  const configured = process.env.FILE_STORAGE_PATH?.trim();
  const root = configured
    ? path.resolve(configured)
    : path.resolve(process.cwd(), 'uploads');

  const normalizedRoot = root.toLowerCase();
  const normalizedPublic = publicDir.toLowerCase();

  if (
    normalizedRoot === normalizedPublic ||
    normalizedRoot.startsWith(`${normalizedPublic}${path.sep}`)
  ) {
    throw new Error(
      'Konfigurasi keamanan: FILE_STORAGE_PATH dilarang keras berada di dalam direktori public/.'
    );
  }

  return root;
}

function sanitizeOriginalFileName(rawName: string, fallbackExt: string): string {
  const base = path.basename(rawName || `lampiran${fallbackExt}`);
  const cleaned = base.replace(/[^a-zA-Z0-9._ -]/g, '_').trim();
  if (!cleaned) {
    return `lampiran${fallbackExt}`;
  }
  return cleaned.slice(0, 200);
}

async function assertTaskScopedAttachmentAccess(
  actor: AuthenticatedUser,
  entityType: AttachmentEntityType,
  entityId: string
): Promise<void> {
  if (actor.roleCode === 'SURVEYOR' && entityType === 'SURVEY') {
    const survey = await prisma.customerSurveys.findUnique({
      where: { id: entityId },
      select: { surveyorId: true },
    });
    if (survey && survey.surveyorId && survey.surveyorId !== actor.id) {
      throw new AppError(
        'FORBIDDEN',
        'Surveyor hanya berhak mengakses berkas survei tugas miliknya sendiri.',
        403
      );
    }
  }

  if (actor.roleCode === 'PETUGAS_L2T' && entityType === 'SCHEDULE') {
    const schedule = await prisma.desludgingSchedules.findUnique({
      where: { id: entityId },
      select: {
        id: true,
        scheduleOfficersDesludgingScheduleId: {
          select: { userId: true },
        },
      },
    });
    if (schedule) {
      const isAssigned = schedule.scheduleOfficersDesludgingScheduleId.some(
        (o) => o.userId === actor.id
      );
      if (!isAssigned) {
        throw new AppError(
          'FORBIDDEN',
          'Petugas L2T hanya berhak mengakses berkas jadwal tugas miliknya sendiri.',
          403
        );
      }
    }
  }

  if (actor.roleCode === 'PETUGAS_L2T' && entityType === 'COMPLAINT') {
    const complaint = await prisma.complaints.findUnique({
      where: { id: entityId },
      select: { assignedTo: true },
    });
    if (complaint && complaint.assignedTo && complaint.assignedTo !== actor.id) {
      throw new AppError(
        'FORBIDDEN',
        'Petugas L2T hanya berhak mengakses berkas keluhan yang ditugaskan kepadanya.',
        403
      );
    }
  }
}

export async function uploadAttachment(
  actor: AuthenticatedUser,
  formData: FormData,
  meta: ClientRequestMeta
) {
  const fileEntry = formData.get('file');
  const rawEntityType = formData.get('entityType');
  const rawEntityId = formData.get('entityId');

  const parsedMeta = attachmentMetaSchema.parse({
    entityType: typeof rawEntityType === 'string' ? rawEntityType.trim().toUpperCase() : rawEntityType,
    entityId: typeof rawEntityId === 'string' ? rawEntityId.trim() : rawEntityId,
  });

  if (!canUploadAttachmentForEntity(actor.roleCode, parsedMeta.entityType)) {
    throw new AppError(
      'FORBIDDEN',
      `Peran ${actor.roleCode} tidak memiliki hak untuk mengunggah berkas pada entitas ${parsedMeta.entityType}.`,
      403
    );
  }

  await assertTaskScopedAttachmentAccess(
    actor,
    parsedMeta.entityType,
    parsedMeta.entityId
  );

  if (!fileEntry || typeof fileEntry === 'string' || typeof fileEntry.arrayBuffer !== 'function') {
    throw new AppError(
      'VALIDATION_ERROR',
      'Berkas unggahan wajib disertakan pada kolom file.',
      400,
      [{ field: 'file', message: 'Berkas unggahan wajib dipilih.' }]
    );
  }

  const mimeType = (fileEntry.type || '').toLowerCase();
  const ext = ALLOWED_MIME_EXTENSIONS[mimeType];
  if (!ext) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Tipe berkas '${mimeType || 'tidak diketahui'}' tidak diizinkan. Gunakan JPEG, PNG, WebP, atau PDF.`,
      400,
      [
        {
          field: 'file',
          message: 'Format berkas harus berupa gambar (JPG/PNG/WebP) atau dokumen PDF.',
        },
      ]
    );
  }

  const { maxMb, maxBytes } = getMaxFileSizeBytes();
  if (fileEntry.size <= 0) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Berkas unggahan tidak boleh kosong.',
      400,
      [{ field: 'file', message: 'Ukuran berkas tidak boleh 0 bita.' }]
    );
  }

  if (fileEntry.size > maxBytes) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Ukuran berkas melebihi batas maksimum ${maxMb} MB.`,
      400,
      [{ field: 'file', message: `Ukuran berkas maksimal ${maxMb} MB.` }]
    );
  }

  const buffer = Buffer.from(await fileEntry.arrayBuffer());
  const storageRoot = resolveProtectedStorageRoot();
  const now = new Date();
  const yearMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const storedFileName = `${crypto.randomUUID()}${ext}`;
  const relativeStoragePath = path.posix.join(
    parsedMeta.entityType.toLowerCase(),
    yearMonth,
    storedFileName
  );
  const absoluteTargetDir = path.join(
    storageRoot,
    parsedMeta.entityType.toLowerCase(),
    yearMonth
  );
  const absoluteFilePath = path.join(absoluteTargetDir, storedFileName);

  await fs.mkdir(absoluteTargetDir, { recursive: true });
  await fs.writeFile(absoluteFilePath, buffer);

  const safeFileName = sanitizeOriginalFileName(fileEntry.name, ext);

  try {
    return await prisma.$transaction(async (tx) => {
      const created = await tx.attachments.create({
        data: {
          entityType: parsedMeta.entityType,
          entityId: parsedMeta.entityId,
          fileName: safeFileName,
          storagePath: relativeStoragePath,
          mimeType,
          fileSizeBytes: BigInt(buffer.byteLength),
          uploadedBy: actor.id,
          isActive: true,
        },
      });

      await writeAuditLog(tx, {
        actorId: actor.id,
        action: 'CREATE',
        entityType: 'ATTACHMENT',
        entityId: created.id,
        newValues: {
          id: created.id,
          entityType: created.entityType,
          entityId: created.entityId,
          fileName: created.fileName,
          mimeType: created.mimeType,
          fileSizeBytes: created.fileSizeBytes,
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return created;
    });
  } catch (err) {
    await fs.unlink(absoluteFilePath).catch(() => undefined);
    throw err;
  }
}

export async function getAttachmentForStream(
  actor: AuthenticatedUser,
  attachmentIdParam: string
) {
  const validId = attachmentIdSchema.parse(attachmentIdParam);

  const attachment = await prisma.attachments.findFirst({
    where: {
      id: validId,
      isActive: true,
    },
  });

  if (!attachment) {
    throw new AppError('NOT_FOUND', 'Berkas lampiran tidak ditemukan.', 404);
  }

  const entityType = attachment.entityType.toUpperCase() as AttachmentEntityType;
  if (!(ATTACHMENT_ENTITY_TYPES as readonly string[]).includes(entityType)) {
    throw new AppError('FORBIDDEN', 'Tipe entitas berkas tidak dikenali.', 403);
  }

  if (!canViewAttachmentForEntity(actor.roleCode, entityType)) {
    throw new AppError(
      'FORBIDDEN',
      `Peran ${actor.roleCode} tidak memiliki hak akses untuk membuka berkas ${entityType}.`,
      403
    );
  }

  await assertTaskScopedAttachmentAccess(actor, entityType, attachment.entityId);

  const storageRoot = resolveProtectedStorageRoot();
  const resolvedPath = path.resolve(storageRoot, attachment.storagePath);

  if (
    !resolvedPath.toLowerCase().startsWith(`${storageRoot.toLowerCase()}${path.sep}`)
  ) {
    throw new AppError('FORBIDDEN', 'Lokasi berkas tidak sah.', 403);
  }

  let fileBuffer: Buffer;
  try {
    fileBuffer = await fs.readFile(resolvedPath);
  } catch {
    throw new AppError(
      'NOT_FOUND',
      'Berkas fisik tidak ditemukan pada penyimpanan server.',
      404
    );
  }

  return {
    attachment,
    fileBuffer,
  };
}
