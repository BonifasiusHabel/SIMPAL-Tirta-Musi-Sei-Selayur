'use client';

import * as React from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import {
  AlertTriangle,
  BellRing,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Clock,
  CloudOff,
  Eye,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import { hasRole, type AuthenticatedUser } from '@/lib/rbac';
import {
  flushOfflineQueue,
  listOfflineDrafts,
  OFFLINE_SYNC_LABELS,
  type OfflineFieldDraft,
} from '@/lib/offline-queue';
import {
  DataTable,
  type DataTableQueryState,
} from '@/components/shared/data-table';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface FleetSelectOption {
  id: string;
  code: string;
  plateNumber: string;
  capacityLiter: number | null;
}

export interface OfficerSelectOption {
  id: string;
  username: string;
  fullName: string;
}

export interface CustomerSelectOption {
  id: string;
  customerCode: string;
  fullName: string;
  customerStatus: string;
  serviceType: string | null;
}

interface ServiceRequestRow {
  id: string;
  requestCode: string;
  customerId: string;
  serviceType: 'L2T2' | 'L2T3';
  requestedAt: string;
  channel: string | null;
  description: string | null;
  verificationStatus: string;
  verificationNotes: string | null;
  status: string;
  customerRel: {
    id: string;
    customerCode: string;
    fullName: string;
    phoneNumber: string | null;
    address: string;
    piiMasked?: boolean;
  };
  latestSchedule?: {
    id: string;
    scheduleCode: string;
    scheduledStart: string;
    status: string;
  } | null;
}

interface ScheduleRow {
  id: string;
  scheduleCode: string;
  serviceRequestId: string;
  scheduledStart: string;
  scheduledEnd: string | null;
  status: string;
  volumeLiter: number | null;
  evidenceCount: number;
  vehicleFleetRel?: {
    id: string;
    code: string;
    plateNumber: string;
  } | null;
  officers: Array<{
    userId: string;
    user: {
      id: string;
      username: string;
      fullName: string;
    };
  }>;
  serviceRequestRel: {
    id: string;
    requestCode: string;
    serviceType: 'L2T2' | 'L2T3';
    customerRel: {
      id: string;
      customerCode: string;
      fullName: string;
      address: string;
      phoneNumber: string | null;
    };
  };
}

interface ReminderRow {
  id: string;
  scheduleCode: string;
  serviceRequestId: string;
  completedAt: string | null;
  nextDueDate: string | null;
  daysRemaining: number;
  reminderStatus: string;
  serviceRequestRel: {
    id: string;
    requestCode: string;
    serviceType: string;
    customerRel: {
      id: string;
      customerCode: string;
      fullName: string;
      phoneNumber: string | null;
      address: string;
    };
  };
}

interface DesludgingStats {
  awaitingVerificationCount: number;
  activeSchedulesCount: number;
  awaitingConfirmationCount: number;
  completedSchedulesCount: number;
}

function formatWibDateTime(iso: string | null): string {
  if (!iso) return '-';
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso)) + ' WIB'
    );
  } catch {
    return iso;
  }
}

