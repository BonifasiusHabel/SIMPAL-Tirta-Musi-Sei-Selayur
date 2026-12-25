import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { AppError } from '@/lib/api-response';
import type { AuthenticatedUser } from '@/lib/rbac';
import { buildDateRangeFilter } from '@/lib/pagination';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export interface DashboardDateRange {
  dateFrom: string;
  dateTo: string;
}

export function parseDashboardDateRange(urlOrRequest: Request | URL): DashboardDateRange {
  const url =
    urlOrRequest instanceof URL ? urlOrRequest : new URL(urlOrRequest.url);
  const dateFrom = (url.searchParams.get('dateFrom') ?? '').trim();
  const dateTo = (url.searchParams.get('dateTo') ?? '').trim();

  if (dateFrom && !ISO_DATE_REGEX.test(dateFrom)) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Format dateFrom harus YYYY-MM-DD.',
      400,
      [{ field: 'dateFrom', message: 'Format tanggal harus YYYY-MM-DD.' }]
    );
  }

  if (dateTo && !ISO_DATE_REGEX.test(dateTo)) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Format dateTo harus YYYY-MM-DD.',
      400,
      [{ field: 'dateTo', message: 'Format tanggal harus YYYY-MM-DD.' }]
    );
  }

  if (dateFrom && dateTo && dateFrom > dateTo) {
    throw new AppError(
      'VALIDATION_ERROR',
      'Rentang tanggal tidak valid: dateFrom tidak boleh melebihi dateTo.',
      400,
      [{ field: 'dateFrom', message: 'Tanggal awal tidak boleh melebihi tanggal akhir.' }]
    );
  }

  return { dateFrom, dateTo };
}

