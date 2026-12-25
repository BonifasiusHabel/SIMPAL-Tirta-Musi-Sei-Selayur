'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRightLeft,
  Ban,
  ClipboardCheck,
  EyeOff,
  FileText,
  Inbox,
  Loader2,
  MapPin,
  MessageSquareWarning,
  Pencil,
  Phone,
  Truck,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { hasRole, type RoleCode } from '@/lib/rbac';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { ReasonConfirmDialog } from '@/components/shared/reason-confirm-dialog';
import {
  CustomerFormDialog,
  type EditableCustomerData,
  type ServiceAreaOption,
} from '@/components/customers/customer-form-dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface CustomerSurveyHistoryItem {
  id: string;
  surveyCode: string;
  surveyDate: string;
  status: string;
  houseCondition: string | null;
  septicTankCondition: string | null;
  septicTankCapacityLiter: number | null;
  willingToSubscribe: boolean | null;
  conclusion: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  sourceSystem: string;
  surveyorRel?: { id: string; username: string; fullName: string } | null;
  reviewerRel?: { id: string; username: string; fullName: string } | null;
}

export interface CustomerServiceRequestHistoryItem {
  id: string;
  requestCode: string;
  serviceType: string;
  requestedAt: string;
  channel: string | null;
  description: string | null;
  verificationStatus: string;
  status: string;
  cancelReason: string | null;
  desludgingSchedulesServiceRequestId: Array<{
    id: string;
    scheduleCode: string;
    scheduledStart: string;
    scheduledEnd: string | null;
    status: string;
    completedAt: string | null;
    volumeLiter: number | null;
    nextDueDate: string | null;
    vehicleFleetRel?: { id: string; code: string; plateNumber: string } | null;
    attachments?: Array<{
      id: string;
      fileName: string;
      mimeType: string;
      downloadUrl: string;
    }>;
  }>;
}

export interface CustomerComplaintHistoryItem {
  id: string;
  ticketCode: string;
  channel: string;
  priority: string;
  title: string;
  description: string;
  status: string;
  assignedUnit: string | null;
  dueAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  complaintCategoryRel?: { id: string; code: string; name: string } | null;
  assignedToRel?: { id: string; username: string; fullName: string } | null;
}

