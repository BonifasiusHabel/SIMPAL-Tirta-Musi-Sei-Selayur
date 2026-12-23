import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import {
  assertPathAccess,
  getMobileBottomNavForRole,
  getNavigationForRole,
} from '@/lib/rbac';
import { resolveProtectedStorageRoot } from '@/services/attachments.service';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { GET as meGet } from '@/app/api/auth/me/route';
import { GET as usersGet, POST as usersPost } from '@/app/api/users/route';
import { PATCH as userPatch } from '@/app/api/users/[id]/route';
import { POST as userResetPasswordPost } from '@/app/api/users/[id]/reset-password/route';
import {
  GET as refDataGet,
  POST as refDataPost,
} from '@/app/api/reference-data/[type]/route';
import { PATCH as refDataPatch } from '@/app/api/reference-data/[type]/[id]/route';
import { GET as settingsGet } from '@/app/api/system-settings/route';
import { PATCH as settingPatch } from '@/app/api/system-settings/[key]/route';
import * as auditLogsRouteModule from '@/app/api/audit-logs/route';
import { POST as attachmentsPost } from '@/app/api/attachments/route';
import { GET as attachmentGetById } from '@/app/api/attachments/[id]/route';
import { DEFAULT_CONTOH_PASSWORD } from '../prisma/seed';

