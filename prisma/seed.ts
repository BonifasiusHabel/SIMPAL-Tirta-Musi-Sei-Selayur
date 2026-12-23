import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface SeedJson {
  users: Array<{
    username: string;
    full_name: string;
    email: string | null;
    role_code: string;
  }>;
  service_areas: Array<{
    code: string;
    name: string;
    description?: string | null;
  }>;
  vehicle_fleets: Array<{
    code: string;
    plate_number: string;
    vehicle_type?: string | null;
    capacity_liter?: number | null;
    status: string;
  }>;
  waste_types: Array<{
    code: string;
    name: string;
    description?: string | null;
  }>;
  complaint_categories: Array<{
    code: string;
    name: string;
    default_priority: string;
    sla_hours: number | null;
  }>;
  tariff_configs: Array<{
    code: string;
    name: string;
    service_type: string;
    base_amount: number | null;
    tax_percent: number | null;
    status: string;
  }>;
  customers: Array<{
    customer_code: string;
    full_name: string;
    identity_number: string | null;
    phone_number: string | null;
    address: string;
    customer_status: string;
    latitude: number | null;
    longitude: number | null;
  }>;
  third_party_companies: Array<{
    company_code: string;
    name: string;
    contact_person?: string | null;
    phone_number?: string | null;
  }>;
  company_vehicles: Array<{
    company_code: string;
    plate_number: string;
    vehicle_type?: string | null;
    capacity_liter?: number | null;
  }>;
  assets: Array<{
    asset_code: string;
    name: string;
    source_system: string;
    status: string;
  }>;
  scada_points: Array<{
    point_code: string;
    parameter_name: string;
    unit: string | null;
    min_normal_value: number | null;
    max_normal_value: number | null;
  }>;
  manholes: Array<{
    manhole_code: string;
    latitude: number | null;
    longitude: number | null;
    condition_status: string;
    update_status: string;
    source_system: string;
  }>;
}

export const DEFAULT_CONTOH_PASSWORD =
  process.env.SEED_CONTOH_PASSWORD ?? 'ContohIpal2026!';

