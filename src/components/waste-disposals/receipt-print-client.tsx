'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CopyCheck,
  Droplets,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/shared/status-badge';

export interface ReceiptPrintViewData {
  id: string;
  receiptNumber: string;
  wasteDisposalId: string;
  issuedAt: string;
  totalAmount: number | string | null;
  status: string;
  cancelReason: string | null;
  reprintCount: number;
  isCopy: boolean;
  copyLabel: 'ASLI' | 'SALINAN';
  templateNotice: string;
  printedAt: string;
  issuedByRel: {
    id: string;
    username: string;
    fullName: string;
    roleCode: string;
  } | null;
  cancelApprovedByRel: {
    id: string;
    username: string;
    fullName: string;
    roleCode: string;
  } | null;
  printedBy: {
    id: string;
    username: string;
    fullName: string;
    roleCode: string;
  };
  wasteDisposalRel: {
    id: string;
    transactionCode: string;
    wasteOrigin: string | null;
    volumeLiter: number | null;
    baseAmount: number | string | null;
    taxAmount: number | string | null;
    totalAmount: number | string | null;
    paymentStatus: string;
    status: string;
    disposedAt: string;
    notes: string | null;
    thirdPartyCompanyRel: {
      id: string;
      companyCode: string;
      name: string;
      contactPerson: string | null;
      phoneNumber: string | null;
      address: string | null;
    };
    companyVehicleRel: {
      id: string;
      plateNumber: string;
      vehicleType: string | null;
      capacityLiter: number | null;
    } | null;
    wasteTypeRel: {
      id: string;
      code: string;
      name: string;
    } | null;
    tariffConfigRel: {
      id: string;
      code: string;
      name: string;
      calculationBasis: string | null;
      baseAmount: number | string | null;
      taxPercent: number | null;
      sourceDocument: string | null;
    } | null;
  };
}

function formatRupiah(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined) return '-';
  const num = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(num)) return `Rp${amount}`;
  return `Rp${num.toLocaleString('id-ID')}`;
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

const SATUAN_KATA = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
] as const;

function sebutAngkaBulat(n: number): string {
  if (n < 12) return SATUAN_KATA[n] ?? '';
  if (n < 20) return `${SATUAN_KATA[n - 10]} Belas`.trim();
  if (n < 100) {
    return `${SATUAN_KATA[Math.floor(n / 10)]} Puluh ${sebutAngkaBulat(n % 10)}`.trim();
  }
  if (n < 200) return `Seratus ${sebutAngkaBulat(n - 100)}`.trim();
  if (n < 1000) {
    return `${SATUAN_KATA[Math.floor(n / 100)]} Ratus ${sebutAngkaBulat(n % 100)}`.trim();
  }
  if (n < 2000) return `Seribu ${sebutAngkaBulat(n - 1000)}`.trim();
  if (n < 1_000_000) {
    return `${sebutAngkaBulat(Math.floor(n / 1000))} Ribu ${sebutAngkaBulat(n % 1000)}`.trim();
  }
  if (n < 1_000_000_000) {
    return `${sebutAngkaBulat(Math.floor(n / 1_000_000))} Juta ${sebutAngkaBulat(n % 1_000_000)}`.trim();
  }
  if (n < 1_000_000_000_000) {
    return `${sebutAngkaBulat(Math.floor(n / 1_000_000_000))} Miliar ${sebutAngkaBulat(n % 1_000_000_000)}`.trim();
  }
  return n.toLocaleString('id-ID');
}

function terbilangRupiah(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined) return '-';
  const num = Math.trunc(typeof amount === 'string' ? Number(amount) : amount);
  if (!Number.isFinite(num) || num < 0) return '-';
  if (num === 0) return 'Nol Rupiah';
  return `${sebutAngkaBulat(num).replace(/\s+/g, ' ')} Rupiah`;
}

