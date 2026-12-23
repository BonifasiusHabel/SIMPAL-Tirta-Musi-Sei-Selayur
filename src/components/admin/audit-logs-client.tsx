'use client';

import * as React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Clock,
  Eye,
  Lock,
  ScrollText,
  ShieldAlert,
} from 'lucide-react';
import { AUDIT_ACTIONS } from '@/lib/audit';
import {
  DataTable,
  type DataTableQueryState,
} from '@/components/shared/data-table';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

interface AuditLogRow {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  oldValues: string | null;
  newValues: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  actorRel?: {
    id: string;
    username: string;
    fullName: string;
    roleCode: string;
  } | null;
}

interface AuditStats {
  totalLogs: number;
  todayLogs: number;
  criticalActionLogs: number;
}

function formatWibDateTime(iso: string): string {
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date(iso)) + ' WIB'
    );
  } catch {
    return iso;
  }
}

function prettyFormatJson(raw: string | null): string {
  if (!raw) return 'Tidak ada nilai (null)';
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('') || 'SY'
  );
}

export function AuditLogsClient({
  initialStats,
}: {
  initialStats: AuditStats;
}) {
  const [rows, setRows] = React.useState<AuditLogRow[]>([]);
  const [totalItems, setTotalItems] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [selectedLog, setSelectedLog] = React.useState<AuditLogRow | null>(null);

  const [query, setQuery] = React.useState<DataTableQueryState>({
    page: 1,
    pageSize: 20,
    search: '',
    sort: 'createdAt:desc',
    status: '',
    dateFrom: '',
    dateTo: '',
  });

  const fetchLogs = React.useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const params = new URLSearchParams({
        page: String(query.page),
        pageSize: String(query.pageSize),
      });
      if (query.search) params.set('search', query.search);
      if (query.sort) params.set('sort', query.sort);
      if (query.status) params.set('status', query.status);
      if (query.dateFrom) params.set('dateFrom', query.dateFrom);
      if (query.dateTo) params.set('dateTo', query.dateTo);

      const response = await fetch(`/api/audit-logs?${params.toString()}`);
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.message ?? 'Gagal memuat rekaman audit log.');
      }

      setRows((json.data ?? []) as AuditLogRow[]);
      setTotalItems(json.totalItems ?? 0);
      setTotalPages(json.totalPages ?? 0);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memuat rekaman audit log.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [query]);

  React.useEffect(() => {
    void fetchLogs();
  }, [fetchLogs]);

  const columns = React.useMemo<Array<ColumnDef<AuditLogRow, unknown>>>(
    () => [
      {
        accessorKey: 'createdAt',
        header: 'Waktu (WIB)',
        meta: { sortField: 'createdAt' },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-700">
            {formatWibDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        accessorKey: 'actorRel',
        header: 'Pelaku',
        cell: ({ row }) => {
          const actor = row.original.actorRel;
          return actor ? (
            <div>
              <p className="font-medium text-slate-900">{actor.fullName}</p>
              <p className="font-mono text-[11px] text-slate-500">
                @{actor.username} • {actor.roleCode}
              </p>
            </div>
          ) : (
            <span className="text-xs italic text-slate-400">Sistem</span>
          );
        },
      },
      {
        accessorKey: 'action',
        header: 'Aksi',
        meta: { sortField: 'action' },
        cell: ({ row }) => <StatusBadge status={row.original.action} mono />,
      },
      {
        accessorKey: 'entityType',
        header: 'Entitas & ID',
        meta: { sortField: 'entityType' },
        cell: ({ row }) => (
          <div>
            <p className="font-mono text-xs font-semibold text-slate-900">
              {row.original.entityType}
            </p>
            <p className="max-w-[180px] truncate font-mono text-[11px] text-slate-500">
              {row.original.entityId ?? '-'}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'ipAddress',
        header: 'Alamat IP',
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600">
            {row.original.ipAddress ?? '-'}
          </span>
        ),
      },
      {
        id: 'detail',
        header: 'Rincian',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSelectedLog(row.original)}
          >
            <Eye className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Periksa</span>
          </Button>
        ),
      },
    ],
    []
  );

  const actionOptions = React.useMemo(
    () =>
      AUDIT_ACTIONS.map((act) => ({
        value: act,
        label: `Aksi: ${act}`,
      })),
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Audit Log' },
        ]}
        title="Audit Log Aktivitas Sistem"
        description="Rekam jejak seluruh aksi masuk, penambahan, pembaruan, penonaktifan beralasan, ubah peran, dan ekspor data. Tidak dapat diubah atau dihapus."
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-3 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
            <Lock className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
            IMMUTABLE LOG
          </span>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Rekaman Audit"
          value={initialStats.totalLogs}
          subtitle="Tersimpan pada tabel audit_logs"
          icon={ScrollText}
          tone="primary"
        />
        <StatCard
          label="Aktivitas Hari Ini"
          value={initialStats.todayLogs}
          subtitle="Sejak pukul 00:00 WIB"
          icon={Clock}
          tone="teal"
        />
        <StatCard
          label="Aksi Kritis (VOID / ROLE / EXPORT)"
          value={initialStats.criticalActionLogs}
          subtitle="Penonaktifan, ubah peran, & ekspor"
          icon={ShieldAlert}
          tone="amber"
        />
      </div>

      <DataTable
        columns={columns}
        data={rows}
        totalItems={totalItems}
        totalPages={totalPages}
        query={query}
        onQueryChange={(next) => setQuery((prev) => ({ ...prev, ...next }))}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onRetry={() => void fetchLogs()}
        searchPlaceholder="Cari pelaku, entitas, aksi, atau isi perubahan..."
        statusOptions={actionOptions}
        statusPlaceholder="Semua Jenis Aksi"
        emptyTitle="Tidak ditemukan rekaman audit log"
        emptyDescription="Sesuaikan saringan jenis aksi atau rentang tanggal."
      />

      {/* Detail Timeline Sheet */}
      <Sheet
        open={Boolean(selectedLog)}
        onOpenChange={(open) => {
          if (!open) setSelectedLog(null);
        }}
      >
        <SheetContent
          side="right"
          className="w-full overflow-y-auto sm:max-w-xl"
        >
          {selectedLog ? (
            <div className="space-y-6">
              <SheetHeader>
                <div className="flex items-center gap-2">
                  <StatusBadge status={selectedLog.action} mono />
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    {selectedLog.entityType}
                  </span>
                </div>
                <SheetTitle>Rincian Jejak Audit</SheetTitle>
                <SheetDescription>
                  ID Rekaman:{' '}
                  <span className="font-mono text-xs">{selectedLog.id}</span>
                </SheetDescription>
              </SheetHeader>

              {/* Vertical Timeline Metadata Card */}
              <div className="relative space-y-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-700 font-heading text-xs font-bold text-white">
                    {getInitials(selectedLog.actorRel?.fullName ?? 'Sistem')}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-semibold text-slate-900">
                      {selectedLog.actorRel?.fullName ?? 'Proses Sistem'}
                    </p>
                    <p className="font-mono text-xs text-slate-600">
                      {selectedLog.actorRel
                        ? `@${selectedLog.actorRel.username} (${selectedLog.actorRel.roleCode})`
                        : 'Tanpa akun interaktif'}
                    </p>
                    <p className="font-mono text-xs text-sky-800">
                      {formatWibDateTime(selectedLog.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="grid gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600 sm:grid-cols-2">
                  <div>
                    <span className="font-semibold text-slate-700">
                      ID Entitas:
                    </span>
                    <p className="break-all font-mono">
                      {selectedLog.entityId ?? '-'}
                    </p>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-700">
                      Alamat IP:
                    </span>
                    <p className="font-mono">{selectedLog.ipAddress ?? '-'}</p>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="font-semibold text-slate-700">
                      Peramban / User-Agent:
                    </span>
                    <p className="break-words font-mono text-[11px] text-slate-500">
                      {selectedLog.userAgent ?? '-'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Before / After Payload Comparison */}
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Nilai Sebelum Perubahan (old_values)
                  </p>
                  <pre className="max-h-56 overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-200">
                    {prettyFormatJson(selectedLog.oldValues)}
                  </pre>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Nilai Sesudah Perubahan (new_values)
                  </p>
                  <pre className="max-h-64 overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-emerald-200">
                    {prettyFormatJson(selectedLog.newValues)}
                  </pre>
                </div>
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}
