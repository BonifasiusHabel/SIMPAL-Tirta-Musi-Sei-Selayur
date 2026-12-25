import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { assertPathAccess } from '@/lib/rbac';
import {
  calculateDisposalAmountsBigInt,
  issueWasteDisposalReceipt,
} from '@/services/waste-disposals.service';
import { POST as loginPost } from '@/app/api/auth/login/route';
import {
  GET as companiesGet,
  POST as companiesPost,
} from '@/app/api/third-party-companies/route';
import {
  GET as companyVehiclesGet,
  POST as companyVehiclesPost,
} from '@/app/api/third-party-companies/[id]/vehicles/route';
import { PATCH as companyVehiclePatch } from '@/app/api/company-vehicles/[id]/route';
import {
  GET as tariffConfigsGet,
  POST as tariffConfigsPost,
} from '@/app/api/tariff-configs/route';
import { PATCH as tariffConfigPatch } from '@/app/api/tariff-configs/[id]/route';
import {
  GET as wasteDisposalsGet,
  POST as wasteDisposalsPost,
} from '@/app/api/waste-disposals/route';
import { GET as wasteDisposalDetailGet } from '@/app/api/waste-disposals/[id]/route';
import { POST as wasteDisposalCancelPost } from '@/app/api/waste-disposals/[id]/cancel/route';
import { POST as wasteDisposalReceiptPost } from '@/app/api/waste-disposals/[id]/receipt/route';
import { GET as wasteDisposalsRecapGet } from '@/app/api/waste-disposals/recap/route';
import { GET as receiptPrintGet } from '@/app/api/receipts/[id]/print/route';
import { GET as dashboardSummaryGet } from '@/app/api/dashboard/summary/route';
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
      'user-agent': 'Vitest-SIMPAL-Fase3/1.0',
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

