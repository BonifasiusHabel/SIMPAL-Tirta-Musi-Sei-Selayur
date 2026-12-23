'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  CalendarClock,
  CalendarPlus,
  Camera,
  CheckCircle2,
  CloudOff,
  ExternalLink,
  FileCheck2,
  History,
  Loader2,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Truck,
  Upload,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import type { AuthenticatedUser } from '@/lib/rbac';
import {
  flushOfflineQueue,
  listOfflineDrafts,
  OFFLINE_SYNC_LABELS,
  saveOfflineDraft,
  type OfflineFieldDraft,
} from '@/lib/offline-queue';
import type {
  FleetSelectOption,
  OfficerSelectOption,
} from '@/components/desludging/desludging-module-client';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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

export interface ScheduleAttachmentView {
  id: string;
  entityId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  createdAt: string;
  downloadUrl: string;
  uploadedByRel?: {
    id: string;
    username: string;
    fullName: string;
  } | null;
}

export interface ScheduleDetailItemView {
  id: string;
  scheduleCode: string;
  serviceRequestId: string;
  vehicleFleetId: string | null;
  scheduledStart: string;
  scheduledEnd: string | null;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  volumeLiter: number | null;
  officerNotes: string | null;
  confirmedAt: string | null;
  confirmationNotes: string | null;
  cancelReason: string | null;
  nextDueDate: string | null;
  createdAt: string;
  vehicleFleetRel?: {
    id: string;
    code: string;
    plateNumber: string;
    vehicleType: string | null;
  } | null;
  confirmedByRel?: {
    id: string;
    username: string;
    fullName: string;
  } | null;
  officers: Array<{
    id: string;
    userId: string;
    assignmentRole: string | null;
    user: {
      id: string;
      username: string;
      fullName: string;
    };
  }>;
  attachments: ScheduleAttachmentView[];
}

