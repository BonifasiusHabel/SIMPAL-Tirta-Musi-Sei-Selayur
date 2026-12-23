'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Crosshair,
  ExternalLink,
  Loader2,
  ShieldAlert,
} from 'lucide-react';
import { toast } from 'sonner';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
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
import { StatusBadge } from '@/components/shared/status-badge';

export interface ServiceAreaOption {
  id: string;
  code: string;
  name: string;
}

export interface EditableCustomerData {
  id: string;
  customerCode: string;
  fullName: string;
  identityNumber: string | null;
  phoneNumber: string | null;
  address: string;
  serviceAreaId: string | null;
  latitude: number | null;
  longitude: number | null;
  customerStatus: 'CALON' | 'PELANGGAN' | 'NONAKTIF';
  serviceType: string | null;
  septicTankInfo?: string | null;
  notes?: string | null;
}

interface DuplicateCandidate {
  id: string;
  customerCode: string;
  fullName: string;
  identityNumber: string | null;
  phoneNumber: string | null;
  address: string;
  customerStatus: string;
  isActive: boolean;
  matchReasons: string[];
  matchLevel: 'TINGGI' | 'SEDANG';
}

interface ApiErrorPayload {
  code?: string;
  message?: string;
  details?: Array<{ field: string; message: string }>;
}

export interface CustomerFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  initialCustomer?: EditableCustomerData | null;
  serviceAreas: ServiceAreaOption[];
  onSuccess: () => Promise<void> | void;
}

