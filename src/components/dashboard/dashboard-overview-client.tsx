'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Calendar,
  CalendarClock,
  Clock,
  Factory,
  Inbox,
  MessageSquareWarning,
  RefreshCw,
  Truck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  getNavigationForRole,
  ROLE_LABELS,
  type AuthenticatedUser,
} from '@/lib/rbac';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export interface DashboardSummaryData {
  period: {
    dateFrom: string | null;
    dateTo: string | null;
  };
  customers: {
    totalActive: number;
    pelangganCount: number;
    calonCount: number;
    nonaktifCount: number;
  };
  desludging: {
    completedCount: number;
    pendingCount: number;
    awaitingConfirmationCount?: number;
    awaitingVerificationCount?: number;
    todaySchedulesCount: number;
    byServiceType?: {
      L2T2: { completed: number; pending: number };
      L2T3: { completed: number; pending: number };
    };
  };
  complaints: {
    openCount: number;
    overdueCount: number;
    slaConfigStatus?: 'AKTIF' | 'MENUNGGU_VALIDASI';
    byPriority: {
      RENDAH: number;
      SEDANG: number;
      TINGGI: number;
      DARURAT: number;
    };
    byCategory?: Array<{
      categoryId: string | null;
      categoryCode: string;
      categoryName: string;
      slaHours: number | null;
      openCount: number;
    }>;
  };
  wasteDisposals: {
    transactionCount: number;
    totalVolumeLiter: number;
    activeReceiptCount: number;
    totalRevenueAmount: number | string;
    unpaidCount?: number;
    awaitingValidationCount?: number;
    tariffStatus?: 'AKTIF' | 'MENUNGGU_VALIDASI';
  };
  assetsScada: {
    activeAssetsCount: number;
    openFaultsCount: number;
    activePointsCount: number;
    latestReading: {
      id: string;
      readingAt: string;
      value: number;
      qualityFlag: string;
      scadaPointRel: {
        pointCode: string;
        parameterName: string;
        unit: string | null;
      };
    } | null;
  };
  notifications: {
    unreadCount: number;
  };
}

export interface DashboardTrendsData {
  period: {
    dateFrom: string;
    dateTo: string;
    granularity: 'DAILY' | 'MONTHLY';
  };
  hasOperationalData: boolean;
  totals?: {
    desludgingCount: number;
    complaintsCount: number;
    wasteDisposalsCount: number;
  };
  drilldownLinks?: {
    desludging: string;
    complaints: string;
    wasteDisposals: string;
  };
  series: Array<{
    periodKey: string;
    label: string;
    desludgingCount: number;
    complaintsCount: number;
    wasteDisposalsCount: number;
  }>;
}

export interface DashboardScheduleCardItem {
  id: string;
  scheduleCode: string;
  serviceRequestId: string;
  targetHref: string;
  scheduledStart: string;
  scheduledEnd: string | null;
  status: string;
  vehicleFleet: {
    id: string;
    code: string;
    plateNumber: string;
  } | null;
  officers: Array<{
    id: string;
    username: string;
    fullName: string;
  }>;
  serviceRequest: {
    id: string;
    requestCode: string;
    serviceType: string;
    customer: {
      id: string;
      customerCode: string;
      fullName: string;
      address: string;
      piiMasked?: boolean;
    };
  };
}

export interface DashboardSchedulesTodayData {
  todayDate: string;
  todaySchedules: DashboardScheduleCardItem[];
  upcomingSchedules: DashboardScheduleCardItem[];
}

function formatRupiah(amount: number | string): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num)) return `Rp${amount}`;
  return `Rp${num.toLocaleString('id-ID')}`;
}

function formatWibTimeRange(startIso: string, endIso: string | null): string {
  try {
    const timeFmt = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      hour: '2-digit',
      minute: '2-digit',
    });
    const dateFmt = new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
    });
    const start = new Date(startIso);
    if (!endIso) {
      return `${dateFmt.format(start)}, ${timeFmt.format(start)} WIB`;
    }
    const end = new Date(endIso);
    return `${dateFmt.format(start)}, ${timeFmt.format(start)}–${timeFmt.format(end)} WIB`;
  } catch {
    return startIso;
  }
}

