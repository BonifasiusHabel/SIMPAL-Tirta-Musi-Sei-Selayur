import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { assertActiveMasterCustomer } from '@/services/customers.service';
import { POST as loginPost } from '@/app/api/auth/login/route';
import {
  GET as customersGet,
  POST as customersPost,
} from '@/app/api/customers/route';
import { GET as customersDuplicatesGet } from '@/app/api/customers/duplicates/route';
import {
  GET as customerDetailGet,
  PATCH as customerPatch,
} from '@/app/api/customers/[id]/route';
import { POST as customerDeactivatePost } from '@/app/api/customers/[id]/deactivate/route';
import { POST as customerConvertPost } from '@/app/api/customers/[id]/convert/route';
import { GET as notificationsGet } from '@/app/api/notifications/route';
import { PATCH as notificationReadPatch } from '@/app/api/notifications/[id]/read/route';
import { GET as dashboardSummaryGet } from '@/app/api/dashboard/summary/route';
import { GET as dashboardTrendsGet } from '@/app/api/dashboard/trends/route';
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
      'user-agent': 'Vitest-SIMPAL-Fase1/1.0',
      'x-forwarded-for': '127.0.0.1',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function loginAs(
  username: string,
  password = DEFAULT_CONTOH_PASSWORD
): Promise<{ token: string; userId: string }> {
  const res = await loginPost(
    buildJsonRequest('http://localhost/api/auth/login', 'POST', {
      username,
      password,
    })
  );
  expect(res.status).toBe(200);
  const json = await res.json();
  return {
    token: json.data.token as string,
    userId: json.data.user.id as string,
  };
}