async function main() {
  const seedFilePath = path.resolve(process.cwd(), 'seed-data-contoh.json');
  const raw = fs.readFileSync(seedFilePath, 'utf-8');
  const seedData = JSON.parse(raw) as SeedJson;

  const defaultPasswordHash = await bcrypt.hash(DEFAULT_CONTOH_PASSWORD, 10);

  // 1. Seed 7 pengguna contoh (termasuk 2 akun email: null untuk verifikasi filtered unique index)
  let adminUserId: string | null = null;
  for (const u of seedData.users) {
    const user = await prisma.users.upsert({
      where: { username: u.username },
      update: {
        fullName: u.full_name,
        email: u.email,
        roleCode: u.role_code,
        isActive: true,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
      create: {
        username: u.username,
        fullName: u.full_name,
        email: u.email,
        passwordHash: defaultPasswordHash,
        roleCode: u.role_code,
        isActive: true,
      },
      select: { id: true, username: true, roleCode: true },
    });

    if (user.roleCode === 'ADMIN' && !adminUserId) {
      adminUserId = user.id;
    }
  }

  // 2. Seed wilayah layanan referensi
  let defaultServiceAreaId: string | null = null;
  for (const sa of seedData.service_areas) {
    const area = await prisma.serviceAreas.upsert({
      where: { code: sa.code },
      update: {
        name: sa.name,
        description: sa.description ?? null,
        isActive: true,
      },
      create: {
        code: sa.code,
        name: sa.name,
        description: sa.description ?? null,
        isActive: true,
      },
    });
    if (!defaultServiceAreaId) {
      defaultServiceAreaId = area.id;
    }
  }

  // 3. Seed armada penyedotan referensi
  for (const vf of seedData.vehicle_fleets) {
    await prisma.vehicleFleets.upsert({
      where: { code: vf.code },
      update: {
        plateNumber: vf.plate_number,
        vehicleType: vf.vehicle_type ?? null,
        capacityLiter: vf.capacity_liter ?? null,
        status: vf.status,
        isActive: true,
      },
      create: {
        code: vf.code,
        plateNumber: vf.plate_number,
        vehicleType: vf.vehicle_type ?? null,
        capacityLiter: vf.capacity_liter ?? null,
        status: vf.status,
        isActive: true,
      },
    });
  }

  // 4. Seed jenis limbah referensi
  for (const wt of seedData.waste_types) {
    await prisma.wasteTypes.upsert({
      where: { code: wt.code },
      update: {
        name: wt.name,
        description: wt.description ?? null,
        isActive: true,
      },
      create: {
        code: wt.code,
        name: wt.name,
        description: wt.description ?? null,
        isActive: true,
      },
    });
  }

  // 5. Seed kategori keluhan referensi (sla_hours: null menunggu validasi)
  for (const cc of seedData.complaint_categories) {
    await prisma.complaintCategories.upsert({
      where: { code: cc.code },
      update: {
        name: cc.name,
        defaultPriority: cc.default_priority,
        slaHours: cc.sla_hours,
        isActive: true,
      },
      create: {
        code: cc.code,
        name: cc.name,
        defaultPriority: cc.default_priority,
        slaHours: cc.sla_hours,
        isActive: true,
      },
    });
  }

  // 6. Seed konfigurasi tarif berstatus MENUNGGU_VALIDASI (tanpa mengarang angka tarif/pajak)
  for (const tc of seedData.tariff_configs) {
    await prisma.tariffConfigs.upsert({
      where: { code: tc.code },
      update: {
        name: tc.name,
        serviceType: tc.service_type,
        baseAmount: tc.base_amount !== null ? BigInt(tc.base_amount) : null,
        taxPercent: tc.tax_percent,
        status: tc.status,
      },
      create: {
        code: tc.code,
        name: tc.name,
        serviceType: tc.service_type,
        baseAmount: tc.base_amount !== null ? BigInt(tc.base_amount) : null,
        taxPercent: tc.tax_percent,
        status: tc.status,
        createdBy: adminUserId,
      },
    });
  }

  // 7. Seed pengaturan sistem awal berstatus menunggu validasi (tanpa nilai karangan)
  const initialSettings = [
    {
      settingKey: 'l2t_periodic_months',
      settingValue: null,
      description: 'Periode penyedotan berkala L2T dalam bulan (MENUNGGU_VALIDASI wawancara A-08)',
    },
    {
      settingKey: 'maintenance_announcement',
      settingValue: null,
      description: 'Pengumuman jadwal pemeliharaan terencana pada spanduk aplikasi (NFR-06)',
    },
  ];

  for (const st of initialSettings) {
    await prisma.systemSettings.upsert({
      where: { settingKey: st.settingKey },
      update: {
        description: st.description,
      },
      create: {
        settingKey: st.settingKey,
        settingValue: st.settingValue,
        description: st.description,
        updatedBy: adminUserId,
      },
    });
  }

  // 8. Seed pelanggan contoh + sinkronisasi kolom geography via $executeRaw
  for (const c of seedData.customers) {
    await prisma.$transaction(async (tx) => {
      const customer = await tx.customers.upsert({
        where: { customerCode: c.customer_code },
        update: {
          fullName: c.full_name,
          identityNumber: c.identity_number,
          phoneNumber: c.phone_number,
          address: c.address,
          customerStatus: c.customer_status,
          latitude: c.latitude,
          longitude: c.longitude,
          serviceAreaId: defaultServiceAreaId,
          isActive: true,
        },
        create: {
          customerCode: c.customer_code,
          fullName: c.full_name,
          identityNumber: c.identity_number,
          phoneNumber: c.phone_number,
          address: c.address,
          customerStatus: c.customer_status,
          latitude: c.latitude,
          longitude: c.longitude,
          serviceAreaId: defaultServiceAreaId,
          isActive: true,
          createdBy: adminUserId,
        },
      });

      if (c.latitude !== null && c.longitude !== null) {
        await tx.$executeRaw`
          UPDATE dbo.customers
          SET location = geography::Point(CAST(${c.latitude} AS float), CAST(${c.longitude} AS float), 4326)
          WHERE id = CAST(${customer.id} AS uniqueidentifier)
        `;
      }
    });
  }

  // 9. Seed perusahaan pihak ketiga & kendaraannya
  const companyMap = new Map<string, string>();
  for (const comp of seedData.third_party_companies) {
    const saved = await prisma.thirdPartyCompanies.upsert({
      where: { companyCode: comp.company_code },
      update: {
        name: comp.name,
        contactPerson: comp.contact_person ?? null,
        phoneNumber: comp.phone_number ?? null,
        isActive: true,
      },
      create: {
        companyCode: comp.company_code,
        name: comp.name,
        contactPerson: comp.contact_person ?? null,
        phoneNumber: comp.phone_number ?? null,
        isActive: true,
      },
    });
    companyMap.set(comp.company_code, saved.id);
  }

  for (const cv of seedData.company_vehicles) {
    const thirdPartyCompanyId = companyMap.get(cv.company_code);
    if (!thirdPartyCompanyId) continue;

    const existing = await prisma.companyVehicles.findFirst({
      where: {
        thirdPartyCompanyId,
        plateNumber: cv.plate_number,
      },
    });

    if (existing) {
      await prisma.companyVehicles.update({
        where: { id: existing.id },
        data: {
          vehicleType: cv.vehicle_type ?? null,
          capacityLiter: cv.capacity_liter ?? null,
          isActive: true,
        },
      });
    } else {
      await prisma.companyVehicles.create({
        data: {
          thirdPartyCompanyId,
          plateNumber: cv.plate_number,
          vehicleType: cv.vehicle_type ?? null,
          capacityLiter: cv.capacity_liter ?? null,
          isActive: true,
        },
      });
    }
  }

  // 10. Seed aset & titik ukur SCADA contoh (parameter kosong menunggu operator)
  let defaultAssetId: string | null = null;
  for (const a of seedData.assets) {
    const asset = await prisma.assets.upsert({
      where: { assetCode: a.asset_code },
      update: {
        name: a.name,
        sourceSystem: a.source_system,
        status: a.status,
        isActive: true,
      },
      create: {
        assetCode: a.asset_code,
        name: a.name,
        sourceSystem: a.source_system,
        status: a.status,
        isActive: true,
      },
    });
    if (!defaultAssetId) {
      defaultAssetId = asset.id;
    }
  }

  for (const sp of seedData.scada_points) {
    await prisma.scadaPoints.upsert({
      where: { pointCode: sp.point_code },
      update: {
        parameterName: sp.parameter_name,
        unit: sp.unit,
        minNormalValue: sp.min_normal_value,
        maxNormalValue: sp.max_normal_value,
        assetId: defaultAssetId,
        isActive: true,
      },
      create: {
        pointCode: sp.point_code,
        parameterName: sp.parameter_name,
        unit: sp.unit,
        minNormalValue: sp.min_normal_value,
        maxNormalValue: sp.max_normal_value,
        assetId: defaultAssetId,
        isActive: true,
      },
    });
  }

  // 11. Seed manhole contoh + sinkronisasi kolom geography via $executeRaw
  for (const mh of seedData.manholes) {
    await prisma.$transaction(async (tx) => {
      const manhole = await tx.manholes.upsert({
        where: { manholeCode: mh.manhole_code },
        update: {
          latitude: mh.latitude,
          longitude: mh.longitude,
          conditionStatus: mh.condition_status,
          updateStatus: mh.update_status,
          sourceSystem: mh.source_system,
          serviceAreaId: defaultServiceAreaId,
        },
        create: {
          manholeCode: mh.manhole_code,
          latitude: mh.latitude,
          longitude: mh.longitude,
          conditionStatus: mh.condition_status,
          updateStatus: mh.update_status,
          sourceSystem: mh.source_system,
          serviceAreaId: defaultServiceAreaId,
          updatedBy: adminUserId,
        },
      });

      if (mh.latitude !== null && mh.longitude !== null) {
        await tx.$executeRaw`
          UPDATE dbo.manholes
          SET location = geography::Point(CAST(${mh.latitude} AS float), CAST(${mh.longitude} AS float), 4326)
          WHERE id = CAST(${manhole.id} AS uniqueidentifier)
        `;
      }
    });
  }

  console.log(
    `[SEED] Berhasil memuat DATA CONTOH fiktif (${seedData.users.length} peran pengguna, pelanggan, referensi, aset, SCADA, manhole).`
  );
}

const currentFilePath = fileURLToPath(import.meta.url);
const isDirectExecution =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(currentFilePath);

if (isDirectExecution) {
  main()
    .catch((err) => {
      console.error('[SEED_ERROR]', err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