function formatWibDateOnly(iso: string | null): string {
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

function defaultTomorrowDateTimeLocal(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T09:00`;
}

export function DesludgingModuleClient({
  user,
  initialStats,
  fleets,
  officers,
  customers,
  periodicMonths: initialPeriodicMonths,
}: {
  user: AuthenticatedUser;
  initialStats: DesludgingStats;
  fleets: FleetSelectOption[];
  officers: OfficerSelectOption[];
  customers: CustomerSelectOption[];
  periodicMonths: number | null;
}) {
  const isCs = user.roleCode === 'CS';
  const isPengawas = user.roleCode === 'PENGAWAS';
  const isOfficer = user.roleCode === 'PETUGAS_L2T';
  const canSeeReminders = hasRole(user.roleCode, ['PENGAWAS', 'CS', 'ADMIN']);

  const [activeTab, setActiveTab] = React.useState<string>(
    isOfficer ? 'my-tasks' : 'requests'
  );
  const [stats] = React.useState<DesludgingStats>(initialStats);
  const [periodicMonths, setPeriodicMonths] = React.useState<number | null>(
    initialPeriodicMonths
  );

  // Offline Drafts State
  const [offlineDrafts, setOfflineDrafts] = React.useState<OfflineFieldDraft[]>([]);
  const [isFlushingOffline, setIsFlushingOffline] = React.useState(false);

  const refreshOfflineDrafts = React.useCallback(async () => {
    try {
      const drafts = await listOfflineDrafts({ module: 'SCHEDULE_STATUS' });
      setOfflineDrafts(drafts);
    } catch {
      // Abaikan bila IndexedDB tidak tersedia
    }
  }, []);

  React.useEffect(() => {
    void refreshOfflineDrafts();
  }, [refreshOfflineDrafts]);

  // Tab 1: Service Requests Table State
  const [reqRows, setReqRows] = React.useState<ServiceRequestRow[]>([]);
  const [reqTotalItems, setReqTotalItems] = React.useState(0);
  const [reqTotalPages, setReqTotalPages] = React.useState(0);
  const [reqLoading, setReqLoading] = React.useState(true);
  const [reqError, setReqError] = React.useState<string | null>(null);
  const [reqServiceType, setReqServiceType] = React.useState('__ALL__');
  const [reqQuery, setReqQuery] = React.useState<DataTableQueryState>({
    page: 1,
    pageSize: 20,
    search: '',
    sort: 'requestedAt:desc',
    status: '',
    dateFrom: '',
    dateTo: '',
  });

  // Tab 2 & 3: Schedules Table State
  const [schedRows, setSchedRows] = React.useState<ScheduleRow[]>([]);
  const [schedTotalItems, setSchedTotalItems] = React.useState(0);
  const [schedTotalPages, setSchedTotalPages] = React.useState(0);
  const [schedLoading, setSchedLoading] = React.useState(true);
  const [schedError, setSchedError] = React.useState<string | null>(null);
  const [schedServiceType, setSchedServiceType] = React.useState('__ALL__');
  const [schedQuery, setSchedQuery] = React.useState<DataTableQueryState>({
    page: 1,
    pageSize: 20,
    search: '',
    sort: 'scheduledStart:desc',
    status: '',
    dateFrom: '',
    dateTo: '',
  });

  // Tab 4: Reminders State
  const [remRows, setRemRows] = React.useState<ReminderRow[]>([]);
  const [remTotalItems, setRemTotalItems] = React.useState(0);
  const [remTotalPages, setRemTotalPages] = React.useState(0);
  const [remLoading, setRemLoading] = React.useState(false);
  const [remError, setRemError] = React.useState<string | null>(null);
  const [remQuery, setRemQuery] = React.useState<DataTableQueryState>({
    page: 1,
    pageSize: 20,
    search: '',
    sort: 'nextDueDate:asc',
    status: '',
    dateFrom: '',
    dateTo: '',
  });

  // Dialog 1: Create Service Request (CS)
  const [createReqOpen, setCreateReqOpen] = React.useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = React.useState('');
  const [newServiceType, setNewServiceType] = React.useState<'L2T2' | 'L2T3'>('L2T2');
  const [newChannel, setNewChannel] = React.useState('TELEPON');
  const [newDescription, setNewDescription] = React.useState('');
  const [isCreatingReq, setIsCreatingReq] = React.useState(false);

  // Dialog 2: Verify Service Request (PENGAWAS)
  const [verifyTarget, setVerifyTarget] = React.useState<ServiceRequestRow | null>(null);
  const [verifyDecision, setVerifyDecision] = React.useState<
    'DISETUJUI' | 'DITOLAK' | 'PERLU_SURVEI'
  >('DISETUJUI');
  const [verifyNotes, setVerifyNotes] = React.useState('');
  const [isVerifying, setIsVerifying] = React.useState(false);

  // Dialog 3: Schedule Armada & Petugas (PENGAWAS)
  const [scheduleTarget, setScheduleTarget] =
    React.useState<ServiceRequestRow | null>(null);
  const [selectedFleetId, setSelectedFleetId] = React.useState('');
  const [selectedOfficerIds, setSelectedOfficerIds] = React.useState<string[]>([]);
  const [schedStartLocal, setSchedStartLocal] = React.useState('');
  const [schedDurationHours, setSchedDurationHours] = React.useState('2');
  const [isScheduling, setIsScheduling] = React.useState(false);

  const fetchRequests = React.useCallback(async () => {
    setReqLoading(true);
    setReqError(null);
    try {
      const params = new URLSearchParams({
        page: String(reqQuery.page),
        pageSize: String(reqQuery.pageSize),
      });
      if (reqQuery.search) params.set('search', reqQuery.search);
      if (reqQuery.sort) params.set('sort', reqQuery.sort);
      if (reqQuery.status) params.set('status', reqQuery.status);
      if (reqQuery.dateFrom) params.set('dateFrom', reqQuery.dateFrom);
      if (reqQuery.dateTo) params.set('dateTo', reqQuery.dateTo);
      if (reqServiceType !== '__ALL__') {
        params.set('serviceType', reqServiceType);
      }

      const res = await fetch(`/api/service-requests?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? 'Gagal memuat daftar pengajuan.');
      }
      setReqRows((json.data ?? []) as ServiceRequestRow[]);
      setReqTotalItems(json.totalItems ?? 0);
      setReqTotalPages(json.totalPages ?? 0);
    } catch (err) {
      setReqError(
        err instanceof Error ? err.message : 'Gagal memuat daftar pengajuan.'
      );
    } finally {
      setReqLoading(false);
    }
  }, [reqQuery, reqServiceType]);

  const fetchSchedules = React.useCallback(async () => {
    setSchedLoading(true);
    setSchedError(null);
    try {
      const params = new URLSearchParams({
        page: String(schedQuery.page),
        pageSize: String(schedQuery.pageSize),
      });
      if (schedQuery.search) params.set('search', schedQuery.search);
      if (schedQuery.sort) params.set('sort', schedQuery.sort);
      if (schedQuery.status) params.set('status', schedQuery.status);
      if (schedQuery.dateFrom) params.set('dateFrom', schedQuery.dateFrom);
      if (schedQuery.dateTo) params.set('dateTo', schedQuery.dateTo);
      if (schedServiceType !== '__ALL__') {
        params.set('serviceType', schedServiceType);
      }

      const res = await fetch(`/api/desludging-schedules?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? 'Gagal memuat daftar jadwal penyedotan.');
      }
      setSchedRows((json.data ?? []) as ScheduleRow[]);
      setSchedTotalItems(json.totalItems ?? 0);
      setSchedTotalPages(json.totalPages ?? 0);
    } catch (err) {
      setSchedError(
        err instanceof Error ? err.message : 'Gagal memuat jadwal penyedotan.'
      );
    } finally {
      setSchedLoading(false);
    }
  }, [schedQuery, schedServiceType]);

  const fetchReminders = React.useCallback(async () => {
    if (!canSeeReminders) return;
    setRemLoading(true);
    setRemError(null);
    try {
      const params = new URLSearchParams({
        page: String(remQuery.page),
        pageSize: String(remQuery.pageSize),
      });
      if (remQuery.search) params.set('search', remQuery.search);
      if (remQuery.sort) params.set('sort', remQuery.sort);
      if (remQuery.status) params.set('status', remQuery.status);
      if (remQuery.dateFrom) params.set('dateFrom', remQuery.dateFrom);
      if (remQuery.dateTo) params.set('dateTo', remQuery.dateTo);

      const res = await fetch(
        `/api/desludging-schedules/reminders?${params.toString()}`
      );
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message ?? 'Gagal memuat daftar pengingat berkala.');
      }
      setRemRows((json.data ?? []) as ReminderRow[]);
      setRemTotalItems(json.totalItems ?? 0);
      setRemTotalPages(json.totalPages ?? 0);
      if (json.config) {
        setPeriodicMonths(json.config.periodicMonths ?? null);
      }
    } catch (err) {
      setRemError(
        err instanceof Error ? err.message : 'Gagal memuat pengingat berkala.'
      );
    } finally {
      setRemLoading(false);
    }
  }, [canSeeReminders, remQuery]);

  React.useEffect(() => {
    void fetchRequests();
  }, [fetchRequests]);

  React.useEffect(() => {
    void fetchSchedules();
  }, [fetchSchedules]);

  React.useEffect(() => {
    if (activeTab === 'reminders') {
      void fetchReminders();
    }
  }, [activeTab, fetchReminders]);

  async function handleFlushOffline() {
    setIsFlushingOffline(true);
    try {
      const result = await flushOfflineQueue({ module: 'SCHEDULE_STATUS' });
      await refreshOfflineDrafts();
      if (result.status === 'AUTH_REQUIRED') {
        toast.warning(
          'Sesi Anda telah berakhir. Silakan masuk ulang; draf dan foto lokal Anda tetap aman tersimpan.'
        );
      } else if (result.syncedCount > 0) {
        toast.success(`${result.syncedCount} draf tugas offline berhasil dikirim.`);
        await fetchSchedules();
        await fetchRequests();
      } else if (result.failedCount > 0) {
        toast.error('Sebagian draf gagal dikirim. Periksa koneksi jaringan.');
      }
    } finally {
      setIsFlushingOffline(false);
    }
  }

  async function handleCreateRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCustomerId) {
      toast.error('Pilih data induk pelanggan terlebih dahulu.');
      return;
    }
    setIsCreatingReq(true);
    try {
      const res = await fetch('/api/service-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: selectedCustomerId,
          serviceType: newServiceType,
          channel: newChannel,
          description: newDescription.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal mencatat pengajuan penyedotan.');
        return;
      }
      toast.success(
        `Pengajuan ${json.data?.requestCode ?? ''} (${newServiceType}) berhasil dicatat.`
      );
      setCreateReqOpen(false);
      setNewDescription('');
      await fetchRequests();
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsCreatingReq(false);
    }
  }

  async function handleVerifyRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!verifyTarget) return;
    setIsVerifying(true);
    try {
      const res = await fetch(
        `/api/service-requests/${verifyTarget.id}/verify`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            decision: verifyDecision,
            notes: verifyNotes.trim() || null,
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal menyimpan keputusan verifikasi.');
        return;
      }
      toast.success(
        `Pengajuan ${verifyTarget.requestCode} diverifikasi: ${verifyDecision}.`
      );
      setVerifyTarget(null);
      setVerifyNotes('');
      await fetchRequests();
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsVerifying(false);
    }
  }

  const openScheduleDialog = React.useCallback(
    (reqRow: ServiceRequestRow) => {
      setScheduleTarget(reqRow);
      setSelectedFleetId(fleets[0]?.id ?? '');
      setSelectedOfficerIds(officers[0] ? [officers[0].id] : []);
      setSchedStartLocal(defaultTomorrowDateTimeLocal());
      setSchedDurationHours('2');
    },
    [fleets, officers]
  );

  function toggleOfficerSelection(officerId: string) {
    setSelectedOfficerIds((prev) =>
      prev.includes(officerId)
        ? prev.filter((id) => id !== officerId)
        : [...prev, officerId]
    );
  }

  async function handleCreateSchedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scheduleTarget) return;
    if (!schedStartLocal) {
      toast.error('Waktu mulai jadwal wajib diisi.');
      return;
    }
    if (selectedOfficerIds.length === 0) {
      toast.error('Pilih minimal satu petugas pelaksana.');
      return;
    }

    const startDate = new Date(schedStartLocal);
    const hours = Number.parseFloat(schedDurationHours) || 2;
    const endDate = new Date(startDate.getTime() + hours * 60 * 60 * 1000);

    setIsScheduling(true);
    try {
      const res = await fetch('/api/desludging-schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceRequestId: scheduleTarget.id,
          vehicleFleetId: selectedFleetId || null,
          scheduledStart: startDate.toISOString(),
          scheduledEnd: endDate.toISOString(),
          officerIds: selectedOfficerIds,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(
          json.message ??
            'Gagal menjadwalkan penyedotan. Periksa bentrok waktu armada atau petugas.'
        );
        return;
      }

      toast.success(
        `Jadwal ${json.data?.scheduleCode ?? ''} berhasil ditetapkan tanpa bentrok.`
      );
      setScheduleTarget(null);
      await Promise.all([fetchRequests(), fetchSchedules()]);
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsScheduling(false);
    }
  }

  const requestColumns = React.useMemo<Array<ColumnDef<ServiceRequestRow, unknown>>>(
    () => [
      {
        accessorKey: 'requestCode',
        header: 'Nomor & Jenis',
        meta: { sortField: 'requestCode' },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-1">
              <Link
                href={`/layanan-lumpur-tinja/${item.id}`}
                className="font-mono text-xs font-bold text-sky-700 hover:underline"
              >
                {item.requestCode}
              </Link>
              <div>
                <span className="inline-block rounded bg-sky-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-800">
                  {item.serviceType}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'customerRel',
        header: 'Pelanggan & Alamat',
        cell: ({ row }) => {
          const cust = row.original.customerRel;
          return (
            <div className="max-w-xs space-y-0.5">
              <p className="font-medium text-slate-900">{cust.fullName}</p>
              <p className="font-mono text-[11px] text-slate-500">
                {cust.customerCode} • {cust.phoneNumber ?? '-'}
              </p>
              <p className="line-clamp-1 text-xs text-slate-600">
                {cust.address}
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: 'requestedAt',
        header: 'Waktu Pengajuan',
        meta: { sortField: 'requestedAt' },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600">
            {formatWibDateTime(row.original.requestedAt)}
          </span>
        ),
      },
      {
        accessorKey: 'verificationStatus',
        header: 'Verifikasi',
        cell: ({ row }) => (
          <StatusBadge status={row.original.verificationStatus} />
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status Layanan',
        meta: { sortField: 'status' },
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: 'Aksi',
        meta: { align: 'right' },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {isPengawas &&
              item.status === 'BARU' &&
              (item.verificationStatus === 'MENUNGGU' ||
                item.verificationStatus === 'PERLU_SURVEI') ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setVerifyTarget(item);
                    setVerifyDecision('DISETUJUI');
                    setVerifyNotes('');
                  }}
                >
                  <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Verifikasi</span>
                </Button>
              ) : null}

              {isPengawas &&
              item.verificationStatus === 'DISETUJUI' &&
              item.status === 'TERVERIFIKASI' ? (
                <Button size="sm" onClick={() => openScheduleDialog(item)}>
                  <CalendarPlus className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Jadwalkan</span>
                </Button>
              ) : null}

              <Button asChild variant="outline" size="sm">
                <Link href={`/layanan-lumpur-tinja/${item.id}`}>
                  <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Rincian</span>
                </Link>
              </Button>
            </div>
          );
        },
      },
    ],
    [isPengawas, openScheduleDialog]
  );

  const scheduleColumns = React.useMemo<Array<ColumnDef<ScheduleRow, unknown>>>(
    () => [
      {
        accessorKey: 'scheduleCode',
        header: 'Kode Jadwal',
        meta: { sortField: 'scheduleCode' },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-0.5">
              <Link
                href={`/layanan-lumpur-tinja/${item.serviceRequestId}`}
                className="font-mono text-xs font-bold text-sky-700 hover:underline"
              >
                {item.scheduleCode}
              </Link>
              <p className="font-mono text-[11px] text-slate-500">
                {item.serviceRequestRel.requestCode} (
                {item.serviceRequestRel.serviceType})
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: 'customer',
        header: 'Pelanggan & Lokasi',
        cell: ({ row }) => {
          const cust = row.original.serviceRequestRel.customerRel;
          return (
            <div className="max-w-xs space-y-0.5">
              <p className="font-medium text-slate-900">{cust.fullName}</p>
              <p className="line-clamp-1 text-xs text-slate-600">
                {cust.address}
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: 'scheduledStart',
        header: 'Waktu Pelaksanaan',
        meta: { sortField: 'scheduledStart' },
        cell: ({ row }) => (
          <div className="font-mono text-xs text-slate-700">
            <p>{formatWibDateTime(row.original.scheduledStart)}</p>
            {row.original.scheduledEnd ? (
              <p className="text-[11px] text-slate-500">
                s.d. {formatWibDateTime(row.original.scheduledEnd)}
              </p>
            ) : null}
          </div>
        ),
      },
      {
        accessorKey: 'fleetAndOfficers',
        header: 'Armada & Petugas',
        cell: ({ row }) => (
          <div className="space-y-0.5 text-xs">
            <p className="font-mono font-semibold text-slate-800">
              {row.original.vehicleFleetRel?.plateNumber ?? 'Tanpa Armada'}
            </p>
            <p className="text-slate-600">
              {row.original.officers.map((o) => o.user.fullName).join(', ')}
            </p>
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status & Bukti',
        meta: { sortField: 'status' },
        cell: ({ row }) => (
          <div className="space-y-1">
            <StatusBadge status={row.original.status} />
            <p className="font-mono text-[11px] text-slate-500">
              {row.original.evidenceCount} foto bukti
            </p>
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'Tindak Lanjut',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <Button asChild variant="outline" size="sm">
            <Link href={`/layanan-lumpur-tinja/${row.original.serviceRequestId}`}>
              <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Buka Tugas</span>
            </Link>
          </Button>
        ),
      },
    ],
    []
  );

  const reminderColumns = React.useMemo<Array<ColumnDef<ReminderRow, unknown>>>(
    () => [
      {
        accessorKey: 'nextDueDate',
        header: 'Tenggat Berkala',
        meta: { sortField: 'nextDueDate' },
        cell: ({ row }) => (
          <div className="space-y-1">
            <p className="font-mono text-xs font-bold text-slate-900">
              {formatWibDateOnly(row.original.nextDueDate)}
            </p>
            <StatusBadge
              status={row.original.reminderStatus}
              label={
                row.original.daysRemaining < 0
                  ? `TERLAMBAT (${Math.abs(row.original.daysRemaining)} HARI)`
                  : `H-${row.original.daysRemaining} HARI`
              }
              mono
            />
          </div>
        ),
      },
      {
        accessorKey: 'customer',
        header: 'Pelanggan',
        cell: ({ row }) => {
          const cust = row.original.serviceRequestRel.customerRel;
          return (
            <div className="space-y-0.5">
              <p className="font-medium text-slate-900">{cust.fullName}</p>
              <p className="font-mono text-xs text-slate-500">
                {cust.customerCode} • {cust.phoneNumber ?? '-'}
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: 'serviceType',
        header: 'Jenis Layanan',
        cell: ({ row }) => (
          <span className="rounded bg-sky-50 px-2 py-0.5 font-mono text-xs font-semibold text-sky-800">
            {row.original.serviceRequestRel.serviceType}
          </span>
        ),
      },
      {
        accessorKey: 'completedAt',
        header: 'Penyedotan Terakhir',
        meta: { sortField: 'completedAt' },
        cell: ({ row }) => (
          <div className="font-mono text-xs text-slate-600">
            <p>{row.original.scheduleCode}</p>
            <p>{formatWibDateOnly(row.original.completedAt)}</p>
          </div>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <Button asChild variant="outline" size="sm">
            <Link
              href={`/layanan-lumpur-tinja/${row.original.serviceRequestId}`}
            >
              <span>Rincian</span>
            </Link>
          </Button>
        ),
      },
    ],
    []
  );

  const serviceTypeFilterSelect = (
    value: string,
    onChange: (next: string) => void
  ) => (
    <div className="w-40">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label="Saring jenis layanan L2T2/L2T3">
          <SelectValue placeholder="Semua L2T" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__ALL__">Semua (L2T2 & L2T3)</SelectItem>
          <SelectItem value="L2T2">L2T2</SelectItem>
          <SelectItem value="L2T3">L2T3</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Layanan Lumpur Tinja' },
        ]}
        title="Layanan Lumpur Tinja (L2T2 & L2T3)"
        description="Pengelolaan pengajuan penyedotan, verifikasi pengawas, penjadwalan armada & petugas anti-bentrok, bukti lapangan, dan pengingat berkala."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {offlineDrafts.length > 0 ? (
              <Button
                variant="secondary"
                onClick={() => void handleFlushOffline()}
                disabled={isFlushingOffline}
              >
                <RefreshCw
                  className={`h-4 w-4 ${isFlushingOffline ? 'animate-spin' : ''}`}
                  strokeWidth={1.75}
                />
                <span>Sinkronkan Draf ({offlineDrafts.length})</span>
              </Button>
            ) : null}

            {isCs ? (
              <Button
                onClick={() => {
                  setSelectedCustomerId(customers[0]?.id ?? '');
                  setNewServiceType('L2T2');
                  setCreateReqOpen(true);
                }}
              >
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                <span>Catat Pengajuan Penyedotan</span>
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Offline Queue Banner */}
      {offlineDrafts.length > 0 ? (
        <Alert variant="warning">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <CloudOff
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-800"
                strokeWidth={1.75}
              />
              <div>
                <AlertTitle>
                  {offlineDrafts.length} Draf Tugas Lapangan Tersimpan di IndexedDB
                </AlertTitle>
                <AlertDescription className="text-xs">
                  Status terakhir:{' '}
                  <strong>
                    {OFFLINE_SYNC_LABELS[offlineDrafts[0].syncStatus]}
                  </strong>
                  {offlineDrafts[0].lastError
                    ? ` — ${offlineDrafts[0].lastError}`
                    : ''}
                </AlertDescription>
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleFlushOffline()}
              disabled={isFlushingOffline}
            >
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Kirim Sekarang</span>
            </Button>
          </div>
        </Alert>
      ) : null}

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Menunggu Verifikasi"
          value={stats.awaitingVerificationCount}
          subtitle="Pengajuan baru dari CS"
          icon={ClipboardList}
          tone="amber"
        />
        <StatCard
          label="Jadwal Aktif / Berlangsung"
          value={stats.activeSchedulesCount}
          subtitle="Armada & petugas terjadwal"
          icon={Truck}
          tone="primary"
        />
        <StatCard
          label="Menunggu Konfirmasi"
          value={stats.awaitingConfirmationCount}
          subtitle="Bukti foto siap diperiksa"
          icon={Clock}
          tone="amber"
        />
        <StatCard
          label="Penyedotan Selesai"
          value={stats.completedSchedulesCount}
          subtitle="Terkonfirmasi pengawas"
          icon={CheckCircle2}
          tone="teal"
        />
      </div>

      {/* Main Module Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="overflow-x-auto pb-1">
          <TabsList>
            {isOfficer ? (
              <TabsTrigger value="my-tasks">
                <Truck className="h-4 w-4" strokeWidth={1.75} />
                <span>Tugas Saya</span>
              </TabsTrigger>
            ) : null}
            <TabsTrigger value="requests">
              <ClipboardList className="h-4 w-4" strokeWidth={1.75} />
              <span>Pengajuan Layanan</span>
            </TabsTrigger>
            <TabsTrigger value="schedules">
              <CalendarPlus className="h-4 w-4" strokeWidth={1.75} />
              <span>Penjadwalan Armada</span>
            </TabsTrigger>
            {canSeeReminders ? (
              <TabsTrigger value="reminders">
                <BellRing className="h-4 w-4" strokeWidth={1.75} />
                <span>Pengingat Berkala</span>
              </TabsTrigger>
            ) : null}
          </TabsList>
        </div>

        {/* Tab Tugas Saya (PETUGAS_L2T) */}
        {isOfficer ? (
          <TabsContent value="my-tasks">
            <DataTable
              columns={scheduleColumns}
              data={schedRows}
              totalItems={schedTotalItems}
              totalPages={schedTotalPages}
              query={schedQuery}
              onQueryChange={(next) =>
                setSchedQuery((prev) => ({ ...prev, ...next }))
              }
              isLoading={schedLoading}
              errorMessage={schedError}
              onRetry={() => void fetchSchedules()}
              searchPlaceholder="Cari kode jadwal, pelanggan, atau armada tugas Anda..."
              statusOptions={[
                { value: 'TERJADWAL', label: 'Status: TERJADWAL' },
                { value: 'BERANGKAT', label: 'Status: BERANGKAT' },
                { value: 'BERLANGSUNG', label: 'Status: BERLANGSUNG' },
                {
                  value: 'SELESAI_MENUNGGU_KONFIRMASI',
                  label: 'Status: MENUNGGU KONFIRMASI',
                },
                { value: 'SELESAI', label: 'Status: SELESAI' },
              ]}
              toolbarExtra={serviceTypeFilterSelect(schedServiceType, (v) => {
                setSchedServiceType(v);
                setSchedQuery((p) => ({ ...p, page: 1 }));
              })}
              emptyTitle="Belum ada tugas penyedotan ditugaskan kepada Anda"
              emptyDescription="Jadwal baru dari pengawas akan langsung muncul di daftar ini beserta pemberitahuan aplikasi."
            />
          </TabsContent>
        ) : null}

        {/* Tab Pengajuan */}
        <TabsContent value="requests">
          <DataTable
            columns={requestColumns}
            data={reqRows}
            totalItems={reqTotalItems}
            totalPages={reqTotalPages}
            query={reqQuery}
            onQueryChange={(next) =>
              setReqQuery((prev) => ({ ...prev, ...next }))
            }
            isLoading={reqLoading}
            errorMessage={reqError}
            onRetry={() => void fetchRequests()}
            searchPlaceholder="Cari nomor pengajuan, kode/nama pelanggan..."
            statusOptions={[
              { value: 'BARU', label: 'Status: BARU' },
              { value: 'TERVERIFIKASI', label: 'Status: TERVERIFIKASI' },
              { value: 'TERJADWAL', label: 'Status: TERJADWAL' },
              { value: 'BERLANGSUNG', label: 'Status: BERLANGSUNG' },
              { value: 'SELESAI', label: 'Status: SELESAI' },
              { value: 'BATAL', label: 'Status: BATAL' },
            ]}
            toolbarExtra={serviceTypeFilterSelect(reqServiceType, (v) => {
              setReqServiceType(v);
              setReqQuery((p) => ({ ...p, page: 1 }));
            })}
            emptyTitle="Belum ada pengajuan penyedotan"
            emptyDescription="Customer Service dapat mencatat pengajuan penyedotan L2T2 atau L2T3 yang terhubung ke data induk pelanggan."
          />
        </TabsContent>

        {/* Tab Penjadwalan */}
        <TabsContent value="schedules">
          <DataTable
            columns={scheduleColumns}
            data={schedRows}
            totalItems={schedTotalItems}
            totalPages={schedTotalPages}
            query={schedQuery}
            onQueryChange={(next) =>
              setSchedQuery((prev) => ({ ...prev, ...next }))
            }
            isLoading={schedLoading}
            errorMessage={schedError}
            onRetry={() => void fetchSchedules()}
            searchPlaceholder="Cari kode jadwal, pelanggan, atau nomor polisi armada..."
            statusOptions={[
              { value: 'TERJADWAL', label: 'Status: TERJADWAL' },
              { value: 'BERANGKAT', label: 'Status: BERANGKAT' },
              { value: 'BERLANGSUNG', label: 'Status: BERLANGSUNG' },
              {
                value: 'SELESAI_MENUNGGU_KONFIRMASI',
                label: 'Status: MENUNGGU KONFIRMASI',
              },
              { value: 'SELESAI', label: 'Status: SELESAI' },
              { value: 'JADWAL_ULANG', label: 'Status: JADWAL ULANG' },
              { value: 'BATAL', label: 'Status: BATAL' },
            ]}
            toolbarExtra={serviceTypeFilterSelect(schedServiceType, (v) => {
              setSchedServiceType(v);
              setSchedQuery((p) => ({ ...p, page: 1 }));
            })}
            emptyTitle="Belum ada jadwal penyedotan"
            emptyDescription="Pengawas dapat menjadwalkan pengajuan yang telah berstatus TERVERIFIKASI."
          />
        </TabsContent>

        {/* Tab Pengingat Berkala (FR-L2T-06) */}
        {canSeeReminders ? (
          <TabsContent value="reminders" className="space-y-4">
            {periodicMonths === null ? (
              <Alert variant="warning">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-800"
                    strokeWidth={1.75}
                  />
                  <div className="space-y-1">
                    <AlertTitle>
                      Periode Penyedotan Berkala Menunggu Validasi Narasumber (A-08)
                    </AlertTitle>
                    <AlertDescription className="text-xs leading-relaxed">
                      Kunci pengaturan <code>l2t_periodic_months</code> pada Pengaturan Sistem masih kosong (<code>MENUNGGU_VALIDASI</code>). Sistem tidak mengarang angka bulan periode penyedotan; perhitungan otomatis <code>next_due_date</code> akan aktif segera setelah periode resmi ditetapkan oleh Admin Sistem.
                    </AlertDescription>
                  </div>
                </div>
              </Alert>
            ) : (
              <Alert variant="info">
                <AlertDescription className="text-xs">
                  Periode penyedotan berkala aktif: setiap{' '}
                  <strong className="font-mono">{periodicMonths} bulan</strong>{' '}
                  sejak tanggal realisasi penyedotan terakhir.
                </AlertDescription>
              </Alert>
            )}

            <DataTable
              columns={reminderColumns}
              data={remRows}
              totalItems={remTotalItems}
              totalPages={remTotalPages}
              query={remQuery}
              onQueryChange={(next) =>
                setRemQuery((prev) => ({ ...prev, ...next }))
              }
              isLoading={remLoading}
              errorMessage={remError}
              onRetry={() => void fetchReminders()}
              searchPlaceholder="Cari pelanggan atau kode jadwal berkala..."
              statusOptions={[
                { value: 'TERLAMBAT', label: 'Melewati Tenggat (TERLAMBAT)' },
                {
                  value: 'MENDEKATI_TENGGAT',
                  label: 'Mendekati Tenggat (≤30 Hari)',
                },
                {
                  value: 'SEMUA',
                  label: 'Semua Jadwal Berkala Tercatat',
                },
              ]}
              emptyTitle="Belum ada pelanggan yang mendekati jadwal berkala"
              emptyDescription="Daftar ini otomatis menampilkan pelanggan yang memiliki jadwal penyedotan berkala mendekati atau melewati tenggat."
            />
          </TabsContent>
        ) : null}
      </Tabs>

      {/* Dialog Catat Pengajuan (CS) */}
      {isCs ? (
        <Dialog open={createReqOpen} onOpenChange={setCreateReqOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Catat Pengajuan Penyedotan Lumpur Tinja</DialogTitle>
              <DialogDescription>
                Pengajuan wajib terhubung ke data induk pelanggan aktif (BR-01) dan dibedakan menurut layanan L2T2 atau L2T3.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleCreateRequest} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="req-customer">Data Induk Pelanggan *</Label>
                <Select
                  value={selectedCustomerId}
                  onValueChange={setSelectedCustomerId}
                  disabled={isCreatingReq}
                >
                  <SelectTrigger id="req-customer">
                    <SelectValue placeholder="Pilih pelanggan terdaftar" />
                  </SelectTrigger>
                  <SelectContent>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.customerCode} — {c.fullName} ({c.customerStatus})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="req-stype">Jenis Layanan *</Label>
                  <Select
                    value={newServiceType}
                    onValueChange={(v) => setNewServiceType(v as 'L2T2' | 'L2T3')}
                    disabled={isCreatingReq}
                  >
                    <SelectTrigger id="req-stype">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="L2T2">L2T2</SelectItem>
                      <SelectItem value="L2T3">L2T3</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="req-channel">Kanal Pengajuan</Label>
                  <Select
                    value={newChannel}
                    onValueChange={setNewChannel}
                    disabled={isCreatingReq}
                  >
                    <SelectTrigger id="req-channel">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TELEPON">TELEPON</SelectItem>
                      <SelectItem value="LOKET_KANTOR">LOKET KANTOR</SelectItem>
                      <SelectItem value="WHATSAPP">WHATSAPP</SelectItem>
                      <SelectItem value="BERKALA">JADWAL BERKALA</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="req-desc">Keterangan / Keluhan Akses Lokasi</Label>
                <Textarea
                  id="req-desc"
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Keterangan lebar jalan, patokan rumah, atau kondisi tangki..."
                  disabled={isCreatingReq}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateReqOpen(false)}
                  disabled={isCreatingReq}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isCreatingReq}>
                  {isCreatingReq ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Pengajuan</span>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Dialog Verifikasi Pengajuan (PENGAWAS) */}
      {isPengawas ? (
        <Dialog
          open={Boolean(verifyTarget)}
          onOpenChange={(open) => {
            if (!open) setVerifyTarget(null);
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                Verifikasi Pengajuan {verifyTarget?.requestCode}
              </DialogTitle>
              <DialogDescription>
                Pelanggan: <strong>{verifyTarget?.customerRel.fullName}</strong> (
                {verifyTarget?.serviceType}). Penolakan atau permintaan survei wajib disertai alasan minimal 5 karakter (BR-02).
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleVerifyRequest} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="ver-decision">Keputusan Pengawas *</Label>
                <Select
                  value={verifyDecision}
                  onValueChange={(v) =>
                    setVerifyDecision(
                      v as 'DISETUJUI' | 'DITOLAK' | 'PERLU_SURVEI'
                    )
                  }
                  disabled={isVerifying}
                >
                  <SelectTrigger id="ver-decision">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DISETUJUI">
                      DISETUJUI (Siap Dijadwalkan)
                    </SelectItem>
                    <SelectItem value="PERLU_SURVEI">
                      PERLU_SURVEI (Minta Survei Lapangan Dahulu)
                    </SelectItem>
                    <SelectItem value="DITOLAK">
                      DITOLAK (Batalkan Pengajuan Beralasan)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ver-notes">
                  Catatan / Alasan Verifikasi{' '}
                  {verifyDecision !== 'DISETUJUI' ? '*' : '(Opsional)'}
                </Label>
                <Textarea
                  id="ver-notes"
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  placeholder="Tuliskan catatan pemeriksaan atau alasan penolakan..."
                  disabled={isVerifying}
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setVerifyTarget(null)}
                  disabled={isVerifying}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isVerifying}>
                  {isVerifying ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Keputusan</span>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Dialog Buat Jadwal Armada & Petugas (PENGAWAS) */}
      {isPengawas ? (
        <Dialog
          open={Boolean(scheduleTarget)}
          onOpenChange={(open) => {
            if (!open) setScheduleTarget(null);
          }}
        >
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                Jadwalkan Penyedotan ({scheduleTarget?.requestCode})
              </DialogTitle>
              <DialogDescription>
                Sistem otomatis menolak jadwal yang bentrok waktu (HTTP 409) untuk armada maupun petugas pelaksana yang sama (BR-03).
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleCreateSchedule} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="sched-start">Waktu Mulai (WIB) *</Label>
                  <Input
                    id="sched-start"
                    type="datetime-local"
                    value={schedStartLocal}
                    onChange={(e) => setSchedStartLocal(e.target.value)}
                    disabled={isScheduling}
                    className="font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sched-dur">Estimasi Durasi (Jam)</Label>
                  <Select
                    value={schedDurationHours}
                    onValueChange={setSchedDurationHours}
                    disabled={isScheduling}
                  >
                    <SelectTrigger id="sched-dur">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">1 Jam</SelectItem>
                      <SelectItem value="2">2 Jam</SelectItem>
                      <SelectItem value="3">3 Jam</SelectItem>
                      <SelectItem value="4">4 Jam</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sched-fleet">Armada Truk Tangki *</Label>
                <Select
                  value={selectedFleetId}
                  onValueChange={setSelectedFleetId}
                  disabled={isScheduling}
                >
                  <SelectTrigger id="sched-fleet">
                    <SelectValue placeholder="Pilih armada aktif" />
                  </SelectTrigger>
                  <SelectContent>
                    {fleets.map((f) => (
                      <SelectItem key={f.id} value={f.id}>
                        {f.plateNumber} ({f.code})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Petugas Pelaksana (Pilih minimal 1) *</Label>
                <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  {officers.map((off) => {
                    const checked = selectedOfficerIds.includes(off.id);
                    return (
                      <label
                        key={off.id}
                        className="flex min-h-[36px] cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1 text-xs hover:bg-white"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOfficerSelection(off.id)}
                          disabled={isScheduling}
                          className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                        />
                        <span className="font-medium text-slate-900">
                          {off.fullName}
                        </span>
                        <span className="font-mono text-slate-500">
                          @{off.username}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setScheduleTarget(null)}
                  disabled={isScheduling}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isScheduling}>
                  {isScheduling ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Memeriksa Bentrok...</span>
                    </>
                  ) : (
                    <span>Tetapkan Jadwal</span>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
