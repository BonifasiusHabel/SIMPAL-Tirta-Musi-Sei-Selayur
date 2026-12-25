'use client';

import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { StatusBadge } from '@/components/shared/status-badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface MwaterMappingState {
  sourceReference: string;
  surveyDate: string;
  customerCode: string;
  customerFullName: string;
  identityNumber: string;
  phoneNumber: string;
  address: string;
  latitude: string;
  longitude: string;
  houseCondition: string;
  septicTankCondition: string;
  septicTankCapacityLiter: string;
  willingToSubscribe: string;
  conclusion: string;
}

interface PreviewRowItem {
  rowNumber: number;
  sourceReference: string | null;
  customerCode: string | null;
  customerFullName: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  willingToSubscribe: boolean | null;
}

interface ImportErrorItem {
  rowNumber: number;
  fieldName: string;
  errorMessage: string;
}

interface PreviewApiResult {
  batch: {
    id: string;
    status: string;
    fileName: string | null;
  };
  detectedHeaders: string[];
  appliedMapping: Record<string, string | null>;
  summary: {
    totalRows: number;
    validRows: number;
    failedRows: number;
  };
  previewRows: PreviewRowItem[];
  errors: ImportErrorItem[];
}

const MAPPING_FIELD_LABELS: Array<{
  key: keyof MwaterMappingState;
  label: string;
}> = [
  { key: 'sourceReference', label: 'ID Respons mWater' },
  { key: 'surveyDate', label: 'Tanggal Survei' },
  { key: 'customerCode', label: 'Kode Pelanggan (Opsional)' },
  { key: 'customerFullName', label: 'Nama Calon Pelanggan' },
  { key: 'identityNumber', label: 'NIK (Opsional)' },
  { key: 'phoneNumber', label: 'No. Telepon (Opsional)' },
  { key: 'address', label: 'Alamat Rumah' },
  { key: 'latitude', label: 'Latitude GPS' },
  { key: 'longitude', label: 'Longitude GPS' },
  { key: 'houseCondition', label: 'Kondisi Rumah' },
  { key: 'septicTankCondition', label: 'Kondisi Tangki Septik' },
  { key: 'septicTankCapacityLiter', label: 'Kapasitas Tangki (Liter)' },
  { key: 'willingToSubscribe', label: 'Kesediaan Berlangganan' },
  { key: 'conclusion', label: 'Kesimpulan Survei' },
];

const UNMAPPED_VALUE = '__UNMAPPED__';

