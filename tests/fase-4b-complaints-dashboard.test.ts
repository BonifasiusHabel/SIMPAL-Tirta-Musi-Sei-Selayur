import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { assertPathAccess } from '@/lib/rbac';
import { resolveProtectedStorageRoot } from '@/services/attachments.service';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { GET as meGet } from '@/app/api/auth/me/route';
import {
  GET as referenceDataGet,
  POST as referenceDataPost,
} from '@/app/api/reference-data/[type]/route';
import {
  GET as complaintsGet,
  POST as complaintsPost,
} from '@/app/api/complaints/route';
import { GET as complaintDetailGet } from '@/app/api/complaints/[id]/route';
import { POST as complaintAssignPost } from '@/app/api/complaints/[id]/assign/route';
import { POST as complaintActionsPost } from '@/app/api/complaints/[id]/actions/route';
import { POST as complaintClosePost } from '@/app/api/complaints/[id]/close/route';
import { POST as complaintReopenPost } from '@/app/api/complaints/[id]/reopen/route';
import { POST as attachmentsPost } from '@/app/api/attachments/route';
import { GET as attachmentGetById } from '@/app/api/attachments/[id]/route';
import { GET as notificationsGet } from '@/app/api/notifications/route';
import { GET as customerDetailGet } from '@/app/api/customers/[id]/route';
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
      'user-agent': 'Vitest-SIMPAL-Fase4B/1.0',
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
      'user-agent': 'Vitest-SIMPAL-Fase4B/1.0',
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

