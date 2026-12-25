'use client';

import * as React from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CloudOff,
  Eye,
  FileSpreadsheet,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { hasRole, type AuthenticatedUser } from '@/lib/rbac';
import {
  flushOfflineQueue,
  listOfflineDrafts,
  OFFLINE_SYNC_LABELS,
  removeOfflineDraft,
  type OfflineFieldDraft,
} from '@/lib/offline-queue';
import {
  DataTable,
  type DataTableQueryState,
} from '@/components/shared/data-table';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { MwaterImportDialog } from '@/components/surveys/mwater-import-dialog';
import { Button } from '@/components/ui/button';

export interface SurveyListItem {
  id: string;
  surveyCode: string;
  customerId: string | null;
  surveyorId: string | null;
  surveyDate: string;
  status: string;
  houseCondition: string | null;
  septicTankCondition: string | null;
  septicTankCapacityLiter: number | null;
  willingToSubscribe: boolean | null;
  latitude: number | null;
  longitude: number | null;
  conclusion: string | null;
  sourceSystem: string;
  sourceReference: string | null;
  reviewedAt: string | null;
  canFollowUpToCustomerConversion: boolean;
  customerRel: {
    id: string;
    customerCode: string;
    fullName: string;
    address: string;
    customerStatus: string;
    piiMasked?: boolean;
  } | null;
  surveyorRel: {
    id: string;
    username: string;
    fullName: string;
  } | null;
  attachments: Array<{
    id: string;
    fileName: string;
    downloadUrl: string;
  }>;
}

export interface SurveysInitialStats {
  totalVisibleCount: number;
  awaitingReviewCount: number;
  acceptedWillingCount: number;
  resurveyOrDraftCount: number;
}

const DEFAULT_QUERY: DataTableQueryState = {
  page: 1,
  pageSize: 20,
  search: '',
  sort: '',
  status: '',
  dateFrom: '',
  dateTo: '',
};

function formatWibDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function SurveysListClient({
  user,
  initialStats,
}: {
  user: AuthenticatedUser;
  initialStats: SurveysInitialStats;
}) {
  const isSurveyor = user.roleCode === 'SURVEYOR';
  const canImportMwater = hasRole(user.roleCode, ['ADMIN', 'PENGAWAS']);

  const [query, setQuery] = React.useState<DataTableQueryState>(DEFAULT_QUERY);
  const [rows, setRows] = React.useState<SurveyListItem[]>([]);
  const [totalItems, setTotalItems] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [offlineDrafts, setOfflineDrafts] = React.useState<OfflineFieldDraft[]>(
    []
  );
  const [isSyncingOffline, setIsSyncingOffline] = React.useState(false);
  const [importDialogOpen, setImportDialogOpen] = React.useState(false);

  const loadOfflineDrafts = React.useCallback(async () => {
    if (!isSurveyor) return;
    try {
      const drafts = await listOfflineDrafts({ module: 'SURVEY' });
      setOfflineDrafts(drafts);
    } catch {
      // Abaikan bila IndexedDB tidak tersedia
    }
  }, [isSurveyor]);

  const fetchSurveys = React.useCallback(async (q: DataTableQueryState) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(q.page));
      params.set('pageSize', String(q.pageSize));
      if (q.search) params.set('search', q.search);
      if (q.sort) params.set('sort', q.sort);
      if (q.status) params.set('status', q.status);
      if (q.dateFrom) params.set('dateFrom', q.dateFrom);
      if (q.dateTo) params.set('dateTo', q.dateTo);

      const res = await fetch(`/api/surveys?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        setErrorMessage(json.message ?? 'Gagal memuat daftar survei.');
        return;
      }
      setRows(json.data as SurveyListItem[]);
      setTotalItems(json.totalItems ?? 0);
      setTotalPages(json.totalPages ?? 0);
    } catch {
      setErrorMessage('Gagal terhubung ke server.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void fetchSurveys(query);
  }, [query, fetchSurveys]);

  React.useEffect(() => {
    void loadOfflineDrafts();
  }, [loadOfflineDrafts]);

  async function handleSyncOfflineQueue() {
    setIsSyncingOffline(true);
    try {
      const res = await flushOfflineQueue({ module: 'SURVEY' });
      await loadOfflineDrafts();
      if (res.status === 'AUTH_REQUIRED') {
        toast.warning(
          'Sesi berakhir. Silakan masuk ulang; seluruh draf survei dan foto Anda tetap aman tersimpan di perangkat.'
        );
        return;
      }
      if (res.syncedCount > 0) {
        toast.success(
          `${res.syncedCount} draf survei offline berhasil disinkronkan ke server.`
        );
        void fetchSurveys(query);
      }
      if (res.failedCount > 0) {
        toast.error(
          `${res.failedCount} draf belum berhasil terkirim. Periksa koneksi dan coba lagi.`
        );
      }
    } finally {
      setIsSyncingOffline(false);
    }
  }

  async function handleDeleteLocalDraft(clientDraftId: string) {
    await removeOfflineDraft(clientDraftId);
    await loadOfflineDrafts();
    toast.success('Draf lokal di perangkat telah dihapus.');
  }

  const columns = React.useMemo<Array<ColumnDef<SurveyListItem, unknown>>>(
    () => [
      {
        accessorKey: 'surveyCode',
        header: 'Kode & Tanggal',
        meta: { sortField: 'surveyCode' },
        cell: ({ row }) => (
          <div className="space-y-0.5">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-xs font-bold text-sky-800">
                {row.original.surveyCode}
              </span>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                {row.original.sourceSystem}
              </span>
            </div>
            <p className="font-mono text-[11px] text-slate-500">
              {formatWibDate(row.original.surveyDate)}
            </p>
          </div>
        ),
      },
      {
        id: 'customer',
        header: 'Calon Pelanggan / Lokasi',
        cell: ({ row }) => {
          const cust = row.original.customerRel;
          return (
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-slate-900">
                {cust?.fullName ?? 'Belum Terhubung Pelanggan'}
              </p>
              <p className="line-clamp-1 text-xs text-slate-500">
                {cust ? `${cust.customerCode} • ${cust.address}` : '-'}
              </p>
            </div>
          );
        },
      },
      {
        id: 'gpsAndPhotos',
        header: 'GPS & Foto',
        cell: ({ row }) => (
          <div className="space-y-0.5 text-xs">
            {row.original.latitude !== null &&
            row.original.longitude !== null ? (
              <p className="inline-flex items-center gap-1 font-mono text-[11px] text-teal-800">
                <MapPin className="h-3 w-3 shrink-0" strokeWidth={1.75} />
                <span>
                  {Number(row.original.latitude).toFixed(5)},{' '}
                  {Number(row.original.longitude).toFixed(5)}
                </span>
              </p>
            ) : (
              <p className="text-[11px] text-slate-400">Tanpa koordinat</p>
            )}
            <p className="font-mono text-[11px] text-slate-500">
              {row.original.attachments.length} foto •{' '}
              {row.original.septicTankCapacityLiter !== null
                ? `${Number(
                    row.original.septicTankCapacityLiter
                  ).toLocaleString('id-ID')} L`
                : 'Kapasitas -'}
            </p>
          </div>
        ),
      },
      {
        id: 'willing',
        header: 'Kesediaan',
        cell: ({ row }) => {
          if (row.original.willingToSubscribe === true) {
            return (
              <StatusBadge
                status="AKTIF"
                label="BERSEDIA"
                showDot={false}
                mono
              />
            );
          }
          if (row.original.willingToSubscribe === false) {
            return (
              <StatusBadge
                status="NONAKTIF"
                label="TIDAK BERSEDIA"
                showDot={false}
                mono
              />
            );
          }
          return <span className="text-xs text-slate-400">-</span>;
        },
      },
      {
        accessorKey: 'status',
        header: 'Status Survei',
        meta: { sortField: 'status' },
        cell: ({ row }) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={row.original.status} />
            {row.original.canFollowUpToCustomerConversion ? (
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 ring-1 ring-emerald-200">
                SIAP KONVERSI
              </span>
            ) : null}
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        cell: ({ row }) => {
          const item = row.original;
          const canContinueEdit =
            isSurveyor &&
            (item.status === 'DRAF' || item.status === 'SURVEI_ULANG');

          return (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button asChild variant="outline" size="sm">
                <Link href={`/survei/${item.id}`}>
                  <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Rincian</span>
                </Link>
              </Button>
              {canContinueEdit ? (
                <Button asChild size="sm">
                  <Link href={`/survei/baru?surveyId=${item.id}`}>
                    <span>
                      {item.status === 'DRAF' ? 'Lanjutkan' : 'Survei Ulang'}
                    </span>
                  </Link>
                </Button>
              ) : null}
            </div>
          );
        },
      },
    ],
    [isSurveyor]
  );

  const statusOptions = React.useMemo(() => {
    const base = [
      { value: 'DIKIRIM', label: 'Dikirim (Antrean Periksa)' },
      { value: 'DIPERIKSA', label: 'Sedang Diperiksa' },
      { value: 'DITERIMA', label: 'Diterima Pengawas' },
      { value: 'SURVEI_ULANG', label: 'Perlu Survei Ulang' },
      { value: 'DITOLAK', label: 'Ditolak' },
    ];
    if (isSurveyor) {
      return [{ value: 'DRAF', label: 'Draf Saya (Belum Dikirim)' }, ...base];
    }
    return base;
  }, [isSurveyor]);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'SIMPAL', href: '/dashboard' },
          { label: 'Survei Pelanggan Baru' },
        ]}
        title="Survei Calon Pelanggan & Tangki Septik"
        description="Pendataan lapangan rumah dan tangki septik ramah telepon genggam (GPS, foto kamera, draf offline IndexedDB), pemeriksaan Pengawas, serta impor mWater."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canImportMwater ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px]"
                onClick={() => setImportDialogOpen(true)}
              >
                <FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} />
                <span>Impor mWater</span>
              </Button>
            ) : null}
            {isSurveyor ? (
              <Button asChild className="min-h-[44px]">
                <Link href="/survei/baru">
                  <Plus className="h-4 w-4" strokeWidth={1.75} />
                  <span>Formulir Survei Baru</span>
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Panel Antrean Draf Offline IndexedDB khusus SURVEYOR (FR-SRV-06 & NFR-08) */}
      {isSurveyor && offlineDrafts.length > 0 ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 shadow-xs">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                <CloudOff className="h-5 w-5" strokeWidth={1.75} />
              </div>
              <div>
                <p className="font-heading text-sm font-bold text-amber-950">
                  {offlineDrafts.length} Draf Survei Tersimpan di Perangkat (IndexedDB)
                </p>
                <p className="text-xs text-amber-900">
                  Draf dan foto kamera Anda tersimpan aman di perangkat meskipun sinyal terputus. Draf lokal belum terlihat oleh Pengawas sampai dikirim.
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              className="min-h-[44px] shrink-0"
              disabled={isSyncingOffline}
              onClick={() => void handleSyncOfflineQueue()}
            >
              <RefreshCw
                className={`h-4 w-4 ${isSyncingOffline ? 'animate-spin' : ''}`}
              />
              <span>
                {isSyncingOffline ? 'Menyinkronkan...' : 'Kirim Semua Antrean'}
              </span>
            </Button>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {offlineDrafts.map((draft) => (
              <div
                key={draft.clientDraftId}
                className="flex flex-col justify-between gap-2 rounded-lg border border-amber-200 bg-white p-3 text-xs sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono font-bold text-slate-900">
                      {draft.entityCode}
                    </span>
                    <StatusBadge
                      status="MENUNGGU_VALIDASI"
                      label={OFFLINE_SYNC_LABELS[draft.syncStatus]}
                    />
                  </div>
                  <p className="truncate text-slate-600">
                    {draft.photos.length} foto tersimpan • ID:{' '}
                    <span className="font-mono">
                      {draft.clientDraftId.slice(0, 8)}
                    </span>
                  </p>
                  {draft.lastError ? (
                    <p className="text-[11px] font-medium text-rose-700">
                      {draft.lastError}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={`/survei/baru?offlineDraftId=${draft.clientDraftId}`}
                    >
                      <span>Lanjutkan</span>
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="text-rose-700 hover:bg-rose-50"
                    onClick={() =>
                      void handleDeleteLocalDraft(draft.clientDraftId)
                    }
                  >
                    <span>Hapus</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={isSurveyor ? 'Survei & Draf Saya' : 'Total Survei Terkirim'}
          value={initialStats.totalVisibleCount}
          subtitle={
            isSurveyor
              ? 'Termasuk draf yang belum dikirim'
              : 'Draf surveyor disembunyikan otomatis'
          }
          icon={ClipboardCheck}
          tone="primary"
        />
        <StatCard
          label="Menunggu Pemeriksaan"
          value={initialStats.awaitingReviewCount}
          subtitle="Berstatus DIKIRIM / DIPERIKSA"
          icon={Clock}
          tone={initialStats.awaitingReviewCount > 0 ? 'amber' : 'slate'}
        />
        <StatCard
          label="Diterima & Bersedia"
          value={initialStats.acceptedWillingCount}
          subtitle="Siap tindak lanjut konversi FR-PLG-06"
          icon={CheckCircle2}
          tone="teal"
        />
        <StatCard
          label={isSurveyor ? 'Draf & Survei Ulang' : 'Penugasan Survei Ulang'}
          value={initialStats.resurveyOrDraftCount}
          subtitle="Memerlukan kelengkapan lapangan"
          icon={RotateCcw}
          tone={initialStats.resurveyOrDraftCount > 0 ? 'amber' : 'slate'}
        />
      </div>

      {/* Tabel Utama Survei */}
      <DataTable
        columns={columns}
        data={rows}
        totalItems={totalItems}
        totalPages={totalPages}
        query={query}
        onQueryChange={(next) => setQuery((prev) => ({ ...prev, ...next }))}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onRetry={() => void fetchSurveys(query)}
        searchPlaceholder="Cari kode survei, nama calon pelanggan, kondisi tangki, atau kode mWater..."
        statusOptions={statusOptions}
        emptyTitle="Belum ada data survei calon pelanggan"
        emptyDescription={
          isSurveyor
            ? 'Mulai isi formulir survei baru dari telepon genggam di lapangan.'
            : 'Hasil survei yang telah dikirim surveyor atau diimpor dari mWater akan tampil di sini.'
        }
      />

      {canImportMwater ? (
        <MwaterImportDialog
          open={importDialogOpen}
          onOpenChange={setImportDialogOpen}
          onImportSuccess={() => void fetchSurveys(query)}
        />
      ) : null}
    </div>
  );
}
