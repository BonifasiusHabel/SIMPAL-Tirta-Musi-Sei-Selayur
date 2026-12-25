'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Image as ImageIcon,
  MapPin,
  RotateCcw,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { hasRole, type AuthenticatedUser } from '@/lib/rbac';
import { PageHeader } from '@/components/shared/page-header';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

export interface SurveyDetailData {
  id: string;
  surveyCode: string;
  customerId: string | null;
  surveyorId: string | null;
  surveyDate: string;
  status: string;
  houseCondition: string | null;
  septicTankCondition: string | null;
  septicTankCapacityLiter: number | null;
  lastDesludgingDate: string | null;
  willingToSubscribe: boolean | null;
  latitude: number | null;
  longitude: number | null;
  conclusion: string | null;
  reviewerId: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  sourceSystem: string;
  sourceReference: string | null;
  canFollowUpToCustomerConversion: boolean;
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
  surveyorRel: {
    id: string;
    username: string;
    fullName: string;
  } | null;
  reviewerRel: {
    id: string;
    username: string;
    fullName: string;
  } | null;
  attachments: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    fileSizeBytes: number | string;
    createdAt: string;
    downloadUrl: string;
  }>;
}

export interface ActiveSurveyorOption {
  id: string;
  username: string;
  fullName: string;
}

function formatWibDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso)) + ' WIB'
    );
  } catch {
    return iso;
  }
}