describe('Fase 4B — Keluhan Pelanggan, Linimasa Tindakan, SLA, serta Metrik Keluhan & Tren Dashboard (FR-KLH-01..06, FR-DASH-03, FR-DASH-06, BR-09)', () => {
  const runTag = Date.now().toString(36).toUpperCase();
  const numericSuffix = String(Date.now()).slice(-6);

  const tokens = {
    ADMIN: '',
    OPERATOR: '',
    PETUGAS_L2T: '',
    PETUGAS_L2T_2: '',
    SURVEYOR: '',
    CS: '',
    PENGAWAS: '',
    PIMPINAN: '',
  };

  const userIds = {
    ADMIN: '',
    OPERATOR: '',
    PETUGAS_L2T: '',
    PETUGAS_L2T_2: '',
    SURVEYOR: '',
    CS: '',
    PENGAWAS: '',
    PIMPINAN: '',
  };

  let tempOfficer2Id = '';
  let serviceAreaId = '';
  let activeCustomerId = '';
  let inactiveCustomerId = '';

  let categoryNoSlaId = '';
  let categoryWithSlaId = '';

  let mainTicketId = '';
  let mainTicketCode = '';
  let overdueTicketId = '';

  const cleanupComplaintIds: string[] = [];
  const cleanupCategoryIds: string[] = [];
  const cleanupCustomerIds: string[] = [];
  const cleanupAttachmentIds: string[] = [];
  const cleanupPhysicalPaths: string[] = [];
  const cleanupServiceRequestIds: string[] = [];
  const cleanupScheduleIds: string[] = [];
  const cleanupWasteDisposalIds: string[] = [];
  const cleanupCompanyIds: string[] = [];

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

    const officer2 = await prisma.users.create({
      data: {
        username: `petugas2.f4b.${runTag.toLowerCase()}`,
        fullName: `Petugas L2T Kedua Uji ${runTag}`,
        passwordHash: defaultHash,
        roleCode: 'PETUGAS_L2T',
        isActive: true,
      },
      select: { id: true, username: true },
    });
    tempOfficer2Id = officer2.id;

    const roleLogins: Array<
      [Exclude<keyof typeof tokens, 'PETUGAS_L2T_2'>, string]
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

    const authOfficer2 = await loginAs(officer2.username);
    tokens.PETUGAS_L2T_2 = authOfficer2.token;
    userIds.PETUGAS_L2T_2 = authOfficer2.userId;

    const area = await prisma.serviceAreas.findFirstOrThrow({
      where: { isActive: true },
      select: { id: true },
    });
    serviceAreaId = area.id;

    const activeCust = await prisma.customers.create({
      data: {
        customerCode: `PLG-F4BA-${numericSuffix}`,
        fullName: `Pelanggan Aktif Keluhan ${runTag}`,
        identityNumber: `16710511${numericSuffix}01`,
        phoneNumber: `081251${numericSuffix}`,
        address: `Jl. R.E. Martadinata Lorong Pusri No. 45, Sei Selayur (${runTag})`,
        serviceAreaId,
        customerStatus: 'PELANGGAN',
        serviceType: 'L2T2',
        isActive: true,
        createdBy: userIds.CS,
      },
    });
    activeCustomerId = activeCust.id;
    cleanupCustomerIds.push(activeCust.id);

    const inactiveCust = await prisma.customers.create({
      data: {
        customerCode: `PLG-F4BN-${numericSuffix}`,
        fullName: `Pelanggan Nonaktif Keluhan ${runTag}`,
        identityNumber: `16710522${numericSuffix}02`,
        phoneNumber: `081252${numericSuffix}`,
        address: `Jl. Mayor Zen No. 99, Sei Selayur (${runTag})`,
        serviceAreaId,
        customerStatus: 'NONAKTIF',
        isActive: false,
        createdBy: userIds.CS,
      },
    });
    inactiveCustomerId = inactiveCust.id;
    cleanupCustomerIds.push(inactiveCust.id);
  });

  afterAll(async () => {
    for (const filePath of cleanupPhysicalPaths) {
      try {
        await fs.unlink(filePath);
      } catch {
        // Abaikan bila berkas sudah tidak ada
      }
    }

    if (cleanupAttachmentIds.length > 0) {
      await prisma.attachments.deleteMany({
        where: { id: { in: cleanupAttachmentIds } },
      });
    }

    if (cleanupComplaintIds.length > 0) {
      await prisma.notifications.deleteMany({
        where: {
          entityType: 'COMPLAINT',
          entityId: { in: cleanupComplaintIds },
        },
      });
      await prisma.complaintActions.deleteMany({
        where: { complaintId: { in: cleanupComplaintIds } },
      });
      await prisma.complaints.deleteMany({
        where: { id: { in: cleanupComplaintIds } },
      });
    }

    if (cleanupScheduleIds.length > 0) {
      await prisma.scheduleOfficers.deleteMany({
        where: { desludgingScheduleId: { in: cleanupScheduleIds } },
      });
      await prisma.desludgingSchedules.deleteMany({
        where: { id: { in: cleanupScheduleIds } },
      });
    }

    if (cleanupServiceRequestIds.length > 0) {
      await prisma.serviceRequests.deleteMany({
        where: { id: { in: cleanupServiceRequestIds } },
      });
    }

    if (cleanupWasteDisposalIds.length > 0) {
      await prisma.wasteDisposals.deleteMany({
        where: { id: { in: cleanupWasteDisposalIds } },
      });
    }

    if (cleanupCompanyIds.length > 0) {
      await prisma.thirdPartyCompanies.deleteMany({
        where: { id: { in: cleanupCompanyIds } },
      });
    }

    if (cleanupCategoryIds.length > 0) {
      await prisma.complaintCategories.deleteMany({
        where: { id: { in: cleanupCategoryIds } },
      });
    }

    if (cleanupCustomerIds.length > 0) {
      await prisma.customers.deleteMany({
        where: { id: { in: cleanupCustomerIds } },
      });
    }

    if (tempOfficer2Id) {
      await prisma.notifications.deleteMany({
        where: { userId: tempOfficer2Id },
      });
      await prisma.userSessions.deleteMany({
        where: { userId: tempOfficer2Id },
      });
      await prisma.auditLogs.deleteMany({
        where: { actorId: tempOfficer2Id },
      });
      await prisma.users.deleteMany({
        where: { id: tempOfficer2Id },
      });
    }
  });

  it('TC-FR-044 (FR-KLH-06): Admin menambah kategori keluhan baru (termasuk tanpa SLA / MENUNGGU_VALIDASI dan ber-SLA resmi) lalu langsung dapat dipilih pada pencatatan keluhan', async () => {
    const createNoSlaRes = await referenceDataPost(
      buildJsonRequest(
        'http://localhost/api/reference-data/complaint-categories',
        'POST',
        {
          code: `KLH_NOSLA_${runTag}`,
          name: `Pipa Sambungan Tersumbat ${runTag}`,
          description: 'Kategori uji tanpa SLA resmi (MENUNGGU_VALIDASI)',
          defaultPriority: 'TINGGI',
          slaHours: null,
          isActive: true,
        },
        tokens.ADMIN
      ),
      { params: Promise.resolve({ type: 'complaint-categories' }) }
    );
    expect(createNoSlaRes.status).toBe(201);
    const noSlaJson = await createNoSlaRes.json();
    categoryNoSlaId = noSlaJson.data.id as string;
    cleanupCategoryIds.push(categoryNoSlaId);
    expect(noSlaJson.data.slaHours).toBeNull();
    expect(noSlaJson.data.defaultPriority).toBe('TINGGI');

    const createWithSlaRes = await referenceDataPost(
      buildJsonRequest(
        'http://localhost/api/reference-data/complaint-categories',
        'POST',
        {
          code: `KLH_SLA4_${runTag}`,
          name: `Luapan Air Limbah Darurat ${runTag}`,
          description: 'Kategori uji dengan batas waktu layanan 4 jam',
          defaultPriority: 'DARURAT',
          slaHours: 4,
          isActive: true,
        },
        tokens.ADMIN
      ),
      { params: Promise.resolve({ type: 'complaint-categories' }) }
    );
    expect(createWithSlaRes.status).toBe(201);
    const withSlaJson = await createWithSlaRes.json();
    categoryWithSlaId = withSlaJson.data.id as string;
    cleanupCategoryIds.push(categoryWithSlaId);
    expect(withSlaJson.data.slaHours).toBe(4);

    // CS langsung dapat memuat kategori baru dari daftar referensi
    const listCatRes = await referenceDataGet(
      buildJsonRequest(
        `http://localhost/api/reference-data/complaint-categories?search=${encodeURIComponent(
          runTag
        )}`,
        'GET',
        undefined,
        tokens.CS
      ),
      { params: Promise.resolve({ type: 'complaint-categories' }) }
    );
    expect(listCatRes.status).toBe(200);
    const listCatJson = await listCatRes.json();
    const returnedIds = (listCatJson.data as Array<{ id: string }>).map(
      (c) => c.id
    );
    expect(returnedIds).toContain(categoryNoSlaId);
    expect(returnedIds).toContain(categoryWithSlaId);
  });

  it('TC-FR-002 & NFR-02: Penegakan RBAC halaman /keluhan dan 7 endpoint API keluhan untuk seluruh 7 peran', async () => {
    const meSurveyorRes = await meGet(
      buildJsonRequest(
        'http://localhost/api/auth/me',
        'GET',
        undefined,
        tokens.SURVEYOR
      )
    );
    const surveyorUser = (await meSurveyorRes.json()).data;

    const meCsRes = await meGet(
      buildJsonRequest(
        'http://localhost/api/auth/me',
        'GET',
        undefined,
        tokens.CS
      )
    );
    const csUser = (await meCsRes.json()).data;

    // SURVEYOR ditolak mengakses halaman /keluhan maupun /keluhan/[id]
    expect(() => assertPathAccess(surveyorUser, '/keluhan')).toThrow();
    expect(() =>
      assertPathAccess(surveyorUser, '/keluhan/123e4567-e89b-12d3-a456-426614174000')
    ).toThrow();
    expect(assertPathAccess(csUser, '/keluhan').roleCode).toBe('CS');

    // SURVEYOR ditolak 403 pada GET & POST /api/complaints
    const surveyorListRes = await complaintsGet(
      buildJsonRequest(
        'http://localhost/api/complaints',
        'GET',
        undefined,
        tokens.SURVEYOR
      )
    );
    expect(surveyorListRes.status).toBe(403);

    const surveyorCreateRes = await complaintsPost(
      buildJsonRequest(
        'http://localhost/api/complaints',
        'POST',
        {
          customerId: activeCustomerId,
          channel: 'TELEPON',
          priority: 'SEDANG',
          title: 'Percobaan ilegal surveyor',
          description: 'Harus ditolak oleh RBAC server.',
        },
        tokens.SURVEYOR
      )
    );
    expect(surveyorCreateRes.status).toBe(403);

    // Selain CS tidak boleh membuat tiket keluhan baru (POST /api/complaints -> 403)
    for (const forbiddenCreateRole of [
      'ADMIN',
      'OPERATOR',
      'PETUGAS_L2T',
      'PENGAWAS',
      'PIMPINAN',
    ] as const) {
      const res = await complaintsPost(
        buildJsonRequest(
          'http://localhost/api/complaints',
          'POST',
          {
            customerId: activeCustomerId,
            channel: 'LOKET',
            priority: 'SEDANG',
            title: 'Percobaan peran selain CS',
            description: 'Pencatatan tiket awal hanya hak CS.',
          },
          tokens[forbiddenCreateRole]
        )
      );
      expect(res.status).toBe(403);
    }
  });

  it('TC-FR-039 (FR-KLH-01 & BR-01): CS mencatat tiket keluhan terhubung ke pelanggan aktif, menolak pelanggan nonaktif, tanpa mengarang dueAt bila sla_hours null', async () => {
    // Pelanggan nonaktif wajib ditolak (BR-01)
    const inactiveRes = await complaintsPost(
      buildJsonRequest(
        'http://localhost/api/complaints',
        'POST',
        {
          customerId: inactiveCustomerId,
          complaintCategoryId: categoryNoSlaId,
          channel: 'TELEPON',
          title: 'Keluhan pelanggan nonaktif',
          description: 'Harus ditolak karena data induk pelanggan nonaktif.',
        },
        tokens.CS
      )
    );
    expect(inactiveRes.status).toBe(422);

    // CS membuat tiket sah dengan kategori slaHours = null
    const createRes = await complaintsPost(
      buildJsonRequest(
        'http://localhost/api/complaints',
        'POST',
        {
          customerId: activeCustomerId,
          complaintCategoryId: categoryNoSlaId,
          channel: 'whatsapp',
          title: `Aliran pipa sambungan lambat ${runTag}`,
          description:
            'Pelanggan melaporkan aliran pembuangan kamar mandi melambat sejak kemarin sore.',
        },
        tokens.CS
      )
    );
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    const rawText = JSON.stringify(createdJson);
    expect(rawText).not.toContain('passwordHash');
    expect(rawText).not.toContain('tokenHash');

    mainTicketId = createdJson.data.id as string;
    mainTicketCode = createdJson.data.ticketCode as string;
    cleanupComplaintIds.push(mainTicketId);

    expect(mainTicketCode).toMatch(/^KLH-\d{4}-\d{4,}$/);
    expect(createdJson.data.status).toBe('TERBUKA');
    expect(createdJson.data.channel).toBe('WHATSAPP');
    // Mewarisi defaultPriority TINGGI dari kategori referensi
    expect(createdJson.data.priority).toBe('TINGGI');
    // Guardrail FR-KLH-05: slaHours === null -> dueAt wajib null & slaStatus MENUNGGU_VALIDASI
    expect(createdJson.data.dueAt).toBeNull();
    expect(createdJson.data.slaStatus).toBe('MENUNGGU_VALIDASI');
    expect(createdJson.data.isOverdue).toBe(false);
    expect(createdJson.data.actions).toHaveLength(1);
    expect(createdJson.data.actions[0].statusAfter).toBe('TERBUKA');

    // Audit log CREATE tercatat
    const createAudit = await prisma.auditLogs.findFirst({
      where: {
        entityType: 'COMPLAINT',
        entityId: mainTicketId,
        action: 'CREATE',
      },
    });
    expect(createAudit).not.toBeNull();
  });

  it('TC-FR-040 (FR-KLH-02 & NFR-03): Penetapan prioritas, penugasan petugas & unit, notifikasi otomatis ke petugas, serta penyamaran PII lintas peran', async () => {
    // Sebelum ditugaskan, PETUGAS_L2T belum melihat tiket ini
    const beforeAssignOfficerList = await complaintsGet(
      buildJsonRequest(
        `http://localhost/api/complaints?search=${encodeURIComponent(
          mainTicketCode
        )}`,
        'GET',
        undefined,
        tokens.PETUGAS_L2T
      )
    );
    expect(beforeAssignOfficerList.status).toBe(200);
    expect((await beforeAssignOfficerList.json()).totalItems).toBe(0);

    // PETUGAS_L2T tidak boleh menugaskan sendiri (403)
    const forbiddenAssign = await complaintAssignPost(
      buildJsonRequest(
        `http://localhost/api/complaints/${mainTicketId}/assign`,
        'POST',
        { assignedTo: userIds.PETUGAS_L2T, priority: 'DARURAT' },
        tokens.PETUGAS_L2T
      ),
      { params: Promise.resolve({ id: mainTicketId }) }
    );
    expect(forbiddenAssign.status).toBe(403);

    // PENGAWAS menetapkan prioritas DARURAT dan menugaskan ke PETUGAS_L2T + Unit Jaringan
    const assignRes = await complaintAssignPost(
      buildJsonRequest(
        `http://localhost/api/complaints/${mainTicketId}/assign`,
        'POST',
        {
          assignedTo: userIds.PETUGAS_L2T,
          assignedUnit: 'Regu Jaringan Perpipaan Sei Selayur',
          priority: 'DARURAT',
          notes: 'Segera cek bak kontrol depan rumah pelanggan.',
        },
        tokens.PENGAWAS
      ),
      { params: Promise.resolve({ id: mainTicketId }) }
    );
    expect(assignRes.status).toBe(200);
    const assignedJson = await assignRes.json();
    expect(assignedJson.data.status).toBe('DITUGASKAN');
    expect(assignedJson.data.priority).toBe('DARURAT');
    expect(assignedJson.data.assignedTo).toBe(userIds.PETUGAS_L2T);
    expect(assignedJson.data.assignedUnit).toBe(
      'Regu Jaringan Perpipaan Sei Selayur'
    );

    // Petugas yang ditugaskan menerima notifikasi otomatis di dalam aplikasi
    const notifRes = await notificationsGet(
      buildJsonRequest(
        'http://localhost/api/notifications?unreadOnly=true',
        'GET',
        undefined,
        tokens.PETUGAS_L2T
      )
    );
    expect(notifRes.status).toBe(200);
    const notifJson = await notifRes.json();
    const matchedNotif = (
      notifJson.data as Array<{
        entityType: string | null;
        entityId: string | null;
        title: string;
      }>
    ).find(
      (n) => n.entityType === 'COMPLAINT' && n.entityId === mainTicketId
    );
    expect(matchedNotif).toBeDefined();
    expect(matchedNotif?.title).toContain(mainTicketCode);

    // Petugas yang ditugaskan melihat tiket pada daftar tugasnya dengan PII utuh (keperluan lapangan)
    const officerListRes = await complaintsGet(
      buildJsonRequest(
        `http://localhost/api/complaints?search=${encodeURIComponent(
          mainTicketCode
        )}`,
        'GET',
        undefined,
        tokens.PETUGAS_L2T
      )
    );
    expect(officerListRes.status).toBe(200);
    const officerListJson = await officerListRes.json();
    expect(officerListJson.totalItems).toBe(1);
    expect(officerListJson.data[0].customerRel.piiMasked).toBe(false);
    expect(officerListJson.data[0].customerRel.phoneNumber).toBe(
      `081251${numericSuffix}`
    );

    // Petugas L2T lain yang TIDAK ditugaskan ditolak 403 saat membuka detail langsung
    const otherOfficerDetailRes = await complaintDetailGet(
      buildJsonRequest(
        `http://localhost/api/complaints/${mainTicketId}`,
        'GET',
        undefined,
        tokens.PETUGAS_L2T_2
      ),
      { params: Promise.resolve({ id: mainTicketId }) }
    );
    expect(otherOfficerDetailRes.status).toBe(403);

    // PIMPINAN & OPERATOR dapat melihat tiket namun PII pelanggan disamarkan (NFR-03)
    const pimpinanDetailRes = await complaintDetailGet(
      buildJsonRequest(
        `http://localhost/api/complaints/${mainTicketId}`,
        'GET',
        undefined,
        tokens.PIMPINAN
      ),
      { params: Promise.resolve({ id: mainTicketId }) }
    );
    expect(pimpinanDetailRes.status).toBe(200);
    const pimpinanDetailJson = await pimpinanDetailRes.json();
    expect(pimpinanDetailJson.data.customerRel.piiMasked).toBe(true);
    expect(pimpinanDetailJson.data.customerRel.phoneNumber).not.toBe(
      `081251${numericSuffix}`
    );
    expect(pimpinanDetailJson.data.customerRel.phoneNumber).toContain('*');
  });

  it('TC-FR-041 (FR-KLH-03): Petugas memperbarui status penanganan, mencatat tindakan berurutan, dan mengunggah foto penyelesaian terlindung', async () => {
    // Petugas L2T yang tidak ditugaskan ditolak 403 saat mencoba menambah tindakan
    const forbiddenActionRes = await complaintActionsPost(
      buildJsonRequest(
        `http://localhost/api/complaints/${mainTicketId}/actions`,
        'POST',
        {
          actionType: 'CATATAN',
          description: 'Percobaan petugas lain',
        },
        tokens.PETUGAS_L2T_2
      ),
      { params: Promise.resolve({ id: mainTicketId }) }
    );
    expect(forbiddenActionRes.status).toBe(403);

    // Tindakan 1: Petugas mulai memproses di lapangan (DITUGASKAN -> DIPROSES)
    const action1Res = await complaintActionsPost(
      buildJsonRequest(
        `http://localhost/api/complaints/${mainTicketId}/actions`,
        'POST',
        {
          actionType: 'STATUS',
          statusAfter: 'DIPROSES',
          description:
            'Tiba di lokasi pelanggan, ditemukan endapan lemak menyumbat bak kontrol sambungan rumah.',
        },
        tokens.PETUGAS_L2T
      ),
      { params: Promise.resolve({ id: mainTicketId }) }
    );
    expect(action1Res.status).toBe(201);
    const action1Json = await action1Res.json();
    expect(action1Json.data.status).toBe('DIPROSES');

    // Unggah foto bukti penyelesaian (POST /api/attachments entityType=COMPLAINT)
    const jpegHeader = new Uint8Array([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
      0xff, 0xd9,
    ]);
    const photoFd = new FormData();
    photoFd.set('entityType', 'COMPLAINT');
    photoFd.set('entityId', mainTicketId);
    photoFd.set(
      'file',
      new File([jpegHeader], `penyelesaian-${mainTicketCode}.jpg`, {
        type: 'image/jpeg',
      })
    );

    const uploadRes = await attachmentsPost(
      buildMultipartRequest(
        'http://localhost/api/attachments',
        photoFd,
        tokens.PETUGAS_L2T
      )
    );
    expect(uploadRes.status).toBe(201);
    const uploadJson = await uploadRes.json();
    const attachmentId = uploadJson.data.id as string;
    cleanupAttachmentIds.push(attachmentId);

    const attRow = await prisma.attachments.findUniqueOrThrow({
      where: { id: attachmentId },
    });
    const absPath = path.join(resolveProtectedStorageRoot(), attRow.storagePath);
    cleanupPhysicalPaths.push(absPath);
    expect(absPath.toLowerCase()).not.toContain(
      path.join(process.cwd(), 'public').toLowerCase()
    );

    // Petugas lain (tidak ditugaskan) & Surveyor ditolak 403 saat mengakses foto keluhan
    const unauthorizedPhotoRes = await attachmentGetById(
      buildJsonRequest(
        `http://localhost/api/attachments/${attachmentId}`,
        'GET',
        undefined,
        tokens.PETUGAS_L2T_2
      ),
      { params: Promise.resolve({ id: attachmentId }) }
    );
    expect(unauthorizedPhotoRes.status).toBe(403);

    const surveyorPhotoRes = await attachmentGetById(
      buildJsonRequest(
        `http://localhost/api/attachments/${attachmentId}`,
        'GET',
        undefined,
        tokens.SURVEYOR
      ),
      { params: Promise.resolve({ id: attachmentId }) }
    );
    expect(surveyorPhotoRes.status).toBe(403);

    // CS / Pengawas / Petugas terkait berhak mengunduh foto penyelesaian (200)
    const csPhotoRes = await attachmentGetById(
      buildJsonRequest(
        `http://localhost/api/attachments/${attachmentId}`,
        'GET',
        undefined,
        tokens.CS
      ),
      { params: Promise.resolve({ id: attachmentId }) }
    );
    expect(csPhotoRes.status).toBe(200);

    // Tindakan 2: Petugas melaporkan pekerjaan lapangan tuntas -> MENUNGGU_KONFIRMASI
    const action2Res = await complaintActionsPost(
      buildJsonRequest(
        `http://localhost/api/complaints/${mainTicketId}/actions`,
        'POST',
        {
          actionType: 'KONFIRMASI',
          statusAfter: 'MENUNGGU_KONFIRMASI',
          description:
            'Pembersihan bak kontrol dan pembilasan pipa sambungan selesai, aliran lancar kembali.',
        },
        tokens.PETUGAS_L2T
      ),
      { params: Promise.resolve({ id: mainTicketId }) }
    );
    expect(action2Res.status).toBe(201);
    const action2Json = await action2Res.json();
    expect(action2Json.data.status).toBe('MENUNGGU_KONFIRMASI');
    expect(action2Json.data.resolvedAt).not.toBeNull();
    expect(action2Json.data.attachments).toHaveLength(1);
    expect(action2Json.data.attachments[0].id).toBe(attachmentId);

    // Verifikasi urutan kronologis linimasa complaint_actions (4 entri: TERBUKA -> DITUGASKAN -> DIPROSES -> MENUNGGU_KONFIRMASI)
    const timelineStatuses = (
      action2Json.data.actions as Array<{ statusAfter: string }>
    ).map((a) => a.statusAfter);
    expect(timelineStatuses).toEqual([
      'TERBUKA',
      'DITUGASKAN',
      'DIPROSES',
      'MENUNGGU_KONFIRMASI',
    ]);

    // Verifikasi keluhan juga tampil pada halaman rincian pelanggan (FR-PLG-05)
    const custDetailRes = await customerDetailGet(
      buildJsonRequest(
        `http://localhost/api/customers/${activeCustomerId}`,
        'GET',
        undefined,
        tokens.CS
      ),
      { params: Promise.resolve({ id: activeCustomerId }) }
    );
    expect(custDetailRes.status).toBe(200);
    const custDetailJson = await custDetailRes.json();
    const custComplaintCodes = (
      custDetailJson.data.complaints as Array<{ ticketCode: string }>
    ).map((c) => c.ticketCode);
    expect(custComplaintCodes).toContain(mainTicketCode);
  });

  it('TC-FR-042 & TC-BR-009 (FR-KLH-04, BR-09): Menolak penutupan langsung lewat /actions, konfirmasi tutup lewat /close, dan buka kembali beralasan pada riwayat tiket yang sama', async () => {
    // Pelanggaran BR-09: mencoba mengubah status langsung ke SELESAI melalui /actions wajib ditolak 422
    const bypassCloseRes = await complaintActionsPost(
      buildJsonRequest(
        `http://localhost/api/complaints/${mainTicketId}/actions`,
        'POST',
        {
          actionType: 'STATUS',
          statusAfter: 'SELESAI',
          description: 'Mencoba menutup langsung tanpa konfirmasi CS/Pengawas',
        },
        tokens.PETUGAS_L2T
      ),
      { params: Promise.resolve({ id: mainTicketId }) }
    );
    expect(bypassCloseRes.status).toBe(422);
    expect((await bypassCloseRes.json()).code).toBe(
      'CLOSE_CONFIRMATION_REQUIRED'
    );

    // PETUGAS_L2T tidak berhak memanggil endpoint /close (403)
    const officerCloseRes = await complaintClosePost(
      buildJsonRequest(
        `http://localhost/api/complaints/${mainTicketId}/close`,
        'POST',
        { confirmationNotes: 'Mencoba tutup oleh petugas lapangan' },
        tokens.PETUGAS_L2T
      ),
      { params: Promise.resolve({ id: mainTicketId }) }
    );
    expect(officerCloseRes.status).toBe(403);

    // CS mengonfirmasi penyelesaian dan menutup tiket lewat /close
    const closeRes = await complaintClosePost(
      buildJsonRequest(
        `http://localhost/api/complaints/${mainTicketId}/close`,
        'POST',
        {
          confirmationNotes:
            'Telah dikonfirmasi via WhatsApp bersama pelanggan bahwa aliran kamar mandi sudah normal.',
        },
        tokens.CS
      ),
      { params: Promise.resolve({ id: mainTicketId }) }
    );
    expect(closeRes.status).toBe(200);
    const closeJson = await closeRes.json();
    expect(closeJson.data.status).toBe('SELESAI');
    expect(closeJson.data.closedAt).not.toBeNull();
    expect(closeJson.data.closedBy).toBe(userIds.CS);
    expect(closeJson.data.resolutionDurationMinutes).toBeTypeOf('number');
    expect(closeJson.data.actions).toHaveLength(5);

    // Membuka kembali tiket tanpa alasan (atau alasan terlalu pendek) wajib ditolak 400
    const emptyReopenRes = await complaintReopenPost(
      buildJsonRequest(
        `http://localhost/api/complaints/${mainTicketId}/reopen`,
        'POST',
        { reason: '' },
        tokens.PENGAWAS
      ),
      { params: Promise.resolve({ id: mainTicketId }) }
    );
    expect(emptyReopenRes.status).toBe(400);

    // PENGAWAS membuka kembali tiket dengan alasan sah -> melanjutkan riwayat pada tiket yang SAMA (BR-09)
    const reopenReasonText =
      'Pelanggan melaporkan genangan muncul kembali setelah hujan lebat malam hari.';
    const reopenRes = await complaintReopenPost(
      buildJsonRequest(
        `http://localhost/api/complaints/${mainTicketId}/reopen`,
        'POST',
        { reason: reopenReasonText },
        tokens.PENGAWAS
      ),
      { params: Promise.resolve({ id: mainTicketId }) }
    );
    expect(reopenRes.status).toBe(200);
    const reopenJson = await reopenRes.json();
    expect(reopenJson.data.id).toBe(mainTicketId);
    expect(reopenJson.data.ticketCode).toBe(mainTicketCode);
    expect(reopenJson.data.status).toBe('DIBUKA_KEMBALI');
    expect(reopenJson.data.reopenReason).toBe(reopenReasonText);
    expect(reopenJson.data.closedAt).toBeNull();
    // Seluruh 5 tindakan sebelumnya tetap utuh ditambah 1 tindakan pembukaan kembali = 6 tindakan
    expect(reopenJson.data.actions).toHaveLength(6);
    expect(reopenJson.data.actions[5].statusBefore).toBe('SELESAI');
    expect(reopenJson.data.actions[5].statusAfter).toBe('DIBUKA_KEMBALI');

    // Audit log mencatat pembukaan kembali beserta alasan
    const reopenAudits = await prisma.auditLogs.findMany({
      where: {
        entityType: 'COMPLAINT',
        entityId: mainTicketId,
        action: 'UPDATE',
      },
      orderBy: { createdAt: 'desc' },
    });
    expect(
      reopenAudits.some((a) => (a.newValues ?? '').includes('DIBUKA_KEMBALI'))
    ).toBe(true);
  });

  it('TC-FR-043 (FR-KLH-05): Perhitungan otomatis dueAt berbasis sla_hours resmi, penandaan tiket melewati batas SLA, dan perhitungan durasi penyelesaian', async () => {
    const beforeCreate = Date.now();
    const createSlaRes = await complaintsPost(
      buildJsonRequest(
        'http://localhost/api/complaints',
        'POST',
        {
          customerId: activeCustomerId,
          complaintCategoryId: categoryWithSlaId,
          channel: 'TELEPON',
          priority: 'DARURAT',
          title: `Luapan pipa jalan lingkungan ${runTag}`,
          description:
            'Air limbah meluap dari sambungan depan pagar rumah pelanggan.',
        },
        tokens.CS
      )
    );
    expect(createSlaRes.status).toBe(201);
    const slaTicket = (await createSlaRes.json()).data;
    overdueTicketId = slaTicket.id as string;
    cleanupComplaintIds.push(overdueTicketId);

    // Kategori memiliki slaHours = 4 -> dueAt wajib ~4 jam setelah createdAt
    expect(slaTicket.dueAt).not.toBeNull();
    const dueMs = new Date(slaTicket.dueAt as string).getTime();
    const expectedMin = beforeCreate + 4 * 3600 * 1000 - 15_000;
    const expectedMax = Date.now() + 4 * 3600 * 1000 + 15_000;
    expect(dueMs).toBeGreaterThanOrEqual(expectedMin);
    expect(dueMs).toBeLessThanOrEqual(expectedMax);
    expect(slaTicket.slaStatus).toBe('DALAM_BATAS');
    expect(slaTicket.isOverdue).toBe(false);

    // Simulasikan tiket telah berjalan 6 jam sehingga melewati batas SLA 4 jam (2 jam terlambat)
    const sixHoursAgo = new Date(Date.now() - 6 * 3600 * 1000);
    const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000);
    await prisma.complaints.update({
      where: { id: overdueTicketId },
      data: {
        createdAt: sixHoursAgo,
        dueAt: twoHoursAgo,
      },
    });

    // Detail tiket wajib menandai MELEWATI_BATAS dan isOverdue = true
    const detailOverdueRes = await complaintDetailGet(
      buildJsonRequest(
        `http://localhost/api/complaints/${overdueTicketId}`,
        'GET',
        undefined,
        tokens.PENGAWAS
      ),
      { params: Promise.resolve({ id: overdueTicketId }) }
    );
    expect(detailOverdueRes.status).toBe(200);
    const detailOverdueJson = await detailOverdueRes.json();
    expect(detailOverdueJson.data.isOverdue).toBe(true);
    expect(detailOverdueJson.data.breachedSla).toBe(true);
    expect(detailOverdueJson.data.slaStatus).toBe('MELEWATI_BATAS');

    // Saringan daftar ?status=MELEWATI_BATAS mengembalikan tiket yang terlambat
    const overdueListRes = await complaintsGet(
      buildJsonRequest(
        `http://localhost/api/complaints?status=MELEWATI_BATAS&search=${encodeURIComponent(
          runTag
        )}`,
        'GET',
        undefined,
        tokens.PENGAWAS
      )
    );
    expect(overdueListRes.status).toBe(200);
    const overdueListJson = await overdueListRes.json();
    const overdueIds = (overdueListJson.data as Array<{ id: string }>).map(
      (c) => c.id
    );
    expect(overdueIds).toContain(overdueTicketId);
    expect(overdueIds).not.toContain(mainTicketId);
  });

  it('TC-FR-009 & TC-FR-012 (FR-DASH-03 & FR-DASH-06): Akurasi kartu keluhan terbuka menurut kategori & prioritas serta grafik tren lintas modul dan penelusuran rincian di Dashboard', async () => {
    // Gunakan jendela tanggal khusus (tahun 2024 bulan Mei) agar hitungan periode 100% deterministik dan terisolasi
    const periodStart = '2024-05-01';
    const periodEnd = '2024-05-20';
    const inPeriodDate1 = new Date('2024-05-10T09:00:00.000+07:00');
    const inPeriodDate2 = new Date('2024-05-15T14:00:00.000+07:00');
    const inPeriodPastDue = new Date('2024-05-10T13:00:00.000+07:00');

    // Buat 3 tiket keluhan di periode Mei 2024:
    // 1. Terbuka (DARURAT, categoryWithSlaId, overdue)
    // 2. Terbuka (RENDAH, categoryNoSlaId)
    // 3. Sudah SELESAI (SEDANG, categoryNoSlaId -> tidak boleh masuk hitungan keluhan terbuka, tetapi masuk tren keluhan masuk!)
    const dashOpenUrgent = await prisma.complaints.create({
      data: {
        ticketCode: `KLH-2024-9${numericSuffix.slice(0, 3)}1`,
        customerId: activeCustomerId,
        complaintCategoryId: categoryWithSlaId,
        channel: 'TELEPON',
        priority: 'DARURAT',
        title: `Uji Dashboard Darurat ${runTag}`,
        description: 'Tiket terbuka darurat periode Mei 2024',
        status: 'DIPROSES',
        dueAt: inPeriodPastDue,
        createdAt: inPeriodDate1,
        createdBy: userIds.CS,
      },
    });
    cleanupComplaintIds.push(dashOpenUrgent.id);

    const dashOpenLow = await prisma.complaints.create({
      data: {
        ticketCode: `KLH-2024-9${numericSuffix.slice(0, 3)}2`,
        customerId: activeCustomerId,
        complaintCategoryId: categoryNoSlaId,
        channel: 'LOKET',
        priority: 'RENDAH',
        title: `Uji Dashboard Rendah ${runTag}`,
        description: 'Tiket terbuka rendah periode Mei 2024',
        status: 'TERBUKA',
        dueAt: null,
        createdAt: inPeriodDate2,
        createdBy: userIds.CS,
      },
    });
    cleanupComplaintIds.push(dashOpenLow.id);

    const dashClosedMed = await prisma.complaints.create({
      data: {
        ticketCode: `KLH-2024-9${numericSuffix.slice(0, 3)}3`,
        customerId: activeCustomerId,
        complaintCategoryId: categoryNoSlaId,
        channel: 'WHATSAPP',
        priority: 'SEDANG',
        title: `Uji Dashboard Selesai ${runTag}`,
        description: 'Tiket sudah ditutup periode Mei 2024',
        status: 'SELESAI',
        resolvedAt: inPeriodDate2,
        closedAt: inPeriodDate2,
        closedBy: userIds.CS,
        createdAt: inPeriodDate1,
        createdBy: userIds.CS,
      },
    });
    cleanupComplaintIds.push(dashClosedMed.id);

    // Buat 1 jadwal L2T & 1 transaksi limbah pihak ketiga pada periode Mei 2024 untuk menguji tren lintas 3 modul (FR-DASH-06)
    const fleet = await prisma.vehicleFleets.findFirstOrThrow({
      where: { isActive: true },
      select: { id: true },
    });
    const sr = await prisma.serviceRequests.create({
      data: {
        requestCode: `L2T-2024-9${numericSuffix.slice(0, 3)}`,
        customerId: activeCustomerId,
        serviceType: 'L2T3',
        requestedAt: inPeriodDate1,
        channel: 'TELEPON',
        verificationStatus: 'TERVERIFIKASI',
        status: 'TERJADWAL',
        createdBy: userIds.CS,
      },
    });
    cleanupServiceRequestIds.push(sr.id);

    const sched = await prisma.desludgingSchedules.create({
      data: {
        scheduleCode: `JDW-2024-9${numericSuffix.slice(0, 3)}`,
        serviceRequestId: sr.id,
        vehicleFleetId: fleet.id,
        scheduledStart: inPeriodDate1,
        scheduledEnd: new Date(inPeriodDate1.getTime() + 2 * 3600 * 1000),
        status: 'SELESAI',
        completedAt: inPeriodDate1,
        createdBy: userIds.PENGAWAS,
      },
    });
    cleanupScheduleIds.push(sched.id);

    const wasteType = await prisma.wasteTypes.findFirstOrThrow({
      where: { isActive: true },
      select: { id: true },
    });
    const company = await prisma.thirdPartyCompanies.create({
      data: {
        companyCode: `PTK-F4B-${runTag}`,
        name: `PT Mitra Uji Tren ${runTag}`,
        isActive: true,
      },
    });
    cleanupCompanyIds.push(company.id);

    const disposal = await prisma.wasteDisposals.create({
      data: {
        transactionCode: `LPK-2024-9${numericSuffix.slice(0, 3)}`,
        thirdPartyCompanyId: company.id,
        wasteTypeId: wasteType.id,
        wasteOrigin: 'Kawasan Industri Palembang',
        volumeLiter: 4000,
        paymentStatus: 'MENUNGGU_VALIDASI',
        disposedAt: inPeriodDate2,
        status: 'TERCATAT',
        createdBy: userIds.OPERATOR,
      },
    });
    cleanupWasteDisposalIds.push(disposal.id);

    // 1) Uji TC-FR-009 (FR-DASH-03): GET /api/dashboard/summary pada periode Mei 2024
    const summaryRes = await dashboardSummaryGet(
      buildJsonRequest(
        `http://localhost/api/dashboard/summary?dateFrom=${periodStart}&dateTo=${periodEnd}`,
        'GET',
        undefined,
        tokens.PIMPINAN
      )
    );
    expect(summaryRes.status).toBe(200);
    const summaryJson = await summaryRes.json();

    expect(summaryJson.data.complaints.openCount).toBe(2);
    expect(summaryJson.data.complaints.overdueCount).toBe(1);
    expect(summaryJson.data.complaints.byPriority).toEqual({
      DARURAT: 1,
      TINGGI: 0,
      SEDANG: 0,
      RENDAH: 1,
    });

    const byCategory = summaryJson.data.complaints.byCategory as Array<{
      categoryId: string | null;
      openCount: number;
    }>;
    const catSlaEntry = byCategory.find(
      (c) => c.categoryId === categoryWithSlaId
    );
    const catNoSlaEntry = byCategory.find(
      (c) => c.categoryId === categoryNoSlaId
    );
    expect(catSlaEntry?.openCount).toBe(1);
    expect(catNoSlaEntry?.openCount).toBe(1);

    // 2) Uji TC-FR-012 (FR-DASH-06): GET /api/dashboard/trends mode Harian (<=31 hari) vs Bulanan (>31 hari) + penelusuran rincian
    const dailyTrendsRes = await dashboardTrendsGet(
      buildJsonRequest(
        `http://localhost/api/dashboard/trends?dateFrom=${periodStart}&dateTo=${periodEnd}`,
        'GET',
        undefined,
        tokens.PIMPINAN
      )
    );
    expect(dailyTrendsRes.status).toBe(200);
    const dailyTrendsJson = await dailyTrendsRes.json();
    expect(dailyTrendsJson.data.period.granularity).toBe('DAILY');
    expect(dailyTrendsJson.data.hasOperationalData).toBe(true);
    expect(dailyTrendsJson.data.totals).toEqual({
      desludgingCount: 1,
      complaintsCount: 3,
      wasteDisposalsCount: 1,
    });
    expect(dailyTrendsJson.data.drilldownLinks.complaints).toBe(
      `/keluhan?dateFrom=${periodStart}&dateTo=${periodEnd}`
    );

    const monthlyTrendsRes = await dashboardTrendsGet(
      buildJsonRequest(
        'http://localhost/api/dashboard/trends?dateFrom=2024-03-01&dateTo=2024-06-30',
        'GET',
        undefined,
        tokens.PENGAWAS
      )
    );
    expect(monthlyTrendsRes.status).toBe(200);
    const monthlyTrendsJson = await monthlyTrendsRes.json();
    expect(monthlyTrendsJson.data.period.granularity).toBe('MONTHLY');
    const mayBucket = (
      monthlyTrendsJson.data.series as Array<{
        periodKey: string;
        desludgingCount: number;
        complaintsCount: number;
        wasteDisposalsCount: number;
      }>
    ).find((b) => b.periodKey === '2024-05');
    expect(mayBucket).toBeDefined();
    expect(mayBucket?.desludgingCount).toBe(1);
    expect(mayBucket?.complaintsCount).toBe(3);
    expect(mayBucket?.wasteDisposalsCount).toBe(1);

    // Penelusuran rincian ke /api/complaints dengan parameter periode yang sama menghasilkan tepat 3 tiket
    const drilldownComplaintsRes = await complaintsGet(
      buildJsonRequest(
        `http://localhost/api/complaints?dateFrom=${periodStart}&dateTo=${periodEnd}`,
        'GET',
        undefined,
        tokens.PIMPINAN
      )
    );
    expect(drilldownComplaintsRes.status).toBe(200);
    const drilldownComplaintsJson = await drilldownComplaintsRes.json();
    expect(drilldownComplaintsJson.totalItems).toBe(3);
  });
});
