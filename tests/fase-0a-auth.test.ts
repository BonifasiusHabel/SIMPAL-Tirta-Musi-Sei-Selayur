import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import {
  apiPaginated,
  handleApiError,
  serializeData,
} from '@/lib/api-response';
import { applyPiiMasking, canViewFullPii } from '@/lib/pii';
import { requireRoles } from '@/lib/auth';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { POST as logoutPost } from '@/app/api/auth/logout/route';
import { GET as meGet } from '@/app/api/auth/me/route';
import { POST as changePasswordPost } from '@/app/api/auth/change-password/route';
import { DEFAULT_CONTOH_PASSWORD } from '../prisma/seed';

function buildJsonRequest(
  url: string,
  method: string,
  body?: unknown,
  headers?: Record<string, string>
): Request {
  return new Request(url, {
    method,
    headers: {
      'content-type': 'application/json',
      'user-agent': 'Vitest-SIMPAL-Fase0A/1.0',
      'x-forwarded-for': '127.0.0.1',
      ...(headers ?? {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function extractSessionCookie(response: Response): string | null {
  const setCookie = response.headers.get('set-cookie');
  if (!setCookie) return null;
  const match = setCookie.match(/ipal_session=([^;]+)/);
  return match ? match[1] : null;
}

describe('Fase 0A — Core Libraries, Migrasi/Index SQL Server, Seed & Autentikasi', () => {
  let defaultHash = '';

  beforeAll(async () => {
    await prisma.$connect();
    defaultHash = await bcrypt.hash(DEFAULT_CONTOH_PASSWORD, 10);
    // Pastikan 2 akun contoh yang dipakai uji berada pada kondisi bersih
    await prisma.users.updateMany({
      where: {
        username: {
          in: ['admin.contoh', 'operator.contoh', 'cs.contoh', 'pimpinan.contoh'],
        },
      },
      data: {
        passwordHash: defaultHash,
        isActive: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
  });

  afterAll(async () => {
    // Kembalikan akun contoh ke status bersih setelah seluruh skenario selesai
    await prisma.users.updateMany({
      where: {
        username: {
          in: ['admin.contoh', 'operator.contoh', 'cs.contoh', 'pimpinan.contoh'],
        },
      },
      data: {
        passwordHash: defaultHash,
        isActive: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    await prisma.$disconnect();
  });

  describe('Core Helpers: BigInt/Decimal Serializer & PII Masking', () => {
    it('mengonversi BigInt, Date, dan mencabut passwordHash/tokenHash pada api-response', async () => {
      const sample = {
        id: '00000000-0000-0000-0000-000000000001',
        totalAmount: BigInt(2450000),
        oversizedBigInt: BigInt('99999999999999999999'),
        passwordHash: 'RAHASIA_TIDAK_BOLEH_BOCOR',
        tokenHash: 'TOKEN_HASH_RAHASIA',
        createdAt: new Date('2026-12-23T00:00:00.000Z'),
      };

      const serialized = serializeData(sample) as Record<string, unknown>;
      expect(serialized.totalAmount).toBe(2450000);
      expect(serialized.oversizedBigInt).toBe('99999999999999999999');
      expect(serialized.createdAt).toBe('2026-12-23T00:00:00.000Z');
      expect(serialized).not.toHaveProperty('passwordHash');
      expect(serialized).not.toHaveProperty('tokenHash');

      const emptyPage = apiPaginated([], 1, 20, 0);
      const emptyJson = await emptyPage.json();
      expect(emptyJson).toEqual({
        data: [],
        page: 1,
        pageSize: 20,
        totalItems: 0,
        totalPages: 0,
      });
    });

    it('menyamarkan NIK, nomor telepon, dan alamat rinci sesuai hak peran (src/lib/pii.ts)', () => {
      const customerRecord = {
        fullName: 'Pelanggan Contoh Satu',
        identityNumber: '3201123456780001',
        phoneNumber: '0812-3456-0001',
        address: 'Jl. Contoh Raya No. 12, Wilayah Contoh',
      };

      expect(canViewFullPii('ADMIN')).toBe(true);
      expect(canViewFullPii('CS')).toBe(true);
      expect(canViewFullPii('PENGAWAS')).toBe(true);
      expect(canViewFullPii('PETUGAS_L2T', { isAssignedTask: false })).toBe(false);
      expect(canViewFullPii('PETUGAS_L2T', { isAssignedTask: true })).toBe(true);
      expect(canViewFullPii('OPERATOR')).toBe(false);
      expect(canViewFullPii('PIMPINAN')).toBe(false);

      const unmaskedForCs = applyPiiMasking(customerRecord, 'CS');
      expect(unmaskedForCs.identityNumber).toBe('3201123456780001');
      expect(unmaskedForCs.phoneNumber).toBe('0812-3456-0001');
      expect(unmaskedForCs.address).toBe('Jl. Contoh Raya No. 12, Wilayah Contoh');

      const maskedForPimpinan = applyPiiMasking(customerRecord, 'PIMPINAN');
      expect(maskedForPimpinan.identityNumber).toBe('3201********0001');
      expect(maskedForPimpinan.phoneNumber).toBe('08**-****-0001');
      expect(maskedForPimpinan.address).not.toContain('No. 12');
    });
  });

  describe('SQL Server Filtered Unique Indexes & Seed 7 Peran', () => {
    it('memastikan 7 peran contoh tersedia (termasuk 2 email null) dan 2 filtered unique index aktif di SQL Server', async () => {
      const seededUsers = await prisma.users.findMany({
        where: {
          username: {
            in: [
              'admin.contoh',
              'operator.contoh',
              'petugas.l2t.contoh',
              'surveyor.contoh',
              'cs.contoh',
              'pengawas.contoh',
              'pimpinan.contoh',
            ],
          },
        },
        select: {
          username: true,
          email: true,
          roleCode: true,
        },
      });

      expect(seededUsers).toHaveLength(7);
      const nullEmailUsers = seededUsers.filter((u) => u.email === null);
      expect(nullEmailUsers.length).toBeGreaterThanOrEqual(2);

      const indexes = await prisma.$queryRaw<Array<{ name: string; filter_definition: string | null }>>`
        SELECT name, filter_definition
        FROM sys.indexes
        WHERE name IN (N'UQ_users_email_not_null', N'UQ_receipts_active_waste_disposal')
      `;

      const indexNames = indexes.map((idx) => idx.name);
      expect(indexNames).toContain('UQ_users_email_not_null');
      expect(indexNames).toContain('UQ_receipts_active_waste_disposal');
    });
  });

  describe('TC-FR-001 (FR-UMUM-01): Masuk dan Keluar Sistem', () => {
    it('menolak isian kosong (400), akun tidak terdaftar (401), dan kata sandi salah (401)', async () => {
      const invalidReq = buildJsonRequest('http://localhost/api/auth/login', 'POST', {
        username: '',
        password: '',
      });
      const invalidRes = await loginPost(invalidReq);
      expect(invalidRes.status).toBe(400);
      const invalidBody = await invalidRes.json();
      expect(invalidBody.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(invalidBody.details)).toBe(true);

      const unknownReq = buildJsonRequest('http://localhost/api/auth/login', 'POST', {
        username: 'akun.tidak.ada.contoh',
        password: 'SandiSalah123!',
      });
      const unknownRes = await loginPost(unknownReq);
      expect(unknownRes.status).toBe(401);
      const unknownBody = await unknownRes.json();
      expect(unknownBody.code).toBe('INVALID_CREDENTIALS');

      const wrongPassReq = buildJsonRequest('http://localhost/api/auth/login', 'POST', {
        username: 'cs.contoh',
        password: 'KataSandiSalah999!',
      });
      const wrongPassRes = await loginPost(wrongPassReq);
      expect(wrongPassRes.status).toBe(401);

      // Reset percobaan gagal cs.contoh
      await prisma.users.update({
        where: { username: 'cs.contoh' },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    });

    it('mengizinkan login sah, menerbitkan cookie ipal_session tanpa passwordHash, mencatat audit_logs LOGIN, dan mencabut sesi saat logout', async () => {
      const loginReq = buildJsonRequest('http://localhost/api/auth/login', 'POST', {
        username: 'admin.contoh',
        password: DEFAULT_CONTOH_PASSWORD,
      });
      const loginRes = await loginPost(loginReq);
      expect(loginRes.status).toBe(200);

      const setCookieHeader = loginRes.headers.get('set-cookie') ?? '';
      expect(setCookieHeader).toContain('ipal_session=');
      expect(setCookieHeader.toLowerCase()).toContain('httponly');

      const cookieToken = extractSessionCookie(loginRes);
      expect(cookieToken).toBeTruthy();

      const loginBody = await loginRes.json();
      expect(loginBody.data.user.username).toBe('admin.contoh');
      expect(loginBody.data.user.roleCode).toBe('ADMIN');
      expect(loginBody.data.user).not.toHaveProperty('passwordHash');
      expect(JSON.stringify(loginBody)).not.toContain('passwordHash');

      // Verifikasi audit_logs action LOGIN tercatat
      const latestAudit = await prisma.auditLogs.findFirst({
        where: {
          actorId: loginBody.data.user.id,
          action: 'LOGIN',
          entityType: 'USER',
        },
        orderBy: { createdAt: 'desc' },
      });
      expect(latestAudit).not.toBeNull();

      // GET /api/auth/me dengan Cookie
      const meCookieReq = new Request('http://localhost/api/auth/me', {
        method: 'GET',
        headers: {
          cookie: `ipal_session=${cookieToken}`,
        },
      });
      const meCookieRes = await meGet(meCookieReq);
      expect(meCookieRes.status).toBe(200);
      const meBody = await meCookieRes.json();
      expect(meBody.data.username).toBe('admin.contoh');
      expect(meBody.data).not.toHaveProperty('passwordHash');

      // GET /api/auth/me dengan Bearer token
      const meBearerReq = new Request('http://localhost/api/auth/me', {
        method: 'GET',
        headers: {
          authorization: `Bearer ${loginBody.data.token}`,
        },
      });
      const meBearerRes = await meGet(meBearerReq);
      expect(meBearerRes.status).toBe(200);

      // POST /api/auth/logout mencabut sesi di user_sessions
      const logoutReq = new Request('http://localhost/api/auth/logout', {
        method: 'POST',
        headers: {
          cookie: `ipal_session=${cookieToken}`,
        },
      });
      const logoutRes = await logoutPost(logoutReq);
      expect(logoutRes.status).toBe(200);

      // Setelah logout, akses ke endpoint internal menggunakan token lama wajib ditolak 401
      const afterLogoutMeRes = await meGet(meCookieReq);
      expect(afterLogoutMeRes.status).toBe(401);
    });
  });

  describe('TC-FR-064 (FR-ADM-05): Pengguna Mengganti Kata Sandinya Sendiri', () => {
    it('mengganti kata sandi sendiri, mencabut sesi perangkat lain selain sesi aktif, dan menolak kata sandi lama', async () => {
      const tempNewPassword = 'SandiBaruOperator#2026';

      // Login sesi 1 (perangkat utama) dan sesi 2 (perangkat lama)
      const resSession1 = await loginPost(
        buildJsonRequest('http://localhost/api/auth/login', 'POST', {
          username: 'operator.contoh',
          password: DEFAULT_CONTOH_PASSWORD,
        })
      );
      const resSession2 = await loginPost(
        buildJsonRequest('http://localhost/api/auth/login', 'POST', {
          username: 'operator.contoh',
          password: DEFAULT_CONTOH_PASSWORD,
        })
      );

      expect(resSession1.status).toBe(200);
      expect(resSession2.status).toBe(200);

      const token1 = (await resSession1.json()).data.token as string;
      const token2 = (await resSession2.json()).data.token as string;

      // Kata sandi lama salah -> ditolak 400
      const wrongOldRes = await changePasswordPost(
        buildJsonRequest(
          'http://localhost/api/auth/change-password',
          'POST',
          {
            currentPassword: 'SandiLamaSalah!',
            newPassword: tempNewPassword,
          },
          { authorization: `Bearer ${token1}` }
        )
      );
      expect(wrongOldRes.status).toBe(400);

      // Ganti kata sandi sah dari sesi 1
      const changeRes = await changePasswordPost(
        buildJsonRequest(
          'http://localhost/api/auth/change-password',
          'POST',
          {
            currentPassword: DEFAULT_CONTOH_PASSWORD,
            newPassword: tempNewPassword,
          },
          { authorization: `Bearer ${token1}` }
        )
      );
      expect(changeRes.status).toBe(200);
      const changeJson = await changeRes.json();
      expect(changeJson.data.revokedOtherSessions).toBeGreaterThanOrEqual(1);

      // Sesi 1 tetap aktif (200), sedangkan sesi 2 otomatis tercabut (401)
      const checkSession1 = await meGet(
        new Request('http://localhost/api/auth/me', {
          headers: { authorization: `Bearer ${token1}` },
        })
      );
      expect(checkSession1.status).toBe(200);

      const checkSession2 = await meGet(
        new Request('http://localhost/api/auth/me', {
          headers: { authorization: `Bearer ${token2}` },
        })
      );
      expect(checkSession2.status).toBe(401);

      // Login memakai kata sandi lama wajib ditolak (401)
      const oldLoginRes = await loginPost(
        buildJsonRequest('http://localhost/api/auth/login', 'POST', {
          username: 'operator.contoh',
          password: DEFAULT_CONTOH_PASSWORD,
        })
      );
      expect(oldLoginRes.status).toBe(401);

      // Login memakai kata sandi baru berhasil (200)
      const newLoginRes = await loginPost(
        buildJsonRequest('http://localhost/api/auth/login', 'POST', {
          username: 'operator.contoh',
          password: tempNewPassword,
        })
      );
      expect(newLoginRes.status).toBe(200);

      // Kembalikan kata sandi operator.contoh ke default seed
      await prisma.users.update({
        where: { username: 'operator.contoh' },
        data: {
          passwordHash: defaultHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      });
    });
  });

  describe('TC-NFR-001 (NFR-01): Hash Bcrypt, Lockout Login Gagal & Idle Timeout Sesi', () => {
    it('menyimpan password_hash dalam format bcrypt, mengunci akun setelah LOGIN_MAX_ATTEMPTS gagal, dan menolak sesi idle > SESSION_IDLE_TIMEOUT_MINUTES', async () => {
      const userDb = await prisma.users.findUniqueOrThrow({
        where: { username: 'pimpinan.contoh' },
        select: { id: true, passwordHash: true },
      });

      // Hash wajib format bcrypt ($2a$ / $2b$), bukan plaintext
      expect(userDb.passwordHash).toMatch(/^\$2[aby]\$\d{2}\$/);
      expect(userDb.passwordHash).not.toBe(DEFAULT_CONTOH_PASSWORD);

      const maxAttempts = Number.parseInt(process.env.LOGIN_MAX_ATTEMPTS ?? '5', 10);

      // Gagal login sebanyak maxAttempts - 1 kali -> masih 401 INVALID_CREDENTIALS
      for (let i = 1; i < maxAttempts; i += 1) {
        const failRes = await loginPost(
          buildJsonRequest('http://localhost/api/auth/login', 'POST', {
            username: 'pimpinan.contoh',
            password: `SalahPercobaanKe${i}!`,
          })
        );
        expect(failRes.status).toBe(401);
      }

      // Percobaan ke-maxAttempts mengunci akun (403 ACCOUNT_LOCKED) dan mengisi locked_until
      const lockRes = await loginPost(
        buildJsonRequest('http://localhost/api/auth/login', 'POST', {
          username: 'pimpinan.contoh',
          password: 'SalahPercobaanTerakhir!',
        })
      );
      expect(lockRes.status).toBe(403);
      const lockBody = await lockRes.json();
      expect(lockBody.code).toBe('ACCOUNT_LOCKED');

      const lockedUser = await prisma.users.findUniqueOrThrow({
        where: { username: 'pimpinan.contoh' },
        select: { failedLoginAttempts: true, lockedUntil: true },
      });
      expect(lockedUser.failedLoginAttempts).toBe(maxAttempts);
      expect(lockedUser.lockedUntil).not.toBeNull();

      // Bahkan dengan kata sandi benar sekalipun tetap ditolak selama masa kunci belum habis
      const blockedValidPassRes = await loginPost(
        buildJsonRequest('http://localhost/api/auth/login', 'POST', {
          username: 'pimpinan.contoh',
          password: DEFAULT_CONTOH_PASSWORD,
        })
      );
      expect(blockedValidPassRes.status).toBe(403);

      // Simulasikan masa kunci telah lewat -> login benar mereset failedLoginAttempts = 0 & lockedUntil = null
      await prisma.users.update({
        where: { username: 'pimpinan.contoh' },
        data: {
          lockedUntil: new Date(Date.now() - 60 * 1000),
        },
      });

      const unlockedLoginRes = await loginPost(
        buildJsonRequest('http://localhost/api/auth/login', 'POST', {
          username: 'pimpinan.contoh',
          password: DEFAULT_CONTOH_PASSWORD,
        })
      );
      expect(unlockedLoginRes.status).toBe(200);
      const unlockedJson = await unlockedLoginRes.json();
      const activeToken = unlockedJson.data.token as string;

      const afterSuccessUser = await prisma.users.findUniqueOrThrow({
        where: { username: 'pimpinan.contoh' },
        select: { failedLoginAttempts: true, lockedUntil: true },
      });
      expect(afterSuccessUser.failedLoginAttempts).toBe(0);
      expect(afterSuccessUser.lockedUntil).toBeNull();

      // Uji Idle Timeout: mundurkan last_activity_at melewati SESSION_IDLE_TIMEOUT_MINUTES
      const idleMinutes = Number.parseInt(
        process.env.SESSION_IDLE_TIMEOUT_MINUTES ?? '30',
        10
      );
      const latestSession = await prisma.userSessions.findFirstOrThrow({
        where: { userId: userDb.id, revokedAt: null },
        orderBy: { createdAt: 'desc' },
      });

      await prisma.userSessions.update({
        where: { id: latestSession.id },
        data: {
          lastActivityAt: new Date(Date.now() - (idleMinutes + 2) * 60 * 1000),
        },
      });

      const idleMeRes = await meGet(
        new Request('http://localhost/api/auth/me', {
          headers: { authorization: `Bearer ${activeToken}` },
        })
      );
      expect(idleMeRes.status).toBe(401);
      const idleBody = await idleMeRes.json();
      expect(idleBody.code).toBe('SESSION_IDLE_TIMEOUT');

      const revokedSession = await prisma.userSessions.findUniqueOrThrow({
        where: { id: latestSession.id },
      });
      expect(revokedSession.revokedAt).not.toBeNull();
    });
  });

  describe('TC-NFR-002 (NFR-02): Pemeriksaan Hak Akses Server Dasar (401 & 403)', () => {
    async function simulatedAdminEndpoint(request: Request) {
      try {
        const ctx = await requireRoles(request, ['ADMIN']);
        return Response.json({ data: { roleCode: ctx.user.roleCode } }, { status: 200 });
      } catch (err) {
        return handleApiError(err);
      }
    }

    it('mengembalikan 401 tanpa sesi, 403 untuk peran tidak berhak, 200 untuk peran berhak, dan menolak akun nonaktif', async () => {
      // 1. Tanpa sesi -> HTTP 401
      const unauthRes = await simulatedAdminEndpoint(
        new Request('http://localhost/api/admin-check')
      );
      expect(unauthRes.status).toBe(401);

      // 2. Login sebagai CS -> akses fungsi ADMIN wajib ditolak HTTP 403
      const csLoginRes = await loginPost(
        buildJsonRequest('http://localhost/api/auth/login', 'POST', {
          username: 'cs.contoh',
          password: DEFAULT_CONTOH_PASSWORD,
        })
      );
      expect(csLoginRes.status).toBe(200);
      const csToken = (await csLoginRes.json()).data.token as string;

      const forbiddenRes = await simulatedAdminEndpoint(
        new Request('http://localhost/api/admin-check', {
          headers: { authorization: `Bearer ${csToken}` },
        })
      );
      expect(forbiddenRes.status).toBe(403);
      const forbiddenBody = await forbiddenRes.json();
      expect(forbiddenBody.code).toBe('FORBIDDEN');

      // 3. Login sebagai ADMIN -> diizinkan HTTP 200
      const adminLoginRes = await loginPost(
        buildJsonRequest('http://localhost/api/auth/login', 'POST', {
          username: 'admin.contoh',
          password: DEFAULT_CONTOH_PASSWORD,
        })
      );
      expect(adminLoginRes.status).toBe(200);
      const adminToken = (await adminLoginRes.json()).data.token as string;

      const allowedRes = await simulatedAdminEndpoint(
        new Request('http://localhost/api/admin-check', {
          headers: { authorization: `Bearer ${adminToken}` },
        })
      );
      expect(allowedRes.status).toBe(200);

      // 4. Bila akun CS dinonaktifkan, sesi aktifnya langsung ditolak pada request berikutnya
      await prisma.users.update({
        where: { username: 'cs.contoh' },
        data: { isActive: false },
      });

      const inactiveSessionRes = await meGet(
        new Request('http://localhost/api/auth/me', {
          headers: { authorization: `Bearer ${csToken}` },
        })
      );
      expect(inactiveSessionRes.status).toBe(401);

      const inactiveLoginRes = await loginPost(
        buildJsonRequest('http://localhost/api/auth/login', 'POST', {
          username: 'cs.contoh',
          password: DEFAULT_CONTOH_PASSWORD,
        })
      );
      expect(inactiveLoginRes.status).toBe(403);

      // Aktifkan kembali cs.contoh
      await prisma.users.update({
        where: { username: 'cs.contoh' },
        data: { isActive: true },
      });
    });
  });
});