export function ReceiptPrintClient({
  initialReceipt,
}: {
  initialReceipt: ReceiptPrintViewData;
}) {
  const [receipt, setReceipt] =
    React.useState<ReceiptPrintViewData>(initialReceipt);
  const [isReprinting, setIsReprinting] = React.useState(false);

  const isCopy = receipt.reprintCount > 0;
  const isCancelled = receipt.status === 'BATAL';
  const disposal = receipt.wasteDisposalRel;
  const company = disposal.thirdPartyCompanyRel;
  const vehicle = disposal.companyVehicleRel;
  const wasteType = disposal.wasteTypeRel;
  const tariff = disposal.tariffConfigRel;

  const volumeM3 =
    disposal.volumeLiter !== null
      ? (disposal.volumeLiter / 1000).toLocaleString('id-ID', {
          minimumFractionDigits: 0,
          maximumFractionDigits: 4,
        })
      : null;

  function handleWindowPrint() {
    window.print();
  }

  async function handleReprintAsCopy() {
    setIsReprinting(true);
    try {
      const res = await fetch(`/api/receipts/${receipt.id}/print`, {
        method: 'GET',
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal menerbitkan salinan cetak ulang.');
        return;
      }
      setReceipt(json.data as ReceiptPrintViewData);
      toast.success(
        `Salinan cetak ulang ke-${(json.data as ReceiptPrintViewData).reprintCount} siap dicetak.`
      );
      window.setTimeout(() => {
        window.print();
      }, 180);
    } catch {
      toast.error('Gagal terhubung ke server saat memproses cetak ulang.');
    } finally {
      setIsReprinting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 print:max-w-none print:space-y-0">
      {/* Toolbar Aksi Layar (Disembunyikan saat @media print) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.06)] print:hidden">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link href="/limbah-pihak-ketiga">
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              <span>Kembali ke Modul Limbah PTK</span>
            </Link>
          </Button>
          <StatusBadge status={receipt.status} />
          <StatusBadge
            status={isCopy ? 'MENUNGGU_VALIDASI' : 'AKTIF'}
            label={
              isCopy
                ? `SALINAN (CETAK ULANG #${receipt.reprintCount})`
                : 'LEMBAR ASLI'
            }
            mono
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isCancelled}
            onClick={handleWindowPrint}
          >
            <Printer className="h-4 w-4" strokeWidth={1.75} />
            <span>Cetak Halaman Ini</span>
          </Button>

          <Button
            type="button"
            size="sm"
            disabled={isCancelled || isReprinting}
            onClick={() => void handleReprintAsCopy()}
          >
            {isReprinting ? (
              <RefreshCw
                className="h-4 w-4 animate-spin"
                strokeWidth={1.75}
              />
            ) : (
              <CopyCheck className="h-4 w-4" strokeWidth={1.75} />
            )}
            <span>Cetak Ulang (Tandai SALINAN)</span>
          </Button>
        </div>
      </div>

      {/* Lembar Kwitansi Cetak (@media print) */}
      <article
        aria-label={`Kwitansi ${receipt.receiptNumber}`}
        className="relative overflow-hidden rounded-xl border-2 border-slate-300 bg-white p-6 shadow-sm sm:p-8 print:rounded-none print:border print:border-slate-800 print:p-6 print:shadow-none"
      >
        {/* Banner Wajib: CONTOH - MENUNGGU VALIDASI */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-amber-900">
          <div className="flex items-center gap-2 text-xs font-bold tracking-wide uppercase">
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-amber-700"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span>{receipt.templateNotice}</span>
          </div>
          <span className="text-[11px] font-medium text-amber-800">
            Templat sementara sebelum format resmi kwitansi perusahaan diterima
          </span>
        </div>

        {/* Kop Instansi Perumda Tirta Musi */}
        <header className="flex flex-col justify-between gap-4 border-b-2 border-slate-900 pb-5 sm:flex-row sm:items-start">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#0B192C] text-sky-300">
              <Droplets className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <p className="font-heading text-base font-bold tracking-tight text-slate-900 uppercase sm:text-lg">
                Perumda Tirta Musi Palembang
              </p>
              <p className="font-heading text-xs font-semibold text-sky-800 uppercase">
                Bagian Instalasi Pengolahan Air Limbah (IPAL) Sei Selayur
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                Bukti Penerimaan Pembuangan Limbah Swasta &amp; Pihak Ketiga
              </p>
            </div>
          </div>

          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <div className="flex flex-wrap items-center gap-2">
              {isCancelled ? (
                <span className="rounded-md border-2 border-rose-700 bg-rose-50 px-3 py-1 font-mono text-sm font-bold tracking-widest text-rose-800 uppercase">
                  BATAL
                </span>
              ) : isCopy ? (
                <span className="rounded-md border-2 border-amber-700 bg-amber-50 px-3 py-1 font-mono text-sm font-bold tracking-widest text-amber-900 uppercase">
                  SALINAN
                </span>
              ) : (
                <span className="rounded-md border-2 border-emerald-700 bg-emerald-50 px-3 py-1 font-mono text-sm font-bold tracking-widest text-emerald-900 uppercase">
                  ASLI
                </span>
              )}
            </div>
            <p className="font-mono text-sm font-bold text-slate-900">
              No. Kwitansi: {receipt.receiptNumber}
            </p>
            <p className="font-mono text-xs text-slate-600">
              No. Transaksi: {disposal.transactionCode}
            </p>
            {isCopy ? (
              <p className="font-mono text-[11px] font-semibold text-amber-800">
                Cetakan Ulang ke-{receipt.reprintCount}
              </p>
            ) : null}
          </div>
        </header>

        {/* Peringatan Pembatalan bila BATAL */}
        {isCancelled ? (
          <div className="mt-5 rounded-lg border border-rose-300 bg-rose-50 p-3.5 text-xs text-rose-900">
            <p className="font-bold uppercase">
              Kwitansi Ini Telah Dibatalkan (Tidak Sah Sebagai Bukti Pembayaran)
            </p>
            <p className="mt-1">
              <strong>Alasan Pembatalan:</strong> {receipt.cancelReason ?? '-'}
            </p>
            <p className="mt-0.5">
              <strong>Disetujui Pengawas:</strong>{' '}
              {receipt.cancelApprovedByRel
                ? `${receipt.cancelApprovedByRel.fullName} (@${receipt.cancelApprovedByRel.username})`
                : '-'}
            </p>
          </div>
        ) : null}

        {/* Rincian Perusahaan & Pembuangan */}
        <section className="mt-5 grid gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              Telah Diterima Dari
            </p>
            <p className="font-heading text-base font-bold text-slate-900">
              {company.name}
            </p>
            <p className="font-mono text-xs text-slate-600">
              Kode Perusahaan: {company.companyCode}
            </p>
            {company.contactPerson ? (
              <p className="text-xs text-slate-600">
                Narahubung: {company.contactPerson}{' '}
                {company.phoneNumber ? `(${company.phoneNumber})` : ''}
              </p>
            ) : null}
            {company.address ? (
              <p className="text-xs text-slate-600">{company.address}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
              Rincian Pengangkutan &amp; Limbah
            </p>
            <p className="text-xs text-slate-700">
              <strong>Waktu Pembuangan:</strong>{' '}
              <span className="font-mono">
                {formatWibDateTime(disposal.disposedAt)}
              </span>
            </p>
            <p className="text-xs text-slate-700">
              <strong>Kendaraan Pengangkut:</strong>{' '}
              {vehicle ? (
                <span className="font-mono font-semibold">
                  {vehicle.plateNumber}
                  {vehicle.vehicleType ? ` (${vehicle.vehicleType})` : ''}
                </span>
              ) : (
                '-'
              )}
            </p>
            <p className="text-xs text-slate-700">
              <strong>Jenis Limbah:</strong>{' '}
              {wasteType ? `${wasteType.name} (${wasteType.code})` : '-'}
            </p>
            <p className="text-xs text-slate-700">
              <strong>Asal Limbah:</strong> {disposal.wasteOrigin ?? '-'}
            </p>
            <p className="text-xs text-slate-700">
              <strong>Volume Tercatat:</strong>{' '}
              {disposal.volumeLiter !== null ? (
                <span className="font-mono font-semibold">
                  {disposal.volumeLiter.toLocaleString('id-ID')} Liter (
                  {volumeM3} m³)
                </span>
              ) : (
                '-'
              )}
            </p>
          </div>
        </section>

        {/* Tabel Perhitungan Tarif & Pajak */}
        <section className="mt-5 overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-100/80 text-left text-xs font-semibold tracking-wider text-slate-600 uppercase">
                <th className="px-4 py-2.5">Komponen Pembayaran</th>
                <th className="px-4 py-2.5">Dasar Konfigurasi Tarif</th>
                <th className="px-4 py-2.5 text-right">Nominal (Rupiah)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className="px-4 py-3 font-medium text-slate-800">
                  Biaya Dasar Pembuangan Limbah
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {tariff ? (
                    <>
                      <span className="font-mono font-semibold text-slate-800">
                        {tariff.code}
                      </span>{' '}
                      — {tariff.name} (
                      {tariff.calculationBasis ?? 'PER_TRANSAKSI'})
                    </>
                  ) : (
                    'Snapshot tarif transaksi'
                  )}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                  {formatRupiah(disposal.baseAmount)}
                </td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-medium text-slate-800">
                  Pajak Berlaku
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600">
                  {tariff?.taxPercent !== null &&
                  tariff?.taxPercent !== undefined
                    ? `${tariff.taxPercent}%`
                    : '0%'}
                </td>
                <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                  {formatRupiah(disposal.taxAmount)}
                </td>
              </tr>
              <tr className="bg-sky-50/70">
                <td
                  colSpan={2}
                  className="px-4 py-3.5 font-heading text-sm font-bold text-slate-900 uppercase"
                >
                  Total Jumlah Dibayar
                </td>
                <td className="px-4 py-3.5 text-right font-mono text-lg font-bold tabular-nums text-sky-900">
                  {formatRupiah(receipt.totalAmount)}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* Terbilang */}
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
          <span className="font-semibold tracking-wider text-slate-500 uppercase">
            Terbilang:{' '}
          </span>
          <span className="font-semibold italic text-slate-900">
            # {terbilangRupiah(receipt.totalAmount)} #
          </span>
        </div>

        {disposal.notes ? (
          <p className="mt-3 text-xs text-slate-600">
            <strong>Catatan Transaksi:</strong> {disposal.notes}
          </p>
        ) : null}

        {/* Tanda Tangan & Metadata Cetak */}
        <footer className="mt-8 grid gap-6 border-t border-slate-200 pt-5 text-xs text-slate-600 sm:grid-cols-2">
          <div className="space-y-1">
            <p>
              <strong>Waktu Terbit Kwitansi:</strong>{' '}
              <span className="font-mono">
                {formatWibDateTime(receipt.issuedAt)}
              </span>
            </p>
            <p>
              <strong>Waktu Tampilan/Cetak:</strong>{' '}
              <span className="font-mono">
                {formatWibDateTime(receipt.printedAt)}
              </span>
            </p>
            <p>
              <strong>Dicetak Oleh:</strong> {receipt.printedBy.fullName} (@
              {receipt.printedBy.username})
            </p>
            <p className="font-mono text-[11px] text-slate-500">
              Status Lembar:{' '}
              {isCopy
                ? `SALINAN (Cetak Ulang ke-${receipt.reprintCount})`
                : 'ASLI (Cetakan Pertama)'}
            </p>
          </div>

          <div className="flex flex-col items-start justify-between sm:items-end">
            <div className="text-center">
              <p className="font-medium text-slate-700">
                Palembang, {formatWibDateTime(receipt.issuedAt).split(' pukul')[0]}
              </p>
              <p className="text-[11px] text-slate-500">
                Petugas Penerbit Kwitansi IPAL
              </p>
              <div className="h-14" />
              <p className="border-t border-slate-400 px-4 pt-1 font-heading font-bold text-slate-900">
                {receipt.issuedByRel?.fullName ?? 'Operator IPAL'}
              </p>
            </div>
          </div>
        </footer>
      </article>
    </div>
  );
}
