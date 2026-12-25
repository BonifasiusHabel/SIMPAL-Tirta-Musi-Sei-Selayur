import 'fake-indexeddb/auto';
import ExcelJS from 'exceljs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { assertPathAccess } from '@/lib/rbac';
import {
  flushOfflineQueue,
  listOfflineDrafts,
  resetOfflineDbConnection,
  saveOfflineDraft,
} from '@/lib/offline-queue';
import { resolveProtectedStorageRoot } from '@/services/attachments.service';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { GET as meGet } from '@/app/api/auth/me/route';
import {
  GET as surveysGet,
  POST as surveysPost,
} from '@/app/api/surveys/route';
import {
  GET as surveyDetailGet,
  PATCH as surveyPatch,
} from '@/app/api/surveys/[id]/route';
import { POST as surveyReviewPost } from '@/app/api/surveys/[id]/review/route';
import { POST as mwaterImportPost } from '@/app/api/imports/mwater/route';
import { POST as attachmentsPost } from '@/app/api/attachments/route';
import { GET as attachmentGetById } from '@/app/api/attachments/[id]/route';
import { GET as customerDetailGet } from '@/app/api/customers/[id]/route';
import { POST as customerConvertPost } from '@/app/api/customers/[id]/convert/route';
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
      'user-agent': 'Vitest-SIMPAL-Fase4A/1.0',
      'x-forwarded-for': '127.0.0.1',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function buildMultipartRequest(
  url: string,
  formData: FormData,
  token?: string
): Request {
  return new Request(url, {
    method: 'POST',
    headers: {
      'user-agent': 'Vitest-SIMPAL-Fase4A/1.0',
      'x-forwarded-for': '127.0.0.1',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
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

describe('Fase 4A — Survei Pelanggan Baru Mobile-First, Draf Offline IndexedDB & Impor mWater (FR-SRV-01..06, BR-08, NFR-08)', () => {
  const runTag = Date.now().toString(36).toUpperCase();
  const numericSuffix = String(Date.now()).slice(-6);

  const tokens = {
    ADMIN: '',
    OPERATOR: '',
    PETUGAS_L2T: '',
    SURVEYOR: '',
    SURVEYOR_2: '',
    CS: '',
    PENGAWAS: '',
    PIMPINAN: '',
  };

  const userIds = {
    ADMIN: '',
    OPERATOR: '',
    PETUGAS_L2T: '',
    SURVEYOR: '',
    SURVEYOR_2: '',
    CS: '',
    PENGAWAS: '',
    PIMPINAN: '',
  };

  let tempSurveyor2UserId = '';
  let serviceAreaId = '';
  let candidateConvertId = '';
  let candidateRejectId = '';

  let draftThenSubmittedSurveyId = '';
  let rejectedSurveyId = '';

  const cleanupSurveyIds: string[] = [];
  const cleanupCustomerIds: string[] = [];
  const cleanupBatchIds: string[] = [];
  const cleanupAttachmentIds: string[] = [];
  const cleanupPhysicalPaths: string[] = [];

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

    // Buat Surveyor kedua sementara untuk menguji pembatasan akses tugas & penugasan ulang survei (FR-SRV-04)
    const surveyor2Username = `surveyor2.f4a.${runTag.toLowerCase()}`;
    const surveyor2 = await prisma.users.create({
      data: {
        username: surveyor2Username,
        fullName: `Surveyor Kedua Uji ${runTag}`,
        passwordHash: defaultHash,
        roleCode: 'SURVEYOR',
        isActive: true,
      },
      select: { id: true, username: true },
    });
    tempSurveyor2UserId = surveyor2.id;

    const roleLogins: Array<
      [Exclude<keyof typeof tokens, 'SURVEYOR_2'>, string]
    > = [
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

    const authSurveyor2 = await loginAs(surveyor2.username);
    tokens.SURVEYOR_2 = authSurveyor2.token;
    userIds.SURVEYOR_2 = authSurveyor2.userId;

    const area = await prisma.serviceAreas.findFirstOrThrow({
      where: { isActive: true },
      select: { id: true },
    });
    serviceAreaId = area.id;

    // Buat 2 calon pelanggan uji
    const cand1 = await prisma.customers.create({
      data: {
        customerCode: `PLG-F4A1-${numericSuffix}`,
        fullName: `Calon Pelanggan Survei Layak ${runTag}`,
        identityNumber: `16710411${numericSuffix}01`,
        phoneNumber: `081241${numericSuffix}`,
        address: `Jl. Mayor Zen Lorong Survei No. 18, Sei Selayur (${runTag})`,
        serviceAreaId,
        customerStatus: 'CALON',
        isActive: true,
        createdBy: userIds.CS,
      },
    });
    candidateConvertId = cand1.id;
    cleanupCustomerIds.push(cand1.id);

    const cand2 = await prisma.customers.create({
      data: {
        customerCode: `PLG-F4A2-${numericSuffix}`,
        fullName: `Calon Pelanggan Survei Tolak ${runTag}`,
        identityNumber: `16710422${numericSuffix}02`,
        phoneNumber: `081242${numericSuffix}`,
        address: `Jl. Kalidoni Ujung No. 99, Palembang (${runTag})`,
        serviceAreaId,
        customerStatus: 'CALON',
        isActive: true,
        createdBy: userIds.CS,
      },
    });
    candidateRejectId = cand2.id;
    cleanupCustomerIds.push(cand2.id);
  });

  afterAll(async () => {
    try {
      await resetOfflineDbConnection();

      for (const p of cleanupPhysicalPaths) {
        await fs.unlink(p).catch(() => undefined);
      }

      if (cleanupAttachmentIds.length > 0) {
        await prisma.attachments.deleteMany({
          where: { id: { in: cleanupAttachmentIds } },
        });
      }

      if (cleanupSurveyIds.length > 0) {
        await prisma.notifications.deleteMany({
          where: {
            entityType: 'SURVEY',
            entityId: { in: cleanupSurveyIds },
          },
        });
        await prisma.attachments.deleteMany({
          where: {
            entityType: 'SURVEY',
            entityId: { in: cleanupSurveyIds },
          },
        });
        await prisma.customerSurveys.deleteMany({
          where: { id: { in: cleanupSurveyIds } },
        });
      }

      if (cleanupBatchIds.length > 0) {
        await prisma.importErrors.deleteMany({
          where: { importBatchId: { in: cleanupBatchIds } },
        });
        await prisma.importBatches.deleteMany({
          where: { id: { in: cleanupBatchIds } },
        });
      }

      if (cleanupCustomerIds.length > 0) {
        await prisma.notifications.deleteMany({
          where: {
            entityType: 'CUSTOMER',
            entityId: { in: cleanupCustomerIds },
          },
        });
        await prisma.customerSurveys.deleteMany({
          where: { customerId: { in: cleanupCustomerIds } },
        });
        await prisma.customers.deleteMany({
          where: { id: { in: cleanupCustomerIds } },
        });
      }

      if (tempSurveyor2UserId) {
        await prisma.notifications.deleteMany({
          where: { userId: tempSurveyor2UserId },
        });
        await prisma.auditLogs.deleteMany({
          where: { actorId: tempSurveyor2UserId },
        });
        await prisma.userSessions.deleteMany({
          where: { userId: tempSurveyor2UserId },
        });
        await prisma.users.delete({
          where: { id: tempSurveyor2UserId },
        });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  describe('RBAC Server-Side Fase 4A (FR-UMUM-02 & NFR-02)', () => {
    it('menolak akses rute dan endpoint survei/impor mWater bagi peran yang tidak berhak (HTTP 403)', async () => {
      // PETUGAS_L2T tidak berhak membuka halaman /survei maupun endpoint /api/surveys
      expect(() =>
        assertPathAccess(
          {
            id: userIds.PETUGAS_L2T,
            username: 'petugas.l2t.contoh',
            fullName: 'Petugas L2T',
            email: null,
            roleCode: 'PETUGAS_L2T',
            isActive: true,
            lastLoginAt: null,
          },
          '/survei'
        )
      ).toThrow();

      const resListPetugas = await surveysGet(
        buildJsonRequest(
          'http://localhost/api/surveys',
          'GET',
          undefined,
          tokens.PETUGAS_L2T
        )
      );
      expect(resListPetugas.status).toBe(403);

      // Hanya SURVEYOR yang boleh membuat survei (POST /api/surveys)
      const resCreateByPengawas = await surveysPost(
        buildJsonRequest(
          'http://localhost/api/surveys',
          'POST',
          { status: 'DRAF' },
          tokens.PENGAWAS
        )
      );
      expect(resCreateByPengawas.status).toBe(403);

      // Hanya ADMIN dan PENGAWAS yang boleh menjalankan POST /api/imports/mwater
      const resImportBySurveyor = await mwaterImportPost(
        buildJsonRequest(
          'http://localhost/api/imports/mwater',
          'POST',
          { mode: 'preview', rows: [] },
          tokens.SURVEYOR
        )
      );
      expect(resImportBySurveyor.status).toBe(403);
    });
  });

  describe('TC-FR-038, TC-FR-033 & TC-FR-034 (FR-SRV-01, FR-SRV-02, FR-SRV-06): Draf Survei, Isolasi dari Pengawas, GPS decimal(10,7) & Foto Tangki Septik', () => {
    it('menyimpan draf survei yang tersembunyi dari antrean Pengawas, menolak koordinat timpang, lalu mengirim hasil survei beserta GPS dan foto tangki septik', async () => {
      // 1. Validasi koordinat GPS tidak berpasangan wajib ditolak 400
      const unpairedGpsRes = await surveysPost(
        buildJsonRequest(
          'http://localhost/api/surveys',
          'POST',
          {
            customerId: candidateConvertId,
            status: 'DRAF',
            latitude: -2.9914257,
          },
          tokens.SURVEYOR
        )
      );
      expect(unpairedGpsRes.status).toBe(400);

      // 2. SURVEYOR menyimpan DRAF awal di lapangan (TC-FR-038)
      const createDraftRes = await surveysPost(
        buildJsonRequest(
          'http://localhost/api/surveys',
          'POST',
          {
            customerId: candidateConvertId,
            status: 'DRAF',
            houseCondition: 'Rumah permanen lantai keramik, akses jalan 4m',
          },
          tokens.SURVEYOR
        )
      );
      expect(createDraftRes.status).toBe(201);
      const createDraftJson = await createDraftRes.json();
      draftThenSubmittedSurveyId = createDraftJson.data.id as string;
      cleanupSurveyIds.push(draftThenSubmittedSurveyId);
      expect(createDraftJson.data.status).toBe('DRAF');
      expect(createDraftJson.data.surveyCode).toMatch(/^SRV-\d{4}-\d{4,}$/);

      // SURVEYOR pembuat dapat melihat DRAF miliknya di GET /api/surveys
      const surveyorListRes = await surveysGet(
        buildJsonRequest(
          `http://localhost/api/surveys?search=${encodeURIComponent(createDraftJson.data.surveyCode)}`,
          'GET',
          undefined,
          tokens.SURVEYOR
        )
      );
      expect(surveyorListRes.status).toBe(200);
      expect((await surveyorListRes.json()).totalItems).toBe(1);

      // PENGAWAS dan CS TIDAK BOLEH melihat DRAF yang belum dikirim di daftar maupun via status=DRAF!
      const pengawasListRes = await surveysGet(
        buildJsonRequest(
          `http://localhost/api/surveys?search=${encodeURIComponent(createDraftJson.data.surveyCode)}`,
          'GET',
          undefined,
          tokens.PENGAWAS
        )
      );
      expect(pengawasListRes.status).toBe(200);
      expect((await pengawasListRes.json()).totalItems).toBe(0);

      const pengawasExplicitDraftRes = await surveysGet(
        buildJsonRequest(
          'http://localhost/api/surveys?status=DRAF',
          'GET',
          undefined,
          tokens.PENGAWAS
        )
      );
      expect(pengawasExplicitDraftRes.status).toBe(200);
      expect((await pengawasExplicitDraftRes.json()).totalItems).toBe(0);

      // PENGAWAS tidak dapat membuka rincian DRAF langsung maupun me-review DRAF
      const pengawasDetailDraftRes = await surveyDetailGet(
        buildJsonRequest(
          `http://localhost/api/surveys/${draftThenSubmittedSurveyId}`,
          'GET',
          undefined,
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: draftThenSubmittedSurveyId }) }
      );
      expect(pengawasDetailDraftRes.status).toBe(403);

      const pengawasReviewDraftRes = await surveyReviewPost(
        buildJsonRequest(
          `http://localhost/api/surveys/${draftThenSubmittedSurveyId}/review`,
          'POST',
          { decision: 'DITERIMA' },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: draftThenSubmittedSurveyId }) }
      );
      expect(pengawasReviewDraftRes.status).toBe(422);

      // SURVEYOR_2 tidak dapat mengakses survei milik SURVEYOR pertama (403)
      const otherSurveyorRes = await surveyDetailGet(
        buildJsonRequest(
          `http://localhost/api/surveys/${draftThenSubmittedSurveyId}`,
          'GET',
          undefined,
          tokens.SURVEYOR_2
        ),
        { params: Promise.resolve({ id: draftThenSubmittedSurveyId }) }
      );
      expect(otherSurveyorRes.status).toBe(403);

      // 3. Unggah 2 foto kondisi tangki septik & lingkungan rumah (TC-FR-034)
      const storageRoot = resolveProtectedStorageRoot();
      for (const fileName of [
        'foto-tangki-septik-f4a.jpg',
        'foto-lingkungan-rumah-f4a.png',
      ]) {
        const fd = new FormData();
        const mime = fileName.endsWith('.png') ? 'image/png' : 'image/jpeg';
        const fileObj = new File(
          [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])],
          fileName,
          { type: mime }
        );
        fd.set('file', fileObj);
        fd.set('entityType', 'SURVEY');
        fd.set('entityId', draftThenSubmittedSurveyId);

        const upRes = await attachmentsPost(
          buildMultipartRequest(
            'http://localhost/api/attachments',
            fd,
            tokens.SURVEYOR
          )
        );
        expect(upRes.status).toBe(201);
        const upJson = await upRes.json();
        cleanupAttachmentIds.push(upJson.data.id as string);
        cleanupPhysicalPaths.push(
          path.resolve(storageRoot, upJson.data.storagePath as string)
        );
      }

      // 4. SURVEYOR melanjutkan draf dan mengirimkannya (status -> DIKIRIM) lengkap dengan data tangki septik, GPS decimal(10,7), dan kesediaan berlangganan (TC-FR-033, TC-FR-034, TC-FR-035)
      const submitPatchRes = await surveyPatch(
        buildJsonRequest(
          `http://localhost/api/surveys/${draftThenSubmittedSurveyId}`,
          'PATCH',
          {
            status: 'DIKIRIM',
            houseCondition:
              'Rumah permanen 1 lantai, jalan depan lebar 4,5 meter akses truk vakum lancar.',
            septicTankCondition:
              'Tangki septik beton kedap 2 bilik dengan manhole inspeksi di teras depan.',
            septicTankCapacityLiter: 2500,
            lastDesludgingDate: '2024-06-10',
            willingToSubscribe: true,
            latitude: -2.9914257,
            longitude: 104.7569123,
            conclusion: 'Sangat layak menjadi pelanggan layanan L2T2.',
          },
          tokens.SURVEYOR
        ),
        { params: Promise.resolve({ id: draftThenSubmittedSurveyId }) }
      );
      expect(submitPatchRes.status).toBe(200);
      const submittedJson = await submitPatchRes.json();
      expect(submittedJson.data.status).toBe('DIKIRIM');
      expect(submittedJson.data.latitude).toBeCloseTo(-2.9914257, 7);
      expect(submittedJson.data.longitude).toBeCloseTo(104.7569123, 7);
      expect(submittedJson.data.willingToSubscribe).toBe(true);
      expect(submittedJson.data.attachments.length).toBe(2);

      // Kini PENGAWAS dapat melihat survei yang sudah DIKIRIM beserta foto & PII utuh
      const pengawasDetailAfterSubmit = await surveyDetailGet(
        buildJsonRequest(
          `http://localhost/api/surveys/${draftThenSubmittedSurveyId}`,
          'GET',
          undefined,
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: draftThenSubmittedSurveyId }) }
      );
      expect(pengawasDetailAfterSubmit.status).toBe(200);
      const pengawasDetailJson = await pengawasDetailAfterSubmit.json();
      expect(pengawasDetailJson.data.attachments.length).toBe(2);
      expect(pengawasDetailJson.data.customerRel.piiMasked).toBe(false);

      // PIMPINAN menerima PII tersamar pada rincian survei (NFR-03)
      const pimpinanDetailRes = await surveyDetailGet(
        buildJsonRequest(
          `http://localhost/api/surveys/${draftThenSubmittedSurveyId}`,
          'GET',
          undefined,
          tokens.PIMPINAN
        ),
        { params: Promise.resolve({ id: draftThenSubmittedSurveyId }) }
      );
      expect(pimpinanDetailRes.status).toBe(200);
      const pimpinanDetailJson = await pimpinanDetailRes.json();
      expect(pimpinanDetailJson.data.customerRel.piiMasked).toBe(true);
      expect(pimpinanDetailJson.data.customerRel.identityNumber).toContain(
        '****'
      );

      // Foto dapat diunduh melalui GET /api/attachments/{id} oleh PENGAWAS, tetapi ditolak bagi PETUGAS_L2T (403)
      const firstAttId = pengawasDetailJson.data.attachments[0].id as string;
      const streamOk = await attachmentGetById(
        buildJsonRequest(
          `http://localhost/api/attachments/${firstAttId}`,
          'GET',
          undefined,
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: firstAttId }) }
      );
      expect(streamOk.status).toBe(200);

      const streamForbidden = await attachmentGetById(
        buildJsonRequest(
          `http://localhost/api/attachments/${firstAttId}`,
          'GET',
          undefined,
          tokens.PETUGAS_L2T
        ),
        { params: Promise.resolve({ id: firstAttId }) }
      );
      expect(streamForbidden.status).toBe(403);
    });
  });

  describe('TC-FR-036, TC-FR-035 & TC-BR-008 (FR-SRV-03, FR-SRV-04, BR-08, FR-PLG-06): Pemeriksaan Pengawas, Survei Ulang & Konversi Calon Pelanggan', () => {
    it('menolak konversi sebelum survei disetujui Pengawas (BR-08), mencatat penugasan SURVEI_ULANG, menerima hasil survei ulang, dan mengonversi CALON -> PELANGGAN', async () => {
      // 1. BR-08: Konversi calon pelanggan sementara survei masih DIKIRIM wajib ditolak HTTP 422!
      const prematureConvertRes = await customerConvertPost(
        buildJsonRequest(
          `http://localhost/api/customers/${candidateConvertId}/convert`,
          'POST',
          { surveyId: draftThenSubmittedSurveyId, serviceType: 'L2T2' },
          tokens.CS
        ),
        { params: Promise.resolve({ id: candidateConvertId }) }
      );
      expect(prematureConvertRes.status).toBe(422);
      expect((await prematureConvertRes.json()).code).toBe(
        'SURVEY_NOT_APPROVED'
      );

      // 2. SURVEI_ULANG tanpa reviewNotes memadai wajib ditolak 400
      const resurveyNoNotesRes = await surveyReviewPost(
        buildJsonRequest(
          `http://localhost/api/surveys/${draftThenSubmittedSurveyId}/review`,
          'POST',
          { decision: 'SURVEI_ULANG', reviewNotes: 'cek' },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: draftThenSubmittedSurveyId }) }
      );
      expect(resurveyNoNotesRes.status).toBe(400);

      // 3. PENGAWAS menugaskan SURVEI_ULANG kepada SURVEYOR_2 (TC-FR-036)
      const resurveyRes = await surveyReviewPost(
        buildJsonRequest(
          `http://localhost/api/surveys/${draftThenSubmittedSurveyId}/review`,
          'POST',
          {
            decision: 'SURVEI_ULANG',
            reviewNotes:
              'Mohon verifikasi ulang jarak lubang sedot tangki septik ke pagar depan.',
            assignedSurveyorId: userIds.SURVEYOR_2,
          },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: draftThenSubmittedSurveyId }) }
      );
      expect(resurveyRes.status).toBe(200);
      const resurveyJson = await resurveyRes.json();
      expect(resurveyJson.data.status).toBe('SURVEI_ULANG');
      expect(resurveyJson.data.reviewerId).toBe(userIds.PENGAWAS);
      expect(resurveyJson.data.surveyorId).toBe(userIds.SURVEYOR_2);

      // 4. SURVEYOR_2 yang ditugaskan melengkapi data dan mengirim ulang (status -> DIKIRIM)
      const resubmitRes = await surveyPatch(
        buildJsonRequest(
          `http://localhost/api/surveys/${draftThenSubmittedSurveyId}`,
          'PATCH',
          {
            status: 'DIKIRIM',
            septicTankCondition:
              'Terverifikasi: jarak lubang sedot 2,2 meter dari pagar depan, tutup manhole mudah dibuka.',
          },
          tokens.SURVEYOR_2
        ),
        { params: Promise.resolve({ id: draftThenSubmittedSurveyId }) }
      );
      expect(resubmitRes.status).toBe(200);
      expect((await resubmitRes.json()).data.status).toBe('DIKIRIM');

      // 5. PENGAWAS memeriksa dan menyetujui (decision = DITERIMA)
      const approveRes = await surveyReviewPost(
        buildJsonRequest(
          `http://localhost/api/surveys/${draftThenSubmittedSurveyId}/review`,
          'POST',
          {
            decision: 'DITERIMA',
            reviewNotes:
              'Data teknis rumah, GPS, foto tangki septik lengkap dan layak dilayani.',
          },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: draftThenSubmittedSurveyId }) }
      );
      expect(approveRes.status).toBe(200);
      const approveJson = await approveRes.json();
      expect(approveJson.data.status).toBe('DITERIMA');
      expect(approveJson.data.canFollowUpToCustomerConversion).toBe(true);

      // 6. Tindak lanjut FR-SRV-03 -> FR-PLG-06 (BR-08): CS mengonversi CALON -> PELANGGAN tanpa mengetik ulang
      const convertRes = await customerConvertPost(
        buildJsonRequest(
          `http://localhost/api/customers/${candidateConvertId}/convert`,
          'POST',
          {
            surveyId: draftThenSubmittedSurveyId,
            serviceType: 'L2T2',
          },
          tokens.CS
        ),
        { params: Promise.resolve({ id: candidateConvertId }) }
      );
      expect(convertRes.status).toBe(200);
      const convertJson = await convertRes.json();
      expect(convertJson.data.customerStatus).toBe('PELANGGAN');
      expect(convertJson.data.serviceType).toBe('L2T2');
      // Koordinat dari survei otomatis tersalin ke data induk pelanggan
      expect(convertJson.data.latitude).toBeCloseTo(-2.9914257, 7);

      // Pastikan riwayat survei tetap terhubung pada rincian pelanggan
      const custDetailRes = await customerDetailGet(
        buildJsonRequest(
          `http://localhost/api/customers/${candidateConvertId}`,
          'GET',
          undefined,
          tokens.CS
        ),
        { params: Promise.resolve({ id: candidateConvertId }) }
      );
      expect(custDetailRes.status).toBe(200);
      const custDetailJson = await custDetailRes.json();
      expect(custDetailJson.data.surveys.length).toBe(1);
      expect(custDetailJson.data.surveys[0].id).toBe(
        draftThenSubmittedSurveyId
      );

      // 7. Uji keputusan DITOLAK pada calon pelanggan kedua -> konversi tetap ditolak 422 (BR-08)
      const srvRejectCreateRes = await surveysPost(
        buildJsonRequest(
          'http://localhost/api/surveys',
          'POST',
          {
            customerId: candidateRejectId,
            status: 'DIKIRIM',
            houseCondition: 'Lorong sempit 1 meter tidak terjangkau selang vakum',
            willingToSubscribe: true,
          },
          tokens.SURVEYOR
        )
      );
      expect(srvRejectCreateRes.status).toBe(201);
      rejectedSurveyId = (await srvRejectCreateRes.json()).data.id as string;
      cleanupSurveyIds.push(rejectedSurveyId);

      const rejectReviewRes = await surveyReviewPost(
        buildJsonRequest(
          `http://localhost/api/surveys/${rejectedSurveyId}/review`,
          'POST',
          {
            decision: 'DITOLAK',
            reviewNotes:
              'Jarak rumah >80m dari akses truk vakum dan belum ada jaringan pipa.',
          },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: rejectedSurveyId }) }
      );
      expect(rejectReviewRes.status).toBe(200);

      const blockedConvertRejectedRes = await customerConvertPost(
        buildJsonRequest(
          `http://localhost/api/customers/${candidateRejectId}/convert`,
          'POST',
          { surveyId: rejectedSurveyId },
          tokens.CS
        ),
        { params: Promise.resolve({ id: candidateRejectId }) }
      );
      expect(blockedConvertRejectedRes.status).toBe(422);
    });
  });

  describe('TC-NFR-008 (NFR-08 & FR-SRV-06): Antrean Offline IndexedDB + Foto Blob, Penanganan Sesi Habis (401) & Idempotensi clientDraftId', () => {
    it('menyimpan draf survei beserta foto di IndexedDB, mempertahankan draf saat HTTP 401, dan mencegah penggandaan data/foto saat retry parsial memakai clientDraftId', async () => {
      await resetOfflineDbConnection();
      const storageRoot = resolveProtectedStorageRoot();

      const savedDraft = await saveOfflineDraft({
        module: 'SURVEY',
        targetEntityId: '00000000-0000-4000-8000-000000000099',
        entityCode: `DRAF-OFFLINE-${runTag}`,
        endpoint: '/api/surveys',
        method: 'POST',
        payload: {
          status: 'DIKIRIM',
          candidateFullName: `Warga Offline Lapangan ${runTag}`,
          candidatePhoneNumber: `081399${numericSuffix}`,
          candidateAddress: `Jl. Sei Selayur Blok Offline No. 7 (${runTag})`,
          candidateServiceAreaId: serviceAreaId,
          houseCondition: 'Rumah panggung beton, akses truk lancar',
          septicTankCondition: 'Tangki septik baik',
          septicTankCapacityLiter: 1800,
          willingToSubscribe: true,
          latitude: -2.9921,
          longitude: 104.7582,
        },
        files: [
          {
            file: new Blob([new Uint8Array([255, 216, 255, 224])], {
              type: 'image/jpeg',
            }),
            fileName: 'offline-septik-1.jpg',
            entityType: 'SURVEY',
            entityId: '00000000-0000-4000-8000-000000000099',
          },
          {
            file: new Blob([new Uint8Array([137, 80, 78, 71])], {
              type: 'image/png',
            }),
            fileName: 'offline-lingkungan-2.png',
            entityType: 'SURVEY',
            entityId: '00000000-0000-4000-8000-000000000099',
          },
        ],
      });

      expect(savedDraft.clientDraftId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );
      expect(savedDraft.photos.length).toBe(2);

      // 1. Simulasi sesi kedaluwarsa (HTTP 401 pada /api/auth/me) -> draf & foto TIDAK BOLEH dihapus!
      const expiredFlush = await flushOfflineQueue({
        module: 'SURVEY',
        fetchImpl: (async (input) => {
          const url = typeof input === 'string' ? input : input.toString();
          if (url.endsWith('/api/auth/me')) {
            return meGet(
              buildJsonRequest(
                'http://localhost/api/auth/me',
                'GET',
                undefined,
                'token.kadaluwarsa.palsu'
              )
            );
          }
          throw new Error('Tidak boleh memanggil endpoint lain saat sesi 401');
        }) as typeof fetch,
      });

      expect(expiredFlush.status).toBe('AUTH_REQUIRED');
      expect(expiredFlush.remainingCount).toBe(1);
      const draftsAfter401 = await listOfflineDrafts({ module: 'SURVEY' });
      expect(draftsAfter401.length).toBe(1);
      expect(draftsAfter401[0].syncStatus).toBe('PERLU_MASUK_ULANG');
      expect(draftsAfter401[0].photos.length).toBe(2);

      // 2. Simulasi gangguan jaringan PARSIAL di tengah jalan:
      // POST /api/surveys berhasil + foto ke-1 berhasil, lalu foto ke-2 gagal karena sinyal putus!
      let attachmentCallCounter = 0;
      const partialFlush = await flushOfflineQueue({
        module: 'SURVEY',
        fetchImpl: (async (input, init) => {
          const url = typeof input === 'string' ? input : input.toString();
          if (url.endsWith('/api/auth/me')) {
            return meGet(
              buildJsonRequest(
                'http://localhost/api/auth/me',
                'GET',
                undefined,
                tokens.SURVEYOR
              )
            );
          }
          if (url.endsWith('/api/surveys') && init?.method === 'POST') {
            return surveysPost(
              buildJsonRequest(
                'http://localhost/api/surveys',
                'POST',
                JSON.parse(String(init.body)),
                tokens.SURVEYOR
              )
            );
          }
          if (url.endsWith('/api/attachments') && init?.method === 'POST') {
            attachmentCallCounter += 1;
            if (attachmentCallCounter === 2) {
              throw new Error('SIMULATED_NETWORK_DROP_ON_PHOTO_2');
            }
            const res = await attachmentsPost(
              buildMultipartRequest(
                'http://localhost/api/attachments',
                init.body as FormData,
                tokens.SURVEYOR
              )
            );
            const cloned = await res.clone().json();
            if (cloned.data?.id) {
              cleanupAttachmentIds.push(cloned.data.id as string);
              cleanupPhysicalPaths.push(
                path.resolve(storageRoot, cloned.data.storagePath as string)
              );
            }
            return res;
          }
          throw new Error(`Unexpected URL ${url}`);
        }) as typeof fetch,
      });

      expect(partialFlush.status).toBe('PARTIAL_ERROR');
      expect(partialFlush.remainingCount).toBe(1);

      // 3. Retry penuh setelah sinyal kembali -> clientDraftId memastikan TIDAK ADA survei ganda & foto ke-1 tidak diunggah ulang!
      const retryFlush = await flushOfflineQueue({
        module: 'SURVEY',
        fetchImpl: (async (input, init) => {
          const url = typeof input === 'string' ? input : input.toString();
          if (url.endsWith('/api/auth/me')) {
            return meGet(
              buildJsonRequest(
                'http://localhost/api/auth/me',
                'GET',
                undefined,
                tokens.SURVEYOR
              )
            );
          }
          if (url.endsWith('/api/surveys') && init?.method === 'POST') {
            return surveysPost(
              buildJsonRequest(
                'http://localhost/api/surveys',
                'POST',
                JSON.parse(String(init.body)),
                tokens.SURVEYOR
              )
            );
          }
          if (url.endsWith('/api/attachments') && init?.method === 'POST') {
            const res = await attachmentsPost(
              buildMultipartRequest(
                'http://localhost/api/attachments',
                init.body as FormData,
                tokens.SURVEYOR
              )
            );
            const cloned = await res.clone().json();
            if (cloned.data?.id) {
              cleanupAttachmentIds.push(cloned.data.id as string);
              cleanupPhysicalPaths.push(
                path.resolve(storageRoot, cloned.data.storagePath as string)
              );
            }
            return res;
          }
          throw new Error(`Unexpected URL ${url}`);
        }) as typeof fetch,
      });

      expect(retryFlush.status).toBe('COMPLETED');
      expect(retryFlush.syncedCount).toBe(1);
      expect(retryFlush.remainingCount).toBe(0);

      // Verifikasi idempotensi di SQL Server: hanya tepat 1 baris customer_surveys untuk clientDraftId ini dan tepat 2 lampiran!
      const matchingSurveysInDb = await prisma.customerSurveys.findMany({
        where: {
          sourceReference: `CLIENT_DRAFT:${savedDraft.clientDraftId}`,
        },
        select: { id: true, customerId: true },
      });
      expect(matchingSurveysInDb.length).toBe(1);

      const syncedSurveyId = matchingSurveysInDb[0].id;
      cleanupSurveyIds.push(syncedSurveyId);
      if (matchingSurveysInDb[0].customerId) {
        cleanupCustomerIds.push(matchingSurveysInDb[0].customerId);
      }

      const syncedAttachmentsCount = await prisma.attachments.count({
        where: {
          entityType: 'SURVEY',
          entityId: syncedSurveyId,
          isActive: true,
        },
      });
      expect(syncedAttachmentsCount).toBe(2);
    });
  });

  describe('TC-FR-037 (FR-SRV-05): Impor Data Survei mWater 2 Tahap (Preview & Commit) dengan Pemetaan Kolom (.csv & .xlsx)', () => {
    it('memvalidasi pemetaan kolom mWater pada mode=preview (menyimpan PRATINJAU & import_errors tanpa memasukkan survei), lalu mengimpor tepat baris yang sah pada mode=commit', async () => {
      // Buat berkas CSV mWater dengan nama kolom kustom: 3 baris valid + 2 baris tidak valid
      const csvLines = [
        'id_resp_kustom,tgl_kunjungan,nama_responden_mwater,alamat_rumah_mwater,lat_gps,lng_gps,kondisi_septik_mwater,vol_liter,setuju_langganan',
        `MW-${runTag}-01,2026-09-10,Warga mWater Satu ${runTag},"Jl. Merdeka Lorong Satu No. 11, Palembang",-2.9901123,104.7551123,Tangki beton kedap,2000,Ya`,
        `MW-${runTag}-02,2026-09-11,Warga mWater Dua ${runTag},"Jl. Merdeka Lorong Dua No. 12, Palembang",-2.9902123,104.7552123,Tangki pasangan bata,1500,Tidak`,
        `MW-${runTag}-03,2026-09-12,Warga mWater Tiga ${runTag},"Jl. Merdeka Lorong Tiga No. 13, Palembang",-2.9903123,104.7553123,Tangki fiberglass baru,3000,Ya`,
        // Baris 5 (rowNumber 5): Latitude di luar batas (-125.99) -> INVALID
        `MW-${runTag}-BAD1,2026-09-13,Warga Koordinat Salah,"Jl. Salah Koordinat No. 1",-125.99,104.755,Baik,2000,Ya`,
        // Baris 6 (rowNumber 6): Alamat kosong & ID mWater ganda MW-${runTag}-01 -> INVALID
        `MW-${runTag}-01,2026-09-14,Warga Tanpa Alamat,"",-2.9904,104.7554,Baik,2000,Ya`,
      ];
      const csvText = csvLines.join('\n');

      const customMapping = {
        sourceReference: 'id_resp_kustom',
        surveyDate: 'tgl_kunjungan',
        customerFullName: 'nama_responden_mwater',
        address: 'alamat_rumah_mwater',
        latitude: 'lat_gps',
        longitude: 'lng_gps',
        septicTankCondition: 'kondisi_septik_mwater',
        septicTankCapacityLiter: 'vol_liter',
        willingToSubscribe: 'setuju_langganan',
      };

      // TAHAP 1: mode=preview
      const previewFd = new FormData();
      previewFd.set(
        'file',
        new File([csvText], `mwater-export-${runTag}.csv`, {
          type: 'text/csv',
        })
      );
      previewFd.set('mode', 'preview');
      previewFd.set('columnMapping', JSON.stringify(customMapping));

      const previewRes = await mwaterImportPost(
        buildMultipartRequest(
          'http://localhost/api/imports/mwater',
          previewFd,
          tokens.PENGAWAS
        )
      );
      expect(previewRes.status).toBe(200);
      const previewJson = await previewRes.json();
      const previewBatchId = previewJson.data.batch.id as string;
      cleanupBatchIds.push(previewBatchId);

      expect(previewJson.data.mode).toBe('preview');
      expect(previewJson.data.batch.status).toBe('PRATINJAU');
      expect(previewJson.data.summary.totalRows).toBe(5);
      expect(previewJson.data.summary.validRows).toBe(3);
      expect(previewJson.data.summary.failedRows).toBe(2);
      expect(previewJson.data.errors.length).toBeGreaterThanOrEqual(2);

      // Pastikan pada tahap preview BELUM ADA survei yang masuk ke customer_surveys!
      const countBeforeCommit = await prisma.customerSurveys.count({
        where: {
          sourceSystem: 'MWATER',
          sourceReference: { startsWith: `MW-${runTag}-` },
        },
      });
      expect(countBeforeCommit).toBe(0);

      // TAHAP 2: mode=commit (hanya 3 baris valid yang masuk)
      const commitFd = new FormData();
      commitFd.set(
        'file',
        new File([csvText], `mwater-export-${runTag}.csv`, {
          type: 'text/csv',
        })
      );
      commitFd.set('mode', 'commit');
      commitFd.set('previewBatchId', previewBatchId);
      commitFd.set('columnMapping', JSON.stringify(customMapping));

      const commitRes = await mwaterImportPost(
        buildMultipartRequest(
          'http://localhost/api/imports/mwater',
          commitFd,
          tokens.PENGAWAS
        )
      );
      expect(commitRes.status).toBe(200);
      const commitJson = await commitRes.json();
      expect(commitJson.data.mode).toBe('commit');
      expect(commitJson.data.batch.status).toBe('SEBAGIAN');
      expect(commitJson.data.summary.importedRows).toBe(3);
      expect(commitJson.data.summary.failedRows).toBe(2);

      const importedSurveys = await prisma.customerSurveys.findMany({
        where: {
          id: { in: commitJson.data.importedSurveyIds as string[] },
        },
        select: { id: true, customerId: true },
      });
      expect(importedSurveys.length).toBe(3);
      for (const s of importedSurveys) {
        cleanupSurveyIds.push(s.id);
        if (s.customerId) cleanupCustomerIds.push(s.customerId);
      }

      // Data hasil impor tampil pada daftar GET /api/surveys?sourceSystem=MWATER dengan jumlah sama persis (3)
      const listImportedRes = await surveysGet(
        buildJsonRequest(
          `http://localhost/api/surveys?sourceSystem=MWATER&search=${encodeURIComponent(`MW-${runTag}-`)}`,
          'GET',
          undefined,
          tokens.PENGAWAS
        )
      );
      expect(listImportedRes.status).toBe(200);
      const listImportedJson = await listImportedRes.json();
      expect(listImportedJson.totalItems).toBe(3);

      // Uji juga berkas Excel (.xlsx) mWater murni menggunakan ExcelJS (2 baris valid -> status BERHASIL)
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('mWater');
      ws.addRow([
        'response_id',
        'respondent_name',
        'address',
        'latitude',
        'longitude',
        'willing_to_subscribe',
      ]);
      ws.addRow([
        `MWXLSX-${runTag}-1`,
        `Responden XLSX Satu ${runTag}`,
        `Jl. Basuki Rahmat No. 21, Palembang`,
        -2.9891234,
        104.7541234,
        'Ya',
      ]);
      ws.addRow([
        `MWXLSX-${runTag}-2`,
        `Responden XLSX Dua ${runTag}`,
        `Jl. Basuki Rahmat No. 22, Palembang`,
        -2.9892234,
        104.7542234,
        'Bersedia',
      ]);
      const xlsxBuf = await wb.xlsx.writeBuffer();

      const xlsxCommitFd = new FormData();
      xlsxCommitFd.set(
        'file',
        new File([xlsxBuf], `mwater-${runTag}.xlsx`, {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        })
      );
      xlsxCommitFd.set('mode', 'commit');

      const xlsxCommitRes = await mwaterImportPost(
        buildMultipartRequest(
          'http://localhost/api/imports/mwater',
          xlsxCommitFd,
          tokens.ADMIN
        )
      );
      expect(xlsxCommitRes.status).toBe(200);
      const xlsxCommitJson = await xlsxCommitRes.json();
      cleanupBatchIds.push(xlsxCommitJson.data.batch.id as string);
      expect(xlsxCommitJson.data.batch.status).toBe('BERHASIL');
      expect(xlsxCommitJson.data.summary.importedRows).toBe(2);

      const xlsxSurveys = await prisma.customerSurveys.findMany({
        where: {
          id: { in: xlsxCommitJson.data.importedSurveyIds as string[] },
        },
        select: { id: true, customerId: true },
      });
      for (const s of xlsxSurveys) {
        cleanupSurveyIds.push(s.id);
        if (s.customerId) cleanupCustomerIds.push(s.customerId);
      }
    });
  });
});
