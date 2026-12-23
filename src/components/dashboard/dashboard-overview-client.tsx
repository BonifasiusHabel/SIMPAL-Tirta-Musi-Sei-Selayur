'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Calendar,
  CalendarClock,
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
    todaySchedulesCount: number;
  };
  complaints: {
    openCount: number;
    overdueCount: number;
    byPriority: {
      RENDAH: number;
      SEDANG: number;
      TINGGI: number;
      DARURAT: number;
    };
  };
  wasteDisposals: {
    transactionCount: number;
    totalVolumeLiter: number;
    activeReceiptCount: number;
    totalRevenueAmount: number | string;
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
  series: Array<{
    periodKey: string;
    label: string;
    desludgingCount: number;
    complaintsCount: number;
    wasteDisposalsCount: number;
  }>;
}

function formatRupiah(amount: number | string): string {
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num)) return `Rp${amount}`;
  return `Rp${num.toLocaleString('id-ID')}`;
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
  initialSummary,
  initialTrends,
}: {
  user: AuthenticatedUser;
  canViewTrends: boolean;
  initialSummary: DashboardSummaryData;
  initialTrends: DashboardTrendsData | null;
}) {
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [summary, setSummary] = React.useState<DashboardSummaryData>(initialSummary);
  const [trends, setTrends] = React.useState<DashboardTrendsData | null>(initialTrends);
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

        const [sumRes, trendRes] = await Promise.all([
          fetch(`/api/dashboard/summary${qs}`),
          canViewTrends ? fetch(`/api/dashboard/trends${qs}`) : Promise.resolve(null),
        ]);

        if (sumRes.ok) {
          const sumJson = await sumRes.json();
          setSummary(sumJson.data as DashboardSummaryData);
        }

        if (trendRes && trendRes.ok) {
          const trendJson = await trendRes.json();
          setTrends(trendJson.data as DashboardTrendsData);
        }
      } finally {
        setIsRefreshing(false);
      }
    },
    [canViewTrends]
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

      {/* Bento KPI Strip — pure DB numbers (0 when empty) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Data Induk Pelanggan"
          value={summary.customers.totalActive}
          subtitle={`${summary.customers.pelangganCount} pelanggan • ${summary.customers.calonCount} calon`}
          icon={Users}
          tone="primary"
          isLoading={isRefreshing}
        />
        <StatCard
          label="Penyedotan Lumpur Tinja"
          value={summary.desludging.completedCount}
          subtitle={`${summary.desludging.pendingCount} belum selesai`}
          icon={Truck}
          tone="teal"
          isLoading={isRefreshing}
        />
        <StatCard
          label="Keluhan Pelanggan Terbuka"
          value={summary.complaints.openCount}
          subtitle={`${summary.complaints.overdueCount} melewati tenggat SLA`}
          icon={MessageSquareWarning}
          tone={summary.complaints.openCount > 0 ? 'amber' : 'slate'}
          isLoading={isRefreshing}
        />
        <StatCard
          label="Pembuangan Limbah PTK"
          value={summary.wasteDisposals.transactionCount}
          subtitle={formatRupiah(summary.wasteDisposals.totalRevenueAmount)}
          icon={Factory}
          tone="primary"
          isLoading={isRefreshing}
        />
      </div>

      {/* Middle Section: Schedule Frame + SCADA/Assets Frame */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Jadwal Penyedotan Hari Ini (Kerangka Fase 2) */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <CalendarClock
                  className="h-5 w-5 text-sky-700"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Jadwal Penyedotan Hari Ini</span>
              </CardTitle>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {summary.desludging.todaySchedulesCount} Jadwal
              </span>
            </div>
            <CardDescription>
              Daftar penjadwalan armada dan petugas layanan lumpur tinja L2T2/L2T3 pada hari ini.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
              <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-2xs ring-1 ring-slate-200">
                <Inbox className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <p className="font-heading text-sm font-semibold text-slate-800">
                {summary.desludging.todaySchedulesCount === 0
                  ? 'Belum ada jadwal penyedotan tercatat hari ini'
                  : `${summary.desludging.todaySchedulesCount} jadwal penyedotan aktif hari ini`}
              </p>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">
                Rincian pengajuan, verifikasi pengawas, dan penjadwalan anti-bentrok armada/petugas dihubungkan penuh pada modul Layanan Lumpur Tinja (Fase 2).
              </p>
            </div>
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

      {/* Trends Chart Frame (PENGAWAS, PIMPINAN, ADMIN) */}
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
          <CardContent>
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