export async function getDashboardSummary(
  actor: AuthenticatedUser,
  range: DashboardDateRange
) {
  const dateFilter = buildDateRangeFilter(range.dateFrom, range.dateTo);
  const now = new Date();
  const startOfTodayWib = new Date(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Jakarta',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now) + 'T00:00:00.000+07:00'
  );
  const endOfTodayWib = new Date(startOfTodayWib.getTime() + 24 * 60 * 60 * 1000 - 1);

  const customerWhereBase: Prisma.CustomersWhereInput = dateFilter
    ? { createdAt: dateFilter }
    : {};

  const scheduleWhereBase: Prisma.DesludgingSchedulesWhereInput = {
    ...(dateFilter ? { scheduledStart: dateFilter } : {}),
    ...(actor.roleCode === 'PETUGAS_L2T'
      ? {
          scheduleOfficersDesludgingScheduleId: {
            some: { userId: actor.id },
          },
        }
      : {}),
  };

  const complaintWhereBase: Prisma.ComplaintsWhereInput = {
    ...(dateFilter ? { createdAt: dateFilter } : {}),
    ...(actor.roleCode === 'PETUGAS_L2T' ? { assignedTo: actor.id } : {}),
  };

  const disposalWhereBase: Prisma.WasteDisposalsWhereInput = {
    status: { not: 'BATAL' },
    ...(dateFilter ? { disposedAt: dateFilter } : {}),
  };

  const [
    totalActiveCustomers,
    pelangganCount,
    calonCount,
    nonaktifCount,
    desludgingCompleted,
    desludgingPending,
    desludgingAwaitingConfirmation,
    desludgingAwaitingVerification,
    desludgingToday,
    l2t2Completed,
    l2t2Pending,
    l2t3Completed,
    l2t3Pending,
    openComplaints,
    overdueComplaints,
    openComplaintPriorities,
    openComplaintCategories,
    complaintCategoriesRef,
    disposalAgg,
    disposalUnpaidCount,
    disposalAwaitingValidationCount,
    receiptAgg,
    activeThirdPartyTariffCount,
    activeAssetsCount,
    openAssetFaultsCount,
    activeScadaPointsCount,
    latestScadaReading,
    unreadNotificationsCount,
  ] = await Promise.all([
    prisma.customers.count({
      where: { ...customerWhereBase, isActive: true },
    }),
    prisma.customers.count({
      where: { ...customerWhereBase, isActive: true, customerStatus: 'PELANGGAN' },
    }),
    prisma.customers.count({
      where: { ...customerWhereBase, isActive: true, customerStatus: 'CALON' },
    }),
    prisma.customers.count({
      where: {
        ...customerWhereBase,
        OR: [{ isActive: false }, { customerStatus: 'NONAKTIF' }],
      },
    }),
    prisma.desludgingSchedules.count({
      where: { ...scheduleWhereBase, status: 'SELESAI' },
    }),
    prisma.desludgingSchedules.count({
      where: {
        ...scheduleWhereBase,
        status: { notIn: ['SELESAI', 'BATAL', 'JADWAL_ULANG'] },
      },
    }),
    prisma.desludgingSchedules.count({
      where: {
        ...scheduleWhereBase,
        status: 'SELESAI_MENUNGGU_KONFIRMASI',
      },
    }),
    prisma.serviceRequests.count({
      where: {
        ...(dateFilter ? { requestedAt: dateFilter } : {}),
        status: 'BARU',
        verificationStatus: 'MENUNGGU',
      },
    }),
    prisma.desludgingSchedules.count({
      where: {
        scheduledStart: { gte: startOfTodayWib, lte: endOfTodayWib },
        status: { notIn: ['BATAL', 'JADWAL_ULANG'] },
        ...(actor.roleCode === 'PETUGAS_L2T'
          ? {
              scheduleOfficersDesludgingScheduleId: {
                some: { userId: actor.id },
              },
            }
          : {}),
      },
    }),
    prisma.desludgingSchedules.count({
      where: {
        ...scheduleWhereBase,
        status: 'SELESAI',
        serviceRequestRel: { serviceType: 'L2T2' },
      },
    }),
    prisma.desludgingSchedules.count({
      where: {
        ...scheduleWhereBase,
        status: { notIn: ['SELESAI', 'BATAL', 'JADWAL_ULANG'] },
        serviceRequestRel: { serviceType: 'L2T2' },
      },
    }),
    prisma.desludgingSchedules.count({
      where: {
        ...scheduleWhereBase,
        status: 'SELESAI',
        serviceRequestRel: { serviceType: 'L2T3' },
      },
    }),
    prisma.desludgingSchedules.count({
      where: {
        ...scheduleWhereBase,
        status: { notIn: ['SELESAI', 'BATAL', 'JADWAL_ULANG'] },
        serviceRequestRel: { serviceType: 'L2T3' },
      },
    }),
    prisma.complaints.count({
      where: { ...complaintWhereBase, status: { not: 'SELESAI' } },
    }),
    prisma.complaints.count({
      where: {
        ...complaintWhereBase,
        status: { not: 'SELESAI' },
        dueAt: { not: null, lt: now },
      },
    }),
    prisma.complaints.groupBy({
      by: ['priority'],
      where: { ...complaintWhereBase, status: { not: 'SELESAI' } },
      _count: { _all: true },
    }),
    prisma.complaints.groupBy({
      by: ['complaintCategoryId'],
      where: { ...complaintWhereBase, status: { not: 'SELESAI' } },
      _count: { _all: true },
    }),
    prisma.complaintCategories.findMany({
      select: {
        id: true,
        code: true,
        name: true,
        slaHours: true,
      },
    }),
    prisma.wasteDisposals.aggregate({
      where: disposalWhereBase,
      _count: { _all: true },
      _sum: { volumeLiter: true },
    }),
    prisma.wasteDisposals.count({
      where: {
        ...disposalWhereBase,
        receiptsWasteDisposalId: {
          none: { status: 'AKTIF' },
        },
      },
    }),
    prisma.wasteDisposals.count({
      where: {
        ...disposalWhereBase,
        totalAmount: null,
      },
    }),
    prisma.receipts.aggregate({
      where: {
        status: 'AKTIF',
        wasteDisposalRel: disposalWhereBase,
      },
      _count: { _all: true },
      _sum: { totalAmount: true },
    }),
    prisma.tariffConfigs.count({
      where: {
        serviceType: 'PIHAK_KETIGA',
        status: 'AKTIF',
        baseAmount: { not: null },
      },
    }),
    prisma.assets.count({ where: { isActive: true } }),
    prisma.assetMaintenanceLogs.count({
      where: { logType: 'GANGGUAN', status: { not: 'SELESAI' } },
    }),
    prisma.scadaPoints.count({ where: { isActive: true } }),
    prisma.scadaReadings.findFirst({
      orderBy: { readingAt: 'desc' },
      select: {
        id: true,
        readingAt: true,
        value: true,
        qualityFlag: true,
        scadaPointRel: {
          select: {
            pointCode: true,
            parameterName: true,
            unit: true,
          },
        },
      },
    }),
    prisma.notifications.count({
      where: { userId: actor.id, isRead: false },
    }),
  ]);

  const byPriority: Record<'RENDAH' | 'SEDANG' | 'TINGGI' | 'DARURAT', number> = {
    RENDAH: 0,
    SEDANG: 0,
    TINGGI: 0,
    DARURAT: 0,
  };
  for (const row of openComplaintPriorities) {
    const key = row.priority.toUpperCase();
    if (key in byPriority) {
      byPriority[key as keyof typeof byPriority] = row._count._all;
    }
  }

  const categoryRefMap = new Map(
    complaintCategoriesRef.map((cat) => [cat.id, cat])
  );
  const byCategory = openComplaintCategories
    .map((row) => {
      const cat = row.complaintCategoryId
        ? categoryRefMap.get(row.complaintCategoryId)
        : null;
      return {
        categoryId: row.complaintCategoryId,
        categoryCode: cat?.code ?? 'TANPA_KATEGORI',
        categoryName: cat?.name ?? 'Tanpa Kategori',
        slaHours: cat?.slaHours ?? null,
        openCount: row._count._all,
      };
    })
    .sort((a, b) => b.openCount - a.openCount);
  const hasConfiguredSla = complaintCategoriesRef.some(
    (c) => c.slaHours !== null && c.slaHours > 0
  );

  return {
    period: {
      dateFrom: range.dateFrom || null,
      dateTo: range.dateTo || null,
    },
    customers: {
      totalActive: totalActiveCustomers,
      pelangganCount,
      calonCount,
      nonaktifCount,
    },
    desludging: {
      completedCount: desludgingCompleted,
      pendingCount: desludgingPending,
      awaitingConfirmationCount: desludgingAwaitingConfirmation,
      awaitingVerificationCount: desludgingAwaitingVerification,
      todaySchedulesCount: desludgingToday,
      byServiceType: {
        L2T2: { completed: l2t2Completed, pending: l2t2Pending },
        L2T3: { completed: l2t3Completed, pending: l2t3Pending },
      },
    },
    complaints: {
      openCount: openComplaints,
      overdueCount: overdueComplaints,
      slaConfigStatus: hasConfiguredSla ? 'AKTIF' : 'MENUNGGU_VALIDASI',
      byPriority,
      byCategory,
    },
    wasteDisposals: {
      transactionCount: disposalAgg._count._all,
      totalVolumeLiter: disposalAgg._sum.volumeLiter ?? 0,
      activeReceiptCount: receiptAgg._count._all,
      totalRevenueAmount: receiptAgg._sum.totalAmount ?? BigInt(0),
      unpaidCount: disposalUnpaidCount,
      awaitingValidationCount: disposalAwaitingValidationCount,
      tariffStatus:
        activeThirdPartyTariffCount > 0 ? 'AKTIF' : 'MENUNGGU_VALIDASI',
    },
    assetsScada: {
      activeAssetsCount,
      openFaultsCount: openAssetFaultsCount,
      activePointsCount: activeScadaPointsCount,
      latestReading: latestScadaReading,
    },
    notifications: {
      unreadCount: unreadNotificationsCount,
    },
  };
}