describe('Fase 3 — Limbah Pihak Ketiga, Konfigurasi Tarif BigInt, Kwitansi & Metrik Dashboard (FR-LPK-01..06, FR-DASH-04)', () => {
  const runTag = Date.now().toString(36).toUpperCase();
  const numericSuffix = String(Date.now()).slice(-6);
  // Gunakan jendela tanggal uji terisolasi agar verifikasi kesamaan angka Rekap vs Dashboard 100% deterministik
  const testDateDay1 = '2026-11-14';
  const testDateDay2 = '2026-11-15';
  const testMonthPrefix = '2026-11';

  const tokens = {
    ADMIN: '',
    OPERATOR: '',
    PETUGAS_L2T: '',
    SURVEYOR: '',
    CS: '',
    PENGAWAS: '',
    PIMPINAN: '',
  };

  const userIds = {
    ADMIN: '',
    OPERATOR: '',
    PETUGAS_L2T: '',
    SURVEYOR: '',
    CS: '',
    PENGAWAS: '',
    PIMPINAN: '',
  };

  let originalActiveTariffIds: string[] = [];
  let wasteTypeAId = '';
  let wasteTypeBId = '';
  let companyAId = '';
  let companyBId = '';
  let vehicleA1Id = '';
  let vehicleA2InactiveId = '';
  let vehicleB1Id = '';
  let activeTariffId = '';

  let disposalWaitingValidationId = '';
  let disposalPaidAId = '';
  let disposalPaidBId = '';
  let disposalUnpaidId = '';
  let disposalToCancelWithReceiptId = '';

  let receiptPaidAId = '';
  let receiptPaidANumber = '';
  let receiptToCancelId = '';
  let cancelledReceiptNumber = '';

  const cleanupDisposalIds: string[] = [];
  const cleanupVehicleIds: string[] = [];
  const cleanupCompanyIds: string[] = [];
  const cleanupTariffIds: string[] = [];
  const cleanupWasteTypeIds: string[] = [];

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

    // Simpan tarif PIHAK_KETIGA yang kebetulan sudah AKTIF agar kondisi MENUNGGU_VALIDASI dapat diuji bersih
    const existingActiveTariffs = await prisma.tariffConfigs.findMany({
      where: {
        serviceType: 'PIHAK_KETIGA',
        status: 'AKTIF',
      },
      select: { id: true },
    });
    originalActiveTariffIds = existingActiveTariffs.map((t) => t.id);

    if (originalActiveTariffIds.length > 0) {
      await prisma.tariffConfigs.updateMany({
        where: { id: { in: originalActiveTariffIds } },
        data: { status: 'MENUNGGU_VALIDASI' },
      });
    }

    // Buat 2 jenis limbah uji
    const wtA = await prisma.wasteTypes.create({
      data: {
        code: `LMB-F3A-${runTag}`,
        name: `Limbah Domestik Komersial Uji A (${runTag})`,
        isActive: true,
      },
    });
    wasteTypeAId = wtA.id;
    cleanupWasteTypeIds.push(wtA.id);

    const wtB = await prisma.wasteTypes.create({
      data: {
        code: `LMB-F3B-${runTag}`,
        name: `Limbah Tangki Septik Industri Uji B (${runTag})`,
        isActive: true,
      },
    });
    wasteTypeBId = wtB.id;
    cleanupWasteTypeIds.push(wtB.id);
  });

  afterAll(async () => {
    try {
      if (cleanupDisposalIds.length > 0) {
        await prisma.notifications.deleteMany({
          where: {
            entityType: 'WASTE_DISPOSAL',
            entityId: { in: cleanupDisposalIds },
          },
        });
        await prisma.receipts.deleteMany({
          where: { wasteDisposalId: { in: cleanupDisposalIds } },
        });
        await prisma.wasteDisposals.deleteMany({
          where: { id: { in: cleanupDisposalIds } },
        });
      }

      if (cleanupVehicleIds.length > 0) {
        await prisma.companyVehicles.deleteMany({
          where: { id: { in: cleanupVehicleIds } },
        });
      }

      if (cleanupCompanyIds.length > 0) {
        await prisma.companyVehicles.deleteMany({
          where: { thirdPartyCompanyId: { in: cleanupCompanyIds } },
        });
        await prisma.thirdPartyCompanies.deleteMany({
          where: { id: { in: cleanupCompanyIds } },
        });
      }

      if (cleanupTariffIds.length > 0) {
        await prisma.tariffConfigs.deleteMany({
          where: { id: { in: cleanupTariffIds } },
        });
      }

      if (cleanupWasteTypeIds.length > 0) {
        await prisma.wasteTypes.deleteMany({
          where: { id: { in: cleanupWasteTypeIds } },
        });
      }

      if (originalActiveTariffIds.length > 0) {
        await prisma.tariffConfigs.updateMany({
          where: { id: { in: originalActiveTariffIds } },
          data: { status: 'AKTIF' },
        });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  describe('RBAC Server-Side Fase 3 (FR-UMUM-02 & NFR-02)', () => {
    it('menolak akses halaman dan endpoint Limbah Pihak Ketiga bagi peran di luar hak (HTTP 403)', async () => {
      // PETUGAS_L2T dan SURVEYOR tidak memiliki akses ke halaman /limbah-pihak-ketiga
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
          '/limbah-pihak-ketiga'
        )
      ).toThrow();

      const resCompaniesSurveyor = await companiesGet(
        buildJsonRequest(
          'http://localhost/api/third-party-companies',
          'GET',
          undefined,
          tokens.SURVEYOR
        )
      );
      expect(resCompaniesSurveyor.status).toBe(403);

      const resDisposalsPetugas = await wasteDisposalsGet(
        buildJsonRequest(
          'http://localhost/api/waste-disposals',
          'GET',
          undefined,
          tokens.PETUGAS_L2T
        )
      );
      expect(resDisposalsPetugas.status).toBe(403);

      // Hanya OPERATOR yang boleh mencatat transaksi pembuangan
      const resPostDisposalPengawas = await wasteDisposalsPost(
        buildJsonRequest(
          'http://localhost/api/waste-disposals',
          'POST',
          { thirdPartyCompanyId: '00000000-0000-0000-0000-000000000001' },
          tokens.PENGAWAS
        )
      );
      expect(resPostDisposalPengawas.status).toBe(403);

      // Hanya ADMIN yang boleh menambah/mengubah konfigurasi tarif (BR-06)
      const resPostTariffOperator = await tariffConfigsPost(
        buildJsonRequest(
          'http://localhost/api/tariff-configs',
          'POST',
          {
            code: `TRF-FORBID-${runTag}`,
            name: 'Coba Ubah Tarif oleh Operator',
            serviceType: 'PIHAK_KETIGA',
            status: 'MENUNGGU_VALIDASI',
          },
          tokens.OPERATOR
        )
      );
      expect(resPostTariffOperator.status).toBe(403);

      const resRecapCs = await wasteDisposalsRecapGet(
        buildJsonRequest(
          'http://localhost/api/waste-disposals/recap',
          'GET',
          undefined,
          tokens.CS
        )
      );
      expect(resRecapCs.status).toBe(403);
    });
  });

  describe('TC-FR-032 (FR-LPK-06): Data Referensi Perusahaan Pihak Ketiga & Kendaraannya', () => {
    it('mengelola penambahan perusahaan pihak ketiga, pendaftaran kendaraan, penolakan duplikat, dan penonaktifan kendaraan', async () => {
      // 1. Tambah Perusahaan A & Perusahaan B oleh OPERATOR
      const compARes = await companiesPost(
        buildJsonRequest(
          'http://localhost/api/third-party-companies',
          'POST',
          {
            companyCode: `PTK-F3A-${runTag}`,
            name: `PT Mitra Sanitasi Sriwijaya (${runTag})`,
            contactPerson: 'Budi Santoso Contoh',
            phoneNumber: '0812-7700-1122',
            address: 'Kawasan Industri Gandus, Palembang',
          },
          tokens.OPERATOR
        )
      );
      expect(compARes.status).toBe(201);
      const compAJson = await compARes.json();
      companyAId = compAJson.data.id as string;
      cleanupCompanyIds.push(companyAId);
      expect(compAJson.data.companyCode).toBe(`PTK-F3A-${runTag}`);

      // Kode perusahaan ganda wajib ditolak 409
      const dupCompRes = await companiesPost(
        buildJsonRequest(
          'http://localhost/api/third-party-companies',
          'POST',
          {
            companyCode: `PTK-F3A-${runTag}`,
            name: 'Duplikat Perusahaan',
          },
          tokens.OPERATOR
        )
      );
      expect(dupCompRes.status).toBe(409);

      const compBRes = await companiesPost(
        buildJsonRequest(
          'http://localhost/api/third-party-companies',
          'POST',
          {
            companyCode: `PTK-F3B-${runTag}`,
            name: `CV Tirta Limbah Mandiri (${runTag})`,
            contactPerson: 'Siti Rahma Contoh',
            phoneNumber: '0813-8800-3344',
            address: 'Jl. Soekarno Hatta, Palembang',
          },
          tokens.ADMIN
        )
      );
      expect(compBRes.status).toBe(201);
      companyBId = (await compBRes.json()).data.id as string;
      cleanupCompanyIds.push(companyBId);

      // 2. Daftarkan kendaraan ke Perusahaan A dan Perusahaan B
      const vehA1Res = await companyVehiclesPost(
        buildJsonRequest(
          `http://localhost/api/third-party-companies/${companyAId}/vehicles`,
          'POST',
          {
            plateNumber: `bg 81${numericSuffix.slice(0, 2)} xa`,
            vehicleType: 'Truk Tangki Vakum 5000L',
            capacityLiter: 5000,
          },
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: companyAId }) }
      );
      expect(vehA1Res.status).toBe(201);
      const vehA1Json = await vehA1Res.json();
      vehicleA1Id = vehA1Json.data.id as string;
      cleanupVehicleIds.push(vehicleA1Id);
      expect(vehA1Json.data.plateNumber).toBe(
        `BG 81${numericSuffix.slice(0, 2)} XA`
      );

      // Plat nomor ganda pada perusahaan yang sama ditolak 409
      const dupVehRes = await companyVehiclesPost(
        buildJsonRequest(
          `http://localhost/api/third-party-companies/${companyAId}/vehicles`,
          'POST',
          {
            plateNumber: `BG 81${numericSuffix.slice(0, 2)} XA`,
            capacityLiter: 5000,
          },
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: companyAId }) }
      );
      expect(dupVehRes.status).toBe(409);

      // Kendaraan kedua untuk diuji penonaktifan (PATCH /api/company-vehicles/{id})
      const vehA2Res = await companyVehiclesPost(
        buildJsonRequest(
          `http://localhost/api/third-party-companies/${companyAId}/vehicles`,
          'POST',
          {
            plateNumber: `BG 82${numericSuffix.slice(0, 2)} XB`,
            vehicleType: 'Truk Tangki Cadangan',
            capacityLiter: 4000,
          },
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: companyAId }) }
      );
      expect(vehA2Res.status).toBe(201);
      vehicleA2InactiveId = (await vehA2Res.json()).data.id as string;
      cleanupVehicleIds.push(vehicleA2InactiveId);

      const patchVehRes = await companyVehiclePatch(
        buildJsonRequest(
          `http://localhost/api/company-vehicles/${vehicleA2InactiveId}`,
          'PATCH',
          {
            isActive: false,
            reason: 'Kendaraan sedang turun mesin dan tidak beroperasi.',
          },
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: vehicleA2InactiveId }) }
      );
      expect(patchVehRes.status).toBe(200);
      expect((await patchVehRes.json()).data.isActive).toBe(false);

      // Kendaraan Perusahaan B
      const vehB1Res = await companyVehiclesPost(
        buildJsonRequest(
          `http://localhost/api/third-party-companies/${companyBId}/vehicles`,
          'POST',
          {
            plateNumber: `BG 83${numericSuffix.slice(0, 2)} YC`,
            vehicleType: 'Truk Tangki Industri',
            capacityLiter: 6000,
          },
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: companyBId }) }
      );
      expect(vehB1Res.status).toBe(201);
      vehicleB1Id = (await vehB1Res.json()).data.id as string;
      cleanupVehicleIds.push(vehicleB1Id);

      // 3. Pastikan perusahaan & kendaraan langsung dapat dipilih/diambil via GET tanpa mengetik ulang
      const listCompRes = await companiesGet(
        buildJsonRequest(
          `http://localhost/api/third-party-companies?search=${encodeURIComponent(runTag)}`,
          'GET',
          undefined,
          tokens.OPERATOR
        )
      );
      expect(listCompRes.status).toBe(200);
      const listCompJson = await listCompRes.json();
      expect(listCompJson.totalItems).toBe(2);

      // PIMPINAN melihat nomor telepon narahubung tersamar
      const listCompPimpinanRes = await companiesGet(
        buildJsonRequest(
          `http://localhost/api/third-party-companies?search=${encodeURIComponent(`PTK-F3A-${runTag}`)}`,
          'GET',
          undefined,
          tokens.PIMPINAN
        )
      );
      const compPimpinanJson = await listCompPimpinanRes.json();
      expect(compPimpinanJson.data[0].phoneMasked).toBe(true);
      expect(compPimpinanJson.data[0].phoneNumber).toContain('****');

      const listVehRes = await companyVehiclesGet(
        buildJsonRequest(
          `http://localhost/api/third-party-companies/${companyAId}/vehicles?status=AKTIF`,
          'GET',
          undefined,
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: companyAId }) }
      );
      expect(listVehRes.status).toBe(200);
      const listVehJson = await listVehRes.json();
      expect(listVehJson.totalItems).toBe(1);
      expect(listVehJson.data[0].id).toBe(vehicleA1Id);
    });
  });

  describe('TC-FR-027 & Guardrail MENUNGGU_VALIDASI (FR-LPK-01, FR-LPK-02): Pencatatan Saat Tarif Belum Resmi', () => {
    it('tetap mencatat transaksi pembuangan dengan nominal null dan status MENUNGGU_VALIDASI serta menolak penerbitan kwitansi HTTP 422 sampai tarif resmi aktif', async () => {
      // Menolak kendaraan milik perusahaan lain (422) & kendaraan nonaktif (422)
      const mismatchVehRes = await wasteDisposalsPost(
        buildJsonRequest(
          'http://localhost/api/waste-disposals',
          'POST',
          {
            thirdPartyCompanyId: companyAId,
            companyVehicleId: vehicleB1Id,
            wasteTypeId: wasteTypeAId,
            volumeLiter: 5000,
          },
          tokens.OPERATOR
        )
      );
      expect(mismatchVehRes.status).toBe(422);

      const inactiveVehRes = await wasteDisposalsPost(
        buildJsonRequest(
          'http://localhost/api/waste-disposals',
          'POST',
          {
            thirdPartyCompanyId: companyAId,
            companyVehicleId: vehicleA2InactiveId,
            wasteTypeId: wasteTypeAId,
            volumeLiter: 4000,
          },
          tokens.OPERATOR
        )
      );
      expect(inactiveVehRes.status).toBe(422);

      // Catat pembuangan sah saat belum ada tarif AKTIF (masih MENUNGGU_VALIDASI)
      const waitingDispRes = await wasteDisposalsPost(
        buildJsonRequest(
          'http://localhost/api/waste-disposals',
          'POST',
          {
            thirdPartyCompanyId: companyAId,
            companyVehicleId: vehicleA1Id,
            wasteTypeId: wasteTypeAId,
            wasteOrigin: 'Hotel Contoh Palembang',
            volumeLiter: 4000,
            disposedAt: '2026-10-20T09:15:00.000+07:00',
            notes: 'Transaksi dicatat saat tarif resmi masih menunggu validasi',
          },
          tokens.OPERATOR
        )
      );
      expect(waitingDispRes.status).toBe(201);
      const waitingDispJson = await waitingDispRes.json();
      disposalWaitingValidationId = waitingDispJson.data.id as string;
      cleanupDisposalIds.push(disposalWaitingValidationId);

      expect(waitingDispJson.data.transactionCode).toMatch(/^LPK-2026-\d{4,}$/);
      expect(waitingDispJson.data.baseAmount).toBeNull();
      expect(waitingDispJson.data.taxAmount).toBeNull();
      expect(waitingDispJson.data.totalAmount).toBeNull();
      expect(waitingDispJson.data.tariffStatus).toBe('MENUNGGU_VALIDASI');
      expect(waitingDispJson.data.status).toBe('TERCATAT');
      expect(waitingDispJson.data.paymentStatus).toBe('BELUM_BAYAR');

      // Penerbitan kwitansi wajib ditolak HTTP 422 dengan pesan jelas
      const receiptBlockedRes = await wasteDisposalReceiptPost(
        buildJsonRequest(
          `http://localhost/api/waste-disposals/${disposalWaitingValidationId}/receipt`,
          'POST',
          {},
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: disposalWaitingValidationId }) }
      );
      expect(receiptBlockedRes.status).toBe(422);
      const receiptBlockedJson = await receiptBlockedRes.json();
      expect(receiptBlockedJson.code).toBe('TARIFF_AWAITING_VALIDATION');
      expect(receiptBlockedJson.message).toContain('MENUNGGU_VALIDASI');
    });
  });

  describe('TC-FR-028 & TC-BR-006 (FR-LPK-02, BR-06): Hitung Otomatis BigInt Rupiah & Larangan Petugas Mengubah Tarif', () => {
    it('menghitung tarif dasar dan pajak secara presisi dengan aritmetika BigInt tanpa float serta menolak override tarif manual oleh petugas', async () => {
      // 1. Uji unit kalkulator BigInt murni (PER_M3, PER_LITER, PER_TRANSAKSI)
      const calcPerM3 = calculateDisposalAmountsBigInt({
        baseAmount: 150_000n, // Rp150.000 per m3 (1.000 L)
        taxPercent: '11.0000',
        calculationBasis: 'PER_M3',
        volumeLiter: '5000', // 5 m3 -> dasar Rp750.000, pajak 11% = Rp82.500, total Rp832.500
      });
      expect(calcPerM3.baseAmount).toBe(750_000n);
      expect(calcPerM3.taxAmount).toBe(82_500n);
      expect(calcPerM3.totalAmount).toBe(832_500n);

      const calcPerLiter = calculateDisposalAmountsBigInt({
        baseAmount: 200n, // Rp200 per liter
        taxPercent: '10',
        calculationBasis: 'PER_LITER',
        volumeLiter: '4500.5', // 4500,5 * 200 = Rp900.100, pajak 10% = Rp90.010, total Rp990.110
      });
      expect(calcPerLiter.baseAmount).toBe(900_100n);
      expect(calcPerLiter.taxAmount).toBe(90_010n);
      expect(calcPerLiter.totalAmount).toBe(990_110n);

      // 2. Menolak pengaktifan tarif tanpa baseAmount (422)
      const invalidActiveTariffRes = await tariffConfigsPost(
        buildJsonRequest(
          'http://localhost/api/tariff-configs',
          'POST',
          {
            code: `TRF-INCOMPLETE-${runTag}`,
            name: 'Tarif Tanpa Nominal',
            serviceType: 'PIHAK_KETIGA',
            baseAmount: null,
            status: 'AKTIF',
          },
          tokens.ADMIN
        )
      );
      expect(invalidActiveTariffRes.status).toBe(422);

      // 3. ADMIN membuat tarif uji berstatus MENUNGGU_VALIDASI lalu mengaktifkannya dengan nilai uji
      const createTariffRes = await tariffConfigsPost(
        buildJsonRequest(
          'http://localhost/api/tariff-configs',
          'POST',
          {
            code: `TRF-F3-${runTag}`,
            name: `Tarif Uji Simulasi Fase 3 (${runTag})`,
            serviceType: 'PIHAK_KETIGA',
            calculationBasis: 'PER_M3',
            baseAmount: null,
            taxPercent: null,
            status: 'MENUNGGU_VALIDASI',
          },
          tokens.ADMIN
        )
      );
      expect(createTariffRes.status).toBe(201);
      activeTariffId = (await createTariffRes.json()).data.id as string;
      cleanupTariffIds.push(activeTariffId);

      // OPERATOR dilarang mengubah konfigurasi tarif melalui PATCH (403)
      const operatorPatchTariffRes = await tariffConfigPatch(
        buildJsonRequest(
          `http://localhost/api/tariff-configs/${activeTariffId}`,
          'PATCH',
          { baseAmount: 50000, status: 'AKTIF' },
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: activeTariffId }) }
      );
      expect(operatorPatchTariffRes.status).toBe(403);

      // ADMIN mengaktifkan tarif simulasi uji: Rp120.000 / m3 + pajak 11%
      const activateTariffRes = await tariffConfigPatch(
        buildJsonRequest(
          `http://localhost/api/tariff-configs/${activeTariffId}`,
          'PATCH',
          {
            calculationBasis: 'PER_M3',
            baseAmount: 120000,
            taxPercent: 11,
            status: 'AKTIF',
            sourceDocument: `Simulasi Uji Vitest Fase 3 (${runTag})`,
          },
          tokens.ADMIN
        ),
        { params: Promise.resolve({ id: activeTariffId }) }
      );
      expect(activateTariffRes.status).toBe(200);
      const activeTariffJson = await activateTariffRes.json();
      expect(activeTariffJson.data.status).toBe('AKTIF');
      expect(activeTariffJson.data.baseAmount).toBe(120000);

      const listTariffsRes = await tariffConfigsGet(
        buildJsonRequest(
          `http://localhost/api/tariff-configs?status=AKTIF&serviceType=PIHAK_KETIGA`,
          'GET',
          undefined,
          tokens.PENGAWAS
        )
      );
      expect(listTariffsRes.status).toBe(200);

      // 4. BR-06: OPERATOR mencoba mengirim nilai tarif/totalAmount manual pada transaksi -> wajib ditolak 422!
      const overrideAttemptRes = await wasteDisposalsPost(
        buildJsonRequest(
          'http://localhost/api/waste-disposals',
          'POST',
          {
            thirdPartyCompanyId: companyAId,
            companyVehicleId: vehicleA1Id,
            wasteTypeId: wasteTypeAId,
            volumeLiter: 5000,
            baseAmount: 10000,
            totalAmount: 10000,
          },
          tokens.OPERATOR
        )
      );
      expect(overrideAttemptRes.status).toBe(422);
      expect((await overrideAttemptRes.json()).code).toBe(
        'TARIFF_OVERRIDE_FORBIDDEN'
      );

      // 5. Pencatatan 4 transaksi pada jendela tanggal uji 2026-11-14 & 2026-11-15:
      // Transaksi 1 (Company A, Waste A, 5.000 L = 5 m3 -> base 600.000, tax 66.000, total 666.000) -> akan LUNAS
      const disp1Res = await wasteDisposalsPost(
        buildJsonRequest(
          'http://localhost/api/waste-disposals',
          'POST',
          {
            thirdPartyCompanyId: companyAId,
            companyVehicleId: vehicleA1Id,
            wasteTypeId: wasteTypeAId,
            wasteOrigin: 'Kawasan Komersial Sudirman',
            volumeLiter: 5000,
            disposedAt: `${testDateDay1}T08:30:00.000+07:00`,
            notes: `Transaksi uji lunas A (${runTag})`,
          },
          tokens.OPERATOR
        )
      );
      expect(disp1Res.status).toBe(201);
      const disp1Json = await disp1Res.json();
      disposalPaidAId = disp1Json.data.id as string;
      cleanupDisposalIds.push(disposalPaidAId);
      expect(disp1Json.data.baseAmount).toBe(600000);
      expect(disp1Json.data.taxAmount).toBe(66000);
      expect(disp1Json.data.totalAmount).toBe(666000);

      // Transaksi 2 (Company B, Waste B, 2.500 L = 2,5 m3 -> base 300.000, tax 33.000, total 333.000) -> akan LUNAS
      const disp2Res = await wasteDisposalsPost(
        buildJsonRequest(
          'http://localhost/api/waste-disposals',
          'POST',
          {
            thirdPartyCompanyId: companyBId,
            companyVehicleId: vehicleB1Id,
            wasteTypeId: wasteTypeBId,
            wasteOrigin: 'Pabrik Pengolahan Makanan Contoh',
            volumeLiter: 2500,
            disposedAt: `${testDateDay1}T11:00:00.000+07:00`,
            notes: `Transaksi uji lunas B (${runTag})`,
          },
          tokens.OPERATOR
        )
      );
      expect(disp2Res.status).toBe(201);
      const disp2Json = await disp2Res.json();
      disposalPaidBId = disp2Json.data.id as string;
      cleanupDisposalIds.push(disposalPaidBId);
      expect(disp2Json.data.baseAmount).toBe(300000);
      expect(disp2Json.data.taxAmount).toBe(33000);
      expect(disp2Json.data.totalAmount).toBe(333000);

      // Transaksi 3 (Company A, Waste B, 3.000 L = 3 m3 -> base 360.000, tax 39.600, total 399.600) -> BELUM_BAYAR (tanpa kwitansi)
      const disp3Res = await wasteDisposalsPost(
        buildJsonRequest(
          'http://localhost/api/waste-disposals',
          'POST',
          {
            thirdPartyCompanyId: companyAId,
            companyVehicleId: vehicleA1Id,
            wasteTypeId: wasteTypeBId,
            wasteOrigin: 'Gedung Perkantoran Contoh',
            volumeLiter: 3000,
            disposedAt: `${testDateDay2}T09:00:00.000+07:00`,
            notes: `Transaksi uji belum bayar (${runTag})`,
          },
          tokens.OPERATOR
        )
      );
      expect(disp3Res.status).toBe(201);
      const disp3Json = await disp3Res.json();
      disposalUnpaidId = disp3Json.data.id as string;
      cleanupDisposalIds.push(disposalUnpaidId);
      expect(disp3Json.data.baseAmount).toBe(360000);
      expect(disp3Json.data.taxAmount).toBe(39600);
      expect(disp3Json.data.totalAmount).toBe(399600);

      // Transaksi 4 (Company B, Waste A, 6.000 L = 6 m3 -> total 799.200) -> akan terbit kwitansi lalu DIBATALKAN
      const disp4Res = await wasteDisposalsPost(
        buildJsonRequest(
          'http://localhost/api/waste-disposals',
          'POST',
          {
            thirdPartyCompanyId: companyBId,
            companyVehicleId: vehicleB1Id,
            wasteTypeId: wasteTypeAId,
            wasteOrigin: 'Pusat Perbelanjaan Contoh',
            volumeLiter: 6000,
            disposedAt: `${testDateDay2}T14:00:00.000+07:00`,
            notes: `Transaksi uji pembatalan (${runTag})`,
          },
          tokens.OPERATOR
        )
      );
      expect(disp4Res.status).toBe(201);
      disposalToCancelWithReceiptId = (await disp4Res.json()).data.id as string;
      cleanupDisposalIds.push(disposalToCancelWithReceiptId);

      // Verifikasi GET /api/waste-disposals/{id}
      const detailRes = await wasteDisposalDetailGet(
        buildJsonRequest(
          `http://localhost/api/waste-disposals/${disposalPaidAId}`,
          'GET',
          undefined,
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: disposalPaidAId }) }
      );
      expect(detailRes.status).toBe(200);
      const detailJson = await detailRes.json();
      expect(detailJson.data.id).toBe(disposalPaidAId);
      expect(detailJson.data.totalAmount).toBe(666000);
    });
  });

  describe('TC-NFR-011, TC-FR-029 & TC-BR-007 (FR-LPK-03, BR-07, NFR-11): Rollback Atomik, Penomoran Kwitansi Anti-Ganda & Cetak Ulang SALINAN', () => {
    it('me-rollback penuh perubahan status pembuangan bila penerbitan kwitansi gagal di tengah transaksi tanpa meninggalkan kwitansi yatim (TC-NFR-011)', async () => {
      const operatorActor = {
        id: userIds.OPERATOR,
        username: 'operator.contoh',
        fullName: 'Operator IPAL Contoh',
        email: 'operator.contoh@contoh.internal',
        roleCode: 'OPERATOR' as const,
        isActive: true,
        lastLoginAt: null,
      };

      await expect(
        issueWasteDisposalReceipt(
          operatorActor,
          disposalPaidAId,
          { ipAddress: '127.0.0.1', userAgent: 'Vitest-NFR011' },
          {
            beforeCommitTestHook: async (tx) => {
              // Pastikan di dalam transaksi status sempat diubah ke LUNAS/SELESAI sebelum error disimulasikan
              const midState = await tx.wasteDisposals.findUniqueOrThrow({
                where: { id: disposalPaidAId },
                select: { paymentStatus: true, status: true },
              });
              expect(midState.paymentStatus).toBe('LUNAS');
              expect(midState.status).toBe('SELESAI');
              throw new Error('SIMULATED_MID_RECEIPT_FAILURE');
            },
          }
        )
      ).rejects.toThrow('SIMULATED_MID_RECEIPT_FAILURE');

      // Verifikasi rollback penuh SQL Server: status kembali BELUM_BAYAR / TERCATAT dan 0 kwitansi yatim!
      const afterRollback = await prisma.wasteDisposals.findUniqueOrThrow({
        where: { id: disposalPaidAId },
        select: {
          paymentStatus: true,
          status: true,
          receiptsWasteDisposalId: { select: { id: true } },
        },
      });
      expect(afterRollback.paymentStatus).toBe('BELUM_BAYAR');
      expect(afterRollback.status).toBe('TERCATAT');
      expect(afterRollback.receiptsWasteDisposalId.length).toBe(0);
    });

    it('menerbitkan nomor kwitansi berurutan tanpa ganda meski dipanggil bersamaan (concurrent), menolak penerbitan ganda, dan menandai cetak ulang sebagai SALINAN (TC-FR-029 & TC-BR-007)', async () => {
      // 1. Terbitkan kwitansi secara bersamaan (Promise.all) untuk 2 transaksi berbeda -> menguji kunci atomik sp_getapplock
      const [recResA, recResCancelTarget] = await Promise.all([
        wasteDisposalReceiptPost(
          buildJsonRequest(
            `http://localhost/api/waste-disposals/${disposalPaidAId}/receipt`,
            'POST',
            {},
            tokens.OPERATOR
          ),
          { params: Promise.resolve({ id: disposalPaidAId }) }
        ),
        wasteDisposalReceiptPost(
          buildJsonRequest(
            `http://localhost/api/waste-disposals/${disposalToCancelWithReceiptId}/receipt`,
            'POST',
            {},
            tokens.OPERATOR
          ),
          { params: Promise.resolve({ id: disposalToCancelWithReceiptId }) }
        ),
      ]);

      expect(recResA.status).toBe(201);
      expect(recResCancelTarget.status).toBe(201);

      const recJsonA = await recResA.json();
      const recJsonCancelTarget = await recResCancelTarget.json();

      receiptPaidAId = recJsonA.data.id as string;
      receiptPaidANumber = recJsonA.data.receiptNumber as string;
      receiptToCancelId = recJsonCancelTarget.data.id as string;
      cancelledReceiptNumber = recJsonCancelTarget.data.receiptNumber as string;

      expect(receiptPaidANumber).toMatch(/^KW-\d{4}-\d{4,}$/);
      expect(cancelledReceiptNumber).toMatch(/^KW-\d{4}-\d{4,}$/);
      expect(receiptPaidANumber).not.toBe(cancelledReceiptNumber);

      // Cetakan perdana saat terbit memiliki reprintCount = 0, copyLabel = ASLI, dan label CONTOH - MENUNGGU VALIDASI
      expect(recJsonA.data.reprintCount).toBe(0);
      expect(recJsonA.data.isCopy).toBe(false);
      expect(recJsonA.data.copyLabel).toBe('ASLI');
      expect(recJsonA.data.templateNotice).toBe('CONTOH - MENUNGGU VALIDASI');
      expect(recJsonA.data.totalAmount).toBe(666000);
      expect(recJsonA.data.wasteDisposalRel.paymentStatus).toBe('LUNAS');
      expect(recJsonA.data.wasteDisposalRel.status).toBe('SELESAI');

      // 2. Penerbitan kwitansi kedua pada transaksi yang sudah punya kwitansi AKTIF wajib ditolak 409
      const dupReceiptRes = await wasteDisposalReceiptPost(
        buildJsonRequest(
          `http://localhost/api/waste-disposals/${disposalPaidAId}/receipt`,
          'POST',
          {},
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: disposalPaidAId }) }
      );
      expect(dupReceiptRes.status).toBe(409);

      // 3. Cetak ulang via GET /api/receipts/{id}/print menginkremen reprintCount dan menandai SALINAN
      const reprint1Res = await receiptPrintGet(
        buildJsonRequest(
          `http://localhost/api/receipts/${receiptPaidAId}/print`,
          'GET',
          undefined,
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: receiptPaidAId }) }
      );
      expect(reprint1Res.status).toBe(200);
      const reprint1Json = await reprint1Res.json();
      expect(reprint1Json.data.receiptNumber).toBe(receiptPaidANumber);
      expect(reprint1Json.data.reprintCount).toBe(1);
      expect(reprint1Json.data.isCopy).toBe(true);
      expect(reprint1Json.data.copyLabel).toBe('SALINAN');
      expect(reprint1Json.data.templateNotice).toBe(
        'CONTOH - MENUNGGU VALIDASI'
      );

      const reprint2Res = await receiptPrintGet(
        buildJsonRequest(
          `http://localhost/api/receipts/${receiptPaidAId}/print`,
          'GET',
          undefined,
          tokens.PENGAWAS
        ),
        { params: Promise.resolve({ id: receiptPaidAId }) }
      );
      expect(reprint2Res.status).toBe(200);
      expect((await reprint2Res.json()).data.reprintCount).toBe(2);
    });
  });

  describe('TC-FR-030 (FR-LPK-04, BR-07, BR-12): Pembatalan Transaksi & Kwitansi Beralasan dengan Persetujuan Pengawas', () => {
    it('menolak pembatalan tanpa alasan atau tanpa persetujuan PENGAWAS, mencatat pembatalan pada audit_logs, dan tidak memakai ulang nomor kwitansi yang dibatalkan', async () => {
      // 1. Tanpa alasan memadai (< 5 karakter) -> 400
      const shortReasonRes = await wasteDisposalCancelPost(
        buildJsonRequest(
          `http://localhost/api/waste-disposals/${disposalToCancelWithReceiptId}/cancel`,
          'POST',
          {
            reason: 'abc',
            approvedBy: userIds.PENGAWAS,
          },
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: disposalToCancelWithReceiptId }) }
      );
      expect(shortReasonRes.status).toBe(400);

      // 2. Tanpa approvedBy -> 400
      const missingApproverRes = await wasteDisposalCancelPost(
        buildJsonRequest(
          `http://localhost/api/waste-disposals/${disposalToCancelWithReceiptId}/cancel`,
          'POST',
          {
            reason: 'Salah input volume truk tangki pihak ketiga.',
          },
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: disposalToCancelWithReceiptId }) }
      );
      expect(missingApproverRes.status).toBe(400);

      // 3. approvedBy bukan berperan PENGAWAS (mis. CS) -> 422
      const wrongRoleApproverRes = await wasteDisposalCancelPost(
        buildJsonRequest(
          `http://localhost/api/waste-disposals/${disposalToCancelWithReceiptId}/cancel`,
          'POST',
          {
            reason: 'Salah input volume truk tangki pihak ketiga.',
            approvedBy: userIds.CS,
          },
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: disposalToCancelWithReceiptId }) }
      );
      expect(wrongRoleApproverRes.status).toBe(422);
      expect((await wrongRoleApproverRes.json()).code).toBe(
        'SUPERVISOR_APPROVAL_REQUIRED'
      );

      // 4. Pembatalan sah oleh OPERATOR dengan persetujuan PENGAWAS
      const validCancelRes = await wasteDisposalCancelPost(
        buildJsonRequest(
          `http://localhost/api/waste-disposals/${disposalToCancelWithReceiptId}/cancel`,
          'POST',
          {
            reason:
              'Kesalahan pencatatan plat nomor dan volume truk; dibuatkan transaksi koreksi.',
            approvedBy: userIds.PENGAWAS,
          },
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: disposalToCancelWithReceiptId }) }
      );
      expect(validCancelRes.status).toBe(200);
      const validCancelJson = await validCancelRes.json();
      expect(validCancelJson.data.status).toBe('BATAL');
      expect(validCancelJson.data.paymentStatus).toBe('BATAL');
      expect(validCancelJson.data.cancelApprovedBy).toBe(userIds.PENGAWAS);
      expect(validCancelJson.data.activeReceipt).toBeNull();

      // Kwitansi tetap tersimpan di DB dengan status BATAL beserta alasan & nomor aslinya (BR-07 & BR-12)
      const cancelledReceiptInDb = await prisma.receipts.findUniqueOrThrow({
        where: { id: receiptToCancelId },
      });
      expect(cancelledReceiptInDb.status).toBe('BATAL');
      expect(cancelledReceiptInDb.receiptNumber).toBe(cancelledReceiptNumber);
      expect(cancelledReceiptInDb.cancelApprovedBy).toBe(userIds.PENGAWAS);

      // Cetak ulang pada kwitansi BATAL ditolak 422
      const printCancelledRes = await receiptPrintGet(
        buildJsonRequest(
          `http://localhost/api/receipts/${receiptToCancelId}/print`,
          'GET',
          undefined,
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: receiptToCancelId }) }
      );
      expect(printCancelledRes.status).toBe(422);

      // Audit log VOID tercatat untuk WASTE_DISPOSAL dan RECEIPT
      const [disposalVoidAudit, receiptVoidAudit] = await Promise.all([
        prisma.auditLogs.findFirst({
          where: {
            entityType: 'WASTE_DISPOSAL',
            entityId: disposalToCancelWithReceiptId,
            action: 'VOID',
          },
        }),
        prisma.auditLogs.findFirst({
          where: {
            entityType: 'RECEIPT',
            entityId: receiptToCancelId,
            action: 'VOID',
          },
        }),
      ]);
      expect(disposalVoidAudit).not.toBeNull();
      expect(receiptVoidAudit).not.toBeNull();

      // 5. Terbitkan kwitansi baru pada disposalPaidBId -> nomor kwitansi baru TIDAK BOLEH memakai ulang nomor kwitansi BATAL (BR-07)!
      const recResB = await wasteDisposalReceiptPost(
        buildJsonRequest(
          `http://localhost/api/waste-disposals/${disposalPaidBId}/receipt`,
          'POST',
          {},
          tokens.OPERATOR
        ),
        { params: Promise.resolve({ id: disposalPaidBId }) }
      );
      expect(recResB.status).toBe(201);
      const recJsonB = await recResB.json();
      expect(recJsonB.data.receiptNumber).not.toBe(cancelledReceiptNumber);
      expect(recJsonB.data.receiptNumber > cancelledReceiptNumber).toBe(true);
    });
  });

  describe('TC-FR-031 & TC-FR-010 (FR-LPK-05, FR-DASH-04): Rekap Harian/Bulanan & Kesesuaian Angka Dashboard', () => {
    it('menyajikan rekap harian, bulanan, perusahaan, dan jenis limbah yang mengecualikan transaksi BATAL serta sama persis dengan metrik GET /api/dashboard/summary pada periode yang sama', async () => {
      // Pada periode 2026-11-14 s.d. 2026-11-15 kita membuat 4 transaksi:
      // 1. disposalPaidAId (2026-11-14, Company A, Waste A, 5.000 L, LUNAS kwitansi Rp666.000)
      // 2. disposalPaidBId (2026-11-14, Company B, Waste B, 2.500 L, LUNAS kwitansi Rp333.000)
      // 3. disposalUnpaidId (2026-11-15, Company A, Waste B, 3.000 L, BELUM_BAYAR tagihan Rp399.600)
      // 4. disposalToCancelWithReceiptId (2026-11-15, Company B, Waste A, 6.000 L, BATAL Rp799.200) -> WAJIB DIKECUALIKAN!
      // Ekspektasi transaksi sah = 3, volume = 10.500 L, kwitansi aktif = 2, penerimaan kwitansi = Rp999.000!

      const [recapRes, dashSummaryRes] = await Promise.all([
        wasteDisposalsRecapGet(
          buildJsonRequest(
            `http://localhost/api/waste-disposals/recap?dateFrom=${testDateDay1}&dateTo=${testDateDay2}`,
            'GET',
            undefined,
            tokens.PIMPINAN
          )
        ),
        dashboardSummaryGet(
          buildJsonRequest(
            `http://localhost/api/dashboard/summary?dateFrom=${testDateDay1}&dateTo=${testDateDay2}`,
            'GET',
            undefined,
            tokens.PIMPINAN
          )
        ),
      ]);

      expect(recapRes.status).toBe(200);
      expect(dashSummaryRes.status).toBe(200);

      const recapJson = await recapRes.json();
      const dashJson = await dashSummaryRes.json();

      // Verifikasi eksklusi transaksi BATAL dan akurasi total rekap (TC-FR-031)
      expect(recapJson.data.totals.transactionCount).toBe(3);
      expect(recapJson.data.totals.totalVolumeLiter).toBe(10500);
      expect(recapJson.data.totals.activeReceiptCount).toBe(2);
      expect(recapJson.data.totals.totalRevenueAmount).toBe(999000);
      expect(recapJson.data.totals.unpaidCount).toBe(1);
      expect(recapJson.data.totals.totalBilledAmount).toBe(1398600);

      // Verifikasi rekap harian (2 hari: 2026-11-14 = Rp999.000 dari 2 transaksi, 2026-11-15 = Rp0 dari 1 transaksi belum bayar)
      const day1Row = recapJson.data.dailyRecap.find(
        (d: { date: string }) => d.date === testDateDay1
      );
      const day2Row = recapJson.data.dailyRecap.find(
        (d: { date: string }) => d.date === testDateDay2
      );
      expect(day1Row).toBeDefined();
      expect(day1Row.transactionCount).toBe(2);
      expect(day1Row.totalRevenueAmount).toBe(999000);
      expect(day2Row).toBeDefined();
      expect(day2Row.transactionCount).toBe(1);
      expect(day2Row.totalRevenueAmount).toBe(0);

      // Verifikasi rekap bulanan (2026-11)
      const monthRow = recapJson.data.monthlyRecap.find(
        (m: { month: string }) => m.month === testMonthPrefix
      );
      expect(monthRow).toBeDefined();
      expect(monthRow.transactionCount).toBe(3);
      expect(monthRow.totalVolumeLiter).toBe(10500);
      expect(monthRow.totalRevenueAmount).toBe(999000);

      // Verifikasi rekap menurut perusahaan (Company A: 2 transaksi 8.000 L Rp666.000; Company B: 1 transaksi sah 2.500 L Rp333.000)
      const compARecap = recapJson.data.byCompany.find(
        (c: { companyId: string }) => c.companyId === companyAId
      );
      const compBRecap = recapJson.data.byCompany.find(
        (c: { companyId: string }) => c.companyId === companyBId
      );
      expect(compARecap.transactionCount).toBe(2);
      expect(compARecap.totalVolumeLiter).toBe(8000);
      expect(compARecap.totalRevenueAmount).toBe(666000);
      expect(compBRecap.transactionCount).toBe(1);
      expect(compBRecap.totalVolumeLiter).toBe(2500);
      expect(compBRecap.totalRevenueAmount).toBe(333000);

      // Verifikasi rekap menurut jenis limbah (Waste A: 1 transaksi sah 5.000 L Rp666.000; Waste B: 2 transaksi sah 5.500 L Rp333.000)
      const wtARecap = recapJson.data.byWasteType.find(
        (w: { wasteTypeId: string }) => w.wasteTypeId === wasteTypeAId
      );
      const wtBRecap = recapJson.data.byWasteType.find(
        (w: { wasteTypeId: string }) => w.wasteTypeId === wasteTypeBId
      );
      expect(wtARecap.transactionCount).toBe(1);
      expect(wtARecap.totalVolumeLiter).toBe(5000);
      expect(wtARecap.totalRevenueAmount).toBe(666000);
      expect(wtBRecap.transactionCount).toBe(2);
      expect(wtBRecap.totalVolumeLiter).toBe(5500);
      expect(wtBRecap.totalRevenueAmount).toBe(333000);

      // Verifikasi TC-FR-010 (FR-DASH-04): Angka Dashboard SAMA PERSIS dengan angka Rekap pada periode yang sama!
      expect(dashJson.data.wasteDisposals.transactionCount).toBe(
        recapJson.data.totals.transactionCount
      );
      expect(dashJson.data.wasteDisposals.totalVolumeLiter).toBe(
        recapJson.data.totals.totalVolumeLiter
      );
      expect(dashJson.data.wasteDisposals.activeReceiptCount).toBe(
        recapJson.data.totals.activeReceiptCount
      );
      expect(dashJson.data.wasteDisposals.totalRevenueAmount).toBe(
        recapJson.data.totals.totalRevenueAmount
      );
    });
  });
});
