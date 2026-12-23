import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { prisma, USER_PROFILE_SELECT, type PrismaTransactionClient } from '@/lib/prisma';
import { AppError } from '@/lib/api-response';
import {
  assertRole,
  isValidRoleCode,
  type AuthenticatedUser,
  type RoleCode,
} from '@/lib/rbac';

export const SESSION_COOKIE_NAME = 'ipal_session';
const SESSION_MAX_LIFETIME_HOURS = 24;

export interface SessionContext {
  sessionId: string;
  tokenHash: string;
  expiresAt: Date;
  lastActivityAt: Date;
  user: AuthenticatedUser;
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new Error(
      'Konfigurasi SESSION_SECRET belum diatur atau kurang dari 16 karakter pada environment.'
    );
  }
  return secret;
}

export function getIdleTimeoutMinutes(): number {
  const parsed = Number.parseInt(process.env.SESSION_IDLE_TIMEOUT_MINUTES ?? '30', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 30;
}

export function getLoginMaxAttempts(): number {
  const parsed = Number.parseInt(process.env.LOGIN_MAX_ATTEMPTS ?? '5', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 5;
}

export function getLoginLockoutMinutes(): number {
  const parsed = Number.parseInt(process.env.LOGIN_LOCKOUT_MINUTES ?? '15', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 15;
}

function signRawToken(rawToken: string): string {
  const hmac = crypto.createHmac('sha256', getSessionSecret());
  hmac.update(rawToken);
  const sig = hmac.digest('base64url');
  return `${rawToken}.${sig}`;
}

function verifyAndExtractRawToken(signedToken: string): string | null {
  const parts = signedToken.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }
  const [rawToken, providedSig] = parts;
  const hmac = crypto.createHmac('sha256', getSessionSecret());
  hmac.update(rawToken);
  const expectedSig = hmac.digest('base64url');

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return rawToken;
}

export function hashSessionToken(rawToken: string): string {
  const hmac = crypto.createHmac('sha256', `${getSessionSecret()}:db-session-hash`);
  hmac.update(rawToken);
  return hmac.digest('hex');
}

export function generateSessionTokenPair(): { signedToken: string; tokenHash: string; expiresAt: Date } {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const signedToken = signRawToken(rawToken);
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_MAX_LIFETIME_HOURS * 60 * 60 * 1000);
  return { signedToken, tokenHash, expiresAt };
}

function parseCookieHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) {
    return null;
  }
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim();
    if (key === name) {
      const rawValue = pair.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return rawValue;
      }
    }
  }
  return null;
}

/**
 * Mengambil token sesi dari header `Authorization: Bearer <token>` atau cookie `ipal_session`.
 */
export function extractTokenFromRequest(request: Request): string | null {
  const authHeader = request.headers.get('authorization');
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (token.length > 0) {
      return token;
    }
  }

  return parseCookieHeader(request.headers.get('cookie'), SESSION_COOKIE_NAME);
}

export function setSessionCookie(
  response: NextResponse,
  signedToken: string,
  expiresAt: Date
): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: signedToken,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  });
}

/**
 * Memvalidasi token sesi terhadap tabel user_sessions, memeriksa pencabutan, kedaluwarsa,
 * idle timeout (SESSION_IDLE_TIMEOUT_MINUTES), dan status aktif pengguna.
 */
export async function validateSessionToken(
  signedToken: string | null | undefined,
  options?: { touchActivity?: boolean }
): Promise<SessionContext> {
  if (!signedToken) {
    throw new AppError(
      'UNAUTHORIZED',
      'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.',
      401
    );
  }

  const rawToken = verifyAndExtractRawToken(signedToken);
  if (!rawToken) {
    throw new AppError(
      'INVALID_SESSION',
      'Token sesi tidak sah atau telah kedaluwarsa. Silakan masuk kembali.',
      401
    );
  }

  const tokenHash = hashSessionToken(rawToken);
  const session = await prisma.userSessions.findUnique({
    where: { tokenHash },
    select: {
      id: true,
      userId: true,
      tokenHash: true,
      expiresAt: true,
      lastActivityAt: true,
      revokedAt: true,
      userRel: {
        select: USER_PROFILE_SELECT,
      },
    },
  });

  if (!session || session.revokedAt !== null) {
    throw new AppError(
      'SESSION_REVOKED',
      'Sesi telah berakhir atau dicabut. Silakan masuk kembali.',
      401
    );
  }

  const now = new Date();

  if (session.expiresAt.getTime() <= now.getTime()) {
    await prisma.userSessions.update({
      where: { id: session.id },
      data: { revokedAt: now },
    });
    throw new AppError(
      'SESSION_EXPIRED',
      'Masa berlaku sesi telah habis. Silakan masuk kembali.',
      401
    );
  }

  const idleTimeoutMs = getIdleTimeoutMinutes() * 60 * 1000;
  if (now.getTime() - session.lastActivityAt.getTime() > idleTimeoutMs) {
    await prisma.userSessions.update({
      where: { id: session.id },
      data: { revokedAt: now },
    });
    throw new AppError(
      'SESSION_IDLE_TIMEOUT',
      'Sesi berakhir otomatis karena tidak aktif melebihi batas waktu. Silakan masuk kembali.',
      401
    );
  }

  const userRecord = session.userRel;
  if (!userRecord || !userRecord.isActive || !isValidRoleCode(userRecord.roleCode)) {
    await prisma.userSessions.update({
      where: { id: session.id },
      data: { revokedAt: now },
    });
    throw new AppError(
      'ACCOUNT_INACTIVE',
      'Akun tidak aktif atau peran tidak sah. Hubungi Admin Sistem.',
      401
    );
  }

  const touchActivity = options?.touchActivity ?? true;
  const updatedLastActivity = touchActivity ? now : session.lastActivityAt;

  if (touchActivity) {
    await prisma.userSessions.update({
      where: { id: session.id },
      data: { lastActivityAt: now },
    });
  }

  return {
    sessionId: session.id,
    tokenHash: session.tokenHash,
    expiresAt: session.expiresAt,
    lastActivityAt: updatedLastActivity,
    user: {
      id: userRecord.id,
      username: userRecord.username,
      fullName: userRecord.fullName,
      email: userRecord.email,
      roleCode: userRecord.roleCode,
      isActive: userRecord.isActive,
      lastLoginAt: userRecord.lastLoginAt,
    },
  };
}

export async function requireAuth(request: Request): Promise<SessionContext> {
  const token = extractTokenFromRequest(request);
  return validateSessionToken(token, { touchActivity: true });
}

export async function requireRoles(
  request: Request,
  allowedRoles: readonly RoleCode[]
): Promise<SessionContext> {
  const ctx = await requireAuth(request);
  assertRole(ctx.user, allowedRoles);
  return ctx;
}

/**
 * Helper Server Component untuk mendapatkan sesi aktif dari cookie Next.js tanpa melempar error.
 */
export async function getServerSession(): Promise<SessionContext | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
    if (!token) {
      return null;
    }
    return await validateSessionToken(token, { touchActivity: false });
  } catch {
    return null;
  }
}

/**
 * Mencabut seluruh sesi aktif milik user tertentu (dipakai saat nonaktif akun, ubah peran, atau reset sandi).
 */
export async function revokeAllUserSessions(
  tx: PrismaTransactionClient,
  userId: string,
  exceptSessionId?: string
): Promise<number> {
  const result = await tx.userSessions.updateMany({
    where: {
      userId,
      revokedAt: null,
      ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
    },
    data: {
      revokedAt: new Date(),
    },
  });
  return result.count;
}
