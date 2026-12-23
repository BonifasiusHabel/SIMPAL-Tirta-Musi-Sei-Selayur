import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma, USER_PROFILE_SELECT } from '@/lib/prisma';
import { AppError } from '@/lib/api-response';
import {
  generateSessionTokenPair,
  getLoginLockoutMinutes,
  getLoginMaxAttempts,
  revokeAllUserSessions,
  type SessionContext,
} from '@/lib/auth';
import { isValidRoleCode, type AuthenticatedUser } from '@/lib/rbac';
import { writeAuditLog, type ClientRequestMeta } from '@/lib/audit';

// Hash dummy konstan agar waktu respons akun tidak ditemukan setara dengan kata sandi salah
const DUMMY_BCRYPT_HASH =
  '$2a$10$CwTycUXWue0Thq9StjUM0uJ8p4rQvK6W4aG7lH7f5vV1o7a0Z3K9e';

export const loginSchema = z.object({
  username: z
    .string({
      required_error: 'Nama pengguna wajib diisi.',
      invalid_type_error: 'Nama pengguna harus berupa teks.',
    })
    .trim()
    .min(1, 'Nama pengguna wajib diisi.')
    .max(100, 'Nama pengguna maksimal 100 karakter.'),
  password: z
    .string({
      required_error: 'Kata sandi wajib diisi.',
      invalid_type_error: 'Kata sandi harus berupa teks.',
    })
    .min(1, 'Kata sandi wajib diisi.')
    .max(255, 'Kata sandi maksimal 255 karakter.'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string({
        required_error: 'Kata sandi saat ini wajib diisi.',
        invalid_type_error: 'Kata sandi saat ini harus berupa teks.',
      })
      .min(1, 'Kata sandi saat ini wajib diisi.'),
    newPassword: z
      .string({
        required_error: 'Kata sandi baru wajib diisi.',
        invalid_type_error: 'Kata sandi baru harus berupa teks.',
      })
      .min(8, 'Kata sandi baru minimal 8 karakter.')
      .max(128, 'Kata sandi baru maksimal 128 karakter.'),
  })
  .refine((val) => val.newPassword !== val.currentPassword, {
    path: ['newPassword'],
    message: 'Kata sandi baru harus berbeda dari kata sandi saat ini.',
  });

export interface LoginResult {
  user: AuthenticatedUser;
  signedToken: string;
  expiresAt: Date;
}

function formatWibTime(date: Date): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: process.env.APP_TIMEZONE ?? 'Asia/Jakarta',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export async function loginUser(
  rawInput: unknown,
  meta: ClientRequestMeta
): Promise<LoginResult> {
  const input = loginSchema.parse(rawInput);
  const now = new Date();

  const credentialRow = await prisma.users.findUnique({
    where: { username: input.username },
    select: {
      id: true,
      username: true,
      passwordHash: true,
      roleCode: true,
      isActive: true,
      failedLoginAttempts: true,
      lockedUntil: true,
    },
  });

  if (!credentialRow) {
    await bcrypt.compare(input.password, DUMMY_BCRYPT_HASH);
    throw new AppError(
      'INVALID_CREDENTIALS',
      'Nama pengguna atau kata sandi salah.',
      401
    );
  }

  if (!credentialRow.isActive) {
    throw new AppError(
      'ACCOUNT_INACTIVE',
      'Akun Anda berstatus nonaktif. Silakan hubungi Admin Sistem.',
      403
    );
  }

  if (!isValidRoleCode(credentialRow.roleCode)) {
    throw new AppError(
      'INVALID_ROLE',
      'Peran akun belum valid. Silakan hubungi Admin Sistem.',
      403
    );
  }

  if (credentialRow.lockedUntil && credentialRow.lockedUntil.getTime() > now.getTime()) {
    const remainingMinutes = Math.max(
      1,
      Math.ceil((credentialRow.lockedUntil.getTime() - now.getTime()) / 60000)
    );
    throw new AppError(
      'ACCOUNT_LOCKED',
      `Akun terkunci sementara karena terlalu banyak percobaan masuk yang gagal. Coba lagi dalam ${remainingMinutes} menit (hingga ${formatWibTime(credentialRow.lockedUntil)} WIB).`,
      403
    );
  }

  const passwordValid = await bcrypt.compare(input.password, credentialRow.passwordHash);

  if (!passwordValid) {
    const maxAttempts = getLoginMaxAttempts();
    const lockoutMinutes = getLoginLockoutMinutes();
    const baseAttempts =
      credentialRow.lockedUntil && credentialRow.lockedUntil.getTime() <= now.getTime()
        ? 0
        : credentialRow.failedLoginAttempts;
    const nextAttempts = baseAttempts + 1;
    const shouldLock = nextAttempts >= maxAttempts;
    const lockedUntil = shouldLock
      ? new Date(now.getTime() + lockoutMinutes * 60 * 1000)
      : null;

    await prisma.$transaction(async (tx) => {
      await tx.users.update({
        where: { id: credentialRow.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil,
        },
        select: { id: true },
      });
    });

    if (shouldLock && lockedUntil) {
      throw new AppError(
        'ACCOUNT_LOCKED',
        `Akun terkunci sementara selama ${lockoutMinutes} menit karena percobaan masuk gagal mencapai batas (${maxAttempts} kali). Coba lagi setelah ${formatWibTime(lockedUntil)} WIB.`,
        403
      );
    }

    throw new AppError(
      'INVALID_CREDENTIALS',
      'Nama pengguna atau kata sandi salah.',
      401
    );
  }

  const { signedToken, tokenHash, expiresAt } = generateSessionTokenPair();
  const validRole = credentialRow.roleCode;

  const updatedProfile = await prisma.$transaction(async (tx) => {
    const profile = await tx.users.update({
      where: { id: credentialRow.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
      },
      select: USER_PROFILE_SELECT,
    });

    const createdSession = await tx.userSessions.create({
      data: {
        userId: profile.id,
        tokenHash,
        expiresAt,
        lastActivityAt: now,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      },
      select: { id: true },
    });

    await writeAuditLog(tx, {
      actorId: profile.id,
      action: 'LOGIN',
      entityType: 'USER',
      entityId: profile.id,
      oldValues: null,
      newValues: {
        username: profile.username,
        roleCode: profile.roleCode,
        sessionId: createdSession.id,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return profile;
  });

  return {
    user: {
      id: updatedProfile.id,
      username: updatedProfile.username,
      fullName: updatedProfile.fullName,
      email: updatedProfile.email,
      roleCode: validRole,
      isActive: updatedProfile.isActive,
      lastLoginAt: updatedProfile.lastLoginAt,
    },
    signedToken,
    expiresAt,
  };
}

export async function logoutUser(session: SessionContext): Promise<void> {
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.userSessions.update({
      where: { id: session.sessionId },
      data: { revokedAt: now },
      select: { id: true },
    });
  });
}

export async function changeOwnPassword(
  session: SessionContext,
  rawInput: unknown,
  meta: ClientRequestMeta
): Promise<{ revokedOtherSessions: number }> {
  const input = changePasswordSchema.parse(rawInput);

  const credentialRow = await prisma.users.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      passwordHash: true,
      isActive: true,
    },
  });

  if (!credentialRow || !credentialRow.isActive) {
    throw new AppError(
      'ACCOUNT_INACTIVE',
      'Akun tidak ditemukan atau sudah tidak aktif.',
      401
    );
  }

  const matchesCurrent = await bcrypt.compare(
    input.currentPassword,
    credentialRow.passwordHash
  );

  if (!matchesCurrent) {
    throw new AppError(
      'INVALID_CURRENT_PASSWORD',
      'Kata sandi saat ini tidak sesuai.',
      400,
      [{ field: 'currentPassword', message: 'Kata sandi saat ini tidak sesuai.' }]
    );
  }

  const newPasswordHash = await bcrypt.hash(input.newPassword, 10);

  const revokedOtherSessions = await prisma.$transaction(async (tx) => {
    await tx.users.update({
      where: { id: session.user.id },
      data: {
        passwordHash: newPasswordHash,
        updatedBy: session.user.id,
      },
      select: { id: true },
    });

    const revokedCount = await revokeAllUserSessions(
      tx,
      session.user.id,
      session.sessionId
    );

    await writeAuditLog(tx, {
      actorId: session.user.id,
      action: 'UPDATE',
      entityType: 'USER',
      entityId: session.user.id,
      oldValues: { passwordChanged: false },
      newValues: {
        passwordChanged: true,
        revokedOtherSessions: revokedCount,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return revokedCount;
  });

  return { revokedOtherSessions };
}
