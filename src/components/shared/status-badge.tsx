import * as React from 'react';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type StatusGroup = 'neutral' | 'info' | 'warning' | 'success' | 'danger';

/* Pemetaan lengkap 5 kelompok warna standar sesuai doc/DESIGN.md */
const STATUS_GROUP_MAP: Record<string, StatusGroup> = {
  // 1. Netral / Draf
  DRAF: 'neutral',
  BARU: 'neutral',
  MENUNGGU: 'neutral',
  BELUM_DIPERIKSA: 'neutral',
  BELUM_DIPERBARUI: 'neutral',
  NONAKTIF: 'neutral',
  RENDAH: 'neutral',
  CATATAN: 'neutral',

  // 2. Informasi / Proses
  TERVERIFIKASI: 'info',
  TERJADWAL: 'info',
  BERANGKAT: 'info',
  BERLANGSUNG: 'info',
  DIPROSES: 'info',
  DITUGASKAN: 'info',
  DIPERIKSA: 'info',
  TERCATAT: 'info',
  DIANTREKAN: 'info',
  BERJALAN: 'info',
  PEMULIHAN_DIANTREKAN: 'info',
  CALON: 'info',
  TERBUKA: 'info',
  SEDANG: 'info',
  LOGIN: 'info',
  UPDATE: 'info',
  EXPORT: 'info',
  PENUGASAN: 'info',
  STATUS: 'info',

  // 3. Peringatan / Menunggu konfirmasi
  MENUNGGU_VALIDASI: 'warning',
  SELESAI_MENUNGGU_KONFIRMASI: 'warning',
  MENUNGGU_KONFIRMASI: 'warning',
  PERLU_SURVEI: 'warning',
  PERLU_PERBAIKAN: 'warning',
  TERLAMBAT: 'warning',
  JADWAL_ULANG: 'warning',
  BELUM_BAYAR: 'warning',
  PERAWATAN: 'warning',
  SURVEI_ULANG: 'warning',
  PRATINJAU: 'warning',
  SEBAGIAN: 'warning',
  ROLE_CHANGE: 'warning',

  // 4. Sukses / Aktif
  SELESAI: 'success',
  DITERIMA: 'success',
  DISETUJUI: 'success',
  AKTIF: 'success',
  LUNAS: 'success',
  BAIK: 'success',
  NORMAL: 'success',
  SUDAH_DIPERBARUI: 'success',
  BERHASIL: 'success',
  PEMULIHAN_BERHASIL: 'success',
  PELANGGAN: 'success',
  CREATE: 'success',
  KONFIRMASI: 'success',
  DALAM_BATAS: 'success',

  // 5. Bahaya / Batal / Gangguan
  BATAL: 'danger',
  DITOLAK: 'danger',
  DARURAT: 'danger',
  TINGGI: 'danger',
  GANGGUAN: 'danger',
  RUSAK: 'danger',
  DI_LUAR_BATAS: 'danger',
  MELEWATI_BATAS: 'danger',
  HILANG: 'danger',
  TIDAK_VALID: 'danger',
  GAGAL: 'danger',
  PEMULIHAN_GAGAL: 'danger',
  DIBUKA_KEMBALI: 'danger',
  VOID: 'danger',
};

const DOT_CLASS_MAP: Record<StatusGroup, string> = {
  neutral: 'bg-slate-500',
  info: 'bg-sky-600',
  warning: 'bg-amber-600',
  success: 'bg-emerald-600',
  danger: 'bg-rose-600',
};

export function resolveStatusGroup(status: string | null | undefined): StatusGroup {
  if (!status) return 'neutral';
  return STATUS_GROUP_MAP[status.toUpperCase()] ?? 'neutral';
}

export function formatStatusText(status: string | null | undefined): string {
  if (!status) return '-';
  return status.replace(/_/g, ' ');
}

export interface StatusBadgeProps {
  status: string | null | undefined;
  label?: string;
  variantOverride?: StatusGroup;
  showDot?: boolean;
  mono?: boolean;
  className?: string;
}

export function StatusBadge({
  status,
  label,
  variantOverride,
  showDot = true,
  mono = false,
  className,
}: StatusBadgeProps) {
  const group = variantOverride ?? resolveStatusGroup(status);
  const displayLabel = label ?? formatStatusText(status);

  return (
    <Badge
      variant={group}
      className={cn(
        'gap-1.5 whitespace-nowrap px-2.5 py-0.5 text-[11px] font-semibold tracking-wide',
        mono && 'font-mono',
        className
      )}
    >
      {showDot ? (
        <span
          aria-hidden="true"
          className={cn('h-1.5 w-1.5 shrink-0 rounded-full', DOT_CLASS_MAP[group])}
        />
      ) : null}
      <span>{displayLabel}</span>
    </Badge>
  );
}