export function SurveyDetailClient({
  user,
  initialSurvey,
  surveyors,
}: {
  user: AuthenticatedUser;
  initialSurvey: SurveyDetailData;
  surveyors: ActiveSurveyorOption[];
}) {
  const router = useRouter();
  const [survey, setSurvey] = React.useState<SurveyDetailData>(initialSurvey);

  const isPengawas = user.roleCode === 'PENGAWAS';
  const isOwnerSurveyor =
    user.roleCode === 'SURVEYOR' && survey.surveyorId === user.id;
  const canConvertCustomer = hasRole(user.roleCode, ['CS', 'PENGAWAS']);

  // State Review Pengawas (FR-SRV-04)
  const [decision, setDecision] = React.useState<
    'DITERIMA' | 'SURVEI_ULANG' | 'DITOLAK'
  >('DITERIMA');
  const [reviewNotes, setReviewNotes] = React.useState(
    survey.reviewNotes ?? ''
  );
  const [assignedSurveyorId, setAssignedSurveyorId] = React.useState(
    survey.surveyorId ?? surveyors[0]?.id ?? 'KEEP'
  );
  const [isReviewing, setIsReviewing] = React.useState(false);

  // State Tindak Lanjut Konversi Calon Pelanggan -> Pelanggan (FR-SRV-03 -> FR-PLG-06 / BR-08)
  const [convertServiceType, setConvertServiceType] = React.useState<
    'L2T2' | 'L2T3' | 'NONE'
  >('L2T2');
  const [isConverting, setIsConverting] = React.useState(false);

  async function refreshDetail() {
    const res = await fetch(`/api/surveys/${survey.id}`);
    if (res.ok) {
      const json = await res.json();
      setSurvey(json.data as SurveyDetailData);
    }
  }

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (
      (decision === 'DITOLAK' || decision === 'SURVEI_ULANG') &&
      reviewNotes.trim().length < 5
    ) {
      toast.error(
        'Catatan pemeriksaan wajib diisi minimal 5 karakter untuk keputusan DITOLAK atau SURVEI_ULANG.'
      );
      return;
    }

    setIsReviewing(true);
    try {
      const res = await fetch(`/api/surveys/${survey.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision,
          reviewNotes: reviewNotes.trim() || null,
          assignedSurveyorId:
            decision === 'SURVEI_ULANG' && assignedSurveyorId !== 'KEEP'
              ? assignedSurveyorId
              : null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal menyimpan keputusan pemeriksaan.');
        return;
      }
      setSurvey(json.data as SurveyDetailData);
      toast.success(
        `Hasil pemeriksaan survei ${survey.surveyCode} disimpan (${decision}).`
      );
    } catch {
      toast.error('Gagal terhubung ke server.');
    } finally {
      setIsReviewing(false);
    }
  }

  async function handleConvertCandidate() {
    if (!survey.customerRel) return;
    setIsConverting(true);
    try {
      const res = await fetch(
        `/api/customers/${survey.customerRel.id}/convert`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            surveyId: survey.id,
            serviceType:
              convertServiceType !== 'NONE' ? convertServiceType : null,
            notes: `Dikonversi dari hasil survei ${survey.surveyCode}`,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(
          json.message ?? 'Gagal mengonversi calon pelanggan menjadi pelanggan.'
        );
        return;
      }
      toast.success(
        `Calon pelanggan ${json.data.customerCode} resmi berubah menjadi PELANGGAN aktif.`
      );
      await refreshDetail();
      router.refresh();
    } catch {
      toast.error('Gagal terhubung ke server.');
    } finally {
      setIsConverting(false);
    }
  }

  const customer = survey.customerRel;

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'SIMPAL', href: '/dashboard' },
          { label: 'Survei', href: '/survei' },
          { label: survey.surveyCode },
        ]}
        title={`Rincian Survei ${survey.surveyCode}`}
        description={`Sumber data: ${survey.sourceSystem} • Tanggal survei: ${formatWibDateTime(
          survey.surveyDate
        )}`}
        badge={<StatusBadge status={survey.status} />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="sm" className="min-h-[42px]">
              <Link href="/survei">
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                <span>Kembali</span>
              </Link>
            </Button>
            {isOwnerSurveyor &&
            (survey.status === 'DRAF' || survey.status === 'SURVEI_ULANG') ? (
              <Button asChild size="sm" className="min-h-[42px]">
                <Link href={`/survei/baru?surveyId=${survey.id}`}>
                  <Edit3 className="h-4 w-4" strokeWidth={1.75} />
                  <span>
                    {survey.status === 'DRAF'
                      ? 'Lanjutkan Isi Draf'
                      : 'Kerjakan Survei Ulang'}
                  </span>
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      {/* PANEL TINDAK LANJUT KONVERSI CALON PELANGGAN -> PELANGGAN (FR-SRV-03 -> FR-PLG-06 & BR-08) */}
      {survey.status === 'DITERIMA' && customer ? (
        <Card className="border-emerald-300 bg-emerald-50/70">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base text-emerald-950">
                <UserCheck className="h-5 w-5 text-emerald-700" />
                <span>Tindak Lanjut Status Langganan (FR-PLG-06 &amp; BR-08)</span>
              </CardTitle>
              <StatusBadge status={customer.customerStatus} />
            </div>
            <CardDescription className="text-emerald-900">
              {customer.customerStatus === 'PELANGGAN'
                ? `Data induk ${customer.customerCode} (${customer.fullName}) telah berstatus PELANGGAN aktif dan tetap terhubung dengan riwayat survei ini.`
                : survey.willingToSubscribe === true
                  ? `Hasil survei telah DITERIMA Pengawas dan calon pelanggan BERSEDIA berlangganan. Lanjutkan konversi status menjadi PELANGGAN tanpa mengetik ulang data.`
                  : `Hasil survei telah DITERIMA, namun catatan kesediaan berlangganan tercatat belum bersedia.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <Button asChild variant="outline" size="sm">
              <Link href={`/pelanggan/${customer.id}`}>
                <span>Buka Profil Data Induk {customer.customerCode}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>

            {canConvertCustomer && customer.customerStatus === 'CALON' ? (
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={convertServiceType}
                  onValueChange={(v) =>
                    setConvertServiceType(v as 'L2T2' | 'L2T3' | 'NONE')
                  }
                >
                  <SelectTrigger className="h-9 w-36 bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="L2T2">Layanan L2T2</SelectItem>
                    <SelectItem value="L2T3">Layanan L2T3</SelectItem>
                    <SelectItem value="NONE">Tanpa Jenis Awal</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  size="sm"
                  disabled={isConverting}
                  onClick={() => void handleConvertCandidate()}
                >
                  <UserCheck className="h-4 w-4" />
                  <span>
                    {isConverting
                      ? 'Mengonversi...'
                      : 'Konversi Jadi Pelanggan (FR-PLG-06)'}
                  </span>
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* KOLOM KIRI: DATA CALON PELANGGAN, TEKNIS TANGKI SEPTIK & FOTO */}
        <div className="space-y-6 lg:col-span-7">
          {/* Kartu Calon Pelanggan */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base">
                  Data Calon Pelanggan Terkait
                </CardTitle>
                {customer?.piiMasked ? (
                  <StatusBadge
                    status="MENUNGGU_VALIDASI"
                    label="DATA PRIBADI DISAMARKAN"
                    mono
                  />
                ) : null}
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {customer ? (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-sky-800">
                      {customer.customerCode}
                    </span>
                    <StatusBadge status={customer.customerStatus} />
                    {customer.serviceAreaRel ? (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-700">
                        {customer.serviceAreaRel.name}
                      </span>
                    ) : null}
                  </div>
                  <p className="font-heading text-base font-bold text-slate-900">
                    {customer.fullName}
                  </p>
                  <p className="text-xs text-slate-700">{customer.address}</p>
                  <div className="grid gap-2 pt-1 font-mono text-xs text-slate-600 sm:grid-cols-2">
                    <p>NIK: {customer.identityNumber ?? '-'}</p>
                    <p>Telepon: {customer.phoneNumber ?? '-'}</p>
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500">
                  Survei ini belum dihubungkan ke data induk pelanggan.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Kartu Kondisi Rumah, Tangki Septik & GPS */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Hasil Pendataan Rumah, Tangki Septik &amp; Koordinat GPS
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3.5 text-sm">
              <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">
                    Koordinat Lokasi GPS
                  </p>
                  {survey.latitude !== null && survey.longitude !== null ? (
                    <p className="mt-1 inline-flex items-center gap-1.5 font-mono text-xs font-bold text-teal-900">
                      <MapPin className="h-4 w-4 text-teal-700" />
                      <span>
                        {Number(survey.latitude).toFixed(7)},{' '}
                        {Number(survey.longitude).toFixed(7)}
                      </span>
                    </p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">
                      Belum tercatat
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">
                    Kesediaan Berlangganan
                  </p>
                  <div className="mt-1">
                    {survey.willingToSubscribe === true ? (
                      <StatusBadge status="AKTIF" label="BERSEDIA BERLANGGANAN" />
                    ) : survey.willingToSubscribe === false ? (
                      <StatusBadge
                        status="DITOLAK"
                        label="BELUM BERSEDIA"
                      />
                    ) : (
                      <span className="text-xs text-slate-500">-</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">
                    Kapasitas Tangki Septik
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-slate-900">
                    {survey.septicTankCapacityLiter !== null
                      ? `${Number(
                          survey.septicTankCapacityLiter
                        ).toLocaleString('id-ID')} Liter`
                      : '-'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase">
                    Penyedotan Terakhir
                  </p>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                    {survey.lastDesludgingDate
                      ? survey.lastDesludgingDate.slice(0, 10)
                      : '-'}
                  </p>
                </div>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  Kondisi Rumah &amp; Akses
                </p>
                <p className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-800">
                  {survey.houseCondition ?? '-'}
                </p>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  Kondisi Tangki Septik
                </p>
                <p className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-800">
                  {survey.septicTankCondition ?? '-'}
                </p>
              </div>

              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-500 uppercase">
                  Kesimpulan Surveyor
                </p>
                <p className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-800">
                  {survey.conclusion ?? '-'}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Galeri Foto Survei Terproteksi RBAC */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <ImageIcon className="h-4 w-4 text-sky-700" />
                <span>
                  Foto Kondisi Tangki Septik &amp; Lingkungan ({survey.attachments.length})
                </span>
              </CardTitle>
              <CardDescription>
                Dimuat melalui endpoint terproteksi RBAC /api/attachments/[id].
              </CardDescription>
            </CardHeader>
            <CardContent>
              {survey.attachments.length > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {survey.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={att.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-50 transition-all hover:border-sky-400"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={att.downloadUrl}
                        alt={att.fileName}
                        className="h-36 w-full object-cover"
                      />
                      <p className="truncate px-2.5 py-1.5 font-mono text-[11px] text-slate-600 group-hover:text-sky-800">
                        {att.fileName}
                      </p>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-8 text-center text-xs text-slate-500">
                  Belum ada foto survei yang diunggah pada entitas ini.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        {/* KOLOM KANAN: METADATA SURVEYOR & PANEL PEMERIKSAAN PENGAWAS (FR-SRV-04) */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">
                Riwayat Petugas &amp; Pemeriksaan
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs text-slate-700">
              <p>
                <strong>Surveyor Pelaksana:</strong>{' '}
                {survey.surveyorRel
                  ? `${survey.surveyorRel.fullName} (@${survey.surveyorRel.username})`
                  : `Impor ${survey.sourceSystem}`}
              </p>
              {survey.sourceReference ? (
                <p>
                  <strong>Referensi Sumber:</strong>{' '}
                  <span className="font-mono">{survey.sourceReference}</span>
                </p>
              ) : null}
              <p>
                <strong>Pemeriksa (Pengawas):</strong>{' '}
                {survey.reviewerRel
                  ? `${survey.reviewerRel.fullName} (@${survey.reviewerRel.username})`
                  : 'Belum diperiksa'}
              </p>
              {survey.reviewedAt ? (
                <p>
                  <strong>Waktu Pemeriksaan:</strong>{' '}
                  <span className="font-mono">
                    {formatWibDateTime(survey.reviewedAt)}
                  </span>
                </p>
              ) : null}
              {survey.reviewNotes ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="font-semibold text-slate-600">
                    Catatan Pengawas:
                  </p>
                  <p className="mt-1 leading-relaxed text-slate-900">
                    {survey.reviewNotes}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* Panel Pemeriksaan Pengawas (Hanya untuk PENGAWAS pada survei non-DRAF) */}
          {isPengawas && survey.status !== 'DRAF' ? (
            <Card className="border-sky-200">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <ClipboardCheck className="h-5 w-5 text-sky-700" />
                  <span>Panel Pemeriksaan Pengawas (FR-SRV-04)</span>
                </CardTitle>
                <CardDescription>
                  Tetapkan keputusan kelayakan hasil survei atau tugaskan survei ulang ke lapangan.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={(e) => void handleReviewSubmit(e)}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setDecision('DITERIMA')}
                      className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border p-2 text-xs font-bold ${
                        decision === 'DITERIMA'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Diterima</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDecision('SURVEI_ULANG')}
                      className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border p-2 text-xs font-bold ${
                        decision === 'SURVEI_ULANG'
                          ? 'border-amber-600 bg-amber-50 text-amber-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Survei Ulang</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDecision('DITOLAK')}
                      className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border p-2 text-xs font-bold ${
                        decision === 'DITOLAK'
                          ? 'border-rose-600 bg-rose-50 text-rose-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <XCircle className="h-4 w-4" />
                      <span>Ditolak</span>
                    </button>
                  </div>

                  {decision === 'SURVEI_ULANG' ? (
                    <div className="space-y-1.5">
                      <Label htmlFor="rev-surveyor">
                        Tugaskan Surveyor Survei Ulang
                      </Label>
                      <Select
                        value={assignedSurveyorId}
                        onValueChange={setAssignedSurveyorId}
                      >
                        <SelectTrigger id="rev-surveyor" className="min-h-[44px]">
                          <SelectValue placeholder="Pilih surveyor..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="KEEP">
                            Tetap pada surveyor sebelumnya
                          </SelectItem>
                          {surveyors.map((sv) => (
                            <SelectItem key={sv.id} value={sv.id}>
                              {sv.fullName} (@{sv.username})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}

                  <div className="space-y-1.5">
                    <Label htmlFor="rev-notes">
                      Catatan Pemeriksaan{' '}
                      {decision !== 'DITERIMA' ? '(Wajib Min. 5 Karakter) *' : ''}
                    </Label>
                    <Textarea
                      id="rev-notes"
                      rows={3}
                      required={decision !== 'DITERIMA'}
                      placeholder={
                        decision === 'DITERIMA'
                          ? 'Catatan persetujuan kelayakan tangki septik...'
                          : 'Jelaskan data/foto yang harus dilengkapi atau alasan penolakan...'
                      }
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={isReviewing}
                    className="min-h-[46px] w-full"
                  >
                    {isReviewing
                      ? 'Menyimpan Keputusan...'
                      : `Simpan Keputusan (${decision})`}
                  </Button>
                </form>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