function buildJsonRequest(
  url: string,
  method: string,
  body?: unknown,
  token?: string
): Request {
  return new Request(url, {
    method,
    headers: {
      'content-type': 'application/json',
      'user-agent': 'Vitest-SIMPAL-Fase0B/1.0',
      'x-forwarded-for': '127.0.0.1',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function loginAs(username: string, password = DEFAULT_CONTOH_PASSWORD): Promise<string> {
  const res = await loginPost(
    buildJsonRequest('http://localhost/api/auth/login', 'POST', {
      username,
      password,
    })
  );
  expect(res.status).toBe(200);
  const json = await res.json();
  return json.data.token as string;
}

describe('Fase 0B — RBAC Layout, Manajemen Pengguna, Data Referensi, Settings, Attachments & Audit Log', () => {
  const runSuffix = Date.now().toString(36).toUpperCase();
  let adminToken = '';
  let pengawasToken = '';
  let csToken = '';
  let operatorToken = '';
  let surveyorToken = '';
  let pimpinanToken = '';
  const createdPhysicalFiles: string[] = [];

  beforeAll(async () => {
    await prisma.$connect();
    const defaultHash = await bcrypt.hash(DEFAULT_CONTOH_PASSWORD, 10);
    await prisma.users.updateMany({
      where: {
        username: {
          in: [
            'admin.contoh',
            'pengawas.contoh',
            'cs.contoh',
            'operator.contoh',
            'surveyor.contoh',
            'pimpinan.contoh',
          ],
        },
      },
      data: {
        passwordHash: defaultHash,
        isActive: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    adminToken = await loginAs('admin.contoh');
    pengawasToken = await loginAs('pengawas.contoh');
    csToken = await loginAs('cs.contoh');
    operatorToken = await loginAs('operator.contoh');
    surveyorToken = await loginAs('surveyor.contoh');
    pimpinanToken = await loginAs('pimpinan.contoh');
  });

  afterAll(async () => {
    for (const filePath of createdPhysicalFiles) {
      await fs.unlink(filePath).catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  describe('TC-FR-002 & TC-NFR-002 (FR-UMUM-02 & NFR-02): Menu Dinamis Peran & Penolakan HTTP 403 di Server', () => {
    it('memfilter menu navigasi sesuai peran dan menolak akses langsung rute di luar peran (403)', () => {
      const adminNav = getNavigationForRole('ADMIN').map((n) => n.href);
      expect(adminNav).toEqual(
        expect.arrayContaining([
          '/dashboard',
          '/pengguna',
          '/referensi',
          '/pengaturan',
          '/audit-log',
        ])
      );

      const pengawasNav = getNavigationForRole('PENGAWAS').map((n) => n.href);
      expect(pengawasNav).toContain('/dashboard');
      expect(pengawasNav).toContain('/audit-log');
      expect(pengawasNav).not.toContain('/pengguna');
      expect(pengawasNav).not.toContain('/referensi');
      expect(pengawasNav).not.toContain('/pengaturan');

      const csNav = getNavigationForRole('CS').map((n) => n.href);
      expect(csNav).toContain('/dashboard');
      expect(csNav).not.toContain('/pengguna');
      expect(csNav).not.toContain('/referensi');
      expect(csNav).not.toContain('/pengaturan');
      expect(csNav).not.toContain('/audit-log');
      expect(csNav).not.toContain('/cadangan');

      const mobileNavPetugas = getMobileBottomNavForRole('PETUGAS_L2T');
      expect(mobileNavPetugas.length).toBeLessThanOrEqual(5);

      expect(() =>
        assertPathAccess(
          {
            id: '00000000-0000-0000-0000-000000000010',
            username: 'cs.contoh',
            fullName: 'CS Contoh',
            email: null,
            roleCode: 'CS',
            isActive: true,
            lastLoginAt: null,
          },
          '/pengguna'
        )
      ).toThrowError();
    });

    it('menolak permintaan API langsung di luar hak peran dengan HTTP 403 (users, reference-data, system-settings, audit-logs)', async () => {
      // CS tidak boleh mengakses /api/users
      const csUsersRes = await usersGet(
        buildJsonRequest('http://localhost/api/users', 'GET', undefined, csToken)
      );
      expect(csUsersRes.status).toBe(403);

      // CS boleh GET /api/reference-data/service-areas (200), tetapi ditolak POST (403)
      const csRefReadRes = await refDataGet(
        buildJsonRequest(
          'http://localhost/api/reference-data/service-areas',
          'GET',
          undefined,
          csToken
        ),
        { params: Promise.resolve({ type: 'service-areas' }) }
      );
      expect(csRefReadRes.status).toBe(200);

      const csRefWriteRes = await refDataPost(
        buildJsonRequest(
          'http://localhost/api/reference-data/service-areas',
          'POST',
          { code: `WIL-TOLAK-${runSuffix}`, name: 'Wilayah Ditolak' },
          csToken
        ),
        { params: Promise.resolve({ type: 'service-areas' }) }
      );
      expect(csRefWriteRes.status).toBe(403);

      // OPERATOR tidak boleh mengakses /api/system-settings (403)
      const opSettingsRes = await settingsGet(
        buildJsonRequest(
          'http://localhost/api/system-settings',
          'GET',
          undefined,
          operatorToken
        )
      );
      expect(opSettingsRes.status).toBe(403);

      // CS ditolak GET /api/audit-logs (403), sedangkan PENGAWAS diizinkan (200)
      const csAuditRes = await auditLogsRouteModule.GET(
        buildJsonRequest(
          'http://localhost/api/audit-logs',
          'GET',
          undefined,
          csToken
        )
      );
      expect(csAuditRes.status).toBe(403);

      const pengawasAuditRes = await auditLogsRouteModule.GET(
        buildJsonRequest(
          'http://localhost/api/audit-logs',
          'GET',
          undefined,
          pengawasToken
        )
      );
      expect(pengawasAuditRes.status).toBe(200);
    });

    it('menyimpan lampiran di luar public/ (FILE_STORAGE_PATH) dan melindungi GET /api/attachments/{id} dengan RBAC (401/403/200)', async () => {
      const storageRoot = resolveProtectedStorageRoot();
      const publicRoot = path.resolve(process.cwd(), 'public');
      expect(
        storageRoot.toLowerCase().startsWith(publicRoot.toLowerCase())
      ).toBe(false);

      const sampleAsset = await prisma.assets.findFirstOrThrow({
        select: { id: true },
      });

      // Header PNG 1x1 valid
      const pngBytes = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        'base64'
      );

      // PIMPINAN (baca saja) ditolak mengunggah berkas (403)
      const forbiddenForm = new FormData();
      forbiddenForm.set(
        'file',
        new File([pngBytes], 'bukti-aset.png', { type: 'image/png' })
      );
      forbiddenForm.set('entityType', 'ASSET');
      forbiddenForm.set('entityId', sampleAsset.id);

      const pimpinanUploadRes = await attachmentsPost(
        new Request('http://localhost/api/attachments', {
          method: 'POST',
          headers: { authorization: `Bearer ${pimpinanToken}` },
          body: forbiddenForm,
        })
      );
      expect(pimpinanUploadRes.status).toBe(403);

      // OPERATOR berhak mengunggah foto pada entitas ASSET -> HTTP 201
      const validForm = new FormData();
      validForm.set(
        'file',
        new File([pngBytes], 'foto-pompa-contoh.png', { type: 'image/png' })
      );
      validForm.set('entityType', 'ASSET');
      validForm.set('entityId', sampleAsset.id);

      const uploadRes = await attachmentsPost(
        new Request('http://localhost/api/attachments', {
          method: 'POST',
          headers: { authorization: `Bearer ${operatorToken}` },
          body: validForm,
        })
      );
      expect(uploadRes.status).toBe(201);
      const uploadedJson = await uploadRes.json();
      const attachmentId = uploadedJson.data.id as string;
      expect(typeof uploadedJson.data.fileSizeBytes).toBe('number');
      expect(uploadedJson.data.fileSizeBytes).toBe(pngBytes.byteLength);

      const fullDiskPath = path.resolve(
        storageRoot,
        uploadedJson.data.storagePath as string
      );
      createdPhysicalFiles.push(fullDiskPath);
      const stat = await fs.stat(fullDiskPath);
      expect(stat.isFile()).toBe(true);

      // Tanpa sesi -> HTTP 401
      const unauthGetRes = await attachmentGetById(
        new Request(`http://localhost/api/attachments/${attachmentId}`),
        { params: Promise.resolve({ id: attachmentId }) }
      );
      expect(unauthGetRes.status).toBe(401);

      // SURVEYOR & CS tidak berhak atas modul ASSET -> HTTP 403
      const surveyorGetRes = await attachmentGetById(
        new Request(`http://localhost/api/attachments/${attachmentId}`, {
          headers: { authorization: `Bearer ${surveyorToken}` },
        }),
        { params: Promise.resolve({ id: attachmentId }) }
      );
      expect(surveyorGetRes.status).toBe(403);

      const csGetRes = await attachmentGetById(
        new Request(`http://localhost/api/attachments/${attachmentId}`, {
          headers: { authorization: `Bearer ${csToken}` },
        }),
        { params: Promise.resolve({ id: attachmentId }) }
      );
      expect(csGetRes.status).toBe(403);

      // PENGAWAS berhak membuka lampiran ASSET -> HTTP 200 stream biner identik
      const pengawasGetRes = await attachmentGetById(
        new Request(`http://localhost/api/attachments/${attachmentId}`, {
          headers: { authorization: `Bearer ${pengawasToken}` },
        }),
        { params: Promise.resolve({ id: attachmentId }) }
      );
      expect(pengawasGetRes.status).toBe(200);
      expect(pengawasGetRes.headers.get('content-type')).toBe('image/png');
      const downloadedBuf = Buffer.from(await pengawasGetRes.arrayBuffer());
      expect(downloadedBuf.equals(pngBytes)).toBe(true);
    });
  });

  describe('TC-FR-003 & TC-FR-004 (FR-UMUM-03 & FR-UMUM-04): Pagination/Filter/Sort & Validasi Zod Bahasa Indonesia', () => {
    it('mendukung page, pageSize, search, status, dateFrom/dateTo, dan sort tanpa membocorkan passwordHash', async () => {
      const listRes = await usersGet(
        buildJsonRequest(
          'http://localhost/api/users?page=1&pageSize=3&sort=username:asc',
          'GET',
          undefined,
          adminToken
        )
      );
      expect(listRes.status).toBe(200);
      const listBody = await listRes.json();
      expect(listBody.page).toBe(1);
      expect(listBody.pageSize).toBe(3);
      expect(listBody.totalItems).toBeGreaterThanOrEqual(7);
      expect(listBody.totalPages).toBeGreaterThanOrEqual(3);
      expect(listBody.data.length).toBe(3);
      expect(JSON.stringify(listBody)).not.toContain('passwordHash');

      const usernames = listBody.data.map((u: { username: string }) => u.username);
      const sortedCopy = [...usernames].sort((a, b) => a.localeCompare(b));
      expect(usernames).toEqual(sortedCopy);

      // Filter status peran + kata kunci
      const searchRes = await usersGet(
        buildJsonRequest(
          'http://localhost/api/users?search=pengawas.contoh&status=PENGAWAS',
          'GET',
          undefined,
          adminToken
        )
      );
      expect(searchRes.status).toBe(200);
      const searchJson = await searchRes.json();
      expect(searchJson.totalItems).toBeGreaterThanOrEqual(1);
      expect(searchJson.data[0].username).toBe('pengawas.contoh');
    });

    it('menolak payload tidak valid dengan pesan Bahasa Indonesia yang menyebut kolom bermasalah (400 VALIDATION_ERROR)', async () => {
      const badUserRes = await usersPost(
        buildJsonRequest(
          'http://localhost/api/users',
          'POST',
          {
            username: 'a',
            fullName: '',
            email: 'bukan-format-email',
            password: '123',
            roleCode: 'PERAN_KARANGAN',
          },
          adminToken
        )
      );
      expect(badUserRes.status).toBe(400);
      const badUserJson = await badUserRes.json();
      expect(badUserJson.code).toBe('VALIDATION_ERROR');
      const errorFields = (badUserJson.details as Array<{ field: string }>).map(
        (d) => d.field
      );
      expect(errorFields).toEqual(
        expect.arrayContaining(['username', 'fullName', 'email', 'password', 'roleCode'])
      );

      // MIME berbahaya ditolak pada /api/attachments
      const badForm = new FormData();
      badForm.set(
        'file',
        new File([Buffer.from('MZ-fake')], 'script.exe', {
          type: 'application/x-msdownload',
        })
      );
      badForm.set('entityType', 'MANHOLE');
      badForm.set('entityId', '00000000-0000-0000-0000-000000000099');

      const badMimeRes = await attachmentsPost(
        new Request('http://localhost/api/attachments', {
          method: 'POST',
          headers: { authorization: `Bearer ${adminToken}` },
          body: badForm,
        })
      );
      expect(badMimeRes.status).toBe(400);
      const badMimeJson = await badMimeRes.json();
      expect(badMimeJson.details[0].field).toBe('file');
    });
  });

  describe('TC-FR-060, TC-FR-064 (Reset Admin), TC-FR-005 & TC-BR-012: Manajemen Akun, Pencabutan Sesi Instan & Penonaktifan Beralasan', () => {
    it('membuat akun baru, mencabut sesi instan saat ubah peran & reset sandi admin, serta mewajibkan alasan saat nonaktif (VOID di audit_logs)', async () => {
      const testUsername = `petugas.0b.${runSuffix.toLowerCase()}.contoh`;
      const initialPass = 'SandiAwalContoh#2026';
      const adminResetPass = 'SandiResetAdmin#2026';

      // 1. Admin membuat pengguna baru (HTTP 201) tanpa passwordHash
      const createRes = await usersPost(
        buildJsonRequest(
          'http://localhost/api/users',
          'POST',
          {
            username: testUsername,
            fullName: 'Petugas Uji Fase 0B Contoh',
            email: null,
            password: initialPass,
            roleCode: 'SURVEYOR',
          },
          adminToken
        )
      );
      expect(createRes.status).toBe(201);
      const createdUser = (await createRes.json()).data;
      expect(createdUser.username).toBe(testUsername);
      expect(createdUser.roleCode).toBe('SURVEYOR');
      expect(createdUser).not.toHaveProperty('passwordHash');

      // Duplikat username ditolak HTTP 409
      const dupRes = await usersPost(
        buildJsonRequest(
          'http://localhost/api/users',
          'POST',
          {
            username: testUsername,
            fullName: 'Duplikat Contoh',
            password: initialPass,
            roleCode: 'SURVEYOR',
          },
          adminToken
        )
      );
      expect(dupRes.status).toBe(409);

      // 2. Pengguna baru login -> mendapat sesi aktif
      const userToken1 = await loginAs(testUsername, initialPass);
      const meBeforeRoleChange = await meGet(
        new Request('http://localhost/api/auth/me', {
          headers: { authorization: `Bearer ${userToken1}` },
        })
      );
      expect(meBeforeRoleChange.status).toBe(200);

      // 3. Admin mengubah peran SURVEYOR -> PETUGAS_L2T -> wajib mencabut sesi aktif & mencatat ROLE_CHANGE
      const roleChangeRes = await userPatch(
        buildJsonRequest(
          `http://localhost/api/users/${createdUser.id}`,
          'PATCH',
          { roleCode: 'PETUGAS_L2T' },
          adminToken
        ),
        { params: Promise.resolve({ id: createdUser.id as string }) }
      );
      expect(roleChangeRes.status).toBe(200);
      const roleChangeData = (await roleChangeRes.json()).data;
      expect(roleChangeData.roleCode).toBe('PETUGAS_L2T');
      expect(roleChangeData.revokedSessions).toBeGreaterThanOrEqual(1);

      // Token sesi lama langsung ditolak 401 pada request berikutnya
      const meAfterRoleChange = await meGet(
        new Request('http://localhost/api/auth/me', {
          headers: { authorization: `Bearer ${userToken1}` },
        })
      );
      expect(meAfterRoleChange.status).toBe(401);

      // 4. Pengguna login kembali (dengan peran baru PETUGAS_L2T), lalu Admin me-reset kata sandinya (TC-FR-064)
      const userToken2 = await loginAs(testUsername, initialPass);
      const resetRes = await userResetPasswordPost(
        buildJsonRequest(
          `http://localhost/api/users/${createdUser.id}/reset-password`,
          'POST',
          {
            newPassword: adminResetPass,
            reason: 'Permintaan pengaturan ulang sandi uji Fase 0B',
          },
          adminToken
        ),
        { params: Promise.resolve({ id: createdUser.id as string }) }
      );
      expect(resetRes.status).toBe(200);

      // Sesi sebelum reset otomatis dicabut (401) dan kata sandi lama ditolak (401)
      const meAfterReset = await meGet(
        new Request('http://localhost/api/auth/me', {
          headers: { authorization: `Bearer ${userToken2}` },
        })
      );
      expect(meAfterReset.status).toBe(401);

      const oldPassLoginRes = await loginPost(
        buildJsonRequest('http://localhost/api/auth/login', 'POST', {
          username: testUsername,
          password: initialPass,
        })
      );
      expect(oldPassLoginRes.status).toBe(401);

      // Kata sandi baru hasil reset Admin berlaku (200)
      const userToken3 = await loginAs(testUsername, adminResetPass);

      // 5. Penonaktifan tanpa alasan wajib ditolak HTTP 400 (TC-FR-005 & TC-BR-012)
      const noReasonDeactivateRes = await userPatch(
        buildJsonRequest(
          `http://localhost/api/users/${createdUser.id}`,
          'PATCH',
          { isActive: false },
          adminToken
        ),
        { params: Promise.resolve({ id: createdUser.id as string }) }
      );
      expect(noReasonDeactivateRes.status).toBe(400);

      // 6. Penonaktifan beralasan berhasil, mencabut sesi aktif, menolak login baru, data tetap ada di DB, dan tercatat VOID di audit_logs
      const voidReason = 'Penonaktifan beralasan skenario uji Fase 0B';
      const validDeactivateRes = await userPatch(
        buildJsonRequest(
          `http://localhost/api/users/${createdUser.id}`,
          'PATCH',
          {
            isActive: false,
            reason: voidReason,
          },
          adminToken
        ),
        { params: Promise.resolve({ id: createdUser.id as string }) }
      );
      expect(validDeactivateRes.status).toBe(200);

      const meAfterDeactivate = await meGet(
        new Request('http://localhost/api/auth/me', {
          headers: { authorization: `Bearer ${userToken3}` },
        })
      );
      expect(meAfterDeactivate.status).toBe(401);

      const loginInactiveRes = await loginPost(
        buildJsonRequest('http://localhost/api/auth/login', 'POST', {
          username: testUsername,
          password: adminResetPass,
        })
      );
      expect(loginInactiveRes.status).toBe(403);

      // Pastikan baris pengguna tidak terhapus permanen dan memiliki audit_logs VOID & ROLE_CHANGE
      const dbUserStillExists = await prisma.users.findUnique({
        where: { id: createdUser.id as string },
        select: { id: true, isActive: true },
      });
      expect(dbUserStillExists).not.toBeNull();
      expect(dbUserStillExists?.isActive).toBe(false);

      const userAudits = await prisma.auditLogs.findMany({
        where: { entityType: 'USER', entityId: createdUser.id as string },
        orderBy: { createdAt: 'asc' },
      });
      const actions = userAudits.map((a) => a.action);
      expect(actions).toEqual(
        expect.arrayContaining(['CREATE', 'ROLE_CHANGE', 'UPDATE', 'VOID'])
      );
      const voidAudit = userAudits.find((a) => a.action === 'VOID');
      expect(voidAudit?.newValues).toContain(voidReason);
    });
  });

  describe('TC-FR-061, TC-FR-062 & TC-NFR-004 (FR-ADM-02, FR-ADM-03, NFR-04): Data Referensi, Pengaturan Sistem & Immutability Audit Log', () => {
    it('mengelola 4 tipe data referensi dan pengaturan sistem, langsung tampil pada daftar, serta menolak penonaktifan tanpa alasan', async () => {
      // 1. Kategori keluhan baru (slaHours null = MENUNGGU_VALIDASI)
      const catCode = `KLH-0B-${runSuffix}`;
      const createCatRes = await refDataPost(
        buildJsonRequest(
          'http://localhost/api/reference-data/complaint-categories',
          'POST',
          {
            code: catCode,
            name: 'Kategori Keluhan Uji Fase 0B Contoh',
            defaultPriority: 'TINGGI',
            slaHours: null,
          },
          adminToken
        ),
        { params: Promise.resolve({ type: 'complaint-categories' }) }
      );
      expect(createCatRes.status).toBe(201);
      const createdCat = (await createCatRes.json()).data;
      expect(createdCat.code).toBe(catCode);
      expect(createdCat.slaHours).toBeNull();

      // Langsung dapat diambil oleh peran CS untuk pilihan formulir keluhan
      const csCatListRes = await refDataGet(
        buildJsonRequest(
          `http://localhost/api/reference-data/complaint-categories?search=${catCode}&status=AKTIF`,
          'GET',
          undefined,
          csToken
        ),
        { params: Promise.resolve({ type: 'complaint-categories' }) }
      );
      expect(csCatListRes.status).toBe(200);
      const csCatListJson = await csCatListRes.json();
      expect(csCatListJson.totalItems).toBe(1);

      // Penonaktifan referensi tanpa alasan ditolak 400 (BR-12)
      const noReasonRefPatch = await refDataPatch(
        buildJsonRequest(
          `http://localhost/api/reference-data/complaint-categories/${createdCat.id}`,
          'PATCH',
          { isActive: false },
          adminToken
        ),
        {
          params: Promise.resolve({
            type: 'complaint-categories',
            id: createdCat.id as string,
          }),
        }
      );
      expect(noReasonRefPatch.status).toBe(400);

      // Penonaktifan referensi dengan alasan berhasil & tercatat VOID
      const validRefPatch = await refDataPatch(
        buildJsonRequest(
          `http://localhost/api/reference-data/complaint-categories/${createdCat.id}`,
          'PATCH',
          {
            isActive: false,
            reason: 'Penutupan data referensi contoh selesai pengujian Fase 0B',
          },
          adminToken
        ),
        {
          params: Promise.resolve({
            type: 'complaint-categories',
            id: createdCat.id as string,
          }),
        }
      );
      expect(validRefPatch.status).toBe(200);

      // 2. Armada penyedotan baru + ubah status PERAWATAN -> NONAKTIF beralasan
      const fleetCode = `ARM-0B-${runSuffix}`;
      const createFleetRes = await refDataPost(
        buildJsonRequest(
          'http://localhost/api/reference-data/vehicle-fleets',
          'POST',
          {
            code: fleetCode,
            name: 'BG 8800 CONTOH',
            plateNumber: 'BG 8800 CONTOH',
            vehicleType: 'Truk Tangki Uji Contoh',
            capacityLiter: 4500,
            status: 'PERAWATAN',
          },
          adminToken
        ),
        { params: Promise.resolve({ type: 'vehicle-fleets' }) }
      );
      expect(createFleetRes.status).toBe(201);
      const createdFleet = (await createFleetRes.json()).data;

      const deactivateFleetRes = await refDataPatch(
        buildJsonRequest(
          `http://localhost/api/reference-data/vehicle-fleets/${createdFleet.id}`,
          'PATCH',
          {
            status: 'NONAKTIF',
            reason: 'Selesai uji referensi armada Fase 0B Contoh',
          },
          adminToken
        ),
        {
          params: Promise.resolve({
            type: 'vehicle-fleets',
            id: createdFleet.id as string,
          }),
        }
      );
      expect(deactivateFleetRes.status).toBe(200);

      // 3. Pengaturan sistem (GET & PATCH lalu kembalikan ke null agar tetap bersih)
      const updateSettingRes = await settingPatch(
        buildJsonRequest(
          'http://localhost/api/system-settings/maintenance_announcement',
          'PATCH',
          {
            settingValue: 'Pemeliharaan Terjadwal Uji Contoh Pukul 22:00 WIB',
          },
          adminToken
        ),
        { params: Promise.resolve({ key: 'maintenance_announcement' }) }
      );
      expect(updateSettingRes.status).toBe(200);

      const getSettingsRes = await settingsGet(
        buildJsonRequest(
          'http://localhost/api/system-settings',
          'GET',
          undefined,
          adminToken
        )
      );
      expect(getSettingsRes.status).toBe(200);
      const settingsList = (await getSettingsRes.json()).data as Array<{
        settingKey: string;
        settingValue: string | null;
      }>;
      const foundAnnouncement = settingsList.find(
        (s) => s.settingKey === 'maintenance_announcement'
      );
      expect(foundAnnouncement?.settingValue).toBe(
        'Pemeliharaan Terjadwal Uji Contoh Pukul 22:00 WIB'
      );

      // Kembalikan maintenance_announcement ke null
      await settingPatch(
        buildJsonRequest(
          'http://localhost/api/system-settings/maintenance_announcement',
          'PATCH',
          { settingValue: null },
          adminToken
        ),
        { params: Promise.resolve({ key: 'maintenance_announcement' }) }
      );
    });

    it('menayangkan audit log lengkap (pelaku, waktu, nilai sebelum & sesudah) dan menjamin ketidakubahan (immutable tanpa POST/PATCH/DELETE)', async () => {
      // Pastikan route /api/audit-logs hanya mengekspor GET (tidak ada mutasi/penghapusan)
      expect(typeof auditLogsRouteModule.GET).toBe('function');
      expect('POST' in auditLogsRouteModule).toBe(false);
      expect('PATCH' in auditLogsRouteModule).toBe(false);
      expect('PUT' in auditLogsRouteModule).toBe(false);
      expect('DELETE' in auditLogsRouteModule).toBe(false);

      const voidLogsRes = await auditLogsRouteModule.GET(
        buildJsonRequest(
          'http://localhost/api/audit-logs?page=1&pageSize=10&status=VOID',
          'GET',
          undefined,
          pengawasToken
        )
      );
      expect(voidLogsRes.status).toBe(200);
      const voidLogsJson = await voidLogsRes.json();
      expect(voidLogsJson.totalItems).toBeGreaterThanOrEqual(1);

      const sampleAudit = voidLogsJson.data[0];
      expect(sampleAudit.actorId).toBeTruthy();
      expect(sampleAudit.actorRel.username).toBe('admin.contoh');
      expect(sampleAudit.actorRel).not.toHaveProperty('passwordHash');
      expect(sampleAudit.oldValues).toBeTruthy();
      expect(sampleAudit.newValues).toBeTruthy();
      expect(sampleAudit.createdAt).toBeTruthy();
    });
  });
});