const INDONESIAN_SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

function toWibYearMonth(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
  }).format(date);
  return parts.slice(0, 7);
}

function toWibIsoDay(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function formatMonthLabel(ym: string): string {
  const [y, m] = ym.split('-');
  const idx = Number.parseInt(m ?? '1', 10) - 1;
  return `${INDONESIAN_SHORT_MONTHS[idx] ?? m} ${y}`;
}

function formatDayLabel(ymd: string): string {
  const [, m, d] = ymd.split('-');
  const idx = Number.parseInt(m ?? '1', 10) - 1;
  return `${d} ${INDONESIAN_SHORT_MONTHS[idx] ?? m}`;
}

export async function getDashboardTrends(range: DashboardDateRange) {
  const now = new Date();
  let startDate: Date;
  let endDate: Date;

  if (range.dateFrom && range.dateTo) {
    startDate = new Date(`${range.dateFrom}T00:00:00.000+07:00`);
    endDate = new Date(`${range.dateTo}T23:59:59.999+07:00`);
  } else if (range.dateFrom) {
    startDate = new Date(`${range.dateFrom}T00:00:00.000+07:00`);
    endDate = now;
  } else if (range.dateTo) {
    endDate = new Date(`${range.dateTo}T23:59:59.999+07:00`);
    const d = new Date(endDate);
    d.setMonth(d.getMonth() - 5);
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    startDate = d;
  } else {
    endDate = now;
    const d = new Date(now);
    d.setMonth(d.getMonth() - 5);
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    startDate = d;
  }

  const diffDays = Math.ceil(
    (endDate.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000)
  );
  const granularity: 'DAILY' | 'MONTHLY' = diffDays <= 31 ? 'DAILY' : 'MONTHLY';

  const bucketKeys: string[] = [];
  if (granularity === 'DAILY') {
    const cursor = new Date(startDate);
    while (cursor.getTime() <= endDate.getTime() && bucketKeys.length < 35) {
      const key = toWibIsoDay(cursor);
      if (!bucketKeys.includes(key)) {
        bucketKeys.push(key);
      }
      cursor.setDate(cursor.getDate() + 1);
    }
  } else {
    const [startY, startM] = toWibYearMonth(startDate)
      .split('-')
      .map((n) => Number.parseInt(n, 10));
    const [endY, endM] = toWibYearMonth(endDate)
      .split('-')
      .map((n) => Number.parseInt(n, 10));
    let curY = startY;
    let curM = startM;
    while (
      (curY < endY || (curY === endY && curM <= endM)) &&
      bucketKeys.length < 24
    ) {
      const ym = `${curY}-${String(curM).padStart(2, '0')}`;
      bucketKeys.push(ym);
      curM += 1;
      if (curM > 12) {
        curM = 1;
        curY += 1;
      }
    }
  }

  const [schedules, complaints, disposals] = await Promise.all([
    prisma.desludgingSchedules.findMany({
      where: {
        scheduledStart: { gte: startDate, lte: endDate },
        status: { not: 'BATAL' },
      },
      select: { scheduledStart: true },
    }),
    prisma.complaints.findMany({
      where: {
        createdAt: { gte: startDate, lte: endDate },
      },
      select: { createdAt: true },
    }),
    prisma.wasteDisposals.findMany({
      where: {
        disposedAt: { gte: startDate, lte: endDate },
        status: { not: 'BATAL' },
      },
      select: { disposedAt: true },
    }),
  ]);

  const bucketMap = new Map<
    string,
    {
      periodKey: string;
      label: string;
      desludgingCount: number;
      complaintsCount: number;
      wasteDisposalsCount: number;
    }
  >();

  for (const key of bucketKeys) {
    bucketMap.set(key, {
      periodKey: key,
      label: granularity === 'DAILY' ? formatDayLabel(key) : formatMonthLabel(key),
      desludgingCount: 0,
      complaintsCount: 0,
      wasteDisposalsCount: 0,
    });
  }

  for (const s of schedules) {
    const key =
      granularity === 'DAILY'
        ? toWibIsoDay(s.scheduledStart)
        : toWibYearMonth(s.scheduledStart);
    const entry = bucketMap.get(key);
    if (entry) entry.desludgingCount += 1;
  }

  for (const c of complaints) {
    const key =
      granularity === 'DAILY'
        ? toWibIsoDay(c.createdAt)
        : toWibYearMonth(c.createdAt);
    const entry = bucketMap.get(key);
    if (entry) entry.complaintsCount += 1;
  }

  for (const w of disposals) {
    const key =
      granularity === 'DAILY'
        ? toWibIsoDay(w.disposedAt)
        : toWibYearMonth(w.disposedAt);
    const entry = bucketMap.get(key);
    if (entry) entry.wasteDisposalsCount += 1;
  }

  const series = Array.from(bucketMap.values());
  const hasOperationalData = series.some(
    (item) =>
      item.desludgingCount > 0 ||
      item.complaintsCount > 0 ||
      item.wasteDisposalsCount > 0
  );

  const resolvedDateFrom = range.dateFrom || toWibIsoDay(startDate);
  const resolvedDateTo = range.dateTo || toWibIsoDay(endDate);
  const drilldownQs = `?dateFrom=${encodeURIComponent(
    resolvedDateFrom
  )}&dateTo=${encodeURIComponent(resolvedDateTo)}`;

  const totals = series.reduce(
    (acc, item) => ({
      desludgingCount: acc.desludgingCount + item.desludgingCount,
      complaintsCount: acc.complaintsCount + item.complaintsCount,
      wasteDisposalsCount: acc.wasteDisposalsCount + item.wasteDisposalsCount,
    }),
    { desludgingCount: 0, complaintsCount: 0, wasteDisposalsCount: 0 }
  );

  return {
    period: {
      dateFrom: resolvedDateFrom,
      dateTo: resolvedDateTo,
      granularity,
    },
    hasOperationalData,
    totals,
    drilldownLinks: {
      desludging: `/layanan-lumpur-tinja${drilldownQs}`,
      complaints: `/keluhan${drilldownQs}`,
      wasteDisposals: `/limbah-pihak-ketiga${drilldownQs}`,
    },
    series,
  };
}