describe('Fase 1 — Data Induk Pelanggan, PII Masking 7 Peran, Geography Spasial, Pemberitahuan & Kerangka Dashboard', () => {
  const runTag = Date.now().toString(36).toUpperCase();
  const numericSuffix = String(Date.now()).slice(-6);

  const tokens: Record<
    | 'ADMIN'
    | 'OPERATOR'
    | 'PETUGAS_L2T'
    | 'SURVEYOR'
    | 'CS'
    | 'PENGAWAS'
    | 'PIMPINAN',
    string
  > = {
    ADMIN: '',
    OPERATOR: '',
    PETUGAS_L2T: '',
    SURVEYOR: '',
    CS: '',
    PENGAWAS: '',
    PIMPINAN: '',
  };

  const userIds: Record<keyof typeof tokens, string> = {
    ADMIN: '',
    OPERATOR: '',
    PETUGAS_L2T: '',
    SURVEYOR: '',
    CS: '',
    PENGAWAS: '',
    PIMPINAN: '',
  };

  let defaultServiceAreaId = '';
  const cleanupSurveyIds: string[] = [];
  const cleanupRequestIds: string[] = [];
  const cleanupComplaintIds: string[] = [];
  const cleanupNotificationIds: string[] = [];
  const cleanupCustomerIds: string[] = [];

  beforeAll(async () => {
    await prisma.$connect();
    const defaultHash = await bcrypt.hash(DEFAULT_CONTOH_PASSWORD, 10);
    await prisma.users.updateMany({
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
      data: {
        passwordHash: defaultHash,
        isActive: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    const roleLogins: Array<[keyof typeof tokens, string]> = [
      ['ADMIN', 'admin.contoh'],
      ['OPERATOR', 'operator.contoh'],
      ['PETUGAS_L2T', 'petugas.l2t.contoh'],
      ['SURVEYOR', 'surveyor.contoh'],
      ['CS', 'cs.contoh'],
      ['PENGAWAS', 'pengawas.contoh'],
      ['PIMPINAN', 'pimpinan.contoh'],
    ];

    for (const [role, uname] of roleLogins) {
      const auth = await loginAs(uname);
      tokens[role] = auth.token;
      userIds[role] = auth.userId;
    }

    const sa = await prisma.serviceAreas.findFirstOrThrow({
      where: { isActive: true },
      select: { id: true },
    });
    defaultServiceAreaId = sa.id;
  });

  afterAll(async () => {
    if (cleanupNotificationIds.length > 0) {
      await prisma.notifications
        .deleteMany({ where: { id: { in: cleanupNotificationIds } } })
        .catch(() => undefined);
    }
    if (cleanupComplaintIds.length > 0) {
      await prisma.complaints
        .deleteMany({ where: { id: { in: cleanupComplaintIds } } })
        .catch(() => undefined);
    }
    if (cleanupRequestIds.length > 0) {
      await prisma.serviceRequests
        .deleteMany({ where: { id: { in: cleanupRequestIds } } })
        .catch(() => undefined);
    }
    if (cleanupSurveyIds.length > 0) {
      await prisma.customerSurveys
        .deleteMany({ where: { id: { in: cleanupSurveyIds } } })
        .catch(() => undefined);
    }
    if (cleanupCustomerIds.length > 0) {
      await prisma.customers
        .deleteMany({ where: { id: { in: cleanupCustomerIds } } })
        .catch(() => undefined);
    }
    await prisma.$disconnect();
  });

  describe('TC-FR-013 & TC-FR-014 (FR-PLG-01 & FR-PLG-02): CRUD Pelanggan, Validasi Koordinat decimal(10,7), Sinkronisasi Geography & Nonaktif Beralasan', () => {
    it('memvalidasi isian wajib dan rentang koordinat (-90..90, -180..180) serta menolak peran tanpa hak tulis (403)', async () => {
      // OPERATOR ditolak menambah pelanggan (403)
      const forbiddenRes = await customersPost(
        buildJsonRequest(
          'http://localhost/api/customers',
          'POST',
          {
            fullName: 'Pelanggan Ditolak Contoh',
            address: 'Jl. Ditolak Raya No. 99',
            customerStatus: 'PELANGGAN',
          },
          tokens.OPERATOR
        )
      );
      expect(forbiddenRes.status).toBe(403);

      // Kolom wajib kosong & koordinat di luar rentang -> 400 VALIDATION_ERROR
      const badPayloadRes = await customersPost(
        buildJsonRequest(
          'http://localhost/api/customers',
          'POST',
          {
            fullName: '',
            address: 'Jln',
            customerStatus: 'STATUS_SALAH',
            latitude: -95.1234567,
            longitude: 190.1234567,
          },
          tokens.CS
        )
      );
      expect(badPayloadRes.status).toBe(400);
      const badJson = await badPayloadRes.json();
      expect(badJson.code).toBe('VALIDATION_ERROR');
      const badFields = (badJson.details as Array<{ field: string }>).map(
        (d) => d.field
      );
      expect(badFields).toEqual(
        expect.arrayContaining([
          'fullName',
          'address',
          'customerStatus',
          'latitude',
          'longitude',
        ])
      );

      // Latitude tanpa longitude ditolak 400
      const halfCoordRes = await customersPost(
        buildJsonRequest(
          'http://localhost/api/customers',
          'POST',
          {
            fullName: 'Pelanggan Koordinat Separo Contoh',
            address: 'Jl. Contoh Koordinat No. 10',
            customerStatus: 'CALON',
            latitude: -2.990934,
          },
          tokens.CS
        )
      );
      expect(halfCoordRes.status).toBe(400);
    });

    it('menambah pelanggan baru (201), mengisi geography SQL Server via $executeRaw, mengubah data, dan menonaktifkan beralasan (audit_logs CREATE/UPDATE/VOID)', async () => {
      const nik = `167101${numericSuffix}0001`;
      const phone = `0812-71${numericSuffix.slice(0, 2)}-${numericSuffix.slice(2)}`;

      const createRes = await customersPost(
        buildJsonRequest(
          'http://localhost/api/customers',
          'POST',
          {
            fullName: `Pelanggan Uji Satu ${runTag} Contoh`,
            identityNumber: nik,
            phoneNumber: phone,
            address: `Jl. Merdeka Sei Selayur No. 15, Blok A (${runTag})`,
            serviceAreaId: defaultServiceAreaId,
            latitude: -2.9891234,
            longitude: 104.7612345,
            customerStatus: 'PELANGGAN',
            serviceType: 'L2T2',
            septicTankInfo: 'Tangki septik beton 2 ruang',
          },
          tokens.CS
        )
      );
      expect(createRes.status).toBe(201);
      const created = (await createRes.json()).data;
      cleanupCustomerIds.push(created.id as string);

      expect(created.customerCode).toMatch(/^PLG-\d{4}-\d{4,}$/);
      expect(created.latitude).toBeCloseTo(-2.9891234, 7);
      expect(created.longitude).toBeCloseTo(104.7612345, 7);
      expect(created.serviceType).toBe('L2T2');
      expect(created).not.toHaveProperty('location');

      // Verifikasi langsung kolom spasial geography di SQL Server!
      const spatialRows = await prisma.$queryRaw<
        Array<{ lat: number | null; lng: number | null; wkt: string | null }>
      >`
        SELECT
          location.Lat AS lat,
          location.Long AS lng,
          location.STAsText() AS wkt
        FROM dbo.customers
        WHERE id = CAST(${created.id} AS uniqueidentifier)
      `;
      expect(spatialRows).toHaveLength(1);
      expect(spatialRows[0].lat).toBeCloseTo(-2.9891234, 6);
      expect(spatialRows[0].lng).toBeCloseTo(104.7612345, 6);
      expect(spatialRows[0].wkt).toContain('POINT');

      // PATCH perubahan alamat & koordinat baru -> geography ikut tersinkron
      const patchRes = await customerPatch(
        buildJsonRequest(
          `http://localhost/api/customers/${created.id}`,
          'PATCH',
          {
            address: `Jl. Merdeka Sei Selayur No. 18, Blok B (${runTag})`,
            latitude: -2.9905555,
            longitude: 104.7625555,
            serviceType: 'L2T3',
          },
          tokens.ADMIN
        ),
        { params: Promise.resolve({ id: created.id as string }) }
      );
      expect(patchRes.status).toBe(200);
      const patched = (await patchRes.json()).data;
      expect(patched.serviceType).toBe('L2T3');

      const updatedSpatial = await prisma.$queryRaw<
        Array<{ lat: number | null; lng: number | null }>
      >`
        SELECT location.Lat AS lat, location.Long AS lng
        FROM dbo.customers
        WHERE id = CAST(${created.id} AS uniqueidentifier)
      `;
      expect(updatedSpatial[0].lat).toBeCloseTo(-2.9905555, 6);
      expect(updatedSpatial[0].lng).toBeCloseTo(104.7625555, 6);

      // Tampil pada pencarian daftar pelanggan
      const searchRes = await customersGet(
        buildJsonRequest(
          `http://localhost/api/customers?search=${encodeURIComponent(created.customerCode)}&status=PELANGGAN`,
          'GET',
          undefined,
          tokens.CS
        )
      );
      expect(searchRes.status).toBe(200);
      const searchJson = await searchRes.json();
      expect(searchJson.totalItems).toBe(1);

      // Nonaktifkan tanpa alasan -> ditolak 400
      const badDeactRes = await customerDeactivatePost(
        buildJsonRequest(
          `http://localhost/api/customers/${created.id}/deactivate`,
          'POST',
          { reason: 'abc' },
          tokens.CS
        ),
        { params: Promise.resolve({ id: created.id as string }) }
      );
      expect(badDeactRes.status).toBe(400);

      // Nonaktifkan dengan alasan sah -> HTTP 200, tidak terhapus permanen, tercatat VOID di audit_logs
      const deactReason = 'Pelanggan pindah domisili uji Fase 1 Contoh';
      const deactRes = await customerDeactivatePost(
        buildJsonRequest(
          `http://localhost/api/customers/${created.id}/deactivate`,
          'POST',
          { reason: deactReason },
          tokens.CS
        ),
        { params: Promise.resolve({ id: created.id as string }) }
      );
      expect(deactRes.status).toBe(200);
      const deactivated = (await deactRes.json()).data;
      expect(deactivated.customerStatus).toBe('NONAKTIF');
      expect(deactivated.isActive).toBe(false);

      const audits = await prisma.auditLogs.findMany({
        where: { entityType: 'CUSTOMER', entityId: created.id as string },
        orderBy: { createdAt: 'asc' },
      });
      expect(audits.map((a) => a.action)).toEqual(
        expect.arrayContaining(['CREATE', 'UPDATE', 'VOID'])
      );
      expect(audits.find((a) => a.action === 'VOID')?.newValues).toContain(
        deactReason
      );
    });
  });

  describe('TC-FR-015 & TC-BR-001 (FR-PLG-03 & BR-01): Deteksi Kemiripan Pelanggan & Aturan Satu Data Induk', () => {
    it('mendeteksi kemiripan NIK, telepon, dan alamat pada GET /api/customers/duplicates serta menolak NIK ganda aktif (BR-01)', async () => {
      // Ambil pelanggan contoh dari seed: PLG-CONTOH-001
      const seedCustomer = await prisma.customers.findUniqueOrThrow({
        where: { customerCode: 'PLG-CONTOH-001' },
      });

      // Peran selain CS/ADMIN ditolak mengakses /api/customers/duplicates (403)
      const forbiddenDupRes = await customersDuplicatesGet(
        buildJsonRequest(
          'http://localhost/api/customers/duplicates?search=Contoh',
          'GET',
          undefined,
          tokens.OPERATOR
        )
      );
      expect(forbiddenDupRes.status).toBe(403);

      // Cek kemiripan berdasarkan telepon dan alamat sebelum simpan
      const dupCheckRes = await customersDuplicatesGet(
        buildJsonRequest(
          `http://localhost/api/customers/duplicates?phoneNumber=${encodeURIComponent(
            seedCustomer.phoneNumber ?? ''
          )}&address=${encodeURIComponent('Jl. Contoh Raya No. 1')}`,
          'GET',
          undefined,
          tokens.CS
        )
      );
      expect(dupCheckRes.status).toBe(200);
      const dupJson = (await dupCheckRes.json()).data;
      expect(dupJson.hasDuplicates).toBe(true);
      expect(dupJson.count).toBeGreaterThanOrEqual(1);
      const matchedSeed = (
        dupJson.items as Array<{ customerCode: string; matchReasons: string[] }>
      ).find((i) => i.customerCode === 'PLG-CONTOH-001');
      expect(matchedSeed).toBeDefined();
      expect(matchedSeed?.matchReasons.length).toBeGreaterThanOrEqual(1);

      // BR-01: Percobaan membuat data induk kedua dengan NIK yang sama persis ditolak HTTP 409
      const dupNikPostRes = await customersPost(
        buildJsonRequest(
          'http://localhost/api/customers',
          'POST',
          {
            fullName: 'Duplikat NIK Pelanggan Contoh',
            identityNumber: seedCustomer.identityNumber,
            phoneNumber: '0899-8888-7777',
            address: 'Jl. Duplikat Induk No. 22',
            customerStatus: 'PELANGGAN',
          },
          tokens.CS
        )
      );
      expect(dupNikPostRes.status).toBe(409);
      const dupNikBody = await dupNikPostRes.json();
      expect(dupNikBody.code).toBe('DUPLICATE_CUSTOMER_IDENTITY');

      // BR-01: Validasi keterhubungan ke data induk aktif menolak ID palsu (404) & pelanggan NONAKTIF (422)
      await expect(
        assertActiveMasterCustomer('00000000-0000-0000-0000-000000000999')
      ).rejects.toMatchObject({ status: 404 });

      const inactiveCust = await prisma.customers.create({
        data: {
          customerCode: `PLG-NONAKTIF-${runTag}`,
          fullName: 'Pelanggan Nonaktif BR01 Contoh',
          address: 'Jl. Nonaktif Contoh No. 7',
          customerStatus: 'NONAKTIF',
          isActive: false,
        },
      });
      cleanupCustomerIds.push(inactiveCust.id);

      await expect(
        assertActiveMasterCustomer(inactiveCust.id)
      ).rejects.toMatchObject({ status: 422 });
    });
  });

  describe('TC-FR-016 & TC-NFR-003 (FR-PLG-04 & NFR-03): Uji Penyamaran PII dengan Seluruh 7 Akun Contoh', () => {
    it('menampilkan PII utuh bagi ADMIN/CS/PENGAWAS, tersamar bagi OPERATOR/PIMPINAN, dan terbatas tugas bagi PETUGAS_L2T/SURVEYOR', async () => {
      const targetNik = `167109${numericSuffix}8899`;
      const targetPhone = '0813-9988-7766';
      const targetAddress = 'Jl. Sudirman No. 45, Blok C7, Wilayah Contoh';

      const createRes = await customersPost(
        buildJsonRequest(
          'http://localhost/api/customers',
          'POST',
          {
            fullName: `Pelanggan Uji PII 7 Peran ${runTag}`,
            identityNumber: targetNik,
            phoneNumber: targetPhone,
            address: targetAddress,
            customerStatus: 'CALON',
          },
          tokens.ADMIN
        )
      );
      expect(createRes.status).toBe(201);
      const targetCustomer = (await createRes.json()).data;
      cleanupCustomerIds.push(targetCustomer.id as string);

      // 1. Uji sebelum ada penugasan: ADMIN, CS, PENGAWAS melihat utuh; 4 peran lainnya tersamar!
      const fullRoles: Array<keyof typeof tokens> = ['ADMIN', 'CS', 'PENGAWAS'];
      for (const role of fullRoles) {
        const detailRes = await customerDetailGet(
          buildJsonRequest(
            `http://localhost/api/customers/${targetCustomer.id}`,
            'GET',
            undefined,
            tokens[role]
          ),
          { params: Promise.resolve({ id: targetCustomer.id as string }) }
        );
        expect(detailRes.status).toBe(200);
        const data = (await detailRes.json()).data;
        expect(data.piiMasked).toBe(false);
        expect(data.identityNumber).toBe(targetNik);
        expect(data.phoneNumber).toBe(targetPhone);
        expect(data.address).toBe(targetAddress);
      }

      const maskedWhenUnassignedRoles: Array<keyof typeof tokens> = [
        'OPERATOR',
        'PIMPINAN',
        'PETUGAS_L2T',
        'SURVEYOR',
      ];
      for (const role of maskedWhenUnassignedRoles) {
        const detailRes = await customerDetailGet(
          buildJsonRequest(
            `http://localhost/api/customers/${targetCustomer.id}`,
            'GET',
            undefined,
            tokens[role]
          ),
          { params: Promise.resolve({ id: targetCustomer.id as string }) }
        );
        expect(detailRes.status).toBe(200);
        const data = (await detailRes.json()).data;
        expect(data.piiMasked).toBe(true);
        expect(data.identityNumber).not.toBe(targetNik);
        expect(data.identityNumber).toContain('****');
        expect(data.phoneNumber).toBe('08**-****-7766');
        expect(data.address).not.toContain('No. 45');

        // Verifikasi juga pada daftar GET /api/customers
        const listRes = await customersGet(
          buildJsonRequest(
            `http://localhost/api/customers?search=${encodeURIComponent(targetCustomer.customerCode)}`,
            'GET',
            undefined,
            tokens[role]
          )
        );
        expect(listRes.status).toBe(200);
        const listItem = (await listRes.json()).data[0];
        expect(listItem.piiMasked).toBe(true);
        expect(listItem.identityNumber).toContain('****');
        expect(listItem.phoneNumber).toBe('08**-****-7766');
      }

      // 2. Tugaskan survei pada targetCustomer ke surveyor.contoh -> SURVEYOR kini melihat PII utuh pada tugasnya, tetapi OPERATOR/PIMPINAN tetap tersamar!
      const assignedSurvey = await prisma.customerSurveys.create({
        data: {
          surveyCode: `SRV-PII-${runTag}`,
          customerId: targetCustomer.id as string,
          surveyorId: userIds.SURVEYOR,
          status: 'DIKIRIM',
          sourceSystem: 'SISTEM',
        },
      });
      cleanupSurveyIds.push(assignedSurvey.id);

      const surveyorAssignedRes = await customerDetailGet(
        buildJsonRequest(
          `http://localhost/api/customers/${targetCustomer.id}`,
          'GET',
          undefined,
          tokens.SURVEYOR
        ),
        { params: Promise.resolve({ id: targetCustomer.id as string }) }
      );
      expect(surveyorAssignedRes.status).toBe(200);
      const surveyorData = (await surveyorAssignedRes.json()).data;
      expect(surveyorData.piiMasked).toBe(false);
      expect(surveyorData.identityNumber).toBe(targetNik);
      expect(surveyorData.phoneNumber).toBe(targetPhone);

      const pimpinanStillMaskedRes = await customerDetailGet(
        buildJsonRequest(
          `http://localhost/api/customers/${targetCustomer.id}`,
          'GET',
          undefined,
          tokens.PIMPINAN
        ),
        { params: Promise.resolve({ id: targetCustomer.id as string }) }
      );
      expect((await pimpinanStillMaskedRes.json()).data.piiMasked).toBe(true);
    });
  });

  describe('TC-FR-017, TC-FR-018 & TC-FR-006 (FR-PLG-05, FR-PLG-06, BR-08 & FR-UMUM-06): Riwayat 3 Modul, Konversi Calon -> Pelanggan & Pemberitahuan', () => {
    it('memuat riwayat survei/layanan/keluhan, menolak konversi sebelum survei DITERIMA (BR-08), mengonversi setelah DITERIMA, dan mengelola pemberitahuan pengguna', async () => {
      // 1. Buat calon pelanggan baru
      const createRes = await customersPost(
        buildJsonRequest(
          'http://localhost/api/customers',
          'POST',
          {
            fullName: `Calon Pelanggan Konversi ${runTag}`,
            identityNumber: `167108${numericSuffix}3344`,
            phoneNumber: '0811-2233-4455',
            address: `Jl. Mayor Ruslan No. 77 (${runTag})`,
            customerStatus: 'CALON',
          },
          tokens.CS
        )
      );
      expect(createRes.status).toBe(201);
      const candidate = (await createRes.json()).data;
      cleanupCustomerIds.push(candidate.id as string);

      // 2. Konversi sebelum ada survei DITERIMA -> wajib ditolak HTTP 422 (BR-08)
      const prematureConvertRes = await customerConvertPost(
        buildJsonRequest(
          `http://localhost/api/customers/${candidate.id}/convert`,
          'POST',
          {},
          tokens.CS
        ),
        { params: Promise.resolve({ id: candidate.id as string }) }
      );
      expect(prematureConvertRes.status).toBe(422);

      // 3. Tambahkan riwayat survei (awal DIKIRIM), pengajuan L2T, dan keluhan yang terhubung ke calon pelanggan ini
      const survey = await prisma.customerSurveys.create({
        data: {
          surveyCode: `SRV-CONV-${runTag}`,
          customerId: candidate.id as string,
          surveyorId: userIds.SURVEYOR,
          status: 'DIKIRIM',
          septicTankCondition: 'Tangki septik layak sedot',
          willingToSubscribe: true,
          latitude: -2.9921111,
          longitude: 104.7582222,
          sourceSystem: 'SISTEM',
        },
      });
      cleanupSurveyIds.push(survey.id);

      const serviceReq = await prisma.serviceRequests.create({
        data: {
          requestCode: `L2T-HIST-${runTag}`,
          customerId: candidate.id as string,
          serviceType: 'L2T2',
          verificationStatus: 'MENUNGGU',
          status: 'BARU',
          createdBy: userIds.CS,
        },
      });
      cleanupRequestIds.push(serviceReq.id);

      const complaint = await prisma.complaints.create({
        data: {
          ticketCode: `KLH-HIST-${runTag}`,
          customerId: candidate.id as string,
          channel: 'TELEPON',
          priority: 'SEDANG',
          title: 'Pertanyaan Jadwal Survei Contoh',
          description: 'Menanyakan tindak lanjut survei calon pelanggan',
          status: 'TERBUKA',
          createdBy: userIds.CS,
        },
      });
      cleanupComplaintIds.push(complaint.id);

      // Survei masih DIKIRIM (belum DITERIMA) -> konversi tetap ditolak 422
      const unapprovedConvertRes = await customerConvertPost(
        buildJsonRequest(
          `http://localhost/api/customers/${candidate.id}/convert`,
          'POST',
          { surveyId: survey.id },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: candidate.id as string }) }
      );
      expect(unapprovedConvertRes.status).toBe(422);

      // Setujui survei menjadi DITERIMA
      await prisma.customerSurveys.update({
        where: { id: survey.id },
        data: {
          status: 'DITERIMA',
          reviewerId: userIds.PENGAWAS,
          reviewedAt: new Date(),
        },
      });

      // 4. Konversi oleh PENGAWAS berhasil (200), status menjadi PELANGGAN, koordinat tersalin & geography tersinkron, dan notifikasi dikirim ke SURVEYOR!
      const validConvertRes = await customerConvertPost(
        buildJsonRequest(
          `http://localhost/api/customers/${candidate.id}/convert`,
          'POST',
          {
            surveyId: survey.id,
            serviceType: 'L2T2',
          },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: candidate.id as string }) }
      );
      expect(validConvertRes.status).toBe(200);
      const converted = (await validConvertRes.json()).data;
      expect(converted.customerStatus).toBe('PELANGGAN');
      expect(converted.serviceType).toBe('L2T2');

      // 5. Verifikasi TC-FR-017: Rincian pelanggan memuat ketiga riwayat (survei, layanan L2T, keluhan) secara utuh
      const detailRes = await customerDetailGet(
        buildJsonRequest(
          `http://localhost/api/customers/${candidate.id}`,
          'GET',
          undefined,
          tokens.CS
        ),
        { params: Promise.resolve({ id: candidate.id as string }) }
      );
      expect(detailRes.status).toBe(200);
      const detailData = (await detailRes.json()).data;
      expect(detailData.customerStatus).toBe('PELANGGAN');
      expect(detailData.surveys).toHaveLength(1);
      expect(detailData.surveys[0].surveyCode).toBe(`SRV-CONV-${runTag}`);
      expect(detailData.serviceRequests).toHaveLength(1);
      expect(detailData.serviceRequests[0].requestCode).toBe(
        `L2T-HIST-${runTag}`
      );
      expect(detailData.complaints).toHaveLength(1);
      expect(detailData.complaints[0].ticketCode).toBe(`KLH-HIST-${runTag}`);

      // 6. Verifikasi TC-FR-006 (FR-UMUM-06): Pemberitahuan masuk ke SURVEYOR, punya targetHref ke pelanggan, tidak bisa dibaca orang lain (403), dan bisa ditandai sudah dibaca (200)
      const surveyorNotifRes = await notificationsGet(
        buildJsonRequest(
          'http://localhost/api/notifications?status=BELUM_DIBACA',
          'GET',
          undefined,
          tokens.SURVEYOR
        )
      );
      expect(surveyorNotifRes.status).toBe(200);
      const surveyorNotifs = (await surveyorNotifRes.json()).data as Array<{
        id: string;
        entityId: string | null;
        isRead: boolean;
        targetHref: string;
      }>;
      const targetNotif = surveyorNotifs.find(
        (n) => n.entityId === (candidate.id as string)
      );
      expect(targetNotif).toBeDefined();
      if (targetNotif) {
        cleanupNotificationIds.push(targetNotif.id);
        expect(targetNotif.isRead).toBe(false);
        expect(targetNotif.targetHref).toBe(`/pelanggan/${candidate.id}`);

        // CS mencoba menandai notifikasi milik SURVEYOR -> wajib ditolak HTTP 403
        const otherUserReadRes = await notificationReadPatch(
          buildJsonRequest(
            `http://localhost/api/notifications/${targetNotif.id}/read`,
            'PATCH',
            undefined,
            tokens.CS
          ),
          { params: Promise.resolve({ id: targetNotif.id }) }
        );
        expect(otherUserReadRes.status).toBe(403);

        // SURVEYOR menandai notifikasi miliknya sendiri -> HTTP 200 (isRead = true)
        const ownReadRes = await notificationReadPatch(
          buildJsonRequest(
            `http://localhost/api/notifications/${targetNotif.id}/read`,
            'PATCH',
            undefined,
            tokens.SURVEYOR
          ),
          { params: Promise.resolve({ id: targetNotif.id }) }
        );
        expect(ownReadRes.status).toBe(200);
        const readData = (await ownReadRes.json()).data;
        expect(readData.isRead).toBe(true);
        expect(readData.readAt).toBeTruthy();
      }
    });
  });

  describe('Kerangka Dashboard: GET /api/dashboard/summary & GET /api/dashboard/trends', () => {
    it('mengembalikan angka aktual dari DB pada summary dan membatasi trends hanya untuk PENGAWAS/PIMPINAN/ADMIN', async () => {
      const expectedActiveCustomers = await prisma.customers.count({
        where: { isActive: true },
      });

      const summaryRes = await dashboardSummaryGet(
        buildJsonRequest(
          'http://localhost/api/dashboard/summary',
          'GET',
          undefined,
          tokens.CS
        )
      );
      expect(summaryRes.status).toBe(200);
      const summaryData = (await summaryRes.json()).data;
      expect(summaryData.customers.totalActive).toBe(expectedActiveCustomers);
      expect(typeof summaryData.desludging.completedCount).toBe('number');
      expect(typeof summaryData.complaints.openCount).toBe('number');
      expect(typeof summaryData.wasteDisposals.transactionCount).toBe('number');

      // CS ditolak mengakses /api/dashboard/trends (403)
      const csTrendsRes = await dashboardTrendsGet(
        buildJsonRequest(
          'http://localhost/api/dashboard/trends',
          'GET',
          undefined,
          tokens.CS
        )
      );
      expect(csTrendsRes.status).toBe(403);

      // PIMPINAN diizinkan mengakses /api/dashboard/trends (200)
      const pimpinanTrendsRes = await dashboardTrendsGet(
        buildJsonRequest(
          'http://localhost/api/dashboard/trends',
          'GET',
          undefined,
          tokens.PIMPINAN
        )
      );
      expect(pimpinanTrendsRes.status).toBe(200);
      const trendsData = (await pimpinanTrendsRes.json()).data;
      expect(Array.isArray(trendsData.series)).toBe(true);
      expect(trendsData.series.length).toBeGreaterThan(0);
    });
  });
});