function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getStartOfMonthIsoDate(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

export function DashboardOverviewClient({
  user,
  canViewTrends,
  canViewDesludging,
  initialSummary,
  initialTrends,
  initialSchedulesToday,
}: {
  user: AuthenticatedUser;
  canViewTrends: boolean;
  canViewDesludging: boolean;
  initialSummary: DashboardSummaryData;
  initialTrends: DashboardTrendsData | null;
  initialSchedulesToday: DashboardSchedulesTodayData;
}) {
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [summary, setSummary] = React.useState<DashboardSummaryData>(initialSummary);
  const [trends, setTrends] = React.useState<DashboardTrendsData | null>(initialTrends);
  const [schedulesToday, setSchedulesToday] =
    React.useState<DashboardSchedulesTodayData>(initialSchedulesToday);
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  const roleLabel = ROLE_LABELS[user.roleCode] ?? user.roleCode;
  const availableModules = React.useMemo(
    () =>
      getNavigationForRole(user.roleCode).filter((m) => m.href !== '/dashboard'),
    [user.roleCode]
  );

  const refreshDashboard = React.useCallback(
    async (nextFrom: string, nextTo: string) => {
      setIsRefreshing(true);
      try {
        const params = new URLSearchParams();
        if (nextFrom) params.set('dateFrom', nextFrom);
        if (nextTo) params.set('dateTo', nextTo);
        const qs = params.toString() ? `?${params.toString()}` : '';

        const [sumRes, trendRes, todayRes] = await Promise.all([
          fetch(`/api/dashboard/summary${qs}`),
          canViewTrends ? fetch(`/api/dashboard/trends${qs}`) : Promise.resolve(null),
          canViewDesludging
            ? fetch('/api/dashboard/schedules/today')
            : Promise.resolve(null),
        ]);

        if (sumRes.ok) {
          const sumJson = await sumRes.json();
          setSummary(sumJson.data as DashboardSummaryData);
        }

        if (trendRes && trendRes.ok) {
          const trendJson = await trendRes.json();
          setTrends(trendJson.data as DashboardTrendsData);
        }

        if (todayRes && todayRes.ok) {
          const todayJson = await todayRes.json();
          setSchedulesToday(todayJson.data as DashboardSchedulesTodayData);
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [canViewDesludging, canViewTrends]
  );

  function applyPreset(fromVal: string, toVal: string) {
    setDateFrom(fromVal);
    setDateTo(toVal);
    void refreshDashboard(fromVal, toVal);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'SIMPAL' }, { label: 'Dashboard Operasional' }]}
        title="Dashboard Operasional IPAL"
        description={`Selamat datang, ${user.fullName} (${roleLabel}). Seluruh indikator di bawah ini dihitung langsung dari basis data SQL Server.`}
        badge={<StatusBadge status="AKTIF" label={`PERAN: ${user.roleCode}`} mono />}
      />

      {/* Period Filter Strip */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Periode Ringkasan:
          </span>
          <button
            type="button"
            onClick={() => applyPreset('', '')}
            className="min-h-[34px] cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-800"
          >
            Semua Waktu
          </button>
          <button
            type="button"
            onClick={() => {
              const today = getLocalIsoDate(0);
              applyPreset(today, today);
            }}
            className="min-h-[34px] cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-800"
          >
            Hari Ini
          </button>
          <button
            type="button"
            onClick={() => applyPreset(getLocalIsoDate(-7), getLocalIsoDate(0))}
            className="min-h-[34px] cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-800"
          >
            7 Hari
          </button>
          <button
            type="button"
            onClick={() =>
              applyPreset(getStartOfMonthIsoDate(), getLocalIsoDate(0))
            }
            className="min-h-[34px] cursor-pointer rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-800"
          >
            Bulan Ini
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1">
            <Calendar
              className="h-3.5 w-3.5 text-slate-500"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              type="date"
              aria-label="Dari tanggal"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="min-h-[30px] bg-transparent font-mono text-xs text-slate-700 focus:outline-none"
            />
            <span className="text-xs text-slate-400">—</span>
            <input
              type="date"
              aria-label="Sampai tanggal"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="min-h-[30px] bg-transparent font-mono text-xs text-slate-700 focus:outline-none"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            disabled={isRefreshing}
            onClick={() => void refreshDashboard(dateFrom, dateTo)}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>Terapkan</span>
          </Button>
        </div>
      </div>

      {/* Bento KPI Strip — FR-DASH-01 connected to real L2T schedules */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Penyedotan Selesai"
          value={summary.desludging.completedCount}
          subtitle={`${summary.desludging.pendingCount} belum selesai (L2T2/L2T3)`}
          icon={Truck}
          tone="teal"
          isLoading={isRefreshing}
          badge={
            summary.desludging.byServiceType ? (
              <span className="font-mono text-[11px] text-slate-500">
                L2T2:{' '}
                {summary.desludging.byServiceType.L2T2.completed}/
                {summary.desludging.byServiceType.L2T2.completed +
                  summary.desludging.byServiceType.L2T2.pending}{' '}
                • L2T3:{' '}
                {summary.desludging.byServiceType.L2T3.completed}/
                {summary.desludging.byServiceType.L2T3.completed +
                  summary.desludging.byServiceType.L2T3.pending}
              </span>
            ) : undefined
          }
        />
        <StatCard
          label="Data Induk Pelanggan"
          value={summary.customers.totalActive}
          subtitle={`${summary.customers.pelangganCount} pelanggan • ${summary.customers.calonCount} calon`}
          icon={Users}
          tone="primary"
          isLoading={isRefreshing}
        />
        <StatCard
          label="Keluhan Pelanggan Terbuka"
          value={summary.complaints.openCount}
          subtitle={`${summary.complaints.overdueCount} melewati tenggat SLA`}
          icon={MessageSquareWarning}
          tone={summary.complaints.openCount > 0 ? 'amber' : 'slate'}
          isLoading={isRefreshing}
          badge={
            <span className="font-mono text-[11px] text-slate-500">
              Darurat: {summary.complaints.byPriority.DARURAT} • Tinggi:{' '}
              {summary.complaints.byPriority.TINGGI}
            </span>
          }
        />
        <StatCard
          label="Pembuangan Limbah PTK"
          value={summary.wasteDisposals.transactionCount}
          subtitle={`${Number(
            summary.wasteDisposals.totalVolumeLiter
          ).toLocaleString('id-ID')} L • ${formatRupiah(
            summary.wasteDisposals.totalRevenueAmount
          )}`}
          icon={Factory}
          tone="primary"
          isLoading={isRefreshing}
          badge={
            <span className="font-mono text-[11px] text-slate-500">
              {summary.wasteDisposals.activeReceiptCount} kwitansi sah
              {summary.wasteDisposals.tariffStatus === 'MENUNGGU_VALIDASI'
                ? ' • MENUNGGU_VALIDASI'
                : ''}
            </span>
          }
        />
      </div>

      {/* Middle Section: FR-DASH-02 Today & Upcoming Desludging Schedules + SCADA/Assets Frame */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <CalendarClock
                  className="h-5 w-5 text-sky-700"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Jadwal Penyedotan Hari Ini & Terdekat</span>
              </CardTitle>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-sky-800">
                  {schedulesToday.todaySchedules.length} Hari Ini
                </span>
                {canViewDesludging ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href="/layanan-lumpur-tinja">
                      <span>Buka Modul L2T</span>
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Link>
                  </Button>
                ) : null}
              </div>
            </div>
            <CardDescription>
              Pelaksanaan penyedotan lumpur tinja L2T2 & L2T3 hari ini beserta jadwal terdekat berikutnya.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Jadwal Hari Ini */}
            {schedulesToday.todaySchedules.length > 0 ? (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Hari Ini ({schedulesToday.todayDate})
                </p>
                {schedulesToday.todaySchedules.map((sched) => (
                  <Link
                    key={sched.id}
                    href={sched.targetHref}
                    className="group flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3.5 transition-all hover:border-sky-300 hover:shadow-xs sm:flex-row sm:items-center"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-800 group-hover:underline">
                          {sched.scheduleCode}
                        </span>
                        <span className="rounded bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-800">
                          {sched.serviceRequest.serviceType}
                        </span>
                        <StatusBadge status={sched.status} />
                      </div>
                      <p className="text-sm font-semibold text-slate-900">
                        {sched.serviceRequest.customer.fullName}
                      </p>
                      <p className="line-clamp-1 text-xs text-slate-600">
                        {sched.serviceRequest.customer.address}
                      </p>
                    </div>

                    <div className="space-y-1 text-xs sm:text-right">
                      <p className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800">
                        <Clock className="h-3.5 w-3.5 text-sky-700" strokeWidth={1.75} />
                        <span>
                          {formatWibTimeRange(
                            sched.scheduledStart,
                            sched.scheduledEnd
                          )}
                        </span>
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {sched.vehicleFleet?.plateNumber ?? 'Tanpa armada'} •{' '}
                        {sched.officers.map((o) => o.fullName).join(', ')}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-7 text-center">
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-2xl bg-white text-slate-400 ring-1 ring-slate-200">
                  <Inbox className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <p className="font-heading text-sm font-semibold text-slate-800">
                  Tidak ada jadwal penyedotan pada hari ini
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Jadwal yang ditetapkan untuk tanggal hari ini akan langsung muncul di sini.
                </p>
              </div>
            )}

            {/* Jadwal Terdekat Berikutnya */}
            {schedulesToday.upcomingSchedules.length > 0 ? (
              <div className="space-y-2 border-t border-slate-200/80 pt-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Jadwal Terdekat Berikutnya
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  {schedulesToday.upcomingSchedules.slice(0, 4).map((sched) => (
                    <Link
                      key={sched.id}
                      href={sched.targetHref}
                      className="rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 text-xs transition-colors hover:border-sky-300 hover:bg-white"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono font-semibold text-sky-800">
                          {sched.scheduleCode}
                        </span>
                        <span className="rounded bg-sky-100/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-900">
                          {sched.serviceRequest.serviceType}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-semibold text-slate-900">
                        {sched.serviceRequest.customer.fullName}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-600">
                        {formatWibTimeRange(
                          sched.scheduledStart,
                          sched.scheduledEnd
                        )}
                      </p>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* Ringkasan Aset SIMAS & SCADA Read-Only (Kerangka Fase 5A) */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Activity
                  className="h-5 w-5 text-teal-700"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Ringkasan Aset & SCADA</span>
              </CardTitle>
              <StatusBadge status="MENUNGGU_VALIDASI" label="READ-ONLY" mono />
            </div>
            <CardDescription>
              Status aset terdaftar, gangguan terbuka, dan bacaan SCADA terakhir.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="font-mono text-xl font-bold tabular-nums text-slate-900">
                  {summary.assetsScada.activeAssetsCount}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-600">
                  Aset Aktif
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="font-mono text-xl font-bold tabular-nums text-slate-900">
                  {summary.assetsScada.openFaultsCount}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-600">
                  Gangguan Terbuka
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="font-mono text-xl font-bold tabular-nums text-slate-900">
                  {summary.assetsScada.activePointsCount}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-600">
                  Titik SCADA
                </p>
              </div>
            </div>

            {summary.assetsScada.latestReading ? (
              <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-teal-900">
                    {summary.assetsScada.latestReading.scadaPointRel.pointCode}
                  </span>
                  <StatusBadge
                    status={summary.assetsScada.latestReading.qualityFlag}
                  />
                </div>
                <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900">
                  {summary.assetsScada.latestReading.value}{' '}
                  {summary.assetsScada.latestReading.scadaPointRel.unit ?? ''}
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
                Belum ada bacaan SCADA yang diimpor. Parameter & batas wajar menunggu konfirmasi operator SCADA.
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* FR-DASH-03: Kartu Rincian Keluhan Pelanggan Terbuka Menurut Kategori & Prioritas */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <MessageSquareWarning
                  className="h-5 w-5 text-amber-600"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Keluhan Pelanggan Terbuka Menurut Prioritas &amp; Kategori</span>
              </CardTitle>
              <CardDescription className="mt-1">
                Sebaran tiket keluhan aktif yang belum ditutup beserta pemantauan
                keterlambatan tenggat SLA.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {summary.complaints.slaConfigStatus === 'MENUNGGU_VALIDASI' ? (
                <StatusBadge
                  status="MENUNGGU_VALIDASI"
                  label="SLA: MENUNGGU_VALIDASI"
                  mono
                />
              ) : null}
              {user.roleCode !== 'SURVEYOR' ? (
                <Button asChild variant="outline" size="sm">
                  <Link href="/keluhan">
                    <span>Buka Modul Keluhan</span>
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </Link>
                </Button>
              ) : null}
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-12">
          {/* Sebaran Menurut Prioritas */}
          <div className="space-y-2.5 lg:col-span-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Menurut Tingkat Prioritas
              </p>
              {summary.complaints.overdueCount > 0 &&
              user.roleCode !== 'SURVEYOR' ? (
                <Link
                  href="/keluhan?status=MELEWATI_BATAS"
                  className="font-mono text-xs font-semibold text-rose-700 underline-offset-4 hover:underline"
                >
                  {summary.complaints.overdueCount} Melewati SLA
                </Link>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { key: 'DARURAT', label: 'Darurat' },
                  { key: 'TINGGI', label: 'Tinggi' },
                  { key: 'SEDANG', label: 'Sedang' },
                  { key: 'RENDAH', label: 'Rendah' },
                ] as const
              ).map((prio) => {
                const count = summary.complaints.byPriority[prio.key] ?? 0;
                const href = `/keluhan?status=BELUM_SELESAI&priority=${prio.key}`;
                const content = (
                  <>
                    <div className="flex items-center justify-between gap-1.5">
                      <StatusBadge status={prio.key} mono />
                      <span className="font-mono text-lg font-bold tabular-nums text-slate-900">
                        {count}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      Tiket terbuka {prio.label.toLowerCase()}
                    </p>
                  </>
                );
                return user.roleCode !== 'SURVEYOR' ? (
                  <Link
                    key={prio.key}
                    href={href}
                    className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 transition-colors hover:border-sky-300 hover:bg-white"
                  >
                    {content}
                  </Link>
                ) : (
                  <div
                    key={prio.key}
                    className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3"
                  >
                    {content}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Sebaran Menurut Kategori Keluhan */}
          <div className="space-y-2.5 lg:col-span-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Menurut Kategori Keluhan
            </p>
            {summary.complaints.byCategory &&
            summary.complaints.byCategory.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {summary.complaints.byCategory.map((cat) => {
                  const targetHref = cat.categoryId
                    ? `/keluhan?status=BELUM_SELESAI&complaintCategoryId=${cat.categoryId}`
                    : '/keluhan?status=BELUM_SELESAI';
                  const inner = (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900">
                          {cat.categoryName}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {cat.categoryCode} •{' '}
                          {cat.slaHours !== null
                            ? `SLA ${cat.slaHours}j`
                            : 'SLA MENUNGGU_VALIDASI'}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-amber-50 px-2.5 py-1 font-mono text-sm font-bold tabular-nums text-amber-900 ring-1 ring-amber-200/80">
                        {cat.openCount}
                      </span>
                    </div>
                  );
                  return user.roleCode !== 'SURVEYOR' ? (
                    <Link
                      key={cat.categoryId ?? 'uncategorized'}
                      href={targetHref}
                      className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 transition-colors hover:border-sky-300 hover:bg-white"
                    >
                      {inner}
                    </Link>
                  ) : (
                    <div
                      key={cat.categoryId ?? 'uncategorized'}
                      className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3"
                    >
                      {inner}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-7 text-center">
                <p className="font-heading text-xs font-semibold text-slate-700">
                  Tidak ada keluhan pelanggan terbuka pada periode ini
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Sebaran kategori akan otomatis tampil saat terdapat tiket
                  keluhan berstatus terbuka.
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Trends Chart Frame (PENGAWAS, PIMPINAN, ADMIN) — FR-DASH-06 */}
      {canViewTrends && trends ? (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3
                    className="h-5 w-5 text-sky-700"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Tren Layanan, Keluhan & Pembuangan Pihak Ketiga</span>
                </CardTitle>
                <CardDescription className="mt-1">
                  Periode {trends.period.dateFrom} s.d. {trends.period.dateTo} (
                  {trends.period.granularity === 'DAILY' ? 'Harian' : 'Bulanan'})
                </CardDescription>
              </div>
              <StatusBadge
                status={trends.hasOperationalData ? 'AKTIF' : 'BARU'}
                label={
                  trends.hasOperationalData
                    ? 'DATA TERSEDIA'
                    : 'MENUNGGU TRANSAKSI'
                }
                mono
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Ringkasan Angka Periode & Tautan Penelusuran Rincian (FR-DASH-06) */}
            <div className="grid gap-3 sm:grid-cols-3">
              <Link
                href={
                  trends.drilldownLinks?.desludging ??
                  `/layanan-lumpur-tinja?dateFrom=${trends.period.dateFrom}&dateTo=${trends.period.dateTo}`
                }
                className="group flex items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 transition-colors hover:border-sky-300 hover:bg-white"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Penyedotan L2T
                  </p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-sky-800">
                    {trends.totals?.desludgingCount ??
                      trends.series.reduce(
                        (sum, s) => sum + s.desludgingCount,
                        0
                      )}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 group-hover:underline">
                  <span>Rincian</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </span>
              </Link>

              <Link
                href={
                  trends.drilldownLinks?.complaints ??
                  `/keluhan?dateFrom=${trends.period.dateFrom}&dateTo=${trends.period.dateTo}`
                }
                className="group flex items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 transition-colors hover:border-amber-300 hover:bg-white"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Keluhan Pelanggan
                  </p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-amber-700">
                    {trends.totals?.complaintsCount ??
                      trends.series.reduce(
                        (sum, s) => sum + s.complaintsCount,
                        0
                      )}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 group-hover:underline">
                  <span>Rincian</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </span>
              </Link>

              <Link
                href={
                  trends.drilldownLinks?.wasteDisposals ??
                  `/limbah-pihak-ketiga?dateFrom=${trends.period.dateFrom}&dateTo=${trends.period.dateTo}`
                }
                className="group flex items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/70 p-3 transition-colors hover:border-teal-300 hover:bg-white"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Pembuangan PTK
                  </p>
                  <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-teal-800">
                    {trends.totals?.wasteDisposalsCount ??
                      trends.series.reduce(
                        (sum, s) => sum + s.wasteDisposalsCount,
                        0
                      )}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 group-hover:underline">
                  <span>Rincian</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </span>
              </Link>
            </div>

            {trends.hasOperationalData ? (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trends.series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 12, fill: '#475569' }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: '#475569' }}
                    />
                    <Tooltip />
                    <Legend />
                    <Bar
                      dataKey="desludgingCount"
                      name="Penyedotan L2T"
                      fill="#0369A1"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="complaintsCount"
                      name="Keluhan Pelanggan"
                      fill="#D97706"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="wasteDisposalsCount"
                      name="Pembuangan PTK"
                      fill="#0F766E"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
                <BarChart3
                  className="mb-2 h-7 w-7 text-slate-400"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <p className="font-heading text-sm font-semibold text-slate-800">
                  Belum ada transaksi layanan, keluhan, atau pembuangan pada periode ini
                </p>
                <p className="mt-1 max-w-lg text-xs text-slate-500">
                  Grafik tren menampilkan angka aktual dari tabel operasional tanpa data tiruan (0 kejadian pada {trends.series.length} titik periode).
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {/* Role Modules Quick Access */}
      <Card>
        <CardHeader>
          <CardTitle>Akses Cepat Modul Sesuai Peran</CardTitle>
          <CardDescription>
            Halaman aktif yang tersedia untuk peran <strong>{roleLabel}</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {availableModules.map((mod) => (
              <Link
                key={mod.href}
                href={mod.href}
                className="group flex items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 transition-all hover:border-sky-300 hover:bg-white hover:shadow-xs"
              >
                <div>
                  <p className="font-heading text-sm font-semibold text-slate-900 group-hover:text-sky-800">
                    {mod.label}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">
                    {mod.href}
                  </p>
                </div>
                <ArrowRight
                  className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-sky-700"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