export function MwaterImportDialog({
  open,
  onOpenChange,
  onImportSuccess,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onImportSuccess: () => void;
}) {
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [previewResult, setPreviewResult] =
    React.useState<PreviewApiResult | null>(null);
  const [mapping, setMapping] = React.useState<Partial<MwaterMappingState>>({});
  const [isPreviewing, setIsPreviewing] = React.useState(false);
  const [isCommitting, setIsCommitting] = React.useState(false);

  function resetDialogState() {
    setSelectedFile(null);
    setPreviewResult(null);
    setMapping({});
  }

  async function runPreview(customMap?: Partial<MwaterMappingState>) {
    if (!selectedFile) {
      toast.error('Pilih berkas ekspor mWater (.csv / .xlsx / .json) terlebih dahulu.');
      return;
    }

    setIsPreviewing(true);
    try {
      const formData = new FormData();
      formData.set('file', selectedFile);
      formData.set('mode', 'preview');

      const mapToUse = customMap ?? mapping;
      const cleanedMap: Record<string, string> = {};
      for (const [k, v] of Object.entries(mapToUse)) {
        if (v && v !== UNMAPPED_VALUE) {
          cleanedMap[k] = v;
        }
      }
      if (Object.keys(cleanedMap).length > 0) {
        formData.set('columnMapping', JSON.stringify(cleanedMap));
      }

      const res = await fetch('/api/imports/mwater', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal memproses pratinjau berkas mWater.');
        return;
      }

      const data = json.data as PreviewApiResult;
      setPreviewResult(data);

      const resolvedState: Partial<MwaterMappingState> = {};
      for (const item of MAPPING_FIELD_LABELS) {
        const col = data.appliedMapping[item.key];
        resolvedState[item.key] = col ?? UNMAPPED_VALUE;
      }
      setMapping(resolvedState);
      toast.success(
        `Pratinjau selesai: ${data.summary.validRows} baris valid, ${data.summary.failedRows} baris bermasalah.`
      );
    } catch {
      toast.error('Gagal terhubung ke server saat pratinjau mWater.');
    } finally {
      setIsPreviewing(false);
    }
  }

  async function handleCommitImport() {
    if (!selectedFile || !previewResult) return;
    setIsCommitting(true);
    try {
      const formData = new FormData();
      formData.set('file', selectedFile);
      formData.set('mode', 'commit');
      formData.set('previewBatchId', previewResult.batch.id);

      const cleanedMap: Record<string, string> = {};
      for (const [k, v] of Object.entries(mapping)) {
        if (v && v !== UNMAPPED_VALUE) {
          cleanedMap[k] = v;
        }
      }
      if (Object.keys(cleanedMap).length > 0) {
        formData.set('columnMapping', JSON.stringify(cleanedMap));
      }

      const res = await fetch('/api/imports/mwater', {
        method: 'POST',
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.message ?? 'Gagal menyimpan impor data mWater.');
        return;
      }

      toast.success(
        `Berhasil mengimpor ${json.data.summary.importedRows} data survei mWater.`
      );
      resetDialogState();
      onOpenChange(false);
      onImportSuccess();
    } catch {
      toast.error('Gagal terhubung ke server saat menyimpan impor mWater.');
    } finally {
      setIsCommitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) resetDialogState();
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet
              className="h-5 w-5 text-sky-700"
              strokeWidth={1.75}
            />
            <span>Impor Data Survei mWater (2 Tahap)</span>
          </DialogTitle>
          <DialogDescription>
            Unggah berkas ekspor mWater (.csv, .xlsx, atau .json), sesuaikan pemetaan kolom pada tahap pratinjau, lalu konfirmasi impor baris yang sah (FR-SRV-05).
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Pemilihan Berkas */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <Label htmlFor="mwater-file" className="text-xs font-semibold">
              Berkas Ekspor Survei mWater (.csv / .xlsx / .json)
            </Label>
            <div className="mt-2 flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <input
                id="mwater-file"
                type="file"
                accept=".csv,.xlsx,.json,text/csv,application/json"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setSelectedFile(f);
                  setPreviewResult(null);
                  setMapping({});
                }}
                className="min-h-[42px] flex-1 cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700"
              />
              <Button
                type="button"
                disabled={!selectedFile || isPreviewing}
                onClick={() => void runPreview({})}
                className="min-h-[42px]"
              >
                {isPreviewing ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                <span>1. Jalankan Pratinjau</span>
              </Button>
            </div>
          </div>

          {previewResult ? (
            <div className="space-y-4">
              {/* Ringkasan Batch Pratinjau */}
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="font-mono text-xl font-bold text-slate-900">
                    {previewResult.summary.totalRows}
                  </p>
                  <p className="text-xs text-slate-500">Total Baris Sumber</p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                  <p className="font-mono text-xl font-bold text-emerald-800">
                    {previewResult.summary.validRows}
                  </p>
                  <p className="text-xs font-medium text-emerald-800">
                    Baris Valid Siap Impor
                  </p>
                </div>
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                  <p className="font-mono text-xl font-bold text-rose-800">
                    {previewResult.summary.failedRows}
                  </p>
                  <p className="text-xs font-medium text-rose-800">
                    Baris Bermasalah
                  </p>
                </div>
              </div>

              {/* Pemetaan Kolom mWater */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-heading text-sm font-semibold text-slate-900">
                      Pemetaan Kolom Sumber mWater → Formulir SIMPAL
                    </p>
                    <p className="text-xs text-slate-500">
                      Ubah pilihan kolom di bawah bila nama kolom mWater berbeda, lalu klik Perbarui Pratinjau.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isPreviewing}
                    onClick={() => void runPreview(mapping)}
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        isPreviewing ? 'animate-spin' : ''
                      }`}
                    />
                    <span>Perbarui Pratinjau</span>
                  </Button>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {MAPPING_FIELD_LABELS.map((item) => (
                    <div key={item.key} className="space-y-1">
                      <Label className="text-[11px] text-slate-600">
                        {item.label}
                      </Label>
                      <Select
                        value={mapping[item.key] ?? UNMAPPED_VALUE}
                        onValueChange={(val) =>
                          setMapping((prev) => ({ ...prev, [item.key]: val }))
                        }
                      >
                        <SelectTrigger className="h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={UNMAPPED_VALUE}>
                            — Tidak Dipetakan —
                          </SelectItem>
                          {previewResult.detectedHeaders.map((hdr) => (
                            <SelectItem key={hdr} value={hdr}>
                              {hdr}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Laporan Kesalahan Baris */}
              {previewResult.errors.length > 0 ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4">
                  <div className="mb-2 flex items-center gap-2 text-xs font-bold text-rose-900">
                    <AlertTriangle className="h-4 w-4 text-rose-700" />
                    <span>
                      Laporan Kesalahan Validasi ({previewResult.errors.length}{' '}
                      temuan — baris ini tidak akan dimasukkan saat komit)
                    </span>
                  </div>
                  <div className="max-h-40 overflow-y-auto rounded-lg border border-rose-200 bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-rose-50 text-[11px] font-semibold text-rose-900 uppercase">
                        <tr>
                          <th className="px-3 py-2">Baris</th>
                          <th className="px-3 py-2">Kolom</th>
                          <th className="px-3 py-2">Keterangan Kesalahan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rose-100">
                        {previewResult.errors.map((err, idx) => (
                          <tr key={`${err.rowNumber}-${err.fieldName}-${idx}`}>
                            <td className="px-3 py-1.5 font-mono font-bold text-rose-900">
                              #{err.rowNumber}
                            </td>
                            <td className="px-3 py-1.5 font-mono text-slate-700">
                              {err.fieldName}
                            </td>
                            <td className="px-3 py-1.5 text-slate-700">
                              {err.errorMessage}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              {/* Pratinjau Baris Valid */}
              {previewResult.previewRows.length > 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-800">
                      Pratinjau Baris Sah ({previewResult.previewRows.length}{' '}
                      baris pertama)
                    </p>
                    <StatusBadge status={previewResult.batch.status} />
                  </div>
                  <div className="max-h-44 overflow-x-auto overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                        <tr>
                          <th className="py-1.5 pr-2">Baris</th>
                          <th className="px-2 py-1.5">ID mWater</th>
                          <th className="px-2 py-1.5">Calon Pelanggan</th>
                          <th className="px-2 py-1.5">Koordinat</th>
                          <th className="py-1.5 pl-2">Minat</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {previewResult.previewRows.map((r) => (
                          <tr key={r.rowNumber}>
                            <td className="py-1.5 pr-2 font-mono">
                              #{r.rowNumber}
                            </td>
                            <td className="px-2 py-1.5 font-mono text-slate-600">
                              {r.sourceReference ?? '-'}
                            </td>
                            <td className="px-2 py-1.5 font-medium text-slate-900">
                              {r.customerFullName ?? r.customerCode ?? '-'}
                            </td>
                            <td className="px-2 py-1.5 font-mono text-[11px] text-slate-600">
                              {r.latitude !== null && r.longitude !== null
                                ? `${r.latitude}, ${r.longitude}`
                                : '-'}
                            </td>
                            <td className="py-1.5 pl-2">
                              {r.willingToSubscribe === true
                                ? 'Bersedia'
                                : r.willingToSubscribe === false
                                  ? 'Tidak'
                                  : '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Tutup
          </Button>
          <Button
            type="button"
            disabled={
              !previewResult ||
              previewResult.summary.validRows === 0 ||
              isCommitting
            }
            onClick={() => void handleCommitImport()}
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {isCommitting
                ? 'Mengimpor...'
                : `2. Konfirmasi Impor (${
                    previewResult?.summary.validRows ?? 0
                  } Baris Sah)`}
            </span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