export function CustomerFormDialog({
  open,
  onOpenChange,
  mode,
  initialCustomer,
  serviceAreas,
  onSuccess,
}: CustomerFormDialogProps) {
  const [fullName, setFullName] = React.useState('');
  const [customerStatus, setCustomerStatus] = React.useState<'CALON' | 'PELANGGAN'>('PELANGGAN');
  const [serviceType, setServiceType] = React.useState<string>('__NONE__');
  const [identityNumber, setIdentityNumber] = React.useState('');
  const [phoneNumber, setPhoneNumber] = React.useState('');
  const [serviceAreaId, setServiceAreaId] = React.useState<string>('__NONE__');
  const [address, setAddress] = React.useState('');
  const [latitude, setLatitude] = React.useState('');
  const [longitude, setLongitude] = React.useState('');
  const [septicTankInfo, setSepticTankInfo] = React.useState('');
  const [notes, setNotes] = React.useState('');

  const [isLocating, setIsLocating] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [duplicates, setDuplicates] = React.useState<DuplicateCandidate[]>([]);
  const [hasExactIdentityDup, setHasExactIdentityDup] = React.useState(false);
  const [duplicateAcknowledged, setDuplicateAcknowledged] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setFieldErrors({});
    setDuplicates([]);
    setHasExactIdentityDup(false);
    setDuplicateAcknowledged(false);

    if (mode === 'edit' && initialCustomer) {
      setFullName(initialCustomer.fullName);
      setCustomerStatus(
        initialCustomer.customerStatus === 'CALON' ? 'CALON' : 'PELANGGAN'
      );
      setServiceType(initialCustomer.serviceType || '__NONE__');
      setIdentityNumber(initialCustomer.identityNumber ?? '');
      setPhoneNumber(initialCustomer.phoneNumber ?? '');
      setServiceAreaId(initialCustomer.serviceAreaId || '__NONE__');
      setAddress(initialCustomer.address);
      setLatitude(
        initialCustomer.latitude !== null && initialCustomer.latitude !== undefined
          ? String(initialCustomer.latitude)
          : ''
      );
      setLongitude(
        initialCustomer.longitude !== null && initialCustomer.longitude !== undefined
          ? String(initialCustomer.longitude)
          : ''
      );
      setSepticTankInfo(initialCustomer.septicTankInfo ?? '');
      setNotes(initialCustomer.notes ?? '');
    } else {
      setFullName('');
      setCustomerStatus('PELANGGAN');
      setServiceType('__NONE__');
      setIdentityNumber('');
      setPhoneNumber('');
      setServiceAreaId(serviceAreas[0]?.id ?? '__NONE__');
      setAddress('');
      setLatitude('');
      setLongitude('');
      setSepticTankInfo('');
      setNotes('');
    }
  }, [open, mode, initialCustomer, serviceAreas]);

  function resetDuplicateWarningOnEdit() {
    if (duplicates.length > 0 || duplicateAcknowledged) {
      setDuplicates([]);
      setHasExactIdentityDup(false);
      setDuplicateAcknowledged(false);
    }
  }

  function handleCaptureGps() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Peramban ini tidak mendukung pengambilan lokasi GPS.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(7));
        setLongitude(pos.coords.longitude.toFixed(7));
        setIsLocating(false);
        toast.success('Koordinat GPS berhasil diambil.');
      },
      () => {
        setIsLocating(false);
        toast.error('Gagal mengambil koordinat GPS. Pastikan izin lokasi diaktifkan.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});

    const localErrors: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      localErrors.fullName = 'Nama lengkap pelanggan minimal 2 karakter.';
    }
    if (address.trim().length < 5) {
      localErrors.address = 'Alamat lengkap minimal 5 karakter.';
    }

    const hasLat = latitude.trim() !== '';
    const hasLng = longitude.trim() !== '';
    if (hasLat !== hasLng) {
      localErrors[hasLat ? 'longitude' : 'latitude'] =
        'Koordinat latitude dan longitude wajib diisi berpasangan.';
    }
    if (hasLat) {
      const latNum = Number(latitude);
      if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
        localErrors.latitude = 'Latitude harus berada pada rentang -90 s.d. 90.';
      }
    }
    if (hasLng) {
      const lngNum = Number(longitude);
      if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
        localErrors.longitude = 'Longitude harus berada pada rentang -180 s.d. 180.';
      }
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      return;
    }

    setIsSubmitting(true);

    try {
      // FR-PLG-03: Periksa kemiripan data sebelum simpan apabila belum dikonfirmasi
      if (!duplicateAcknowledged) {
        const dupParams = new URLSearchParams();
        if (identityNumber.trim()) {
          dupParams.set('identityNumber', identityNumber.trim());
        }
        if (phoneNumber.trim()) {
          dupParams.set('phoneNumber', phoneNumber.trim());
        }
        if (address.trim()) {
          dupParams.set('address', address.trim());
        }
        if (fullName.trim()) {
          dupParams.set('fullName', fullName.trim());
        }
        if (mode === 'edit' && initialCustomer?.id) {
          dupParams.set('excludeId', initialCustomer.id);
        }

        const dupRes = await fetch(`/api/customers/duplicates?${dupParams.toString()}`);
        if (dupRes.ok) {
          const dupJson = await dupRes.json();
          const foundItems = (dupJson.data?.items ?? []) as DuplicateCandidate[];
          const exactNik = Boolean(dupJson.data?.hasExactIdentityMatch);

          if (foundItems.length > 0) {
            setDuplicates(foundItems);
            setHasExactIdentityDup(exactNik);
            if (!exactNik) {
              setDuplicateAcknowledged(true);
            }
            setIsSubmitting(false);
            return;
          }
        }
      }

      const payloadBody: Record<string, unknown> = {
        fullName: fullName.trim(),
        identityNumber: identityNumber.trim() || null,
        phoneNumber: phoneNumber.trim() || null,
        address: address.trim(),
        serviceAreaId: serviceAreaId === '__NONE__' ? null : serviceAreaId,
        latitude: hasLat ? Number(Number(latitude).toFixed(7)) : null,
        longitude: hasLng ? Number(Number(longitude).toFixed(7)) : null,
        serviceType: serviceType === '__NONE__' ? null : serviceType,
        septicTankInfo: septicTankInfo.trim() || null,
        notes: notes.trim() || null,
      };

      if (mode === 'create') {
        payloadBody.customerStatus = customerStatus;
      }

      const endpoint =
        mode === 'edit' && initialCustomer
          ? `/api/customers/${initialCustomer.id}`
          : '/api/customers';
      const method = mode === 'edit' ? 'PATCH' : 'POST';

      const response = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadBody),
      });

      const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload & {
        data?: { customerCode?: string };
      };

      if (!response.ok) {
        if (Array.isArray(payload.details)) {
          const mapped: Record<string, string> = {};
          for (const d of payload.details) mapped[d.field] = d.message;
          setFieldErrors(mapped);
        }
        toast.error(payload.message ?? 'Gagal menyimpan data pelanggan.');
        return;
      }

      toast.success(
        mode === 'edit'
          ? `Data pelanggan ${initialCustomer?.customerCode ?? ''} berhasil diperbarui.`
          : `Data pelanggan ${payload.data?.customerCode ?? ''} berhasil ditambahkan.`
      );
      onOpenChange(false);
      await onSuccess();
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {mode === 'edit'
              ? `Ubah Data Pelanggan (${initialCustomer?.customerCode ?? ''})`
              : 'Tambah Data Induk Pelanggan / Calon Pelanggan'}
          </DialogTitle>
          <DialogDescription>
            Satu data induk pelanggan menghubungkan seluruh riwayat survei, layanan lumpur tinja, dan keluhan.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Duplicate Warning / BR-01 Block Panel */}
          {duplicates.length > 0 ? (
            <Alert variant={hasExactIdentityDup ? 'destructive' : 'warning'}>
              <div className="flex items-start gap-2.5">
                {hasExactIdentityDup ? (
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-700"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-800"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <AlertTitle>
                    {hasExactIdentityDup
                      ? 'Nomor Identitas (NIK) Sudah Terdaftar (Aturan BR-01)'
                      : `Ditemukan ${duplicates.length} Data Pelanggan yang Mirip`}
                  </AlertTitle>
                  <AlertDescription>
                    {hasExactIdentityDup
                      ? 'Satu pelanggan hanya boleh memiliki satu data induk aktif. Gunakan data induk yang sudah ada di bawah ini:'
                      : 'Periksa daftar kemiripan berikut sebelum melanjutkan penyimpanan agar tidak terjadi data ganda:'}
                  </AlertDescription>
                  <div className="max-h-40 space-y-2 overflow-y-auto pt-1">
                    {duplicates.map((dup) => (
                      <div
                        key={dup.id}
                        className="rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-700"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-slate-900">
                              {dup.customerCode}
                            </span>
                            <span className="font-semibold text-slate-900">
                              {dup.fullName}
                            </span>
                            <StatusBadge status={dup.customerStatus} />
                          </div>
                          <Link
                            href={`/pelanggan/${dup.id}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 font-medium text-sky-700 hover:underline"
                          >
                            <span>Buka</span>
                            <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
                          </Link>
                        </div>
                        <p className="mt-1 text-slate-600">{dup.address}</p>
                        <p className="mt-1 font-medium text-amber-800">
                          Alasan kemiripan: {dup.matchReasons.join(' • ')}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Alert>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="cust-fullname">Nama Lengkap Pelanggan *</Label>
              <Input
                id="cust-fullname"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  resetDuplicateWarningOnEdit();
                }}
                placeholder="Masukkan nama lengkap sesuai KTP / identitas"
                disabled={isSubmitting}
                aria-invalid={Boolean(fieldErrors.fullName)}
              />
              {fieldErrors.fullName ? (
                <p className="text-xs font-medium text-rose-700">
                  {fieldErrors.fullName}
                </p>
              ) : null}
            </div>

            {mode === 'create' ? (
              <div className="space-y-1.5">
                <Label htmlFor="cust-status">Status Berlangganan *</Label>
                <Select
                  value={customerStatus}
                  onValueChange={(v) =>
                    setCustomerStatus(v as 'CALON' | 'PELANGGAN')
                  }
                  disabled={isSubmitting}
                >
                  <SelectTrigger id="cust-status">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PELANGGAN">PELANGGAN (Aktif)</SelectItem>
                    <SelectItem value="CALON">CALON (Calon Pelanggan)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="cust-service-type">Jenis Layanan</Label>
              <Select
                value={serviceType}
                onValueChange={setServiceType}
                disabled={isSubmitting}
              >
                <SelectTrigger id="cust-service-type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__NONE__">
                    Belum Ditetapkan (Menunggu Validasi)
                  </SelectItem>
                  <SelectItem value="L2T2">L2T2</SelectItem>
                  <SelectItem value="L2T3">L2T3</SelectItem>
                </SelectContent>
              </Select>
              {fieldErrors.serviceType ? (
                <p className="text-xs font-medium text-rose-700">
                  {fieldErrors.serviceType}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-nik">Nomor Identitas / NIK</Label>
              <Input
                id="cust-nik"
                value={identityNumber}
                onChange={(e) => {
                  setIdentityNumber(e.target.value);
                  resetDuplicateWarningOnEdit();
                }}
                placeholder="16 digit NIK (data pribadi terproteksi)"
                disabled={isSubmitting}
                className="font-mono"
                aria-invalid={Boolean(fieldErrors.identityNumber)}
              />
              {fieldErrors.identityNumber ? (
                <p className="text-xs font-medium text-rose-700">
                  {fieldErrors.identityNumber}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-phone">Nomor Telepon / HP</Label>
              <Input
                id="cust-phone"
                type="tel"
                value={phoneNumber}
                onChange={(e) => {
                  setPhoneNumber(e.target.value);
                  resetDuplicateWarningOnEdit();
                }}
                placeholder="cth: 0812-3456-7890"
                disabled={isSubmitting}
                className="font-mono"
                aria-invalid={Boolean(fieldErrors.phoneNumber)}
              />
              {fieldErrors.phoneNumber ? (
                <p className="text-xs font-medium text-rose-700">
                  {fieldErrors.phoneNumber}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="cust-area">Wilayah Layanan</Label>
              <Select
                value={serviceAreaId}
                onValueChange={setServiceAreaId}
                disabled={isSubmitting}
              >
                <SelectTrigger id="cust-area">
                  <SelectValue placeholder="Pilih wilayah layanan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__NONE__">-- Tanpa Wilayah Khusus --</SelectItem>
                  {serviceAreas.map((area) => (
                    <SelectItem key={area.id} value={area.id}>
                      {area.code} — {area.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {fieldErrors.serviceAreaId ? (
                <p className="text-xs font-medium text-rose-700">
                  {fieldErrors.serviceAreaId}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="cust-address">Alamat Lengkap *</Label>
              <Textarea
                id="cust-address"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  resetDuplicateWarningOnEdit();
                }}
                placeholder="Jalan, nomor rumah, RT/RW, kelurahan, kecamatan..."
                disabled={isSubmitting}
                aria-invalid={Boolean(fieldErrors.address)}
              />
              {fieldErrors.address ? (
                <p className="text-xs font-medium text-rose-700">
                  {fieldErrors.address}
                </p>
              ) : null}
            </div>

            {/* Coordinates + GPS Capture */}
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 sm:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Koordinat Lokasi Spasial (Presisi Sub-Meter decimal(10,7))
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isLocating || isSubmitting}
                  onClick={handleCaptureGps}
                >
                  {isLocating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Crosshair className="h-3.5 w-3.5" strokeWidth={1.75} />
                  )}
                  <span>Ambil GPS Perangkat</span>
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="cust-lat" className="text-xs">
                    Lintang (Latitude: -90..90)
                  </Label>
                  <Input
                    id="cust-lat"
                    type="number"
                    step="0.0000001"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    placeholder="-2.9909340"
                    disabled={isSubmitting}
                    className="font-mono"
                    aria-invalid={Boolean(fieldErrors.latitude)}
                  />
                  {fieldErrors.latitude ? (
                    <p className="text-xs font-medium text-rose-700">
                      {fieldErrors.latitude}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="cust-lng" className="text-xs">
                    Bujur (Longitude: -180..180)
                  </Label>
                  <Input
                    id="cust-lng"
                    type="number"
                    step="0.0000001"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    placeholder="104.7565540"
                    disabled={isSubmitting}
                    className="font-mono"
                    aria-invalid={Boolean(fieldErrors.longitude)}
                  />
                  {fieldErrors.longitude ? (
                    <p className="text-xs font-medium text-rose-700">
                      {fieldErrors.longitude}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-septic">Ringkasan Tangki Septik</Label>
              <Input
                id="cust-septic"
                value={septicTankInfo}
                onChange={(e) => setSepticTankInfo(e.target.value)}
                placeholder="cth: Beton kedap, akses truk 4m"
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-notes">Catatan Tambahan</Label>
              <Input
                id="cust-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Keterangan patokan lokasi..."
                disabled={isSubmitting}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Batal
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || hasExactIdentityDup}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Menyimpan...</span>
                </>
              ) : duplicateAcknowledged && duplicates.length > 0 ? (
                <span>Konfirmasi & Lanjutkan Simpan</span>
              ) : (
                <span>
                  {mode === 'edit' ? 'Simpan Perubahan' : 'Simpan Data Pelanggan'}
                </span>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