export interface ServiceRequestDetailView {
  id: string;
  requestCode: string;
  customerId: string;
  serviceType: 'L2T2' | 'L2T3';
  requestedAt: string;
  channel: string | null;
  description: string | null;
  verificationStatus: string;
  verifiedAt: string | null;
  verificationNotes: string | null;
  status: string;
  cancelReason: string | null;
  customerRel: {
    id: string;
    customerCode: string;
    fullName: string;
    identityNumber: string | null;
    phoneNumber: string | null;
    address: string;
    latitude: number | null;
    longitude: number | null;
    piiMasked?: boolean;
    serviceAreaRel?: { id: string; code: string; name: string } | null;
  };
  verifiedByRel?: { id: string; username: string; fullName: string } | null;
  createdByRel?: { id: string; username: string; fullName: string } | null;
  schedules: ScheduleDetailItemView[];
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
  if (!iso) return 'MENUNGGU_VALIDASI';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function defaultTomorrowLocal(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T09:00`;
}

export function DesludgingDetailClient({
  user,
  initialDetail,
  fleets,
  officers,
}: {
  user: AuthenticatedUser;
  initialDetail: ServiceRequestDetailView;
  fleets: FleetSelectOption[];
  officers: OfficerSelectOption[];
}) {
  const [detail, setDetail] =
    React.useState<ServiceRequestDetailView>(initialDetail);

  const isPengawas = user.roleCode === 'PENGAWAS';
  const activeSchedule = React.useMemo(
    () =>
      detail.schedules.find(
        (s) => !['BATAL', 'JADWAL_ULANG'].includes(s.status)
      ) ?? null,
    [detail.schedules]
  );

  const isAssignedOfficer = Boolean(
    activeSchedule?.officers.some((o) => o.userId === user.id)
  );
  const canExecuteFieldWork =
    Boolean(activeSchedule) &&
    !['SELESAI', 'BATAL', 'JADWAL_ULANG'].includes(
      activeSchedule?.status ?? ''
    ) &&
    (isAssignedOfficer || isPengawas);

  // Field Officer Form State
  const [nextOfficerStatus, setNextOfficerStatus] = React.useState<
    'BERANGKAT' | 'BERLANGSUNG' | 'SELESAI_MENUNGGU_KONFIRMASI'
  >('BERANGKAT');
  const [volumeLiter, setVolumeLiter] = React.useState('');
  const [officerNotes, setOfficerNotes] = React.useState('');
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [isUploadingPhoto, setIsUploadingPhoto] = React.useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = React.useState(false);
  const [localDrafts, setLocalDrafts] = React.useState<OfflineFieldDraft[]>([]);
  const [isSyncingDrafts, setIsSyncingDrafts] = React.useState(false);

  // Supervisor Dialog States
  const [verifyOpen, setVerifyOpen] = React.useState(false);
  const [verifyDecision, setVerifyDecision] = React.useState<
    'DISETUJUI' | 'DITOLAK' | 'PERLU_SURVEI'
  >('DISETUJUI');
  const [verifyNotes, setVerifyNotes] = React.useState('');
  const [isVerifying, setIsVerifying] = React.useState(false);

  const [scheduleOpen, setScheduleOpen] = React.useState(false);
  const [schedStartLocal, setSchedStartLocal] = React.useState(
    defaultTomorrowLocal()
  );
  const [schedFleetId, setSchedFleetId] = React.useState(fleets[0]?.id ?? '');
  const [schedOfficerIds, setSchedOfficerIds] = React.useState<string[]>(
    officers[0] ? [officers[0].id] : []
  );
  const [isScheduling, setIsScheduling] = React.useState(false);

  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [confirmApproved, setConfirmApproved] = React.useState(true);
  const [confirmNotes, setConfirmNotes] = React.useState('');
  const [isConfirming, setIsConfirming] = React.useState(false);

  const [rescheduleOpen, setRescheduleOpen] = React.useState(false);
  const [rescheduleAction, setRescheduleAction] = React.useState<
    'JADWAL_ULANG' | 'BATAL'
  >('JADWAL_ULANG');
  const [rescheduleReason, setRescheduleReason] = React.useState('');
  const [rescheduleStartLocal, setRescheduleStartLocal] = React.useState(
    defaultTomorrowLocal()
  );
  const [rescheduleFleetId, setRescheduleFleetId] = React.useState('');
  const [isRescheduling, setIsRescheduling] = React.useState(false);

  React.useEffect(() => {
    if (!activeSchedule) return;
    setVolumeLiter(
      activeSchedule.volumeLiter !== null
        ? String(activeSchedule.volumeLiter)
        : ''
    );
    setOfficerNotes(activeSchedule.officerNotes ?? '');
    if (activeSchedule.status === 'TERJADWAL') {
      setNextOfficerStatus('BERANGKAT');
    } else if (activeSchedule.status === 'BERANGKAT') {
      setNextOfficerStatus('BERLANGSUNG');
    } else {
      setNextOfficerStatus('SELESAI_MENUNGGU_KONFIRMASI');
    }
  }, [activeSchedule]);

  const reloadDetail = React.useCallback(async () => {
    const res = await fetch(`/api/service-requests/${detail.id}`);
    if (res.ok) {
      const json = await res.json();
      setDetail(json.data as ServiceRequestDetailView);
    }
  }, [detail.id]);

  const refreshLocalDrafts = React.useCallback(async () => {
    if (!activeSchedule) return;
    try {
      const drafts = await listOfflineDrafts({
        module: 'SCHEDULE_STATUS',
        targetEntityId: activeSchedule.id,
      });
      setLocalDrafts(drafts);
    } catch {
      // Abaikan bila IndexedDB tidak tersedia
    }
  }, [activeSchedule]);

  React.useEffect(() => {
    void refreshLocalDrafts();
  }, [refreshLocalDrafts]);

  async function handleUploadEvidencePhoto() {
    if (!activeSchedule || !selectedFile) return;
    setIsUploadingPhoto(true);
    try {
      const formData = new FormData();
      formData.set('file', selectedFile);
      formData.set('entityType', 'SCHEDULE');
      formData.set('entityId', activeSchedule.id);

      const res = await fetch('/api/attachments', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal mengunggah foto bukti.');
        return;
      }
      toast.success('Foto bukti penyedotan berhasil diunggah.');
      setSelectedFile(null);
      await reloadDetail();
    } catch {
      toast.error(
        'Koneksi terputus. Gunakan tombol "Simpan Draf Offline" agar foto tersimpan aman di perangkat.'
      );
    } finally {
      setIsUploadingPhoto(false);
    }
  }

  async function handleUpdateFieldStatus(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (!activeSchedule) return;
    setIsUpdatingStatus(true);
    try {
      if (selectedFile) {
        const formData = new FormData();
        formData.set('file', selectedFile);
        formData.set('entityType', 'SCHEDULE');
        formData.set('entityId', activeSchedule.id);
        const upRes = await fetch('/api/attachments', {
          method: 'POST',
          body: formData,
        });
        if (!upRes.ok) {
          const upJson = await upRes.json().catch(() => ({}));
          toast.error(upJson.message ?? 'Gagal mengunggah foto bukti.');
          return;
        }
        setSelectedFile(null);
      }

      const res = await fetch(
        `/api/desludging-schedules/${activeSchedule.id}/status`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            status: nextOfficerStatus,
            volumeLiter: volumeLiter.trim() ? Number(volumeLiter) : null,
            officerNotes: officerNotes.trim() || null,
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal memperbarui status pekerjaan.');
        return;
      }

      toast.success(`Status tugas diperbarui menjadi ${nextOfficerStatus}.`);
      await reloadDetail();
    } catch {
      toast.error(
        'Jaringan tidak terjangkau. Simpan sebagai Draf Offline agar dapat dikirim saat sinyal kembali.'
      );
    } finally {
      setIsUpdatingStatus(false);
    }
  }

  async function handleSaveOfflineDraft() {
    if (!activeSchedule) return;
    try {
      await saveOfflineDraft({
        module: 'SCHEDULE_STATUS',
        targetEntityId: activeSchedule.id,
        entityCode: activeSchedule.scheduleCode,
        endpoint: `/api/desludging-schedules/${activeSchedule.id}/status`,
        method: 'PATCH',
        payload: {
          status: nextOfficerStatus,
          volumeLiter: volumeLiter.trim() ? Number(volumeLiter) : null,
          officerNotes: officerNotes.trim() || null,
        },
        files: selectedFile
          ? [
              {
                file: selectedFile,
                fileName: selectedFile.name,
                entityType: 'SCHEDULE',
                entityId: activeSchedule.id,
              },
            ]
          : undefined,
      });
      setSelectedFile(null);
      await refreshLocalDrafts();
      toast.success(
        'Draf pembaruan status & foto bukti tersimpan lokal di IndexedDB.'
      );
    } catch {
      toast.error('Gagal menyimpan draf offline pada perangkat.');
    }
  }

  async function handleSyncLocalDrafts() {
    if (!activeSchedule) return;
    setIsSyncingDrafts(true);
    try {
      const result = await flushOfflineQueue({
        module: 'SCHEDULE_STATUS',
        targetEntityId: activeSchedule.id,
      });
      await refreshLocalDrafts();
      if (result.status === 'AUTH_REQUIRED') {
        toast.warning(
          'Sesi berakhir (401). Silakan masuk ulang; draf lokal Anda tetap tersimpan utuh.'
        );
      } else if (result.syncedCount > 0) {
        toast.success('Draf offline berhasil disinkronkan ke server.');
        await reloadDetail();
      } else {
        toast.error('Gagal mengirim draf. Periksa koneksi atau foto bukti.');
      }
    } finally {
      setIsSyncingDrafts(false);
    }
  }

  async function handleVerify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsVerifying(true);
    try {
      const res = await fetch(`/api/service-requests/${detail.id}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: verifyDecision,
          notes: verifyNotes.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.message ?? 'Verifikasi gagal.');
        return;
      }
      toast.success(`Keputusan verifikasi ${verifyDecision} tersimpan.`);
      setVerifyOpen(false);
      await reloadDetail();
    } finally {
      setIsVerifying(false);
    }
  }

  async function handleCreateSchedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const start = new Date(schedStartLocal);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    setIsScheduling(true);
    try {
      const res = await fetch('/api/desludging-schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serviceRequestId: detail.id,
          vehicleFleetId: schedFleetId || null,
          scheduledStart: start.toISOString(),
          scheduledEnd: end.toISOString(),
          officerIds: schedOfficerIds,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal menjadwalkan.');
        return;
      }
      toast.success('Jadwal penyedotan berhasil dibuat.');
      setScheduleOpen(false);
      await reloadDetail();
    } finally {
      setIsScheduling(false);
    }
  }

  async function handleConfirmSchedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeSchedule) return;
    setIsConfirming(true);
    try {
      const res = await fetch(
        `/api/desludging-schedules/${activeSchedule.id}/confirm`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            approved: confirmApproved,
            notes: confirmNotes.trim() || null,
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal mengonfirmasi hasil.');
        return;
      }
      toast.success(
        confirmApproved
          ? 'Hasil penyedotan dikonfirmasi SELESAI.'
          : 'Konfirmasi ditolak dan tugas dikembalikan ke petugas.'
      );
      setConfirmOpen(false);
      await reloadDetail();
    } finally {
      setIsConfirming(false);
    }
  }

  async function handleRescheduleOrCancel(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    if (!activeSchedule) return;
    setIsRescheduling(true);
    try {
      const bodyPayload: Record<string, unknown> = {
        action: rescheduleAction,
        reason: rescheduleReason.trim(),
      };
      if (rescheduleAction === 'JADWAL_ULANG') {
        const start = new Date(rescheduleStartLocal);
        const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
        bodyPayload.scheduledStart = start.toISOString();
        bodyPayload.scheduledEnd = end.toISOString();
        if (rescheduleFleetId) {
          bodyPayload.vehicleFleetId = rescheduleFleetId;
        }
      }

      const res = await fetch(
        `/api/desludging-schedules/${activeSchedule.id}/reschedule`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(bodyPayload),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal memproses perubahan jadwal.');
        return;
      }
      toast.success(
        rescheduleAction === 'BATAL'
          ? 'Jadwal penyedotan dibatalkan beralasan.'
          : 'Penjadwalan ulang berhasil ditetapkan.'
      );
      setRescheduleOpen(false);
      await reloadDetail();
    } finally {
      setIsRescheduling(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Layanan Lumpur Tinja', href: '/layanan-lumpur-tinja' },
          { label: detail.requestCode },
        ]}
        title={`Pengajuan ${detail.requestCode}`}
        description={`Pelanggan: ${detail.customerRel.fullName} (${detail.customerRel.customerCode}) • Diajukan ${formatWibDateTime(detail.requestedAt)}`}
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              status="INFO"
              label={`LAYANAN ${detail.serviceType}`}
              variantOverride="info"
              mono
              showDot={false}
            />
            <StatusBadge status={detail.status} />
            <StatusBadge
              status={detail.verificationStatus}
              label={`VERIFIKASI: ${detail.verificationStatus}`}
            />
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/layanan-lumpur-tinja">
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                <span>Daftar Layanan</span>
              </Link>
            </Button>

            {isPengawas &&
            detail.status === 'BARU' &&
            (detail.verificationStatus === 'MENUNGGU' ||
              detail.verificationStatus === 'PERLU_SURVEI') ? (
              <Button size="sm" onClick={() => setVerifyOpen(true)}>
                <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
                <span>Verifikasi Pengajuan</span>
              </Button>
            ) : null}

            {isPengawas &&
            detail.verificationStatus === 'DISETUJUI' &&
            detail.status === 'TERVERIFIKASI' &&
            !activeSchedule ? (
              <Button size="sm" onClick={() => setScheduleOpen(true)}>
                <CalendarPlus className="h-4 w-4" strokeWidth={1.75} />
                <span>Jadwalkan Armada</span>
              </Button>
            ) : null}

            {isPengawas &&
            activeSchedule?.status === 'SELESAI_MENUNGGU_KONFIRMASI' ? (
              <Button
                size="sm"
                onClick={() => {
                  setConfirmApproved(true);
                  setConfirmNotes('');
                  setConfirmOpen(true);
                }}
              >
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                <span>Konfirmasi Hasil</span>
              </Button>
            ) : null}

            {isPengawas &&
            activeSchedule &&
            !['SELESAI', 'BATAL', 'JADWAL_ULANG'].includes(
              activeSchedule.status
            ) ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setRescheduleAction('JADWAL_ULANG');
                  setRescheduleReason('');
                  setRescheduleFleetId(activeSchedule.vehicleFleetId ?? '');
                  setRescheduleOpen(true);
                }}
              >
                <CalendarClock className="h-4 w-4" strokeWidth={1.75} />
                <span>Jadwal Ulang / Batal</span>
              </Button>
            ) : null}
          </div>
        }
      />

      {/* Top 3 Info Cards */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-sm">
                <MapPin className="h-4 w-4 text-sky-700" strokeWidth={1.75} />
                <span>Pelanggan & Lokasi</span>
              </CardTitle>
              <Link
                href={`/pelanggan/${detail.customerRel.id}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-700 hover:underline"
              >
                <span>Data Induk</span>
                <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <div>
              <p className="font-semibold text-slate-900">
                {detail.customerRel.fullName}
              </p>
              <p className="font-mono text-slate-500">
                {detail.customerRel.customerCode} •{' '}
                {detail.customerRel.phoneNumber ?? '-'}
              </p>
            </div>
            <p className="leading-relaxed text-slate-700">
              {detail.customerRel.address}
            </p>
            {detail.customerRel.latitude !== null &&
            detail.customerRel.longitude !== null ? (
              <p className="font-mono text-[11px] text-teal-700">
                GPS: {Number(detail.customerRel.latitude).toFixed(6)},{' '}
                {Number(detail.customerRel.longitude).toFixed(6)}
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <FileCheck2
                className="h-4 w-4 text-teal-700"
                strokeWidth={1.75}
              />
              <span>Rincian Pengajuan & Verifikasi</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Kanal Masuk:</span>
              <span className="font-mono font-semibold text-slate-800">
                {detail.channel ?? '-'}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Keterangan Pengajuan:</span>
              <p className="mt-0.5 text-slate-800">
                {detail.description || 'Tidak ada catatan khusus.'}
              </p>
            </div>
            {detail.verifiedAt ? (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                <p className="font-semibold text-slate-800">
                  Verifikasi: {detail.verificationStatus}
                </p>
                <p className="text-slate-600">
                  {detail.verificationNotes || 'Tanpa catatan tambahan'}
                </p>
                <p className="mt-1 font-mono text-[11px] text-slate-500">
                  oleh {detail.verifiedByRel?.fullName ?? '-'} •{' '}
                  {formatWibDateTime(detail.verifiedAt)}
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Truck className="h-4 w-4 text-amber-700" strokeWidth={1.75} />
              <span>Jadwal Aktif & Berkala</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {activeSchedule ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-slate-900">
                    {activeSchedule.scheduleCode}
                  </span>
                  <StatusBadge status={activeSchedule.status} />
                </div>
                <p className="font-mono text-slate-700">
                  {formatWibDateTime(activeSchedule.scheduledStart)}
                </p>
                <p className="text-slate-700">
                  Armada:{' '}
                  <strong className="font-mono">
                    {activeSchedule.vehicleFleetRel?.plateNumber ?? '-'}
                  </strong>
                </p>
                <p className="text-slate-700">
                  Petugas:{' '}
                  <strong>
                    {activeSchedule.officers
                      .map((o) => o.user.fullName)
                      .join(', ')}
                  </strong>
                </p>
                <div className="border-t border-slate-200 pt-2">
                  <span className="text-slate-500">
                    Jadwal Berkala Berikutnya:
                  </span>
                  <p className="mt-0.5 font-mono font-semibold text-slate-900">
                    {activeSchedule.nextDueDate
                      ? formatWibDateOnly(activeSchedule.nextDueDate)
                      : 'MENUNGGU_VALIDASI'}
                  </p>
                </div>
              </>
            ) : (
              <p className="py-4 text-slate-500">
                {detail.cancelReason
                  ? `Dibatalkan: ${detail.cancelReason}`
                  : 'Belum ada jadwal penyedotan aktif.'}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Field Execution & Offline IndexedDB Panel */}
      {canExecuteFieldWork && activeSchedule ? (
        <Card className="border-sky-200">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Camera
                    className="h-5 w-5 text-sky-700"
                    strokeWidth={1.75}
                  />
                  <span>
                    Pelaksanaan Lapangan & Bukti Penyedotan (
                    {activeSchedule.scheduleCode})
                  </span>
                </CardTitle>
                <CardDescription className="mt-1">
                  Perbarui status pekerjaan secara bertahap dan unggah minimal 1 foto bukti sebelum mengajukan konfirmasi selesai (BR-04).
                </CardDescription>
              </div>

              {localDrafts.length > 0 ? (
                <div className="flex items-center gap-2">
                  <StatusBadge
                    status="MENUNGGU_VALIDASI"
                    label={OFFLINE_SYNC_LABELS[localDrafts[0].syncStatus]}
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void handleSyncLocalDrafts()}
                    disabled={isSyncingDrafts}
                  >
                    <RotateCcw
                      className={`h-3.5 w-3.5 ${isSyncingDrafts ? 'animate-spin' : ''}`}
                      strokeWidth={1.75}
                    />
                    <span>Kirim Draf ({localDrafts.length})</span>
                  </Button>
                </div>
              ) : null}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeSchedule.confirmationNotes &&
            activeSchedule.status === 'BERLANGSUNG' ? (
              <Alert variant="destructive">
                <div className="flex items-start gap-2">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
                  <div>
                    <AlertTitle>Catatan Pengembalian dari Pengawas</AlertTitle>
                    <AlertDescription className="text-xs">
                      {activeSchedule.confirmationNotes}
                    </AlertDescription>
                  </div>
                </div>
              </Alert>
            ) : null}

            <form
              onSubmit={handleUpdateFieldStatus}
              className="grid gap-4 sm:grid-cols-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="field-status">Status Pekerjaan *</Label>
                <Select
                  value={nextOfficerStatus}
                  onValueChange={(v) =>
                    setNextOfficerStatus(
                      v as
                        | 'BERANGKAT'
                        | 'BERLANGSUNG'
                        | 'SELESAI_MENUNGGU_KONFIRMASI'
                    )
                  }
                  disabled={isUpdatingStatus}
                >
                  <SelectTrigger id="field-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {activeSchedule.status === 'TERJADWAL' ? (
                      <SelectItem value="BERANGKAT">
                        BERANGKAT (Menuju Lokasi)
                      </SelectItem>
                    ) : null}
                    <SelectItem value="BERLANGSUNG">
                      BERLANGSUNG (Sedang Menyedot)
                    </SelectItem>
                    <SelectItem value="SELESAI_MENUNGGU_KONFIRMASI">
                      SELESAI_MENUNGGU_KONFIRMASI (Ajukan ke Pengawas)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="field-vol">Volume Terealisasi (Liter)</Label>
                <Input
                  id="field-vol"
                  type="number"
                  min="1"
                  step="1"
                  value={volumeLiter}
                  onChange={(e) => setVolumeLiter(e.target.value)}
                  placeholder="cth: 3500"
                  disabled={isUpdatingStatus}
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="field-photo">
                  Foto Bukti Penyedotan (JPG/PNG/WebP, maks. 10 MB)
                </Label>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    id="field-photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={(e) =>
                      setSelectedFile(e.target.files?.[0] ?? null)
                    }
                    disabled={isUploadingPhoto || isUpdatingStatus}
                  />
                  {selectedFile ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void handleUploadEvidencePhoto()}
                      disabled={isUploadingPhoto || isUpdatingStatus}
                    >
                      {isUploadingPhoto ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" strokeWidth={1.75} />
                      )}
                      <span>Unggah Foto Saja</span>
                    </Button>
                  ) : null}
                </div>
                <p className="text-xs text-slate-500">
                  Foto saat ini terunggah:{' '}
                  <strong className="font-mono">
                    {activeSchedule.attachments.length}
                  </strong>{' '}
                  berkas.
                </p>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="field-notes">Catatan Petugas Lapangan</Label>
                <Textarea
                  id="field-notes"
                  value={officerNotes}
                  onChange={(e) => setOfficerNotes(e.target.value)}
                  placeholder="Kondisi lumpur tinja, kendala selang, atau keterangan lapangan..."
                  disabled={isUpdatingStatus}
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleSaveOfflineDraft()}
                  disabled={isUpdatingStatus}
                >
                  <CloudOff className="h-4 w-4" strokeWidth={1.75} />
                  <span>Simpan Draf Offline (IndexedDB)</span>
                </Button>
                <Button type="submit" disabled={isUpdatingStatus}>
                  {isUpdatingStatus ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan & Perbarui Status</span>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Complete Schedule History & Evidence Gallery (FR-L2T-08 & FR-L2T-04) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-sky-700" strokeWidth={1.75} />
            <span>
              Riwayat Penjadwalan, Perubahan Jadwal & Bukti Foto (
              {detail.schedules.length})
            </span>
          </CardTitle>
          <CardDescription>
            Menampilkan jadwal aktif beserta jejak penjadwalan ulang atau pembatalan beralasan.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {detail.schedules.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              Belum ada jadwal yang ditetapkan untuk pengajuan ini.
            </p>
          ) : (
            detail.schedules.map((sched) => (
              <div
                key={sched.id}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {sched.scheduleCode}
                    </span>
                    <StatusBadge status={sched.status} />
                  </div>
                  <span className="font-mono text-xs text-slate-600">
                    Jadwal: {formatWibDateTime(sched.scheduledStart)}
                  </span>
                </div>

                <div className="grid gap-2 text-xs text-slate-700 sm:grid-cols-3">
                  <div>
                    <span className="text-slate-500">Armada: </span>
                    <strong className="font-mono">
                      {sched.vehicleFleetRel?.plateNumber ?? '-'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Volume: </span>
                    <strong className="font-mono">
                      {sched.volumeLiter !== null
                        ? `${Number(sched.volumeLiter).toLocaleString('id-ID')} L`
                        : '-'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Petugas: </span>
                    <strong>
                      {sched.officers.map((o) => o.user.fullName).join(', ')}
                    </strong>
                  </div>
                </div>

                {sched.officerNotes ? (
                  <p className="rounded-lg bg-white p-2.5 text-xs text-slate-700 ring-1 ring-slate-200">
                    <strong>Catatan Petugas:</strong> {sched.officerNotes}
                  </p>
                ) : null}

                {sched.confirmationNotes ? (
                  <p className="rounded-lg bg-emerald-50/70 p-2.5 text-xs text-emerald-900 ring-1 ring-emerald-200">
                    <strong>Konfirmasi Pengawas:</strong>{' '}
                    {sched.confirmationNotes} (oleh{' '}
                    {sched.confirmedByRel?.fullName ?? '-'})
                  </p>
                ) : null}

                {sched.cancelReason ? (
                  <p className="rounded-lg bg-rose-50/80 p-2.5 text-xs text-rose-900 ring-1 ring-rose-200">
                    <strong>
                      Alasan{' '}
                      {sched.status === 'JADWAL_ULANG'
                        ? 'Penjadwalan Ulang'
                        : 'Pembatalan'}
                      :
                    </strong>{' '}
                    {sched.cancelReason}
                  </p>
                ) : null}

                {/* Evidence Photos loaded strictly via GET /api/attachments/{id} */}
                {sched.attachments.length > 0 ? (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-semibold text-slate-600">
                      Foto Bukti Penyedotan ({sched.attachments.length}):
                    </p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {sched.attachments.map((att) => (
                        <a
                          key={att.id}
                          href={att.downloadUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
                        >
                          {att.mimeType.startsWith('image/') ? (
                            <div className="relative h-28 w-full bg-slate-100">
                              <Image
                                src={att.downloadUrl}
                                alt={att.fileName}
                                fill
                                unoptimized
                                className="object-cover transition-transform group-hover:scale-105"
                              />
                            </div>
                          ) : null}
                          <div className="p-2 text-[11px]">
                            <p className="truncate font-medium text-slate-800">
                              {att.fileName}
                            </p>
                            <p className="font-mono text-[10px] text-slate-500">
                              {formatWibDateTime(att.createdAt)}
                            </p>
                          </div>
                        </a>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Dialog Verifikasi (PENGAWAS) */}
      {isPengawas ? (
        <Dialog open={verifyOpen} onOpenChange={setVerifyOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Verifikasi {detail.requestCode}</DialogTitle>
              <DialogDescription>
                Tetapkan keputusan verifikasi pengajuan layanan lumpur tinja.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleVerify} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Keputusan *</Label>
                <Select
                  value={verifyDecision}
                  onValueChange={(v) =>
                    setVerifyDecision(
                      v as 'DISETUJUI' | 'DITOLAK' | 'PERLU_SURVEI'
                    )
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DISETUJUI">DISETUJUI</SelectItem>
                    <SelectItem value="PERLU_SURVEI">PERLU_SURVEI</SelectItem>
                    <SelectItem value="DITOLAK">DITOLAK</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Catatan / Alasan</Label>
                <Textarea
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  placeholder="Wajib minimal 5 karakter bila ditolak atau perlu survei..."
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setVerifyOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isVerifying}>
                  Simpan Verifikasi
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Dialog Buat Jadwal (PENGAWAS) */}
      {isPengawas ? (
        <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Jadwalkan Armada & Petugas</DialogTitle>
              <DialogDescription>
                Sistem memeriksa bentrok jadwal armada dan petugas secara otomatis (HTTP 409).
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateSchedule} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Waktu Mulai (WIB) *</Label>
                <Input
                  type="datetime-local"
                  value={schedStartLocal}
                  onChange={(e) => setSchedStartLocal(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Armada *</Label>
                <Select value={schedFleetId} onValueChange={setSchedFleetId}>
                  <SelectTrigger>
                    <SelectValue />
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
              <div className="space-y-1.5">
                <Label>Petugas Pelaksana *</Label>
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2.5">
                  {officers.map((o) => (
                    <label
                      key={o.id}
                      className="flex cursor-pointer items-center gap-2 py-1 text-xs"
                    >
                      <input
                        type="checkbox"
                        checked={schedOfficerIds.includes(o.id)}
                        onChange={() =>
                          setSchedOfficerIds((prev) =>
                            prev.includes(o.id)
                              ? prev.filter((id) => id !== o.id)
                              : [...prev, o.id]
                          )
                        }
                      />
                      <span>{o.fullName}</span>
                    </label>
                  ))}
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setScheduleOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isScheduling}>
                  Tetapkan Jadwal
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Dialog Konfirmasi Hasil Penyedotan (PENGAWAS) */}
      {isPengawas ? (
        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Konfirmasi Hasil Penyedotan</DialogTitle>
              <DialogDescription>
                Periksa foto bukti dan volume penyedotan sebelum menyatakan layanan SELESAI (BR-04).
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleConfirmSchedule} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Keputusan Konfirmasi *</Label>
                <Select
                  value={confirmApproved ? 'APPROVE' : 'REJECT'}
                  onValueChange={(v) => setConfirmApproved(v === 'APPROVE')}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="APPROVE">
                      SETUJUI — Nyatakan Layanan SELESAI
                    </SelectItem>
                    <SelectItem value="REJECT">
                      TOLAK — Kembalikan ke Petugas (BERLANGSUNG)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>
                  Catatan Konfirmasi {!confirmApproved ? '*' : '(Opsional)'}
                </Label>
                <Textarea
                  value={confirmNotes}
                  onChange={(e) => setConfirmNotes(e.target.value)}
                  placeholder="Wajib diisi alasan minimal 5 karakter bila konfirmasi ditolak..."
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setConfirmOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant={confirmApproved ? 'default' : 'destructive'}
                  disabled={isConfirming}
                >
                  {confirmApproved
                    ? 'Konfirmasi Selesai'
                    : 'Kembalikan ke Petugas'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Dialog Jadwal Ulang / Batal Beralasan (PENGAWAS) */}
      {isPengawas ? (
        <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Penjadwalan Ulang atau Pembatalan</DialogTitle>
              <DialogDescription>
                Perubahan jadwal wajib disertai alasan minimal 5 karakter dan riwayatnya tetap tersimpan (FR-L2T-08 & BR-12).
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleRescheduleOrCancel} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Tindakan *</Label>
                <Select
                  value={rescheduleAction}
                  onValueChange={(v) =>
                    setRescheduleAction(v as 'JADWAL_ULANG' | 'BATAL')
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="JADWAL_ULANG">
                      JADWAL_ULANG (Buat Jadwal Pengganti)
                    </SelectItem>
                    <SelectItem value="BATAL">
                      BATAL (Batalkan Layanan Beralasan)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {rescheduleAction === 'JADWAL_ULANG' ? (
                <>
                  <div className="space-y-1.5">
                    <Label>Waktu Mulai Baru (WIB) *</Label>
                    <Input
                      type="datetime-local"
                      value={rescheduleStartLocal}
                      onChange={(e) => setRescheduleStartLocal(e.target.value)}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Armada Pengganti</Label>
                    <Select
                      value={rescheduleFleetId}
                      onValueChange={setRescheduleFleetId}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Gunakan armada sebelumnya" />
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
                </>
              ) : null}

              <div className="space-y-1.5">
                <Label>Alasan Perubahan / Pembatalan *</Label>
                <Textarea
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  placeholder="Minimal 5 karakter untuk dicatat pada rincian layanan dan audit log..."
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setRescheduleOpen(false)}
                >
                  Tutup
                </Button>
                <Button
                  type="submit"
                  variant={
                    rescheduleAction === 'BATAL' ? 'destructive' : 'default'
                  }
                  disabled={
                    isRescheduling || rescheduleReason.trim().length < 5
                  }
                >
                  {rescheduleAction === 'BATAL'
                    ? 'Konfirmasi Batalkan'
                    : 'Simpan Jadwal Ulang'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
