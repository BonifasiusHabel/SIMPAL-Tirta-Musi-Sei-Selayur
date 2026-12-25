'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock,
  EyeOff,
  FileText,
  History,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Phone,
  RotateCcw,
  Send,
  Upload,
  UserCheck,
  UserCog,
} from 'lucide-react';
import { toast } from 'sonner';
import { hasRole, ROLE_LABELS, type AuthenticatedUser, type RoleCode } from '@/lib/rbac';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

export interface AssignableOfficerOption {
  id: string;
  username: string;
  fullName: string;
  roleCode: string;
}

export interface ComplaintActionTimelineItem {
  id: string;
  complaintId: string;
  actorId: string | null;
  actionType: string;
  description: string;
  statusBefore: string | null;
  statusAfter: string | null;
  createdAt: string;
  actorRel: {
    id: string;
    username: string;
    fullName: string;
    roleCode: string;
  } | null;
}

export interface ComplaintAttachmentItem {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number | string;
  createdAt: string;
  downloadUrl: string;
}

export interface ComplaintDetailData {
  id: string;
  ticketCode: string;
  customerId: string;
  complaintCategoryId: string | null;
  channel: string;
  priority: string;
  title: string;
  description: string;
  status: string;
  assignedTo: string | null;
  assignedUnit: string | null;
  dueAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  closedBy: string | null;
  reopenReason: string | null;
  createdAt: string;
  updatedAt: string | null;
  slaStatus: 'MENUNGGU_VALIDASI' | 'DALAM_BATAS' | 'MELEWATI_BATAS';
  isOverdue: boolean;
  breachedSla: boolean;
  resolutionDurationMinutes: number | null;
  resolutionDurationHours: number | null;
  customerRel: {
    id: string;
    customerCode: string;
    fullName: string;
    identityNumber: string | null;
    phoneNumber: string | null;
    address: string;
    customerStatus: string;
    serviceType: string | null;
    piiMasked?: boolean;
    serviceAreaRel: {
      id: string;
      code: string;
      name: string;
    } | null;
  } | null;
  complaintCategoryRel: {
    id: string;
    code: string;
    name: string;
    defaultPriority: string;
    slaHours: number | null;
  } | null;
  assignedToRel: {
    id: string;
    username: string;
    fullName: string;
    roleCode: string;
  } | null;
  closedByRel: {
    id: string;
    username: string;
    fullName: string;
    roleCode: string;
  } | null;
  createdByRel: {
    id: string;
    username: string;
    fullName: string;
    roleCode: string;
  } | null;
  actions: ComplaintActionTimelineItem[];
  attachments: ComplaintAttachmentItem[];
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

function getInitials(name: string | null | undefined): string {
  if (!name) return 'SP';
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'SP';
}

function formatBytes(bytesVal: number | string): string {
  const num = typeof bytesVal === 'string' ? Number(bytesVal) : bytesVal;
  if (!Number.isFinite(num) || num <= 0) return '0 KB';
  if (num < 1024 * 1024) return `${Math.max(1, Math.round(num / 1024))} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function ComplaintDetailClient({
  user,
  initialComplaint,
  assignableOfficers,
}: {
  user: AuthenticatedUser;
  initialComplaint: ComplaintDetailData;
  assignableOfficers: AssignableOfficerOption[];
}) {
  const router = useRouter();
  const [complaint, setComplaint] =
    React.useState<ComplaintDetailData>(initialComplaint);

  const isClosed = complaint.status === 'SELESAI';
  const canManageAssignmentAndClose = hasRole(user.roleCode, ['CS', 'PENGAWAS']);
  const canAddAction =
    hasRole(user.roleCode, ['CS', 'PENGAWAS']) ||
    (user.roleCode === 'PETUGAS_L2T' && complaint.assignedTo === user.id);
  const canUploadPhoto =
    hasRole(user.roleCode, ['ADMIN', 'CS', 'PENGAWAS']) ||
    (user.roleCode === 'PETUGAS_L2T' && complaint.assignedTo === user.id);

  // Dialog Penugasan & Prioritas (FR-KLH-02)
  const [assignOpen, setAssignOpen] = React.useState(false);
  const [assignToUserId, setAssignToUserId] = React.useState(
    complaint.assignedTo ?? ''
  );
  const [assignUnit, setAssignUnit] = React.useState(
    complaint.assignedUnit ?? ''
  );
  const [assignPriority, setAssignPriority] = React.useState(complaint.priority);
  const [assignNotes, setAssignNotes] = React.useState('');
  const [isAssigning, setIsAssigning] = React.useState(false);

  // Formulir Catat Tindakan & Foto Penyelesaian (FR-KLH-03)
  const [actionType, setActionType] = React.useState('CATATAN');
  const [statusAfter, setStatusAfter] = React.useState('__KEEP__');
  const [actionDescription, setActionDescription] = React.useState('');
  const [actionPhotoFile, setActionPhotoFile] = React.useState<File | null>(
    null
  );
  const [isSubmittingAction, setIsSubmittingAction] = React.useState(false);

  // Unggah Foto Penyelesaian Mandiri
  const [standalonePhoto, setStandalonePhoto] = React.useState<File | null>(
    null
  );
  const [isUploadingPhoto, setIsUploadingPhoto] = React.useState(false);

  // Dialog Konfirmasi Tutup Tiket (FR-KLH-04 /close)
  const [closeOpen, setCloseOpen] = React.useState(false);
  const [confirmationNotes, setConfirmationNotes] = React.useState('');
  const [isClosing, setIsClosing] = React.useState(false);

  // Dialog Buka Kembali Tiket Beralasan (FR-KLH-04 /reopen, BR-09)
  const [reopenOpen, setReopenOpen] = React.useState(false);
  const [reopenReason, setReopenReason] = React.useState('');
  const [isReopening, setIsReopening] = React.useState(false);

  const reloadDetail = React.useCallback(async () => {
    const res = await fetch(`/api/complaints/${complaint.id}`);
    if (res.ok) {
      const json = await res.json();
      setComplaint(json.data as ComplaintDetailData);
    }
  }, [complaint.id]);

  async function uploadComplaintAttachment(file: File): Promise<void> {
    const form = new FormData();
    form.set('entityType', 'COMPLAINT');
    form.set('entityId', complaint.id);
    form.set('file', file);

    const res = await fetch('/api/attachments', {
      method: 'POST',
      body: form,
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(
        json?.message ??
          json?.error?.message ??
          'Gagal mengunggah berkas foto penyelesaian.'
      );
    }
  }

  async function handleAssignSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsAssigning(true);
    try {
      const res = await fetch(`/api/complaints/${complaint.id}/assign`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          assignedTo: assignToUserId || null,
          assignedUnit: assignUnit.trim() || null,
          priority: assignPriority,
          notes: assignNotes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const rawDetails = json?.details ?? json?.error?.details;
        const detailMsg = Array.isArray(rawDetails)
          ? rawDetails
              .map((d: { message?: string }) => d.message)
              .filter(Boolean)
              .join(' ')
          : '';
        throw new Error(
          detailMsg ||
            json?.message ||
            json?.error?.message ||
            'Gagal menyimpan penugasan.'
        );
      }

      setComplaint(json.data as ComplaintDetailData);
      setAssignOpen(false);
      setAssignNotes('');
      toast.success(
        `Penugasan & prioritas tiket ${complaint.ticketCode} berhasil diperbarui.`
      );
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Gagal menugaskan tiket keluhan.'
      );
    } finally {
      setIsAssigning(false);
    }
  }

  async function handleAddActionSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsSubmittingAction(true);
    try {
      const resolvedType =
        statusAfter !== '__KEEP__' && actionType === 'CATATAN'
          ? 'STATUS'
          : actionType;

      const res = await fetch(`/api/complaints/${complaint.id}/actions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          actionType: resolvedType,
          description: actionDescription,
          ...(statusAfter !== '__KEEP__' ? { statusAfter } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const rawDetails = json?.details ?? json?.error?.details;
        const detailMsg = Array.isArray(rawDetails)
          ? rawDetails
              .map((d: { message?: string }) => d.message)
              .filter(Boolean)
              .join(' ')
          : '';
        throw new Error(
          detailMsg ||
            json?.message ||
            json?.error?.message ||
            'Gagal mencatat tindakan penanganan.'
        );
      }

      if (actionPhotoFile) {
        await uploadComplaintAttachment(actionPhotoFile);
        await reloadDetail();
      } else {
        setComplaint(json.data as ComplaintDetailData);
      }

      setActionDescription('');
      setStatusAfter('__KEEP__');
      setActionPhotoFile(null);
      toast.success('Tindakan penanganan keluhan berhasil dicatat ke linimasa.');
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Gagal mencatat tindakan.'
      );
    } finally {
      setIsSubmittingAction(false);
    }
  }

  async function handleStandalonePhotoUpload(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    if (!standalonePhoto) return;
    setIsUploadingPhoto(true);
    try {
      await uploadComplaintAttachment(standalonePhoto);
      await reloadDetail();
      setStandalonePhoto(null);
      toast.success('Foto penyelesaian keluhan berhasil diunggah.');
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Gagal mengunggah foto.'
      );
    } finally {
      setIsUploadingPhoto(false);
    }
  }

  async function handleCloseTicketSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsClosing(true);
    try {
      const res = await fetch(`/api/complaints/${complaint.id}/close`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          confirmationNotes,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(
          json?.message ??
            json?.error?.message ??
            'Gagal mengonfirmasi penutupan tiket.'
        );
      }
      setComplaint(json.data as ComplaintDetailData);
      setCloseOpen(false);
      setConfirmationNotes('');
      toast.success(
        `Tiket keluhan ${complaint.ticketCode} resmi dikonfirmasi SELESAI.`
      );
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Gagal menutup tiket keluhan.'
      );
    } finally {
      setIsClosing(false);
    }
  }

  async function handleReopenTicketSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setIsReopening(true);
    try {
      const res = await fetch(`/api/complaints/${complaint.id}/reopen`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          reason: reopenReason,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(
          json?.message ??
            json?.error?.message ??
            'Gagal membuka kembali tiket keluhan.'
        );
      }
      setComplaint(json.data as ComplaintDetailData);
      setReopenOpen(false);
      setReopenReason('');
      toast.success(
        `Tiket ${complaint.ticketCode} dibuka kembali dengan melanjutkan riwayat tiket yang sama.`
      );
      router.refresh();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Gagal membuka kembali tiket keluhan.'
      );
    } finally {
      setIsReopening(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'SIMPAL', href: '/dashboard' },
          { label: 'Keluhan Pelanggan', href: '/keluhan' },
          { label: complaint.ticketCode },
        ]}
        title={complaint.title}
        description={`Tiket ${complaint.ticketCode} • Kanal ${complaint.channel} • Dicatat pada ${formatWibDateTime(
          complaint.createdAt
        )}`}
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge status={complaint.status} mono />
            <StatusBadge
              status={complaint.priority}
              label={`PRIORITAS: ${complaint.priority}`}
              mono
            />
            <StatusBadge
              status={complaint.slaStatus}
              label={
                complaint.slaStatus === 'MENUNGGU_VALIDASI'
                  ? 'SLA: MENUNGGU_VALIDASI'
                  : complaint.slaStatus === 'MELEWATI_BATAS'
                    ? 'SLA: MELEWATI_BATAS'
                    : 'SLA: DALAM_BATAS'
              }
              mono
            />
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/keluhan">
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                <span>Daftar Keluhan</span>
              </Link>
            </Button>

            {canManageAssignmentAndClose && !isClosed ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setAssignToUserId(complaint.assignedTo ?? '');
                    setAssignUnit(complaint.assignedUnit ?? '');
                    setAssignPriority(complaint.priority);
                    setAssignOpen(true);
                  }}
                >
                  <UserCog className="h-4 w-4" strokeWidth={1.75} />
                  <span>Tugaskan / Prioritas</span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setCloseOpen(true)}
                >
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                  <span>Konfirmasi &amp; Tutup Tiket</span>
                </Button>
              </>
            ) : null}

            {canManageAssignmentAndClose && isClosed ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setReopenOpen(true)}
              >
                <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                <span>Buka Kembali Tiket</span>
              </Button>
            ) : null}
          </div>
        }
      />

      {complaint.isOverdue ? (
        <Alert variant="destructive">
          <AlertTitle className="flex items-center gap-2 font-heading text-sm font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>Tiket Melewati Tenggat Waktu Penyelesaian (SLA)</span>
          </AlertTitle>
          <AlertDescription className="mt-1 text-xs">
            Tenggat SLA tiket ini jatuh pada{' '}
            <strong className="font-mono">
              {formatWibDateTime(complaint.dueAt)}
            </strong>
            . Segera tindak lanjuti penanganan lapangan dan lakukan konfirmasi
            penutupan apabila masalah pelanggan telah teratasi.
          </AlertDescription>
        </Alert>
      ) : null}

      {complaint.reopenReason && complaint.status !== 'SELESAI' ? (
        <Alert variant="warning">
          <AlertTitle className="flex items-center gap-2 font-heading text-sm font-semibold">
            <RotateCcw className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>Tiket Pernah Dibuka Kembali (Melanjutkan Riwayat Tiket Sama)</span>
          </AlertTitle>
          <AlertDescription className="mt-1 text-xs">
            Alasan pembukaan kembali terakhir:{' '}
            <strong>{complaint.reopenReason}</strong>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* 3 Bento Summary Cards */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Card 1: Rincian Keluhan & Penugasan */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <FileText className="h-4 w-4 text-sky-700" strokeWidth={1.75} />
              <span>Rincian Keluhan &amp; Penanggung Jawab</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div>
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Kategori Keluhan
              </p>
              <p className="mt-0.5 font-medium text-slate-900">
                {complaint.complaintCategoryRel
                  ? `${complaint.complaintCategoryRel.code} — ${complaint.complaintCategoryRel.name}`
                  : 'Tanpa Kategori'}
              </p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Uraian Keluhan Pelanggan
              </p>
              <p className="mt-1 whitespace-pre-line leading-relaxed text-slate-800">
                {complaint.description}
              </p>
            </div>
            <div className="border-t border-slate-100 pt-2.5">
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Petugas / Unit Pelaksana
              </p>
              <p className="mt-0.5 font-medium text-slate-900">
                {complaint.assignedToRel
                  ? `${complaint.assignedToRel.fullName} (@${complaint.assignedToRel.username})`
                  : 'Belum ada petugas ditunjuk'}
              </p>
              {complaint.assignedUnit ? (
                <p className="mt-0.5 font-mono text-[11px] text-slate-600">
                  Unit: {complaint.assignedUnit}
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Data Induk Pelanggan */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <UserCheck className="h-4 w-4 text-teal-700" strokeWidth={1.75} />
              <span>Data Induk Pelanggan Terkait</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {complaint.customerRel ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold uppercase tracking-wider text-slate-500">
                      Pelanggan
                    </p>
                    <Link
                      href={`/pelanggan/${complaint.customerRel.id}`}
                      className="mt-0.5 inline-flex items-center gap-1 font-mono text-sm font-bold text-sky-800 hover:underline"
                    >
                      <span>{complaint.customerRel.customerCode}</span>
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Link>
                    <p className="text-sm font-semibold text-slate-900">
                      {complaint.customerRel.fullName}
                    </p>
                  </div>
                  <StatusBadge status={complaint.customerRel.customerStatus} />
                </div>

                <div>
                  <p className="font-semibold uppercase tracking-wider text-slate-500">
                    Telepon &amp; Alamat Lokasi
                  </p>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-slate-800">
                    <Phone className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                    <span>{complaint.customerRel.phoneNumber ?? '-'}</span>
                  </p>
                  <p className="mt-1 flex items-start gap-1.5 leading-relaxed text-slate-700">
                    <MapPin
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                      strokeWidth={1.75}
                    />
                    <span>{complaint.customerRel.address}</span>
                  </p>
                </div>

                {complaint.customerRel.piiMasked ? (
                  <div className="flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 py-1.5 text-[11px] text-sky-900">
                    <EyeOff className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                    <span>
                      Kontak &amp; rincian alamat disamarkan untuk peran{' '}
                      <strong>{user.roleCode}</strong>.
                    </span>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="text-slate-500">Data pelanggan tidak tersedia.</p>
            )}
          </CardContent>
        </Card>

        {/* Card 3: Indikator SLA & Waktu Penyelesaian (FR-KLH-05) */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Clock className="h-4 w-4 text-amber-700" strokeWidth={1.75} />
              <span>Batas SLA &amp; Durasi Penyelesaian</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-slate-500">
                Parameter SLA Kategori
              </span>
              {complaint.complaintCategoryRel?.slaHours !== null &&
              complaint.complaintCategoryRel?.slaHours !== undefined ? (
                <span className="font-mono text-sm font-bold text-slate-900">
                  {complaint.complaintCategoryRel.slaHours} Jam
                </span>
              ) : (
                <StatusBadge status="MENUNGGU_VALIDASI" mono />
              )}
            </div>

            <div>
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Tenggat Penyelesaian (dueAt)
              </p>
              <p className="mt-0.5 font-mono text-slate-800">
                {complaint.dueAt
                  ? formatWibDateTime(complaint.dueAt)
                  : 'Belum ditetapkan (sla_hours masih kosong)'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5">
              <div>
                <p className="font-semibold uppercase tracking-wider text-slate-500">
                  Selesai Lapangan
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-700">
                  {formatWibDateTime(complaint.resolvedAt)}
                </p>
              </div>
              <div>
                <p className="font-semibold uppercase tracking-wider text-slate-500">
                  Konfirmasi Tutup
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-700">
                  {formatWibDateTime(complaint.closedAt)}
                </p>
              </div>
            </div>

            {complaint.resolutionDurationMinutes !== null ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2">
                <p className="text-[11px] font-medium text-emerald-900">
                  Waktu Penyelesaian Aktual:{' '}
                  <strong className="font-mono">
                    {complaint.resolutionDurationHours} jam (
                    {complaint.resolutionDurationMinutes} menit)
                  </strong>
                </p>
                {complaint.closedByRel ? (
                  <p className="mt-0.5 text-[11px] text-emerald-800">
                    Ditutup oleh: {complaint.closedByRel.fullName}
                  </p>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Split Main Workspace: Left 7 cols Timeline + Photos, Right 5 cols Action Form */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* Vertical Timeline complaint_actions */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="h-5 w-5 text-sky-700" strokeWidth={1.75} />
                <span>Linimasa Tindakan Penanganan ({complaint.actions.length})</span>
              </CardTitle>
              <CardDescription>
                Catatan berurutan seluruh perubahan status, penugasan, tindakan
                lapangan, konfirmasi penutupan, hingga pembukaan kembali pada
                tiket ini.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {complaint.actions.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Belum ada catatan tindakan pada tiket ini.
                </p>
              ) : (
                <ol className="relative ml-3 space-y-5 border-l-2 border-slate-200 pl-6">
                  {complaint.actions.map((act) => {
                    const roleText = act.actorRel?.roleCode
                      ? (ROLE_LABELS[act.actorRel.roleCode as RoleCode] ??
                        act.actorRel.roleCode)
                      : 'Sistem';
                    return (
                      <li key={act.id} className="relative">
                        <span
                          aria-hidden="true"
                          className="absolute -left-[35px] top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-sky-100 font-mono text-[10px] font-bold text-sky-800 ring-4 ring-white"
                        >
                          {getInitials(act.actorRel?.fullName)}
                        </span>
                        <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge status={act.actionType} mono />
                              {act.statusAfter &&
                              act.statusAfter !== act.statusBefore ? (
                                <span className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200">
                                  <span>{act.statusBefore ?? 'BARU'}</span>
                                  <ArrowRight className="h-3 w-3 text-sky-700" />
                                  <span>{act.statusAfter}</span>
                                </span>
                              ) : null}
                            </div>
                            <span className="font-mono text-[11px] text-slate-500">
                              {formatWibDateTime(act.createdAt)}
                            </span>
                          </div>

                          <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-slate-800">
                            {act.description}
                          </p>

                          <p className="mt-2 text-[11px] font-medium text-slate-500">
                            Oleh:{' '}
                            <span className="text-slate-700">
                              {act.actorRel?.fullName ?? 'Sistem'}
                            </span>{' '}
                            ({roleText})
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </CardContent>
          </Card>

          {/* Foto & Bukti Penyelesaian (Attachments COMPLAINT) */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ImageIcon className="h-5 w-5 text-teal-700" strokeWidth={1.75} />
                <span>
                  Foto &amp; Bukti Penyelesaian ({complaint.attachments.length})
                </span>
              </CardTitle>
              <CardDescription>
                Seluruh foto penyelesaian disimpan di direktori terlindung dan
                diakses melalui autentikasi RBAC.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {complaint.attachments.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {complaint.attachments.map((att) => {
                    const isImage = att.mimeType.startsWith('image/');
                    return (
                      <div
                        key={att.id}
                        className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70"
                      >
                        {isImage ? (
                          <a
                            href={att.downloadUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="block bg-slate-100"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={att.downloadUrl}
                              alt={`Bukti penyelesaian ${att.fileName}`}
                              loading="lazy"
                              className="h-44 w-full object-cover transition-opacity hover:opacity-90"
                            />
                          </a>
                        ) : null}
                        <div className="flex items-center justify-between gap-2 p-3 text-xs">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">
                              {att.fileName}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500">
                              {formatBytes(att.fileSizeBytes)} •{' '}
                              {formatWibDateTime(att.createdAt)}
                            </p>
                          </div>
                          <Button asChild variant="outline" size="sm">
                            <a
                              href={att.downloadUrl}
                              target="_blank"
                              rel="noreferrer"
                            >
                              Buka
                            </a>
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-7 text-center text-xs text-slate-500">
                  Belum ada foto atau dokumen penyelesaian yang diunggah pada
                  tiket ini.
                </div>
              )}

              {canUploadPhoto && !isClosed ? (
                <form
                  onSubmit={handleStandalonePhotoUpload}
                  className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:flex-row sm:items-end"
                >
                  <div className="flex-1 space-y-1.5">
                    <Label htmlFor="standalone-complaint-photo" className="text-xs">
                      Unggah Foto Bukti Lapangan / Penyelesaian
                    </Label>
                    <Input
                      id="standalone-complaint-photo"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      capture="environment"
                      onChange={(e) =>
                        setStandalonePhoto(e.target.files?.[0] ?? null)
                      }
                      className="cursor-pointer bg-white text-xs"
                    />
                  </div>
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={!standalonePhoto || isUploadingPhoto}
                  >
                    {isUploadingPhoto ? (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        strokeWidth={1.75}
                      />
                    ) : (
                      <Upload className="h-4 w-4" strokeWidth={1.75} />
                    )}
                    <span>Unggah Bukti</span>
                  </Button>
                </form>
              ) : null}
            </CardContent>
          </Card>
        </div>

        {/* Right 5 cols: Formulir Catat Tindakan & Pembaruan Status (FR-KLH-03) */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList
                  className="h-5 w-5 text-sky-700"
                  strokeWidth={1.75}
                />
                <span>Catat Tindakan &amp; Status Penanganan</span>
              </CardTitle>
              <CardDescription>
                Tambahkan perkembangan pemeriksaan lapangan, ubah status proses,
                serta lampirkan foto penyelesaian.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isClosed ? (
                <Alert variant="success">
                  <AlertTitle className="font-heading text-xs font-semibold">
                    Tiket Telah Dikonfirmasi Selesai
                  </AlertTitle>
                  <AlertDescription className="mt-1 text-xs">
                    Tiket ini sudah ditutup pada{' '}
                    <span className="font-mono">
                      {formatWibDateTime(complaint.closedAt)}
                    </span>
                    . Apabila keluhan yang sama terulang atau belum tuntas, CS
                    atau Pengawas dapat memilih{' '}
                    <strong>Buka Kembali Tiket</strong> untuk melanjutkan pada
                    riwayat tiket ini.
                  </AlertDescription>
                </Alert>
              ) : canAddAction ? (
                <form onSubmit={handleAddActionSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label>Jenis Catatan Tindakan</Label>
                    <Select value={actionType} onValueChange={setActionType}>
                      <SelectTrigger aria-label="Pilih jenis tindakan">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="CATATAN">
                          CATATAN — Pemeriksaan / Temuan Lapangan
                        </SelectItem>
                        <SelectItem value="STATUS">
                          STATUS — Pembaruan Tahap Penanganan
                        </SelectItem>
                        <SelectItem value="KONFIRMASI">
                          KONFIRMASI — Laporan Selesai dari Lapangan
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Perbarui Status Penanganan (Opsional)</Label>
                    <Select value={statusAfter} onValueChange={setStatusAfter}>
                      <SelectTrigger aria-label="Pilih status penanganan berikutnya">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__KEEP__">
                          Tetap pada status saat ini ({complaint.status})
                        </SelectItem>
                        <SelectItem value="DITUGASKAN">DITUGASKAN</SelectItem>
                        <SelectItem value="DIPROSES">
                          DIPROSES (Sedang Ditangani)
                        </SelectItem>
                        <SelectItem value="MENUNGGU_KONFIRMASI">
                          MENUNGGU_KONFIRMASI (Selesai di Lapangan)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                    <p className="text-[11px] leading-relaxed text-slate-500">
                      Sesuai aturan <strong>BR-09</strong>, penyelesaian akhir (
                      <code>SELESAI</code>) hanya dapat ditetapkan melalui
                      tombol <strong>Konfirmasi &amp; Tutup Tiket</strong> oleh
                      CS atau Pengawas.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="action-description">
                      Uraian Tindakan yang Dilakukan{' '}
                      <span className="text-rose-600">*</span>
                    </Label>
                    <Textarea
                      id="action-description"
                      value={actionDescription}
                      onChange={(e) => setActionDescription(e.target.value)}
                      placeholder="Tuliskan tindakan perbaikan, pembersihan sumbatan, hasil pengecekan sambungan, atau komunikasi dengan pelanggan..."
                      rows={4}
                      required
                      minLength={3}
                      maxLength={4000}
                    />
                  </div>

                  {canUploadPhoto ? (
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="action-photo-input"
                        className="flex items-center gap-1.5"
                      >
                        <Camera
                          className="h-3.5 w-3.5 text-slate-500"
                          strokeWidth={1.75}
                        />
                        <span>Lampirkan Foto Penyelesaian (Opsional)</span>
                      </Label>
                      <Input
                        id="action-photo-input"
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        capture="environment"
                        onChange={(e) =>
                          setActionPhotoFile(e.target.files?.[0] ?? null)
                        }
                        className="cursor-pointer text-xs"
                      />
                    </div>
                  ) : null}

                  <Button
                    type="submit"
                    className="w-full"
                    disabled={isSubmittingAction}
                  >
                    {isSubmittingAction ? (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        strokeWidth={1.75}
                      />
                    ) : (
                      <Send className="h-4 w-4" strokeWidth={1.75} />
                    )}
                    <span>Simpan Tindakan ke Linimasa</span>
                  </Button>
                </form>
              ) : (
                <p className="text-xs leading-relaxed text-slate-500">
                  Peran Anda (<strong>{user.roleCode}</strong>) memiliki akses
                  baca pada linimasa keluhan ini. Pencatatan tindakan dilakukan
                  oleh Petugas pelaksana yang ditugaskan, Customer Service, atau
                  Pengawas.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Dialog 1: Penugasan Petugas/Unit & Prioritas (FR-KLH-02) */}
      {canManageAssignmentAndClose ? (
        <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-heading text-lg font-bold text-slate-900">
                Penugasan &amp; Prioritas Tiket {complaint.ticketCode}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-600">
                Tetapkan petugas pelaksana lapangan dan/atau unit penanggung
                jawab. Petugas yang dipilih otomatis menerima notifikasi tugas.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleAssignSubmit} className="space-y-4 pt-1">
              <div className="space-y-1.5">
                <Label>Petugas Pelaksana</Label>
                <Select
                  value={assignToUserId || '__NONE__'}
                  onValueChange={(val) =>
                    setAssignToUserId(val === '__NONE__' ? '' : val)
                  }
                >
                  <SelectTrigger aria-label="Pilih petugas pelaksana">
                    <SelectValue placeholder="Pilih petugas..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__NONE__">
                      -- Tanpa Petugas Spesifik (Gunakan Unit) --
                    </SelectItem>
                    {assignableOfficers.map((off) => (
                      <SelectItem key={off.id} value={off.id}>
                        {off.fullName} (@{off.username} • {off.roleCode})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="assign-unit-input">
                  Unit Penanggung Jawab (Opsional bila petugas dipilih)
                </Label>
                <Input
                  id="assign-unit-input"
                  value={assignUnit}
                  onChange={(e) => setAssignUnit(e.target.value)}
                  placeholder="Contoh: Regu Jaringan Perpipaan Sei Selayur / Tim L2T"
                  maxLength={255}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Tingkat Prioritas</Label>
                <Select
                  value={assignPriority}
                  onValueChange={setAssignPriority}
                >
                  <SelectTrigger aria-label="Pilih tingkat prioritas">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="RENDAH">RENDAH</SelectItem>
                    <SelectItem value="SEDANG">SEDANG</SelectItem>
                    <SelectItem value="TINGGI">TINGGI</SelectItem>
                    <SelectItem value="DARURAT">DARURAT</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="assign-notes-input">Instruksi Penugasan</Label>
                <Textarea
                  id="assign-notes-input"
                  value={assignNotes}
                  onChange={(e) => setAssignNotes(e.target.value)}
                  placeholder="Tambahkan arahan pemeriksaan atau perlengkapan yang perlu dibawa..."
                  rows={3}
                  maxLength={2000}
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAssignOpen(false)}
                  disabled={isAssigning}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isAssigning}>
                  {isAssigning ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      strokeWidth={1.75}
                    />
                  ) : (
                    <UserCog className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  <span>Simpan Penugasan</span>
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Dialog 2: Konfirmasi Tutup Tiket (FR-KLH-04, BR-09) */}
      {canManageAssignmentAndClose ? (
        <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-heading text-lg font-bold text-slate-900">
                Konfirmasi Penyelesaian &amp; Tutup Tiket {complaint.ticketCode}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-600">
                Pastikan penanganan di lapangan telah diverifikasi atau
                dikonfirmasi bersama pelanggan sebelum mengubah status tiket
                menjadi <code>SELESAI</code>.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleCloseTicketSubmit} className="space-y-4 pt-1">
              <div className="space-y-1.5">
                <Label htmlFor="close-confirmation-notes">
                  Catatan Konfirmasi Penyelesaian{' '}
                  <span className="text-rose-600">*</span>
                </Label>
                <Textarea
                  id="close-confirmation-notes"
                  value={confirmationNotes}
                  onChange={(e) => setConfirmationNotes(e.target.value)}
                  placeholder="Contoh: Telah dikonfirmasi via telepon dengan pelanggan pada pukul 14:30 WIB, aliran pipa kembali lancar."
                  rows={4}
                  required
                  minLength={5}
                  maxLength={2000}
                />
                <p className="text-[11px] text-slate-500">
                  Minimal 5 karakter. Waktu penyelesaian dan durasi penanganan
                  tiket akan dikunci otomatis saat dikonfirmasi.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCloseOpen(false)}
                  disabled={isClosing}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  disabled={isClosing || confirmationNotes.trim().length < 5}
                >
                  {isClosing ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      strokeWidth={1.75}
                    />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  <span>Konfirmasi Selesai</span>
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}

      {/* Dialog 3: Buka Kembali Tiket Beralasan (FR-KLH-04, BR-09) */}
      {canManageAssignmentAndClose ? (
        <Dialog open={reopenOpen} onOpenChange={setReopenOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-heading text-lg font-bold text-slate-900">
                Buka Kembali Tiket {complaint.ticketCode}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-600">
                Sesuai aturan <strong>BR-09</strong>, pembukaan kembali wajib
                disertai alasan dan melanjutkan seluruh riwayat pada nomor tiket
                yang sama (<code>{complaint.ticketCode}</code>).
              </DialogDescription>
            </DialogHeader>

            <form
              onSubmit={handleReopenTicketSubmit}
              className="space-y-4 pt-1"
            >
              <div className="space-y-1.5">
                <Label htmlFor="reopen-reason-input">
                  Alasan Pembukaan Kembali Tiket{' '}
                  <span className="text-rose-600">*</span>
                </Label>
                <Textarea
                  id="reopen-reason-input"
                  value={reopenReason}
                  onChange={(e) => setReopenReason(e.target.value)}
                  placeholder="Jelaskan mengapa tiket perlu dibuka kembali (mis. rembesan muncul kembali setelah hujan deras)..."
                  rows={4}
                  required
                  minLength={5}
                  maxLength={1000}
                />
                <p className="text-[11px] text-slate-500">
                  Minimal 5 karakter. Status tiket akan berubah menjadi{' '}
                  <code>DIBUKA_KEMBALI</code>.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setReopenOpen(false)}
                  disabled={isReopening}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={isReopening || reopenReason.trim().length < 5}
                >
                  {isReopening ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      strokeWidth={1.75}
                    />
                  ) : (
                    <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  <span>Buka Kembali Tiket</span>
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
