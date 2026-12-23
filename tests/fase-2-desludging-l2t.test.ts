import 'fake-indexeddb/auto';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import {
  flushOfflineQueue,
  listOfflineDrafts,
  removeOfflineDraft,
  resetOfflineDbConnection,
  saveOfflineDraft,
} from '@/lib/offline-queue';
import { resolveProtectedStorageRoot } from '@/services/attachments.service';
import { POST as loginPost } from '@/app/api/auth/login/route';
import {
  GET as serviceRequestsGet,
  POST as serviceRequestsPost,
} from '@/app/api/service-requests/route';
import { GET as serviceRequestDetailGet } from '@/app/api/service-requests/[id]/route';
import { POST as serviceRequestVerifyPost } from '@/app/api/service-requests/[id]/verify/route';
import {
  GET as schedulesGet,
  POST as schedulesPost,
} from '@/app/api/desludging-schedules/route';
import { PATCH as scheduleStatusPatch } from '@/app/api/desludging-schedules/[id]/status/route';
import { POST as scheduleConfirmPost } from '@/app/api/desludging-schedules/[id]/confirm/route';
import { POST as scheduleReschedulePost } from '@/app/api/desludging-schedules/[id]/reschedule/route';
import { GET as scheduleRemindersGet } from '@/app/api/desludging-schedules/reminders/route';
import { GET as dashboardTodaySchedulesGet } from '@/app/api/dashboard/schedules/today/route';
import { GET as dashboardSummaryGet } from '@/app/api/dashboard/summary/route';
import { GET as customerDetailGet } from '@/app/api/customers/[id]/route';
import { POST as attachmentsPost } from '@/app/api/attachments/route';
import { GET as attachmentGetById } from '@/app/api/attachments/[id]/route';
import { PATCH as settingPatch } from '@/app/api/system-settings/[key]/route';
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
      'user-agent': 'Vitest-SIMPAL-Fase2/1.0',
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
      'user-agent': 'Vitest-SIMPAL-Fase2/1.0',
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

function getTodayWibIsoDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function addDaysToIsoDate(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00.000Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

describe('Fase 2 — Layanan Lumpur Tinja L2T2/L2T3, Anti-Bentrok Jadwal, Offline Queue IndexedDB & Metrik Dashboard Layanan', () => {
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

  let testCustomerAId = '';
  let testCustomerBId = '';
  let inactiveCustomerId = '';
  let fleetAId = '';
  let fleetBId = '';
  let originalPeriodicMonths: string | null = null;
  let originalLeadDaysExists = false;
  let originalLeadDaysValue: string | null = null;

  const cleanupRequestIds: string[] = [];
  const cleanupAttachmentIds: string[] = [];
  const cleanupPhysicalFiles: string[] = [];
  const cleanupCustomerIds: string[] = [];
  const cleanupFleetIds: string[] = [];
  let tempOfficer2UserId = '';

  const todayWib = getTodayWibIsoDate();
  const upcomingDay1Wib = addDaysToIsoDate(todayWib, 2);
  const upcomingDay2Wib = addDaysToIsoDate(todayWib, 3);
  const upcomingDay3Wib = addDaysToIsoDate(todayWib, 4);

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

    // Simpan konfigurasi system_settings awal agar dipulihkan setelah pengujian
    const periodicSetting = await prisma.systemSettings.findUnique({
      where: { settingKey: 'l2t_periodic_months' },
    });
    originalPeriodicMonths = periodicSetting?.settingValue ?? null;

    const leadSetting = await prisma.systemSettings.findUnique({
      where: { settingKey: 'l2t_reminder_lead_days' },
    });
    originalLeadDaysExists = Boolean(leadSetting);
    originalLeadDaysValue = leadSetting?.settingValue ?? null;

    // Pastikan awal uji berstatus MENUNGGU_VALIDASI (null)
    await prisma.systemSettings.upsert({
      where: { settingKey: 'l2t_periodic_months' },
      update: { settingValue: null },
      create: {
        settingKey: 'l2t_periodic_months',
        settingValue: null,
        description:
          'Periode penyedotan berkala L2T dalam bulan (MENUNGGU_VALIDASI wawancara A-08)',
      },
    });

    // Buat petugas L2T kedua sementara untuk menguji pembatasan akses tugas & anti-bentrok lintas armada
    const officer2Username = `petugas2.f2.${runTag.toLowerCase()}`;
    const officer2 = await prisma.users.create({
      data: {
        username: officer2Username,
        fullName: `Petugas L2T Cadangan ${runTag}`,
        passwordHash: defaultHash,
        roleCode: 'PETUGAS_L2T',
        isActive: true,
      },
      select: { id: true, username: true },
    });
    tempOfficer2UserId = officer2.id;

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

    const serviceArea = await prisma.serviceAreas.findFirstOrThrow({
      where: { isActive: true },
      select: { id: true },
    });

    // Buat 2 armada uji aktif agar bebas dari bentrok data di luar suite ini
    const fleetA = await prisma.vehicleFleets.create({
      data: {
        code: `ARM-F2A-${runTag}`,
        plateNumber: `BG 91${numericSuffix.slice(0, 2)} FA`,
        vehicleType: 'Truk Vakum 4000L Uji A',
        capacityLiter: 4000,
        status: 'AKTIF',
        isActive: true,
      },
    });
    fleetAId = fleetA.id;
    cleanupFleetIds.push(fleetA.id);

    const fleetB = await prisma.vehicleFleets.create({
      data: {
        code: `ARM-F2B-${runTag}`,
        plateNumber: `BG 92${numericSuffix.slice(0, 2)} FB`,
        vehicleType: 'Truk Vakum 3000L Uji B',
        capacityLiter: 3000,
        status: 'AKTIF',
        isActive: true,
      },
    });
    fleetBId = fleetB.id;
    cleanupFleetIds.push(fleetB.id);

    // Buat pelanggan data induk uji
    const custA = await prisma.customers.create({
      data: {
        customerCode: `PLG-F2A-${numericSuffix}`,
        fullName: `Pelanggan Uji L2T2 ${runTag}`,
        identityNumber: `16710211${numericSuffix}01`,
        phoneNumber: `081271${numericSuffix}`,
        address: `Jl. Mayor Zen Lorong Uji A No. 12, Sei Selayur (${runTag})`,
        serviceAreaId: serviceArea.id,
        customerStatus: 'PELANGGAN',
        serviceType: 'L2T2',
        isActive: true,
        createdBy: userIds.CS,
      },
    });
    testCustomerAId = custA.id;
    cleanupCustomerIds.push(custA.id);

    const custB = await prisma.customers.create({
      data: {
        customerCode: `PLG-F2B-${numericSuffix}`,
        fullName: `Pelanggan Uji L2T3 ${runTag}`,
        identityNumber: `16710222${numericSuffix}02`,
        phoneNumber: `081272${numericSuffix}`,
        address: `Jl. R.E. Martadinata No. 45, Kalidoni (${runTag})`,
        serviceAreaId: serviceArea.id,
        customerStatus: 'PELANGGAN',
        serviceType: 'L2T3',
        isActive: true,
        createdBy: userIds.CS,
      },
    });
    testCustomerBId = custB.id;
    cleanupCustomerIds.push(custB.id);

    const custInactive = await prisma.customers.create({
      data: {
        customerCode: `PLG-F2N-${numericSuffix}`,
        fullName: `Pelanggan Nonaktif Uji ${runTag}`,
        address: `Jl. Nonaktif Uji (${runTag})`,
        serviceAreaId: serviceArea.id,
        customerStatus: 'NONAKTIF',
        isActive: false,
        createdBy: userIds.CS,
      },
    });
    inactiveCustomerId = custInactive.id;
    cleanupCustomerIds.push(custInactive.id);
  });

  afterAll(async () => {
    await resetOfflineDbConnection().catch(() => undefined);

    // Pulihkan system_settings seperti semula
    await prisma.systemSettings
      .update({
        where: { settingKey: 'l2t_periodic_months' },
        data: { settingValue: originalPeriodicMonths },
      })
      .catch(() => undefined);

    if (!originalLeadDaysExists) {
      await prisma.systemSettings
        .delete({ where: { settingKey: 'l2t_reminder_lead_days' } })
        .catch(() => undefined);
    } else {
      await prisma.systemSettings
        .update({
          where: { settingKey: 'l2t_reminder_lead_days' },
          data: { settingValue: originalLeadDaysValue },
        })
        .catch(() => undefined);
    }

    // Hapus berkas fisik lampiran uji
    for (const fp of cleanupPhysicalFiles) {
      await fs.unlink(fp).catch(() => undefined);
    }

    if (cleanupAttachmentIds.length > 0) {
      await prisma.attachments
        .deleteMany({ where: { id: { in: cleanupAttachmentIds } } })
        .catch(() => undefined);
    }

    if (cleanupRequestIds.length > 0) {
      const relatedSchedules = await prisma.desludgingSchedules
        .findMany({
          where: { serviceRequestId: { in: cleanupRequestIds } },
          select: { id: true },
        })
        .catch(() => []);
      const schedIds = relatedSchedules.map((s) => s.id);

      await prisma.notifications
        .deleteMany({
          where: {
            OR: [
              { entityId: { in: cleanupRequestIds } },
              ...(schedIds.length > 0 ? [{ entityId: { in: schedIds } }] : []),
              ...(tempOfficer2UserId ? [{ userId: tempOfficer2UserId }] : []),
            ],
          },
        })
        .catch(() => undefined);

      if (schedIds.length > 0) {
        await prisma.attachments
          .deleteMany({
            where: { entityType: 'SCHEDULE', entityId: { in: schedIds } },
          })
          .catch(() => undefined);

        await prisma.scheduleOfficers
          .deleteMany({
            where: { desludgingScheduleId: { in: schedIds } },
          })
          .catch(() => undefined);

        await prisma.desludgingSchedules
          .deleteMany({ where: { id: { in: schedIds } } })
          .catch(() => undefined);
      }

      await prisma.serviceRequests
        .deleteMany({ where: { id: { in: cleanupRequestIds } } })
        .catch(() => undefined);
    }

    if (cleanupFleetIds.length > 0) {
      await prisma.vehicleFleets
        .deleteMany({ where: { id: { in: cleanupFleetIds } } })
        .catch(() => undefined);
    }

    if (cleanupCustomerIds.length > 0) {
      await prisma.customers
        .deleteMany({ where: { id: { in: cleanupCustomerIds } } })
        .catch(() => undefined);
    }

    if (tempOfficer2UserId) {
      await prisma.userSessions
        .deleteMany({ where: { userId: tempOfficer2UserId } })
        .catch(() => undefined);
      await prisma.auditLogs
        .deleteMany({ where: { actorId: tempOfficer2UserId } })
        .catch(() => undefined);
      await prisma.users
        .delete({ where: { id: tempOfficer2UserId } })
        .catch(() => undefined);
    }

    await prisma.$disconnect();
  });

  // State lintas skenario berurutan
  let reqL2t2Id = '';
  let reqL2t2Code = '';
  let reqL2t3Id = '';
  let reqRejectedId = '';
  let reqRescheduleCancelId = '';

  let schedTodayL2t2Id = '';
  let schedUpcomingL2t3Id = '';
  let schedToRescheduleId = '';

  describe('TC-FR-019 & TC-FR-025 (FR-L2T-01, FR-L2T-07, BR-01): Pencatatan Pengajuan Penyedotan L2T2 & L2T3 Terhubung Pelanggan', () => {
    it('menolak pencatatan pengajuan oleh peran selain CS (403) dan menolak akses daftar oleh SURVEYOR (403)', async () => {
      const forbiddenPost = await serviceRequestsPost(
        buildJsonRequest(
          'http://localhost/api/service-requests',
          'POST',
          {
            customerId: testCustomerAId,
            serviceType: 'L2T2',
            channel: 'TELEPON',
            description: 'Percobaan oleh pengawas',
          },
          tokens.PENGAWAS
        )
      );
      expect(forbiddenPost.status).toBe(403);

      const forbiddenSurveyorGet = await serviceRequestsGet(
        buildJsonRequest(
          'http://localhost/api/service-requests',
          'GET',
          undefined,
          tokens.SURVEYOR
        )
      );
      expect(forbiddenSurveyorGet.status).toBe(403);
    });

    it('menolak pengajuan penyedotan apabila data induk pelanggan tidak aktif atau tidak ditemukan (BR-01)', async () => {
      const inactiveRes = await serviceRequestsPost(
        buildJsonRequest(
          'http://localhost/api/service-requests',
          'POST',
          {
            customerId: inactiveCustomerId,
            serviceType: 'L2T2',
            channel: 'KANTOR',
          },
          tokens.CS
        )
      );
      expect(inactiveRes.status).toBe(422);
      const inactiveJson = await inactiveRes.json();
      expect(inactiveJson.code).toBe('MASTER_CUSTOMER_INACTIVE');
    });

    it('mencatat pengajuan L2T2 dan L2T3 oleh CS (HTTP 201), menghasilkan requestCode unik, status awal BARU/MENUNGGU, notifikasi pengawas, audit log, dan memisahkan filter L2T2 vs L2T3', async () => {
      // 1. Buat pengajuan L2T2
      const resL2t2 = await serviceRequestsPost(
        buildJsonRequest(
          'http://localhost/api/service-requests',
          'POST',
          {
            customerId: testCustomerAId,
            serviceType: 'L2T2',
            channel: 'KANTOR',
            description: `Penyedotan berkala L2T2 uji (${runTag})`,
          },
          tokens.CS
        )
      );
      expect(resL2t2.status).toBe(201);
      const jsonL2t2 = await resL2t2.json();
      reqL2t2Id = jsonL2t2.data.id;
      reqL2t2Code = jsonL2t2.data.requestCode;
      cleanupRequestIds.push(reqL2t2Id);

      expect(reqL2t2Code).toMatch(/^L2T-\d{4}-\d{4,}$/);
      expect(jsonL2t2.data.serviceType).toBe('L2T2');
      expect(jsonL2t2.data.status).toBe('BARU');
      expect(jsonL2t2.data.verificationStatus).toBe('MENUNGGU');

      // 2. Buat pengajuan L2T3
      const resL2t3 = await serviceRequestsPost(
        buildJsonRequest(
          'http://localhost/api/service-requests',
          'POST',
          {
            customerId: testCustomerBId,
            serviceType: 'L2T3',
            channel: 'WHATSAPP',
            description: `Penyedotan panggilan L2T3 tangki penuh (${runTag})`,
          },
          tokens.CS
        )
      );
      expect(resL2t3.status).toBe(201);
      const jsonL2t3 = await resL2t3.json();
      reqL2t3Id = jsonL2t3.data.id;
      cleanupRequestIds.push(reqL2t3Id);

      expect(jsonL2t3.data.requestCode).not.toBe(reqL2t2Code);
      expect(jsonL2t3.data.serviceType).toBe('L2T3');

      // 3. Buat 2 pengajuan tambahan untuk uji penolakan verifikasi & penjadwalan ulang/batal
      const resForReject = await serviceRequestsPost(
        buildJsonRequest(
          'http://localhost/api/service-requests',
          'POST',
          {
            customerId: testCustomerAId,
            serviceType: 'L2T3',
            channel: 'TELEPON',
            description: `Pengajuan uji tolak verifikasi (${runTag})`,
          },
          tokens.CS
        )
      );
      expect(resForReject.status).toBe(201);
      reqRejectedId = (await resForReject.json()).data.id;
      cleanupRequestIds.push(reqRejectedId);

      const resForResched = await serviceRequestsPost(
        buildJsonRequest(
          'http://localhost/api/service-requests',
          'POST',
          {
            customerId: testCustomerBId,
            serviceType: 'L2T2',
            channel: 'KANTOR',
            description: `Pengajuan uji jadwal ulang & batal (${runTag})`,
          },
          tokens.CS
        )
      );
      expect(resForResched.status).toBe(201);
      reqRescheduleCancelId = (await resForResched.json()).data.id;
      cleanupRequestIds.push(reqRescheduleCancelId);

      // Verifikasi audit log & notifikasi pengawas
      const auditRow = await prisma.auditLogs.findFirst({
        where: {
          entityType: 'SERVICE_REQUEST',
          entityId: reqL2t2Id,
          action: 'CREATE',
          actorId: userIds.CS,
        },
      });
      expect(auditRow).not.toBeNull();

      const notifPengawas = await prisma.notifications.findFirst({
        where: {
          userId: userIds.PENGAWAS,
          entityType: 'SERVICE_REQUEST',
          entityId: reqL2t2Id,
        },
      });
      expect(notifPengawas).not.toBeNull();

      // Verifikasi pemisahan filter L2T2 vs L2T3 (TC-FR-025)
      const listL2t2Res = await serviceRequestsGet(
        buildJsonRequest(
          `http://localhost/api/service-requests?serviceType=L2T2&search=${encodeURIComponent(runTag)}`,
          'GET',
          undefined,
          tokens.PENGAWAS
        )
      );
      expect(listL2t2Res.status).toBe(200);
      const listL2t2Json = await listL2t2Res.json();
      expect(listL2t2Json.data.length).toBe(2);
      expect(
        listL2t2Json.data.every(
          (item: { serviceType: string }) => item.serviceType === 'L2T2'
        )
      ).toBe(true);

      const listL2t3Res = await serviceRequestsGet(
        buildJsonRequest(
          `http://localhost/api/service-requests?serviceType=L2T3&search=${encodeURIComponent(runTag)}`,
          'GET',
          undefined,
          tokens.PENGAWAS
        )
      );
      expect(listL2t3Res.status).toBe(200);
      const listL2t3Json = await listL2t3Res.json();
      expect(listL2t3Json.data.length).toBe(2);
      expect(
        listL2t3Json.data.every(
          (item: { serviceType: string }) => item.serviceType === 'L2T3'
        )
      ).toBe(true);
    });
  });

  describe('TC-FR-020 & TC-BR-002 (FR-L2T-02 & BR-02): Verifikasi Pengawas Sebelum Penjadwalan', () => {
    it('menolak penjadwalan apabila pengajuan masih berstatus MENUNGGU verifikasi (BR-02)', async () => {
      const prematureScheduleRes = await schedulesPost(
        buildJsonRequest(
          'http://localhost/api/desludging-schedules',
          'POST',
          {
            serviceRequestId: reqL2t2Id,
            vehicleFleetId: fleetAId,
            scheduledStart: `${todayWib}T09:00:00.000+07:00`,
            scheduledEnd: `${todayWib}T11:00:00.000+07:00`,
            officerIds: [userIds.PETUGAS_L2T],
          },
          tokens.PENGAWAS
        )
      );
      expect(prematureScheduleRes.status).toBe(422);
      const prematureJson = await prematureScheduleRes.json();
      expect(prematureJson.code).toBe('REQUEST_NOT_VERIFIED');
    });

    it('menolak verifikasi oleh selain PENGAWAS (403) serta menolak keputusan DITOLAK atau PERLU_SURVEI tanpa catatan alasan (400)', async () => {
      const csVerifyRes = await serviceRequestVerifyPost(
        buildJsonRequest(
          `http://localhost/api/service-requests/${reqL2t2Id}/verify`,
          'POST',
          { decision: 'DISETUJUI' },
          tokens.CS
        ),
        { params: Promise.resolve({ id: reqL2t2Id }) }
      );
      expect(csVerifyRes.status).toBe(403);

      const rejectWithoutReasonRes = await serviceRequestVerifyPost(
        buildJsonRequest(
          `http://localhost/api/service-requests/${reqRejectedId}/verify`,
          'POST',
          { decision: 'DITOLAK', notes: '' },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: reqRejectedId }) }
      );
      expect(rejectWithoutReasonRes.status).toBe(400);
      const rejectErrJson = await rejectWithoutReasonRes.json();
      expect(rejectErrJson.code).toBe('VALIDATION_ERROR');
    });

    it('menyimpan keputusan DITOLAK beralasan (status -> BATAL), PERLU_SURVEI (status tetap BARU), dan DISETUJUI (status -> TERVERIFIKASI)', async () => {
      // 1. DITOLAK beralasan -> status BATAL + audit VOID
      const rejectRes = await serviceRequestVerifyPost(
        buildJsonRequest(
          `http://localhost/api/service-requests/${reqRejectedId}/verify`,
          'POST',
          {
            decision: 'DITOLAK',
            notes: 'Akses jalan gang terlalu sempit untuk selang truk vakum.',
          },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: reqRejectedId }) }
      );
      expect(rejectRes.status).toBe(200);
      const rejectJson = await rejectRes.json();
      expect(rejectJson.data.verificationStatus).toBe('DITOLAK');
      expect(rejectJson.data.status).toBe('BATAL');
      expect(rejectJson.data.cancelReason).toContain('Akses jalan gang');

      const rejectVoidAudit = await prisma.auditLogs.findFirst({
        where: {
          entityType: 'SERVICE_REQUEST',
          entityId: reqRejectedId,
          action: 'VOID',
        },
      });
      expect(rejectVoidAudit).not.toBeNull();

      // Pengajuan DITOLAK tetap tidak boleh dijadwalkan
      const scheduleRejectedRes = await schedulesPost(
        buildJsonRequest(
          'http://localhost/api/desludging-schedules',
          'POST',
          {
            serviceRequestId: reqRejectedId,
            vehicleFleetId: fleetAId,
            scheduledStart: `${todayWib}T09:00:00.000+07:00`,
            scheduledEnd: `${todayWib}T11:00:00.000+07:00`,
            officerIds: [userIds.PETUGAS_L2T],
          },
          tokens.PENGAWAS
        )
      );
      expect(scheduleRejectedRes.status).toBe(422);

      // 2. PERLU_SURVEI pada reqL2t3Id -> status tetap BARU, lalu setelah dicek lanjut DISETUJUI
      const needSurveyRes = await serviceRequestVerifyPost(
        buildJsonRequest(
          `http://localhost/api/service-requests/${reqL2t3Id}/verify`,
          'POST',
          {
            decision: 'PERLU_SURVEI',
            notes: 'Periksa kapasitas tangki septik dan titik parkir armada.',
          },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: reqL2t3Id }) }
      );
      expect(needSurveyRes.status).toBe(200);
      const needSurveyJson = await needSurveyRes.json();
      expect(needSurveyJson.data.verificationStatus).toBe('PERLU_SURVEI');
      expect(needSurveyJson.data.status).toBe('BARU');

      // 3. Setujui reqL2t2Id, reqL2t3Id, dan reqRescheduleCancelId
      for (const reqId of [reqL2t2Id, reqL2t3Id, reqRescheduleCancelId]) {
        const approveRes = await serviceRequestVerifyPost(
          buildJsonRequest(
            `http://localhost/api/service-requests/${reqId}/verify`,
            'POST',
            {
              decision: 'DISETUJUI',
              notes: 'Terverifikasi siap dijadwalkan armada.',
            },
            tokens.PENGAWAS
          ),
          { params: Promise.resolve({ id: reqId }) }
        );
        expect(approveRes.status).toBe(200);
        const approveJson = await approveRes.json();
        expect(approveJson.data.verificationStatus).toBe('DISETUJUI');
        expect(approveJson.data.status).toBe('TERVERIFIKASI');
      }
    });
  });

  describe('TC-FR-021 & TC-BR-003 (FR-L2T-03 & BR-03): Penjadwalan Armada & Petugas dengan Deteksi Bentrok HTTP 409', () => {
    it('menjadwalkan penyedotan pertama (HTTP 201) dan menolak jadwal kedua yang bentrok armada (409) maupun bentrok petugas pada armada berbeda (409)', async () => {
      // Jadwal 1: Hari ini 09:00 - 11:00 WIB dengan Fleet A + Petugas L2T 1
      const sched1Res = await schedulesPost(
        buildJsonRequest(
          'http://localhost/api/desludging-schedules',
          'POST',
          {
            serviceRequestId: reqL2t2Id,
            vehicleFleetId: fleetAId,
            scheduledStart: `${todayWib}T09:00:00.000+07:00`,
            scheduledEnd: `${todayWib}T11:00:00.000+07:00`,
            officerIds: [userIds.PETUGAS_L2T],
          },
          tokens.PENGAWAS
        )
      );
      expect(sched1Res.status).toBe(201);
      const sched1Json = await sched1Res.json();
      schedTodayL2t2Id = sched1Json.data.id;
      expect(sched1Json.data.scheduleCode).toMatch(/^JDW-\d{4}-\d{4,}$/);
      expect(sched1Json.data.status).toBe('TERJADWAL');

      // Cek bentrok ARMADA (Fleet A dipakai lagi pukul 10:00 - 12:00 WIB oleh Petugas 2) -> HTTP 409 SCHEDULE_FLEET_CONFLICT
      const fleetConflictRes = await schedulesPost(
        buildJsonRequest(
          'http://localhost/api/desludging-schedules',
          'POST',
          {
            serviceRequestId: reqL2t3Id,
            vehicleFleetId: fleetAId,
            scheduledStart: `${todayWib}T10:00:00.000+07:00`,
            scheduledEnd: `${todayWib}T12:00:00.000+07:00`,
            officerIds: [userIds.PETUGAS_L2T_2],
          },
          tokens.PENGAWAS
        )
      );
      expect(fleetConflictRes.status).toBe(409);
      const fleetConflictJson = await fleetConflictRes.json();
      expect(fleetConflictJson.code).toBe('SCHEDULE_FLEET_CONFLICT');

      // Cek bentrok PETUGAS (Fleet B berbeda, tetapi Petugas L2T 1 dipakai lagi pukul 09:30 - 11:30 WIB) -> HTTP 409 SCHEDULE_OFFICER_CONFLICT
      const officerConflictRes = await schedulesPost(
        buildJsonRequest(
          'http://localhost/api/desludging-schedules',
          'POST',
          {
            serviceRequestId: reqL2t3Id,
            vehicleFleetId: fleetBId,
            scheduledStart: `${todayWib}T09:30:00.000+07:00`,
            scheduledEnd: `${todayWib}T11:30:00.000+07:00`,
            officerIds: [userIds.PETUGAS_L2T],
          },
          tokens.PENGAWAS
        )
      );
      expect(officerConflictRes.status).toBe(409);
      const officerConflictJson = await officerConflictRes.json();
      expect(officerConflictJson.code).toBe('SCHEDULE_OFFICER_CONFLICT');

      // Jadwal 2 pada tanggal mendatang tanpa irisan waktu -> Berhasil HTTP 201
      const sched2Res = await schedulesPost(
        buildJsonRequest(
          'http://localhost/api/desludging-schedules',
          'POST',
          {
            serviceRequestId: reqL2t3Id,
            vehicleFleetId: fleetBId,
            scheduledStart: `${upcomingDay1Wib}T09:00:00.000+07:00`,
            scheduledEnd: `${upcomingDay1Wib}T11:00:00.000+07:00`,
            officerIds: [userIds.PETUGAS_L2T],
          },
          tokens.PENGAWAS
        )
      );
      expect(sched2Res.status).toBe(201);
      schedUpcomingL2t3Id = (await sched2Res.json()).data.id;

      // Jadwal 3 untuk uji penjadwalan ulang & pembatalan (upcomingDay2Wib 09:00 - 11:00 WIB)
      const sched3Res = await schedulesPost(
        buildJsonRequest(
          'http://localhost/api/desludging-schedules',
          'POST',
          {
            serviceRequestId: reqRescheduleCancelId,
            vehicleFleetId: fleetAId,
            scheduledStart: `${upcomingDay2Wib}T09:00:00.000+07:00`,
            scheduledEnd: `${upcomingDay2Wib}T11:00:00.000+07:00`,
            officerIds: [userIds.PETUGAS_L2T_2],
          },
          tokens.PENGAWAS
        )
      );
      expect(sched3Res.status).toBe(201);
      schedToRescheduleId = (await sched3Res.json()).data.id;
    });
  });

  describe('TC-FR-008 (FR-DASH-02): Daftar Jadwal Penyedotan Hari Ini & Terdekat di Dashboard', () => {
    it('mengembalikan jadwal hari ini dan jadwal terdekat berikutnya beserta tautan rincian tugas sesuai hak akses', async () => {
      const todayDashRes = await dashboardTodaySchedulesGet(
        buildJsonRequest(
          'http://localhost/api/dashboard/schedules/today',
          'GET',
          undefined,
          tokens.PENGAWAS
        )
      );
      expect(todayDashRes.status).toBe(200);
      const todayDashJson = await todayDashRes.json();

      expect(todayDashJson.data.todayDate).toBe(todayWib);

      const foundToday = todayDashJson.data.todaySchedules.find(
        (s: { id: string }) => s.id === schedTodayL2t2Id
      );
      expect(foundToday).toBeDefined();
      expect(foundToday.targetHref).toBe(`/layanan-lumpur-tinja/${reqL2t2Id}`);

      const foundUpcoming = todayDashJson.data.upcomingSchedules.find(
        (s: { id: string }) => s.id === schedUpcomingL2t3Id
      );
      expect(foundUpcoming).toBeDefined();
      expect(foundUpcoming.targetHref).toBe(
        `/layanan-lumpur-tinja/${reqL2t3Id}`
      );
    });
  });

  describe('TC-FR-022, TC-FR-023 & TC-BR-004 (FR-L2T-04, FR-L2T-05, BR-04): Tugas Petugas Lapangan, Bukti Foto, Offline Queue IndexedDB & Konfirmasi Pengawas', () => {
    it('membatasi daftar tugas & pembaruan status hanya bagi PETUGAS_L2T yang ditugaskan (403 bagi petugas lain)', async () => {
      // Petugas 1 melihat tugasnya sendiri dengan PII terbuka (isAssignedTask = true)
      const officer1ListRes = await schedulesGet(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules?search=${encodeURIComponent(reqL2t2Code)}`,
          'GET',
          undefined,
          tokens.PETUGAS_L2T
        )
      );
      expect(officer1ListRes.status).toBe(200);
      const officer1ListJson = await officer1ListRes.json();
      expect(officer1ListJson.data.length).toBe(1);
      expect(
        officer1ListJson.data[0].serviceRequestRel.customerRel.piiMasked
      ).toBe(false);

      // Petugas 2 TIDAK ditugaskan pada schedTodayL2t2Id -> daftar kosong & akses detail/patch ditolak 403
      const officer2ListRes = await schedulesGet(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules?search=${encodeURIComponent(reqL2t2Code)}`,
          'GET',
          undefined,
          tokens.PETUGAS_L2T_2
        )
      );
      expect(officer2ListRes.status).toBe(200);
      const officer2ListJson = await officer2ListRes.json();
      expect(officer2ListJson.data.length).toBe(0);

      const officer2DetailRes = await serviceRequestDetailGet(
        buildJsonRequest(
          `http://localhost/api/service-requests/${reqL2t2Id}`,
          'GET',
          undefined,
          tokens.PETUGAS_L2T_2
        ),
        { params: Promise.resolve({ id: reqL2t2Id }) }
      );
      expect(officer2DetailRes.status).toBe(403);

      const officer2PatchRes = await scheduleStatusPatch(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedTodayL2t2Id}/status`,
          'PATCH',
          { status: 'BERANGKAT' },
          tokens.PETUGAS_L2T_2
        ),
        { params: Promise.resolve({ id: schedTodayL2t2Id }) }
      );
      expect(officer2PatchRes.status).toBe(403);
    });

    it('menolak loncat langsung ke SELESAI (422), menolak SELESAI_MENUNGGU_KONFIRMASI tanpa foto bukti (422), dan menolak konfirmasi pengawas sebelum diajukan petugas (422)', async () => {
      const directCompleteRes = await scheduleStatusPatch(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedTodayL2t2Id}/status`,
          'PATCH',
          { status: 'SELESAI' },
          tokens.PETUGAS_L2T
        ),
        { params: Promise.resolve({ id: schedTodayL2t2Id }) }
      );
      expect(directCompleteRes.status).toBe(422);
      expect((await directCompleteRes.json()).code).toBe(
        'DIRECT_COMPLETE_FORBIDDEN'
      );

      // Mulai pekerjaan: BERANGKAT -> BERLANGSUNG
      const departRes = await scheduleStatusPatch(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedTodayL2t2Id}/status`,
          'PATCH',
          {
            status: 'BERANGKAT',
            officerNotes: 'Armada berangkat menuju lokasi pelanggan.',
          },
          tokens.PETUGAS_L2T
        ),
        { params: Promise.resolve({ id: schedTodayL2t2Id }) }
      );
      expect(departRes.status).toBe(200);

      const workingRes = await scheduleStatusPatch(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedTodayL2t2Id}/status`,
          'PATCH',
          {
            status: 'BERLANGSUNG',
            volumeLiter: 2500,
            officerNotes: 'Proses penyedotan tangki septik sedang berlangsung.',
          },
          tokens.PETUGAS_L2T
        ),
        { params: Promise.resolve({ id: schedTodayL2t2Id }) }
      );
      expect(workingRes.status).toBe(200);

      // Pengawas belum boleh mengonfirmasi saat status masih BERLANGSUNG
      const prematureConfirmRes = await scheduleConfirmPost(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedTodayL2t2Id}/confirm`,
          'POST',
          { approved: true },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: schedTodayL2t2Id }) }
      );
      expect(prematureConfirmRes.status).toBe(422);
      expect((await prematureConfirmRes.json()).code).toBe(
        'INVALID_STATUS_FOR_CONFIRMATION'
      );

      // Petugas belum mengunggah foto bukti -> wajib ditolak 422 EVIDENCE_PHOTO_REQUIRED (BR-04)
      const noPhotoSubmitRes = await scheduleStatusPatch(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedTodayL2t2Id}/status`,
          'PATCH',
          {
            status: 'SELESAI_MENUNGGU_KONFIRMASI',
            volumeLiter: 2500,
            officerNotes: 'Mencoba selesai tanpa foto bukti.',
          },
          tokens.PETUGAS_L2T
        ),
        { params: Promise.resolve({ id: schedTodayL2t2Id }) }
      );
      expect(noPhotoSubmitRes.status).toBe(422);
      expect((await noPhotoSubmitRes.json()).code).toBe(
        'EVIDENCE_PHOTO_REQUIRED'
      );
    });

    it('menyimpan draf offline + foto bukti di IndexedDB, mempertahankan draf saat sesi berakhir (401), menyinkronkan dengan clientDraftId idempoten, dan menampilkan foto pada rincian layanan & riwayat pelanggan', async () => {
      const clientDraftId = crypto.randomUUID();
      const fakeJpegBytes = new Uint8Array([
        0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9,
      ]);
      const photoFile = new File([fakeJpegBytes], 'bukti-sedot-l2t2.jpg', {
        type: 'image/jpeg',
      });

      const savedDraft = await saveOfflineDraft({
        clientDraftId,
        module: 'SCHEDULE_STATUS',
        targetEntityId: schedTodayL2t2Id,
        entityCode: reqL2t2Code,
        endpoint: `/api/desludging-schedules/${schedTodayL2t2Id}/status`,
        method: 'PATCH',
        payload: {
          status: 'SELESAI_MENUNGGU_KONFIRMASI',
          volumeLiter: 2800,
          officerNotes: 'Penyedotan tuntas, tutup tangki septik rapat kembali.',
        },
        files: [
          {
            file: photoFile,
            fileName: 'bukti-sedot-l2t2.jpg',
            entityType: 'SCHEDULE',
            entityId: schedTodayL2t2Id,
          },
        ],
      });

      expect(savedDraft.clientDraftId).toBe(clientDraftId);
      expect(savedDraft.photos.length).toBe(1);

      // 1. Simulasi sesi kedaluwarsa (HTTP 401 pada /api/auth/me) -> draf TIDAK boleh dihapus!
      const expiredFlush = await flushOfflineQueue({
        module: 'SCHEDULE_STATUS',
        fetchImpl: async () => new Response(null, { status: 401 }),
      });
      expect(expiredFlush.status).toBe('AUTH_REQUIRED');
      expect(expiredFlush.remainingCount).toBe(1);

      const draftsAfter401 = await listOfflineDrafts({
        module: 'SCHEDULE_STATUS',
      });
      expect(draftsAfter401.length).toBe(1);
      expect(draftsAfter401[0].syncStatus).toBe('PERLU_MASUK_ULANG');
      expect(draftsAfter401[0].photos.length).toBe(1);

      // 2. Simulasi masuk ulang berhasil -> flushOfflineQueue meneruskan ke Route Handlers asli
      const storageRoot = resolveProtectedStorageRoot();
      const onlineFlush = await flushOfflineQueue({
        module: 'SCHEDULE_STATUS',
        fetchImpl: async (input, init) => {
          const urlStr = typeof input === 'string' ? input : input.toString();
          if (urlStr === '/api/auth/me') {
            return new Response(JSON.stringify({ data: { id: userIds.PETUGAS_L2T } }), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            });
          }
          if (urlStr === '/api/attachments') {
            const fd = init?.body as FormData;
            const res = await attachmentsPost(
              buildMultipartRequest(
                'http://localhost/api/attachments',
                fd,
                tokens.PETUGAS_L2T
              )
            );
            const cloneJson = await res.clone().json();
            if (cloneJson.data?.id) {
              cleanupAttachmentIds.push(cloneJson.data.id);
              cleanupPhysicalFiles.push(
                path.resolve(storageRoot, cloneJson.data.storagePath)
              );
            }
            return res;
          }
          if (
            urlStr === `/api/desludging-schedules/${schedTodayL2t2Id}/status`
          ) {
            const parsedBody = JSON.parse(String(init?.body ?? '{}'));
            return scheduleStatusPatch(
              buildJsonRequest(
                `http://localhost/api/desludging-schedules/${schedTodayL2t2Id}/status`,
                'PATCH',
                parsedBody,
                tokens.PETUGAS_L2T
              ),
              { params: Promise.resolve({ id: schedTodayL2t2Id }) }
            );
          }
          throw new Error(`Unexpected URL in test fetchImpl: ${urlStr}`);
        },
      });

      expect(onlineFlush.status).toBe('COMPLETED');
      expect(onlineFlush.syncedCount).toBe(1);
      expect(onlineFlush.remainingCount).toBe(0);
      await removeOfflineDraft(clientDraftId).catch(() => undefined);

      // 3. Uji idempotensi clientDraftId saat request terduplikasi di jaringan tidak stabil
      const replayRes = await scheduleStatusPatch(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedTodayL2t2Id}/status`,
          'PATCH',
          {
            status: 'SELESAI_MENUNGGU_KONFIRMASI',
            volumeLiter: 2800,
            officerNotes: 'Replay duplikat clientDraftId',
            clientDraftId,
          },
          tokens.PETUGAS_L2T
        ),
        { params: Promise.resolve({ id: schedTodayL2t2Id }) }
      );
      expect(replayRes.status).toBe(200);
      const replayJson = await replayRes.json();
      expect(replayJson.data.idempotentReplay).toBe(true);

      // 4. Pastikan foto bukti tersimpan di luar public/, dapat diunduh peran berhak, dan tampil di rincian layanan + riwayat pelanggan
      expect(cleanupAttachmentIds.length).toBe(1);
      const uploadedAttId = cleanupAttachmentIds[0];

      const streamRes = await attachmentGetById(
        buildJsonRequest(
          `http://localhost/api/attachments/${uploadedAttId}`,
          'GET',
          undefined,
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: uploadedAttId }) }
      );
      expect(streamRes.status).toBe(200);
      expect(streamRes.headers.get('content-type')).toBe('image/jpeg');

      // Tampil pada rincian layanan (/api/service-requests/{id})
      const srDetailRes = await serviceRequestDetailGet(
        buildJsonRequest(
          `http://localhost/api/service-requests/${reqL2t2Id}`,
          'GET',
          undefined,
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: reqL2t2Id }) }
      );
      expect(srDetailRes.status).toBe(200);
      const srDetailJson = await srDetailRes.json();
      expect(srDetailJson.data.schedules[0].status).toBe(
        'SELESAI_MENUNGGU_KONFIRMASI'
      );
      expect(srDetailJson.data.schedules[0].attachments.length).toBe(1);
      expect(srDetailJson.data.schedules[0].attachments[0].id).toBe(
        uploadedAttId
      );

      // Tampil pada riwayat pelanggan (/api/customers/{id})
      const custDetailRes = await customerDetailGet(
        buildJsonRequest(
          `http://localhost/api/customers/${testCustomerAId}`,
          'GET',
          undefined,
          tokens.CS
        ),
        { params: Promise.resolve({ id: testCustomerAId }) }
      );
      expect(custDetailRes.status).toBe(200);
      const custDetailJson = await custDetailRes.json();
      const historyReq = custDetailJson.data.serviceRequests.find(
        (r: { id: string }) => r.id === reqL2t2Id
      );
      expect(historyReq).toBeDefined();
      expect(
        historyReq.desludgingSchedulesServiceRequestId[0].attachments[0].id
      ).toBe(uploadedAttId);
    });

    it('mengembalikan status ke BERLANGSUNG beserta alasan saat konfirmasi ditolak pengawas, dan baru berstatus SELESAI setelah dikonfirmasi pengawas (TC-FR-023 & BR-04)', async () => {
      // Penolakan konfirmasi tanpa alasan wajib ditolak 400
      const rejectNoNotesRes = await scheduleConfirmPost(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedTodayL2t2Id}/confirm`,
          'POST',
          { approved: false, notes: '' },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: schedTodayL2t2Id }) }
      );
      expect(rejectNoNotesRes.status).toBe(400);

      // Penolakan konfirmasi dengan alasan mengembalikan status ke BERLANGSUNG
      const rejectConfirmRes = await scheduleConfirmPost(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedTodayL2t2Id}/confirm`,
          'POST',
          {
            approved: false,
            notes: 'Mohon perjelas catatan volume akhir pada berita acara lapangan.',
          },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: schedTodayL2t2Id }) }
      );
      expect(rejectConfirmRes.status).toBe(200);
      const rejectConfirmJson = await rejectConfirmRes.json();
      expect(rejectConfirmJson.data.status).toBe('BERLANGSUNG');
      expect(rejectConfirmJson.data.confirmationNotes).toContain(
        'Mohon perjelas catatan volume akhir'
      );

      // Petugas memperbaiki catatan dan mengajukan kembali SELESAI_MENUNGGU_KONFIRMASI
      const resubmitRes = await scheduleStatusPatch(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedTodayL2t2Id}/status`,
          'PATCH',
          {
            status: 'SELESAI_MENUNGGU_KONFIRMASI',
            volumeLiter: 2850,
            officerNotes:
              'Volume akhir terverifikasi 2.850 liter sesuai indikator tangki armada.',
          },
          tokens.PETUGAS_L2T
        ),
        { params: Promise.resolve({ id: schedTodayL2t2Id }) }
      );
      expect(resubmitRes.status).toBe(200);

      // Saat l2t_periodic_months masih null (MENUNGGU_VALIDASI), konfirmasi selesai membiarkan nextDueDate = null
      const approveConfirmRes = await scheduleConfirmPost(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedTodayL2t2Id}/confirm`,
          'POST',
          {
            approved: true,
            notes: 'Bukti foto dan volume penyedotan sesuai.',
          },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: schedTodayL2t2Id }) }
      );
      expect(approveConfirmRes.status).toBe(200);
      const approveConfirmJson = await approveConfirmRes.json();
      expect(approveConfirmJson.data.status).toBe('SELESAI');
      expect(approveConfirmJson.data.nextDueDate).toBeNull();

      // Pastikan status pengajuan induk juga SELESAI
      const srCheck = await prisma.serviceRequests.findUniqueOrThrow({
        where: { id: reqL2t2Id },
        select: { status: true },
      });
      expect(srCheck.status).toBe('SELESAI');
    });
  });

  describe('TC-FR-024 & TC-BR-005 (FR-L2T-06 & BR-05): Perhitungan Jadwal Penyedotan Berkala Berikutnya & Daftar Pengingat', () => {
    it('melaporkan status MENUNGGU_VALIDASI saat l2t_periodic_months belum diisi, lalu menghitung nextDueDate dan menampilkan daftar pengingat setelah periode dikonfigurasi', async () => {
      // 1. Cek daftar pengingat saat l2t_periodic_months = null (MENUNGGU_VALIDASI)
      const unconfiguredRemRes = await scheduleRemindersGet(
        buildJsonRequest(
          'http://localhost/api/desludging-schedules/reminders',
          'GET',
          undefined,
          tokens.PENGAWAS
        )
      );
      expect(unconfiguredRemRes.status).toBe(200);
      const unconfiguredRemJson = await unconfiguredRemRes.json();
      expect(unconfiguredRemJson.config.status).toBe('MENUNGGU_VALIDASI');
      expect(unconfiguredRemJson.config.periodicMonths).toBeNull();

      // 2. Admin mengatur l2t_periodic_months = '1' bulan & lead days = '45' hari untuk pengujian perhitungan berkala
      const setMonthsRes = await settingPatch(
        buildJsonRequest(
          'http://localhost/api/system-settings/l2t_periodic_months',
          'PATCH',
          { settingValue: '1' },
          tokens.ADMIN
        ),
        { params: Promise.resolve({ key: 'l2t_periodic_months' }) }
      );
      expect(setMonthsRes.status).toBe(200);

      await prisma.systemSettings.upsert({
        where: { settingKey: 'l2t_reminder_lead_days' },
        update: { settingValue: '45' },
        create: {
          settingKey: 'l2t_reminder_lead_days',
          settingValue: '45',
          description: 'Batas hari pengingat sebelum jatuh tempo penyedotan berkala',
        },
      });

      // 3. Selesaikan jadwal kedua (schedUpcomingL2t3Id) lengkap dengan foto bukti -> konfirmasi pengawas
      const storageRoot = resolveProtectedStorageRoot();
      const fd = new FormData();
      fd.set(
        'file',
        new File(
          [new Uint8Array([0xff, 0xd8, 0xff, 0xd9])],
          'bukti-sedot-l2t3.jpg',
          { type: 'image/jpeg' }
        )
      );
      fd.set('entityType', 'SCHEDULE');
      fd.set('entityId', schedUpcomingL2t3Id);

      const attRes = await attachmentsPost(
        buildMultipartRequest(
          'http://localhost/api/attachments',
          fd,
          tokens.PETUGAS_L2T
        )
      );
      expect(attRes.status).toBe(201);
      const attJson = await attRes.json();
      cleanupAttachmentIds.push(attJson.data.id);
      cleanupPhysicalFiles.push(path.resolve(storageRoot, attJson.data.storagePath));

      await scheduleStatusPatch(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedUpcomingL2t3Id}/status`,
          'PATCH',
          { status: 'BERLANGSUNG', volumeLiter: 3000 },
          tokens.PETUGAS_L2T
        ),
        { params: Promise.resolve({ id: schedUpcomingL2t3Id }) }
      );

      await scheduleStatusPatch(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedUpcomingL2t3Id}/status`,
          'PATCH',
          {
            status: 'SELESAI_MENUNGGU_KONFIRMASI',
            volumeLiter: 3000,
            officerNotes: 'Selesai penyedotan L2T3 uji pengingat berkala.',
          },
          tokens.PETUGAS_L2T
        ),
        { params: Promise.resolve({ id: schedUpcomingL2t3Id }) }
      );

      const confirmPeriodicRes = await scheduleConfirmPost(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedUpcomingL2t3Id}/confirm`,
          'POST',
          { approved: true, notes: 'Dikonfirmasi untuk uji pengingat berkala.' },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: schedUpcomingL2t3Id }) }
      );
      expect(confirmPeriodicRes.status).toBe(200);
      const confirmPeriodicJson = await confirmPeriodicRes.json();
      expect(confirmPeriodicJson.data.status).toBe('SELESAI');
      expect(confirmPeriodicJson.data.nextDueDate).not.toBeNull();

      // Verifikasi selisih bulan nextDueDate == completedAt + 1 bulan kalender UTC
      const completedDate = new Date(confirmPeriodicJson.data.completedAt);
      const expectedDueDate = new Date(
        Date.UTC(
          completedDate.getUTCFullYear(),
          completedDate.getUTCMonth() + 1,
          completedDate.getUTCDate()
        )
      );
      expect(
        new Date(confirmPeriodicJson.data.nextDueDate).toISOString().slice(0, 10)
      ).toBe(expectedDueDate.toISOString().slice(0, 10));

      // 4. Pastikan pelanggan tampil di daftar pengingat berkala (GET /api/desludging-schedules/reminders)
      const remindersRes = await scheduleRemindersGet(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/reminders?search=${encodeURIComponent(runTag)}`,
          'GET',
          undefined,
          tokens.CS
        )
      );
      expect(remindersRes.status).toBe(200);
      const remindersJson = await remindersRes.json();
      expect(remindersJson.config.status).toBe('AKTIF');
      expect(remindersJson.config.periodicMonths).toBe(1);
      const matchedReminder = remindersJson.data.find(
        (item: { id: string }) => item.id === schedUpcomingL2t3Id
      );
      expect(matchedReminder).toBeDefined();
      expect(matchedReminder.reminderStatus).toBe('MENDEKATI_TENGGAT');

      // Kembalikan segera l2t_periodic_months ke nilai semula (null / MENUNGGU_VALIDASI)
      await prisma.systemSettings.update({
        where: { settingKey: 'l2t_periodic_months' },
        data: { settingValue: originalPeriodicMonths },
      });
    });
  });

  describe('TC-FR-026 & TC-NFR-011 (FR-L2T-08, BR-12, NFR-11): Penjadwalan Ulang, Pembatalan Beralasan & Rollback Atomik Transaksi', () => {
    it('me-rollback penuh perubahan status jadwal lama apabila penjadwalan ulang gagal karena bentrok waktu di tengah transaksi (TC-NFR-011)', async () => {
      // Buat jadwal pengunci bentrok sementara pada upcomingDay3Wib pukul 09:00 - 11:00 WIB dengan Fleet B
      const blockerReqRes = await serviceRequestsPost(
        buildJsonRequest(
          'http://localhost/api/service-requests',
          'POST',
          {
            customerId: testCustomerAId,
            serviceType: 'L2T2',
            channel: 'KANTOR',
            description: `Pengajuan pengunci uji rollback NFR-11 (${runTag})`,
          },
          tokens.CS
        )
      );
      expect(blockerReqRes.status).toBe(201);
      const blockerReqId = (await blockerReqRes.json()).data.id as string;
      cleanupRequestIds.push(blockerReqId);

      await serviceRequestVerifyPost(
        buildJsonRequest(
          `http://localhost/api/service-requests/${blockerReqId}/verify`,
          'POST',
          { decision: 'DISETUJUI', notes: 'Disetujui untuk uji NFR-11' },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: blockerReqId }) }
      );

      const blockerSchedRes = await schedulesPost(
        buildJsonRequest(
          'http://localhost/api/desludging-schedules',
          'POST',
          {
            serviceRequestId: blockerReqId,
            vehicleFleetId: fleetBId,
            scheduledStart: `${upcomingDay3Wib}T09:00:00.000+07:00`,
            scheduledEnd: `${upcomingDay3Wib}T11:00:00.000+07:00`,
            officerIds: [userIds.PETUGAS_L2T],
          },
          tokens.PENGAWAS
        )
      );
      expect(blockerSchedRes.status).toBe(201);

      // Coba JADWAL_ULANG schedToRescheduleId ke Fleet B pada waktu yang BENTROK dengan blockerSched!
      // Di dalam transaksi rescheduleOrCancelDesludging, baris lama di-update ke JADWAL_ULANG lebih dulu sebelum cek bentrok.
      // Saat cek bentrok melempar 409, SQL Server wajib melakukan rollback penuh!
      const failedRescheduleRes = await scheduleReschedulePost(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedToRescheduleId}/reschedule`,
          'POST',
          {
            action: 'JADWAL_ULANG',
            reason: 'Uji kegagalan bentrok di tengah transaksi penjadwalan ulang.',
            vehicleFleetId: fleetBId,
            scheduledStart: `${upcomingDay3Wib}T09:30:00.000+07:00`,
            scheduledEnd: `${upcomingDay3Wib}T11:30:00.000+07:00`,
          },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: schedToRescheduleId }) }
      );
      expect(failedRescheduleRes.status).toBe(409);

      // Verifikasi NFR-11: Baris asli TIDAK boleh tertinggal berstatus JADWAL_ULANG dan tidak boleh ada jadwal pengganti yatim!
      const originalAfterRollback =
        await prisma.desludgingSchedules.findUniqueOrThrow({
          where: { id: schedToRescheduleId },
          select: { status: true, cancelReason: true },
        });
      expect(originalAfterRollback.status).toBe('TERJADWAL');
      expect(originalAfterRollback.cancelReason).toBeNull();

      const countSchedulesOnReq = await prisma.desludgingSchedules.count({
        where: { serviceRequestId: reqRescheduleCancelId },
      });
      expect(countSchedulesOnReq).toBe(1);
    });

    it('mencatat penjadwalan ulang yang sah beserta riwayat jadwal lama, lalu mencatat pembatalan beralasan pada audit log (TC-FR-026)', async () => {
      // Penjadwalan ulang tanpa alasan wajib ditolak 400
      const noReasonRes = await scheduleReschedulePost(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedToRescheduleId}/reschedule`,
          'POST',
          {
            action: 'JADWAL_ULANG',
            reason: 'abc',
            scheduledStart: `${upcomingDay3Wib}T13:00:00.000+07:00`,
            scheduledEnd: `${upcomingDay3Wib}T15:00:00.000+07:00`,
          },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: schedToRescheduleId }) }
      );
      expect(noReasonRes.status).toBe(400);

      // 1. JADWAL_ULANG yang sah ke pukul 13:00 - 15:00 WIB
      const validRescheduleRes = await scheduleReschedulePost(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${schedToRescheduleId}/reschedule`,
          'POST',
          {
            action: 'JADWAL_ULANG',
            reason: 'Pelanggan meminta penggeseran jam karena sedang di luar rumah.',
            scheduledStart: `${upcomingDay3Wib}T13:00:00.000+07:00`,
            scheduledEnd: `${upcomingDay3Wib}T15:00:00.000+07:00`,
          },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: schedToRescheduleId }) }
      );
      expect(validRescheduleRes.status).toBe(200);
      const validRescheduleJson = await validRescheduleRes.json();
      expect(validRescheduleJson.data.previousSchedule.status).toBe(
        'JADWAL_ULANG'
      );
      expect(validRescheduleJson.data.replacementSchedule.status).toBe(
        'TERJADWAL'
      );
      const replacementId = validRescheduleJson.data.replacementSchedule
        .id as string;

      // Pastikan rincian layanan menyimpan jejak kedua jadwal (lama & pengganti)
      const detailAfterReschedRes = await serviceRequestDetailGet(
        buildJsonRequest(
          `http://localhost/api/service-requests/${reqRescheduleCancelId}`,
          'GET',
          undefined,
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: reqRescheduleCancelId }) }
      );
      expect(detailAfterReschedRes.status).toBe(200);
      const detailAfterReschedJson = await detailAfterReschedRes.json();
      expect(detailAfterReschedJson.data.schedules.length).toBe(2);

      // 2. BATAL jadwal pengganti beserta alasan -> status jadwal & pengajuan menjadi BATAL + tercatat VOID di audit_logs
      const cancelRes = await scheduleReschedulePost(
        buildJsonRequest(
          `http://localhost/api/desludging-schedules/${replacementId}/reschedule`,
          'POST',
          {
            action: 'BATAL',
            reason: 'Pelanggan membatalkan permohonan karena rumah sedang direnovasi.',
          },
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: replacementId }) }
      );
      expect(cancelRes.status).toBe(200);
      const cancelJson = await cancelRes.json();
      expect(cancelJson.data.previousSchedule.status).toBe('BATAL');

      const detailAfterCancelRes = await serviceRequestDetailGet(
        buildJsonRequest(
          `http://localhost/api/service-requests/${reqRescheduleCancelId}`,
          'GET',
          undefined,
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: reqRescheduleCancelId }) }
      );
      const detailAfterCancelJson = await detailAfterCancelRes.json();
      expect(detailAfterCancelJson.data.status).toBe('BATAL');
      expect(detailAfterCancelJson.data.cancelReason).toContain(
        'rumah sedang direnovasi'
      );

      const voidAudit = await prisma.auditLogs.findFirst({
        where: {
          entityType: 'DESLUDGING_SCHEDULE',
          entityId: replacementId,
          action: 'VOID',
        },
      });
      expect(voidAudit).not.toBeNull();
    });
  });

  describe('TC-FR-007 (FR-DASH-01): Metrik Dashboard Penyedotan Selesai & Belum Selesai per Periode', () => {
    it('menampilkan angka penyedotan selesai dan belum selesai pada GET /api/dashboard/summary yang sama persis dengan jumlah data di DB pada periode terpilih', async () => {
      const dateFrom = todayWib;
      const dateTo = upcomingDay3Wib;

      const summaryRes = await dashboardSummaryGet(
        buildJsonRequest(
          `http://localhost/api/dashboard/summary?dateFrom=${dateFrom}&dateTo=${dateTo}`,
          'GET',
          undefined,
          tokens.PIMPINAN
        )
      );
      expect(summaryRes.status).toBe(200);
      const summaryJson = await summaryRes.json();

      const rangeStart = new Date(`${dateFrom}T00:00:00.000Z`);
      const rangeEnd = new Date(`${dateTo}T23:59:59.999Z`);

      const [expectedCompleted, expectedPending] = await Promise.all([
        prisma.desludgingSchedules.count({
          where: {
            scheduledStart: { gte: rangeStart, lte: rangeEnd },
            status: 'SELESAI',
          },
        }),
        prisma.desludgingSchedules.count({
          where: {
            scheduledStart: { gte: rangeStart, lte: rangeEnd },
            status: { notIn: ['SELESAI', 'BATAL', 'JADWAL_ULANG'] },
          },
        }),
      ]);

      expect(summaryJson.data.desludging.completedCount).toBe(
        expectedCompleted
      );
      expect(summaryJson.data.desludging.pendingCount).toBe(expectedPending);
      expect(summaryJson.data.desludging.completedCount).toBeGreaterThanOrEqual(
        2
      );
      expect(summaryJson.data.desludging.pendingCount).toBeGreaterThanOrEqual(
        1
      );
      expect(
        summaryJson.data.desludging.byServiceType.L2T2.completed +
          summaryJson.data.desludging.byServiceType.L2T3.completed
      ).toBe(expectedCompleted);
    });
  });
});
