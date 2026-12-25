'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  CloudOff,
  Crosshair,
  Save,
  Send,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  listOfflineDrafts,
  removeOfflineDraft,
  saveOfflineDraft,
} from '@/lib/offline-queue';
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

export interface CandidateSelectOption {
  id: string;
  customerCode: string;
  fullName: string;
  address: string;
  customerStatus: string;
}

export interface ServiceAreaOption {
  id: string;
  code: string;
  name: string;
}

export interface ExistingSurveyEditData {
  id: string;
  surveyCode: string;
  customerId: string | null;
  status: string;
  houseCondition: string | null;
  septicTankCondition: string | null;
  septicTankCapacityLiter: number | null;
  lastDesludgingDate: string | null;
  willingToSubscribe: boolean | null;
  latitude: number | null;
  longitude: number | null;
  conclusion: string | null;
  reviewNotes: string | null;
  attachments: Array<{
    id: string;
    fileName: string;
    downloadUrl: string;
  }>;
}

function makeUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    const v = ch === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function SurveyFormClient({
  candidates,
  serviceAreas,
  existingSurvey,
  initialOfflineDraftId,
}: {
  candidates: CandidateSelectOption[];
  serviceAreas: ServiceAreaOption[];
  existingSurvey: ExistingSurveyEditData | null;
  initialOfflineDraftId: string | null;
}) {
  const router = useRouter();

  const [clientDraftId, setClientDraftId] = React.useState<string>(
    () => initialOfflineDraftId ?? makeUuid()
  );
  const [customerMode, setCustomerMode] = React.useState<'EXISTING' | 'NEW'>(
    existingSurvey?.customerId || candidates.length > 0 ? 'EXISTING' : 'NEW'
  );
  const [customerId, setCustomerId] = React.useState<string>(
    existingSurvey?.customerId ?? candidates[0]?.id ?? 'NONE'
  );

  // Calon pelanggan baru langsung dari lapangan
  const [candidateFullName, setCandidateFullName] = React.useState('');
  const [candidatePhoneNumber, setCandidatePhoneNumber] = React.useState('');
  const [candidateIdentityNumber, setCandidateIdentityNumber] =
    React.useState('');
  const [candidateAddress, setCandidateAddress] = React.useState('');
  const [candidateServiceAreaId, setCandidateServiceAreaId] = React.useState(
    serviceAreas[0]?.id ?? 'NONE'
  );

  // Data Rumah, Tangki Septik & GPS (FR-SRV-01, FR-SRV-02, FR-SRV-03)
  const [houseCondition, setHouseCondition] = React.useState(
    existingSurvey?.houseCondition ?? ''
  );
  const [septicTankCondition, setSepticTankCondition] = React.useState(
    existingSurvey?.septicTankCondition ?? ''
  );
  const [septicTankCapacityLiter, setSepticTankCapacityLiter] = React.useState(
    existingSurvey?.septicTankCapacityLiter !== null &&
      existingSurvey?.septicTankCapacityLiter !== undefined
      ? String(existingSurvey.septicTankCapacityLiter)
      : ''
  );
  const [lastDesludgingDate, setLastDesludgingDate] = React.useState(
    existingSurvey?.lastDesludgingDate
      ? existingSurvey.lastDesludgingDate.slice(0, 10)
      : ''
  );
  const [willingToSubscribe, setWillingToSubscribe] = React.useState<
    boolean | null
  >(existingSurvey?.willingToSubscribe ?? true);
  const [latitude, setLatitude] = React.useState(
    existingSurvey?.latitude !== null && existingSurvey?.latitude !== undefined
      ? String(existingSurvey.latitude)
      : ''
  );
  const [longitude, setLongitude] = React.useState(
    existingSurvey?.longitude !== null &&
      existingSurvey?.longitude !== undefined
      ? String(existingSurvey.longitude)
      : ''
  );
  const [conclusion, setConclusion] = React.useState(
    existingSurvey?.conclusion ?? ''
  );

  // Foto kamera tangki septik & lingkungan rumah
  const [selectedFiles, setSelectedFiles] = React.useState<
    Array<{ id: string; file: File; previewUrl: string }>
  >([]);
  const [isCapturingGps, setIsCapturingGps] = React.useState(false);
  const [isSavingOffline, setIsSavingOffline] = React.useState(false);
  const [isSubmittingServer, setIsSubmittingServer] = React.useState(false);

  // Muat draf lokal IndexedDB apabila surveyor membuka ?offlineDraftId=...
  React.useEffect(() => {
    if (!initialOfflineDraftId) return;
    let mounted = true;
    void (async () => {
      try {
        const drafts = await listOfflineDrafts({ module: 'SURVEY' });
        const matched = drafts.find(
          (d) => d.clientDraftId === initialOfflineDraftId
        );
        if (!matched || !mounted) return;

        setClientDraftId(matched.clientDraftId);
        const p = matched.payload;
        if (typeof p.customerId === 'string' && p.customerId) {
          setCustomerMode('EXISTING');
          setCustomerId(p.customerId);
        } else if (
          typeof p.candidateFullName === 'string' &&
          p.candidateFullName
        ) {
          setCustomerMode('NEW');
          setCandidateFullName(p.candidateFullName);
          setCandidateAddress(
            typeof p.candidateAddress === 'string' ? p.candidateAddress : ''
          );
          setCandidatePhoneNumber(
            typeof p.candidatePhoneNumber === 'string'
              ? p.candidatePhoneNumber
              : ''
          );
          setCandidateIdentityNumber(
            typeof p.candidateIdentityNumber === 'string'
              ? p.candidateIdentityNumber
              : ''
          );
        }
        if (typeof p.houseCondition === 'string') {
          setHouseCondition(p.houseCondition);
        }
        if (typeof p.septicTankCondition === 'string') {
          setSepticTankCondition(p.septicTankCondition);
        }
        if (p.septicTankCapacityLiter !== null && p.septicTankCapacityLiter !== undefined) {
          setSepticTankCapacityLiter(String(p.septicTankCapacityLiter));
        }
        if (typeof p.lastDesludgingDate === 'string') {
          setLastDesludgingDate(p.lastDesludgingDate.slice(0, 10));
        }
        if (typeof p.willingToSubscribe === 'boolean') {
          setWillingToSubscribe(p.willingToSubscribe);
        }
        if (p.latitude !== null && p.latitude !== undefined) {
          setLatitude(String(p.latitude));
        }
        if (p.longitude !== null && p.longitude !== undefined) {
          setLongitude(String(p.longitude));
        }
        if (typeof p.conclusion === 'string') {
          setConclusion(p.conclusion);
        }

        if (matched.photos.length > 0) {
          const hydrated = matched.photos.map((ph) => {
            const blob =
              ph.bytes instanceof ArrayBuffer
                ? new Blob([ph.bytes], { type: ph.mimeType })
                : ph.blob ?? new Blob([], { type: ph.mimeType });
            const file = new File([blob], ph.fileName, { type: ph.mimeType });
            return {
              id: ph.id,
              file,
              previewUrl: URL.createObjectURL(file),
            };
          });
          setSelectedFiles(hydrated);
        }
        toast.info('Draf survei offline dimuat dari penyimpanan perangkat.');
      } catch {
        // Abaikan bila gagal membaca IndexedDB
      }
    })();

    return () => {
      mounted = false;
    };
  }, [initialOfflineDraftId]);

  function buildPayload(targetStatus: 'DRAF' | 'DIKIRIM') {
    const parsedLat =
      latitude.trim() !== '' ? Number(Number(latitude).toFixed(7)) : null;
    const parsedLng =
      longitude.trim() !== '' ? Number(Number(longitude).toFixed(7)) : null;

    return {
      clientDraftId,
      status: targetStatus,
      customerId:
        customerMode === 'EXISTING' && customerId !== 'NONE'
          ? customerId
          : null,
      candidateFullName:
        customerMode === 'NEW' ? candidateFullName.trim() || null : null,
      candidatePhoneNumber:
        customerMode === 'NEW' ? candidatePhoneNumber.trim() || null : null,
      candidateIdentityNumber:
        customerMode === 'NEW' ? candidateIdentityNumber.trim() || null : null,
      candidateAddress:
        customerMode === 'NEW' ? candidateAddress.trim() || null : null,
      candidateServiceAreaId:
        customerMode === 'NEW' && candidateServiceAreaId !== 'NONE'
          ? candidateServiceAreaId
          : null,
      houseCondition: houseCondition.trim() || null,
      septicTankCondition: septicTankCondition.trim() || null,
      septicTankCapacityLiter:
        septicTankCapacityLiter.trim() !== ''
          ? Number(septicTankCapacityLiter)
          : null,
      lastDesludgingDate: lastDesludgingDate || null,
      willingToSubscribe,
      latitude: parsedLat,
      longitude: parsedLng,
      conclusion: conclusion.trim() || null,
    };
  }

  function handleCaptureGps() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Peramban perangkat ini tidak mendukung fitur Geolocation GPS.');
      return;
    }

    setIsCapturingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat7 = pos.coords.latitude.toFixed(7);
        const lng7 = pos.coords.longitude.toFixed(7);
        setLatitude(lat7);
        setLongitude(lng7);
        setIsCapturingGps(false);
        toast.success(`Koordinat GPS terkunci (${lat7}, ${lng7}).`);
      },
      (err) => {
        setIsCapturingGps(false);
        toast.error(
          `Gagal mengambil lokasi GPS: ${err.message || 'Pastikan izin lokasi diaktifkan.'}`
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  }

  function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const added: Array<{ id: string; file: File; previewUrl: string }> = [];
    for (let i = 0; i < fileList.length; i += 1) {
      const f = fileList.item(i);
      if (!f) continue;
      added.push({
        id: makeUuid(),
        file: f,
        previewUrl: URL.createObjectURL(f),
      });
    }
    setSelectedFiles((prev) => [...prev, ...added]);
    e.target.value = '';
  }

  function handleRemoveSelectedPhoto(id: string) {
    setSelectedFiles((prev) => {
      const found = prev.find((item) => item.id === id);
      if (found) URL.revokeObjectURL(found.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  }

  async function persistToIndexedDb(
    intendedStatus: 'DRAF' | 'DIKIRIM',
    customToast?: string
  ) {
    setIsSavingOffline(true);
    try {
      const targetId = existingSurvey?.id ?? clientDraftId;
      const endpoint = existingSurvey
        ? `/api/surveys/${existingSurvey.id}`
        : '/api/surveys';
      const method = existingSurvey ? 'PATCH' : 'POST';
      const entityLabel =
        existingSurvey?.surveyCode ??
        (customerMode === 'NEW' && candidateFullName.trim()
          ? `DRAF: ${candidateFullName.trim()}`
          : 'DRAF-SURVEI-OFFLINE');

      await saveOfflineDraft({
        clientDraftId,
        module: 'SURVEY',
        targetEntityId: targetId,
        entityCode: entityLabel,
        endpoint,
        method,
        payload: buildPayload(intendedStatus),
        files: selectedFiles.map((item) => ({
          file: item.file,
          fileName: item.file.name,
          entityType: 'SURVEY',
          entityId: targetId,
        })),
      });

      toast.success(
        customToast ??
          'Draf survei & foto berhasil disimpan secara offline di perangkat (IndexedDB).'
      );
      router.push('/survei');
    } catch {
      toast.error('Gagal menyimpan draf offline ke IndexedDB.');
    } finally {
      setIsSavingOffline(false);
    }
  }

  async function handleSubmitToServer(targetStatus: 'DRAF' | 'DIKIRIM') {
    if (customerMode === 'NEW' && targetStatus === 'DIKIRIM') {
      if (candidateFullName.trim().length < 2) {
        toast.error('Nama calon pelanggan wajib diisi minimal 2 karakter.');
        return;
      }
      if (candidateAddress.trim().length < 5) {
        toast.error('Alamat lengkap rumah wajib diisi minimal 5 karakter.');
        return;
      }
    }

    setIsSubmittingServer(true);
    try {
      const endpoint = existingSurvey
        ? `/api/surveys/${existingSurvey.id}`
        : '/api/surveys';
      const method = existingSurvey ? 'PATCH' : 'POST';

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload(targetStatus)),
      });

      if (res.status === 401) {
        await persistToIndexedDb(
          targetStatus,
          'Sesi berakhir. Draf dan foto Anda telah diamankan ke IndexedDB perangkat — silakan masuk ulang.'
        );
        return;
      }

      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal menyimpan data survei.');
        return;
      }

      const savedSurveyId = json.data.id as string;

      // Unggah foto tangki septik & lingkungan satu per satu ke /api/attachments
      for (const photo of selectedFiles) {
        const fd = new FormData();
        fd.set('file', photo.file);
        fd.set('entityType', 'SURVEY');
        fd.set('entityId', savedSurveyId);
        const upRes = await fetch('/api/attachments', {
          method: 'POST',
          body: fd,
        });
        if (!upRes.ok) {
          toast.warning(
            `Survei tersimpan, namun foto ${photo.file.name} gagal terunggah.`
          );
        }
      }

      await removeOfflineDraft(clientDraftId).catch(() => undefined);

      toast.success(
        targetStatus === 'DIKIRIM'
          ? `Hasil survei ${json.data.surveyCode} berhasil dikirim untuk diperiksa Pengawas.`
          : `Draf survei ${json.data.surveyCode} berhasil disimpan.`
      );
      router.push(`/survei/${savedSurveyId}`);
    } catch {
      // Otomatis amankan ke IndexedDB bila jaringan terputus di lapangan!
      await persistToIndexedDb(
        targetStatus,
        'Jaringan offline terdeteksi: Survei & foto otomatis diamankan ke antrean IndexedDB perangkat.'
      );
    } finally {
      setIsSubmittingServer(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: 'SIMPAL', href: '/dashboard' },
          { label: 'Survei', href: '/survei' },
          {
            label: existingSurvey
              ? `Ubah ${existingSurvey.surveyCode}`
              : 'Formulir Survei Baru',
          },
        ]}
        title={
          existingSurvey
            ? `Lanjutkan Survei ${existingSurvey.surveyCode}`
            : 'Formulir Survei Calon Pelanggan'
        }
        description="Dirancang untuk layar telepon genggam di lapangan (≤390px). Ambil koordinat GPS, foto tangki septik, simpan draf offline, atau kirim langsung."
        badge={
          existingSurvey ? (
            <StatusBadge status={existingSurvey.status} />
          ) : (
            <StatusBadge status="DRAF" label="FORMULIR LAPANGAN" mono />
          )
        }
        actions={
          <Button asChild variant="outline" size="sm" className="min-h-[44px]">
            <Link href="/survei">
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              <span>Daftar Survei</span>
            </Link>
          </Button>
        }
      />

      {existingSurvey?.status === 'SURVEI_ULANG' &&
      existingSurvey.reviewNotes ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950">
          <p className="font-bold uppercase">
            Catatan Penugasan Survei Ulang dari Pengawas:
          </p>
          <p className="mt-1 leading-relaxed">{existingSurvey.reviewNotes}</p>
        </div>
      ) : null}

      {/* BAGIAN 1: DATA CALON PELANGGAN */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            1. Identitas Calon Pelanggan
          </CardTitle>
          <CardDescription>
            Hubungkan ke calon pelanggan terdaftar atau catat calon pelanggan baru di lokasi.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!existingSurvey?.customerId ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setCustomerMode('EXISTING')}
                className={`flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  customerMode === 'EXISTING'
                    ? 'border-sky-600 bg-sky-50 text-sky-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Users className="h-4 w-4 shrink-0" />
                <span>Pilih Terdaftar</span>
              </button>
              <button
                type="button"
                onClick={() => setCustomerMode('NEW')}
                className={`flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                  customerMode === 'NEW'
                    ? 'border-sky-600 bg-sky-50 text-sky-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <UserPlus className="h-4 w-4 shrink-0" />
                <span>Calon Baru</span>
              </button>
            </div>
          ) : null}

          {customerMode === 'EXISTING' ? (
            <div className="space-y-1.5">
              <Label htmlFor="srv-customer">Data Induk Calon Pelanggan</Label>
              <Select value={customerId} onValueChange={setCustomerId}>
                <SelectTrigger id="srv-customer" className="min-h-[44px]">
                  <SelectValue placeholder="Pilih calon pelanggan..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NONE">
                    — Belum dipilih (simpan draf dulu) —
                  </SelectItem>
                  {candidates.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.customerCode} — {c.fullName} ({c.customerStatus})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="cand-name">Nama Lengkap Calon Pelanggan *</Label>
                <Input
                  id="cand-name"
                  className="min-h-[44px]"
                  placeholder="Nama pemilik/penghuni rumah"
                  value={candidateFullName}
                  onChange={(e) => setCandidateFullName(e.target.value)}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cand-phone">Nomor Telepon / HP</Label>
                  <Input
                    id="cand-phone"
                    type="tel"
                    className="min-h-[44px]"
                    placeholder="08xx-xxxx-xxxx"
                    value={candidatePhoneNumber}
                    onChange={(e) => setCandidatePhoneNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cand-nik">NIK (Opsional)</Label>
                  <Input
                    id="cand-nik"
                    inputMode="numeric"
                    className="min-h-[44px]"
                    placeholder="16 digit NIK"
                    value={candidateIdentityNumber}
                    onChange={(e) => setCandidateIdentityNumber(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cand-area">Wilayah Layanan</Label>
                <Select
                  value={candidateServiceAreaId}
                  onValueChange={setCandidateServiceAreaId}
                >
                  <SelectTrigger id="cand-area" className="min-h-[44px]">
                    <SelectValue placeholder="Pilih wilayah..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="NONE">Belum ditetapkan</SelectItem>
                    {serviceAreas.map((sa) => (
                      <SelectItem key={sa.id} value={sa.id}>
                        {sa.code} — {sa.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cand-address">Alamat Lengkap Rumah *</Label>
                <Textarea
                  id="cand-address"
                  rows={2}
                  placeholder="Nama jalan, nomor rumah, RT/RW, kelurahan..."
                  value={candidateAddress}
                  onChange={(e) => setCandidateAddress(e.target.value)}
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* BAGIAN 2: KOORDINAT LOKASI GPS & FOTO KAMERA (FR-SRV-02) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            2. Titik Koordinat GPS &amp; Foto Lapangan
          </CardTitle>
          <CardDescription>
            Presisi koordinat sub-meter decimal(10,7) beserta foto tangki septik dan lingkungan rumah.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button
            type="button"
            variant="outline"
            disabled={isCapturingGps}
            onClick={handleCaptureGps}
            className="min-h-[48px] w-full border-sky-300 bg-sky-50/70 text-sky-900 hover:bg-sky-100"
          >
            <Crosshair
              className={`h-4 w-4 ${isCapturingGps ? 'animate-spin' : ''}`}
              strokeWidth={2}
            />
            <span>
              {isCapturingGps
                ? 'Mengunci Sinyal Satelit GPS...'
                : 'Ambil Koordinat GPS Saat Ini'}
            </span>
          </Button>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="srv-lat">Latitude (-90..90)</Label>
              <Input
                id="srv-lat"
                inputMode="decimal"
                className="min-h-[44px] font-mono text-xs"
                placeholder="-2.9910500"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="srv-lng">Longitude (-180..180)</Label>
              <Input
                id="srv-lng"
                inputMode="decimal"
                className="min-h-[44px] font-mono text-xs"
                placeholder="104.7568000"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
              />
            </div>
          </div>

          {/* Unggah Foto Kamera */}
          <div className="space-y-2">
            <Label htmlFor="srv-camera">
              Foto Tangki Septik &amp; Lingkungan Rumah
            </Label>
            <label
              htmlFor="srv-camera"
              className="flex min-h-[56px] cursor-pointer items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-500 hover:bg-sky-50/50"
            >
              <Camera className="h-5 w-5 text-sky-700" strokeWidth={1.75} />
              <span>Ambil Foto Kamera / Pilih Galeri</span>
              <input
                id="srv-camera"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                multiple
                onChange={handlePhotoSelected}
                className="sr-only"
              />
            </label>

            {existingSurvey && existingSurvey.attachments.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                <p className="text-[11px] font-semibold text-slate-500">
                  Foto Tersimpan di Server ({existingSurvey.attachments.length}):
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {existingSurvey.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={att.downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={att.downloadUrl}
                        alt={att.fileName}
                        className="h-24 w-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              </div>
            ) : null}

            {selectedFiles.length > 0 ? (
              <div className="grid grid-cols-2 gap-2.5 pt-1 sm:grid-cols-3">
                {selectedFiles.map((item) => (
                  <div
                    key={item.id}
                    className="relative overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-28 w-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`Hapus foto ${item.file.name}`}
                      onClick={() => handleRemoveSelectedPhoto(item.id)}
                      className="absolute top-1.5 right-1.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-slate-900/75 text-white hover:bg-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* BAGIAN 3: KONDISI RUMAH, TANGKI SEPTIK & KESEDIAAN BERLANGGANAN */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            3. Kondisi Rumah, Tangki Septik &amp; Kesediaan
          </CardTitle>
          <CardDescription>
            Kolom teknis tangki septik dan kesediaan calon pelanggan mengikuti layanan IPAL.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="srv-house">
              Kondisi Rumah &amp; Akses Kendaraan / Jaringan
            </Label>
            <Textarea
              id="srv-house"
              rows={2}
              placeholder="Contoh: Rumah permanen, lebar jalan depan 4 meter dapat dilalui truk tangki..."
              value={houseCondition}
              onChange={(e) => setHouseCondition(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="srv-septic">Kondisi Tangki Septik</Label>
            <Textarea
              id="srv-septic"
              rows={2}
              placeholder="Contoh: Tangki septik beton kedap dengan lubang sedot mudah dijangkau di halaman depan..."
              value={septicTankCondition}
              onChange={(e) => setSepticTankCondition(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="srv-cap">
                Estimasi Kapasitas Tangki (Liter)
              </Label>
              <Input
                id="srv-cap"
                type="number"
                min="1"
                inputMode="numeric"
                className="min-h-[44px] font-mono"
                placeholder="Contoh: 2000"
                value={septicTankCapacityLiter}
                onChange={(e) => setSepticTankCapacityLiter(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="srv-last-date">
                Tanggal Penyedotan Terakhir
              </Label>
              <Input
                id="srv-last-date"
                type="date"
                className="min-h-[44px] font-mono"
                value={lastDesludgingDate}
                onChange={(e) => setLastDesludgingDate(e.target.value)}
              />
            </div>
          </div>

          {/* Pilihan Kesediaan Berlangganan (FR-SRV-03) */}
          <div className="space-y-2">
            <Label>Kesediaan Calon Pelanggan Berlangganan Layanan IPAL</Label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setWillingToSubscribe(true)}
                className={`flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors ${
                  willingToSubscribe === true
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Bersedia Berlangganan</span>
              </button>
              <button
                type="button"
                onClick={() => setWillingToSubscribe(false)}
                className={`flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors ${
                  willingToSubscribe === false
                    ? 'border-rose-600 bg-rose-50 text-rose-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>Belum Bersedia</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="srv-conclusion">
              Kesimpulan &amp; Rekomendasi Surveyor
            </Label>
            <Textarea
              id="srv-conclusion"
              rows={2}
              placeholder="Contoh: Layak dilayani L2T2/sambungan IPAL..."
              value={conclusion}
              onChange={(e) => setConclusion(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* TOMBOL AKSI LAPANGAN (Target Sentuh >= 48px) */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="outline"
          disabled={isSavingOffline || isSubmittingServer}
          onClick={() => void persistToIndexedDb('DIKIRIM')}
          className="min-h-[48px] border-amber-300 bg-amber-50/70 text-amber-950 hover:bg-amber-100"
        >
          <CloudOff className="h-4 w-4" strokeWidth={1.75} />
          <span>Simpan Draf Offline</span>
        </Button>

        <div className="flex flex-col gap-2.5 sm:flex-row">
          {existingSurvey?.status !== 'SURVEI_ULANG' ? (
            <Button
              type="button"
              variant="outline"
              disabled={isSavingOffline || isSubmittingServer}
              onClick={() => void handleSubmitToServer('DRAF')}
              className="min-h-[48px]"
            >
              <Save className="h-4 w-4" strokeWidth={1.75} />
              <span>Simpan Draf</span>
            </Button>
          ) : null}

          <Button
            type="button"
            disabled={isSavingOffline || isSubmittingServer}
            onClick={() => void handleSubmitToServer('DIKIRIM')}
            className="min-h-[48px]"
          >
            <Send className="h-4 w-4" strokeWidth={1.75} />
            <span>
              {isSubmittingServer ? 'Mengirim...' : 'Kirim Hasil Survei'}
            </span>
          </Button>
        </div>
      </div>
    </div>
  );
}