export interface CustomerDetailView extends EditableCustomerData {
  isActive: boolean;
  piiMasked: boolean;
  createdAt: string;
  updatedAt: string;
  serviceAreaRel?: { id: string; code: string; name: string } | null;
  surveys: CustomerSurveyHistoryItem[];
  serviceRequests: CustomerServiceRequestHistoryItem[];
  complaints: CustomerComplaintHistoryItem[];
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

export function CustomerDetailClient({
  userRole,
  serviceAreas,
  initialCustomer,
}: {
  userRole: RoleCode;
  serviceAreas: ServiceAreaOption[];
  initialCustomer: CustomerDetailView;
}) {
  const [customer, setCustomer] =
    React.useState<CustomerDetailView>(initialCustomer);
  const [editOpen, setEditOpen] = React.useState(false);
  const [deactivateOpen, setDeactivateOpen] = React.useState(false);
  const [isDeactivating, setIsDeactivating] = React.useState(false);

  // Convert Dialog State (FR-PLG-06 / BR-08)
  const [convertOpen, setConvertOpen] = React.useState(false);
  const [selectedSurveyId, setSelectedSurveyId] = React.useState('');
  const [convertServiceType, setConvertServiceType] = React.useState('__KEEP__');
  const [convertNotes, setConvertNotes] = React.useState('');
  const [isConverting, setIsConverting] = React.useState(false);

  const canWriteCustomer = hasRole(userRole, ['CS', 'ADMIN']);
  const canConvertCandidate = hasRole(userRole, ['CS', 'PENGAWAS']);

  const acceptedSurveys = React.useMemo(
    () => customer.surveys.filter((s) => s.status === 'DITERIMA'),
    [customer.surveys]
  );

  const reloadDetail = React.useCallback(async () => {
    const res = await fetch(`/api/customers/${customer.id}`);
    if (res.ok) {
      const json = await res.json();
      setCustomer(json.data as CustomerDetailView);
    }
  }, [customer.id]);

  async function handleDeactivate(reason: string) {
    setIsDeactivating(true);
    try {
      const res = await fetch(`/api/customers/${customer.id}/deactivate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal menonaktifkan pelanggan.');
        return;
      }
      toast.success(`Pelanggan ${customer.customerCode} berhasil dinonaktifkan.`);
      setDeactivateOpen(false);
      await reloadDetail();
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsDeactivating(false);
    }
  }

  function openConvertDialog(defaultSurveyId?: string) {
    setSelectedSurveyId(defaultSurveyId ?? acceptedSurveys[0]?.id ?? '');
    setConvertServiceType(customer.serviceType || '__KEEP__');
    setConvertNotes(customer.notes ?? '');
    setConvertOpen(true);
  }

  async function handleConvertCandidate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsConverting(true);
    try {
      const bodyPayload: Record<string, unknown> = {};
      if (selectedSurveyId) {
        bodyPayload.surveyId = selectedSurveyId;
      }
      if (convertServiceType !== '__KEEP__') {
        bodyPayload.serviceType = convertServiceType;
      }
      if (convertNotes.trim()) {
        bodyPayload.notes = convertNotes.trim();
      }

      const res = await fetch(`/api/customers/${customer.id}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(
          json.message ??
            'Konversi ditolak. Pastikan calon pelanggan sudah memiliki hasil survei berstatus DITERIMA.'
        );
        return;
      }

      toast.success(
        `Calon pelanggan ${customer.customerCode} berhasil dikonversi menjadi PELANGGAN.`
      );
      setConvertOpen(false);
      await reloadDetail();
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsConverting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Data Pelanggan', href: '/pelanggan' },
          { label: customer.customerCode },
        ]}
        title={customer.fullName}
        description={`Kode Data Induk: ${customer.customerCode} • Diperbarui ${formatWibDateTime(customer.updatedAt)}`}
        badge={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={customer.customerStatus} />
            {customer.serviceType ? (
              <StatusBadge
                status="INFO"
                label={`LAYANAN ${customer.serviceType}`}
                variantOverride="info"
                mono
                showDot={false}
              />
            ) : null}
            {customer.piiMasked ? (
              <StatusBadge
                status="MENUNGGU_VALIDASI"
                label="DATA PRIBADI TERSAMAR"
                mono
              />
            ) : null}
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm">
              <Link href="/pelanggan">
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                <span>Daftar Pelanggan</span>
              </Link>
            </Button>

            {canConvertCandidate &&
            customer.isActive &&
            customer.customerStatus === 'CALON' ? (
              <Button
                variant="default"
                size="sm"
                onClick={() => openConvertDialog()}
              >
                <ArrowRightLeft className="h-4 w-4" strokeWidth={1.75} />
                <span>Konversi Jadi Pelanggan</span>
              </Button>
            ) : null}

            {canWriteCustomer ? (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setEditOpen(true)}
                >
                  <Pencil className="h-4 w-4" strokeWidth={1.75} />
                  <span>Ubah Data</span>
                </Button>
                {customer.isActive && customer.customerStatus !== 'NONAKTIF' ? (
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setDeactivateOpen(true)}
                  >
                    <Ban className="h-4 w-4" strokeWidth={1.75} />
                    <span>Nonaktifkan</span>
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        }
      />

      {customer.piiMasked ? (
        <Alert variant="info">
          <AlertDescription className="flex items-center gap-2 text-xs">
            <EyeOff className="h-4 w-4 shrink-0 text-sky-700" strokeWidth={1.75} />
            <span>
              Nomor identitas (NIK), nomor telepon, dan rincian alamat disamarkan sesuai hak akses peran <strong>{userRole}</strong>.
            </span>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* 3 Bento Profile Cards */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <UserCheck className="h-4 w-4 text-sky-700" strokeWidth={1.75} />
              <span>Identitas & Kontak</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div>
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Kode Data Induk
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                {customer.customerCode}
              </p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Nomor Identitas (NIK)
              </p>
              <p className="mt-0.5 font-mono text-sm text-slate-800">
                {customer.identityNumber ?? 'Belum diisi'}
              </p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Nomor Telepon / HP
              </p>
              <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-sm text-slate-800">
                <Phone className="h-3.5 w-3.5 text-slate-400" strokeWidth={1.75} />
                <span>{customer.phoneNumber ?? 'Belum diisi'}</span>
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <MapPin className="h-4 w-4 text-teal-700" strokeWidth={1.75} />
              <span>Alamat & Koordinat Lokasi</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div>
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Wilayah Layanan
              </p>
              <p className="mt-0.5 text-sm font-medium text-slate-900">
                {customer.serviceAreaRel
                  ? `${customer.serviceAreaRel.code} — ${customer.serviceAreaRel.name}`
                  : 'Belum ditetapkan'}
              </p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Alamat
              </p>
              <p className="mt-0.5 leading-relaxed text-slate-800">
                {customer.address}
              </p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Koordinat Spasial (WGS84)
              </p>
              {customer.latitude !== null && customer.longitude !== null ? (
                <p className="mt-0.5 font-mono text-xs font-semibold text-teal-800">
                  {Number(customer.latitude).toFixed(7)},{' '}
                  {Number(customer.longitude).toFixed(7)}
                </p>
              ) : (
                <p className="mt-0.5 italic text-slate-400">
                  Koordinat belum tercatat
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <FileText className="h-4 w-4 text-amber-700" strokeWidth={1.75} />
              <span>Tangki Septik & Catatan</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div>
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Jenis Layanan Terdaftar
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                {customer.serviceType ?? 'MENUNGGU_VALIDASI'}
              </p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Ringkasan Tangki Septik
              </p>
              <p className="mt-0.5 leading-relaxed text-slate-700">
                {customer.septicTankInfo || 'Belum ada keterangan tangki septik.'}
              </p>
            </div>
            <div>
              <p className="font-semibold uppercase tracking-wider text-slate-500">
                Catatan
              </p>
              <p className="mt-0.5 leading-relaxed text-slate-700">
                {customer.notes || '-'}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 3 History Tabs (FR-PLG-05) */}
      <Card>
        <CardHeader>
          <CardTitle>Riwayat Operasional Pelanggan</CardTitle>
          <CardDescription>
            Seluruh riwayat survei, pengajuan & jadwal penyedotan lumpur tinja, serta tiket keluhan yang terhubung ke data induk ini.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="surveys">
            <div className="overflow-x-auto pb-1">
              <TabsList>
                <TabsTrigger value="surveys">
                  <ClipboardCheck className="h-4 w-4" strokeWidth={1.75} />
                  <span>Riwayat Survei ({customer.surveys.length})</span>
                </TabsTrigger>
                <TabsTrigger value="services">
                  <Truck className="h-4 w-4" strokeWidth={1.75} />
                  <span>
                    Layanan Lumpur Tinja ({customer.serviceRequests.length})
                  </span>
                </TabsTrigger>
                <TabsTrigger value="complaints">
                  <MessageSquareWarning className="h-4 w-4" strokeWidth={1.75} />
                  <span>Keluhan ({customer.complaints.length})</span>
                </TabsTrigger>
              </TabsList>
            </div>

            {/* Tab 1: Survei */}
            <TabsContent value="surveys">
              {customer.surveys.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center">
                  <Inbox
                    className="mb-2 h-6 w-6 text-slate-400"
                    strokeWidth={1.75}
                  />
                  <p className="font-heading text-sm font-semibold text-slate-800">
                    Belum ada riwayat survei tercatat
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Data hasil survei lapangan atau impor mWater yang terhubung ke pelanggan ini akan muncul di sini.
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode Survei</TableHead>
                      <TableHead>Tanggal</TableHead>
                      <TableHead>Surveyor & Sumber</TableHead>
                      <TableHead>Kesediaan & Tangki Septik</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Tindak Lanjut</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {customer.surveys.map((sv) => (
                      <TableRow key={sv.id}>
                        <TableCell className="font-mono text-xs font-semibold text-slate-900">
                          {sv.surveyCode}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-600">
                          {formatWibDateTime(sv.surveyDate)}
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="font-medium text-slate-800">
                            {sv.surveyorRel?.fullName ?? '-'}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            Sumber: {sv.sourceSystem}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs text-slate-700">
                          <p className="font-medium">
                            {sv.willingToSubscribe === true
                              ? 'Bersedia Berlangganan'
                              : sv.willingToSubscribe === false
                                ? 'Belum Bersedia'
                                : 'Menunggu Konfirmasi'}
                          </p>
                          <p className="text-slate-500">
                            {sv.septicTankCondition || sv.conclusion || '-'}
                          </p>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={sv.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          {canConvertCandidate &&
                          customer.customerStatus === 'CALON' &&
                          sv.status === 'DITERIMA' ? (
                            <Button
                              size="sm"
                              onClick={() => openConvertDialog(sv.id)}
                            >
                              <ArrowRightLeft
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                              />
                              <span>Konversi Pelanggan</span>
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            {/* Tab 2: Layanan Lumpur Tinja */}
            <TabsContent value="services">
              {customer.serviceRequests.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center">
                  <Inbox
                    className="mb-2 h-6 w-6 text-slate-400"
                    strokeWidth={1.75}
                  />
                  <p className="font-heading text-sm font-semibold text-slate-800">
                    Belum ada riwayat layanan lumpur tinja
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Pengajuan dan jadwal penyedotan L2T2/L2T3 untuk pelanggan ini akan tampil secara otomatis.
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nomor Pengajuan</TableHead>
                      <TableHead>Jenis</TableHead>
                      <TableHead>Waktu Pengajuan</TableHead>
                      <TableHead>Verifikasi</TableHead>
                      <TableHead>Status Layanan</TableHead>
                      <TableHead>Jadwal & Realisasi</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {customer.serviceRequests.map((sr) => {
                      const latestSched =
                        sr.desludgingSchedulesServiceRequestId[0];
                      const evidenceList = latestSched?.attachments ?? [];
                      return (
                        <TableRow key={sr.id}>
                          <TableCell className="font-mono text-xs font-semibold text-slate-900">
                            <Link
                              href={`/layanan-lumpur-tinja/${sr.id}`}
                              className="text-sky-700 underline-offset-4 hover:underline"
                            >
                              {sr.requestCode}
                            </Link>
                          </TableCell>
                          <TableCell>
                            <span className="rounded bg-sky-50 px-2 py-0.5 font-mono text-xs font-semibold text-sky-800">
                              {sr.serviceType}
                            </span>
                          </TableCell>
                          <TableCell className="font-mono text-xs text-slate-600">
                            {formatWibDateTime(sr.requestedAt)}
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={sr.verificationStatus} />
                          </TableCell>
                          <TableCell>
                            <StatusBadge status={sr.status} />
                          </TableCell>
                          <TableCell className="text-xs text-slate-600">
                            {latestSched ? (
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono font-semibold text-slate-800">
                                    {latestSched.scheduleCode}
                                  </span>
                                  <StatusBadge status={latestSched.status} />
                                </div>
                                <p className="font-mono text-[11px]">
                                  {formatWibDateTime(latestSched.scheduledStart)}
                                </p>
                                {evidenceList.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    {evidenceList.map((att) => (
                                      <a
                                        key={att.id}
                                        href={att.downloadUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-sky-800 hover:bg-sky-100"
                                      >
                                        <FileText
                                          className="h-3 w-3 shrink-0"
                                          strokeWidth={1.75}
                                        />
                                        <span className="max-w-[140px] truncate">
                                          {att.fileName}
                                        </span>
                                      </a>
                                    ))}
                                  </div>
                                ) : null}
                              </div>
                            ) : (
                              <span>Belum dijadwalkan</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            {/* Tab 3: Keluhan */}
            <TabsContent value="complaints">
              {customer.complaints.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-10 text-center">
                  <Inbox
                    className="mb-2 h-6 w-6 text-slate-400"
                    strokeWidth={1.75}
                  />
                  <p className="font-heading text-sm font-semibold text-slate-800">
                    Belum ada riwayat tiket keluhan
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Tiket keluhan yang dicatat Customer Service atas pelanggan ini akan muncul di sini.
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Kode Tiket</TableHead>
                      <TableHead>Kategori & Judul</TableHead>
                      <TableHead>Prioritas</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Penanggung Jawab</TableHead>
                      <TableHead>Waktu Masuk</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {customer.complaints.map((cp) => (
                      <TableRow key={cp.id}>
                        <TableCell className="font-mono text-xs font-semibold text-slate-900">
                          {userRole !== 'SURVEYOR' ? (
                            <Link
                              href={`/keluhan/${cp.id}`}
                              className="text-sky-700 underline-offset-4 hover:underline"
                            >
                              {cp.ticketCode}
                            </Link>
                          ) : (
                            cp.ticketCode
                          )}
                        </TableCell>
                        <TableCell className="text-xs">
                          <p className="font-semibold text-slate-900">
                            {cp.title}
                          </p>
                          <p className="text-slate-500">
                            {cp.complaintCategoryRel?.name ?? cp.channel}
                          </p>
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={cp.priority} />
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={cp.status} />
                        </TableCell>
                        <TableCell className="text-xs text-slate-700">
                          {cp.assignedToRel?.fullName ??
                            cp.assignedUnit ??
                            'Belum ditugaskan'}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-slate-600">
                          {formatWibDateTime(cp.createdAt)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      {canWriteCustomer ? (
        <>
          <CustomerFormDialog
            open={editOpen}
            onOpenChange={setEditOpen}
            mode="edit"
            initialCustomer={customer}
            serviceAreas={serviceAreas}
            onSuccess={reloadDetail}
          />

          <ReasonConfirmDialog
            open={deactivateOpen}
            onOpenChange={setDeactivateOpen}
            title="Nonaktifkan Data Pelanggan"
            description="Pelanggan nonaktif tetap dapat ditelusuri riwayatnya namun tidak menerima transaksi baru:"
            entityCode={customer.customerCode}
            confirmLabel="Nonaktifkan Pelanggan"
            isSubmitting={isDeactivating}
            onConfirm={handleDeactivate}
          />
        </>
      ) : null}

      {/* Convert Candidate Dialog (FR-PLG-06 / BR-08) */}
      {canConvertCandidate ? (
        <Dialog open={convertOpen} onOpenChange={setConvertOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>
                Konversi Calon Pelanggan Menjadi Pelanggan
              </DialogTitle>
              <DialogDescription>
                Ubah status <strong className="font-mono">{customer.customerCode}</strong> ({customer.fullName}) dari <code>CALON</code> menjadi <code>PELANGGAN</code> tanpa mengisi ulang data induk.
              </DialogDescription>
            </DialogHeader>

            {acceptedSurveys.length === 0 ? (
              <Alert variant="warning">
                <AlertTitle>Menunggu Survei Diterima Pengawas (BR-08)</AlertTitle>
                <AlertDescription>
                  Calon pelanggan ini belum memiliki hasil survei berstatus <strong>DITERIMA</strong>. Pemeriksaan dan persetujuan survei wajib diselesaikan terlebih dahulu sebelum konversi dilakukan.
                </AlertDescription>
              </Alert>
            ) : (
              <form onSubmit={handleConvertCandidate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="conv-survey">Dasar Survei yang Diterima</Label>
                  <Select
                    value={selectedSurveyId}
                    onValueChange={setSelectedSurveyId}
                    disabled={isConverting}
                  >
                    <SelectTrigger id="conv-survey">
                      <SelectValue placeholder="Pilih survei DITERIMA" />
                    </SelectTrigger>
                    <SelectContent>
                      {acceptedSurveys.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.surveyCode} — {formatWibDateTime(s.surveyDate)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="conv-service-type">
                    Jenis Layanan (Opsional)
                  </Label>
                  <Select
                    value={convertServiceType}
                    onValueChange={setConvertServiceType}
                    disabled={isConverting}
                  >
                    <SelectTrigger id="conv-service-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__KEEP__">
                        Pertahankan saat ini ({customer.serviceType ?? 'Menunggu Validasi'})
                      </SelectItem>
                      <SelectItem value="L2T2">L2T2</SelectItem>
                      <SelectItem value="L2T3">L2T3</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="conv-notes">Catatan Konversi (Opsional)</Label>
                  <Textarea
                    id="conv-notes"
                    value={convertNotes}
                    onChange={(e) => setConvertNotes(e.target.value)}
                    disabled={isConverting}
                    placeholder="Catatan tambahan..."
                  />
                </div>

                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setConvertOpen(false)}
                    disabled={isConverting}
                  >
                    Batal
                  </Button>
                  <Button type="submit" disabled={isConverting}>
                    {isConverting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Memproses...</span>
                      </>
                    ) : (
                      <span>Konversi Menjadi Pelanggan</span>
                    )}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
