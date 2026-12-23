'use client';

import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Pencil,
  Plus,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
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

export interface SystemSettingRow {
  id: string;
  settingKey: string;
  settingValue: string | null;
  description: string | null;
  updatedAt: string;
  updatedBy: string | null;
  updatedByRel?: {
    id: string;
    username: string;
    fullName: string;
  } | null;
}

interface ApiErrorPayload {
  code?: string;
  message?: string;
  details?: Array<{ field: string; message: string }>;
}

function formatWibDateTime(iso: string): string {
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

export function SystemSettingsClient({
  initialSettings,
}: {
  initialSettings: SystemSettingRow[];
}) {
  const [settings, setSettings] =
    React.useState<SystemSettingRow[]>(initialSettings);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [isNewKey, setIsNewKey] = React.useState(false);
  const [settingKey, setSettingKey] = React.useState('');
  const [settingValue, setSettingValue] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  async function reloadSettings() {
    const response = await fetch('/api/system-settings');
    if (response.ok) {
      const json = await response.json();
      setSettings((json.data ?? []) as SystemSettingRow[]);
    }
  }

  function openNewDialog() {
    setIsNewKey(true);
    setSettingKey('');
    setSettingValue('');
    setDescription('');
    setFieldErrors({});
    setDialogOpen(true);
  }

  function openEditDialog(row: SystemSettingRow) {
    setIsNewKey(false);
    setSettingKey(row.settingKey);
    setSettingValue(row.settingValue ?? '');
    setDescription(row.description ?? '');
    setFieldErrors({});
    setDialogOpen(true);
  }

  async function handleSaveSetting(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const keyTrimmed = settingKey.trim();
    if (!keyTrimmed) {
      setFieldErrors({ settingKey: 'Kunci pengaturan wajib diisi.' });
      return;
    }

    setFieldErrors({});
    setIsSaving(true);
    try {
      const response = await fetch(
        `/api/system-settings/${encodeURIComponent(keyTrimmed)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            settingValue: settingValue.trim() || null,
            description: description.trim() || null,
          }),
        }
      );

      const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload;
      if (!response.ok) {
        if (Array.isArray(payload.details)) {
          const mapped: Record<string, string> = {};
          for (const d of payload.details) mapped[d.field] = d.message;
          setFieldErrors(mapped);
        }
        toast.error(payload.message ?? 'Gagal menyimpan pengaturan sistem.');
        return;
      }

      toast.success(`Pengaturan '${keyTrimmed}' berhasil disimpan.`);
      setDialogOpen(false);
      await reloadSettings();
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsSaving(false);
    }
  }

  const configuredCount = settings.filter(
    (s) => s.settingValue !== null && s.settingValue !== ''
  ).length;
  const waitingCount = settings.length - configuredCount;

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Pengaturan Sistem' },
        ]}
        title="Pengaturan Sistem"
        description="Kelola parameter konfigurasi terpusat aplikasi SIMPAL. Setiap perubahan dicatat secara atomik pada audit log."
        actions={
          <Button onClick={openNewDialog}>
            <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Tambah Kunci Pengaturan</span>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Total Kunci Pengaturan"
          value={settings.length}
          subtitle="Terdaftar pada system_settings"
          icon={SlidersHorizontal}
          tone="primary"
        />
        <StatCard
          label="Nilai Terkonfigurasi"
          value={configuredCount}
          subtitle="Memiliki nilai aktif"
          icon={CheckCircle2}
          tone="teal"
        />
        <StatCard
          label="Menunggu Validasi"
          value={waitingCount}
          subtitle="Kosong sampai dokumen resmi diterima"
          icon={Clock}
          tone="amber"
        />
      </div>

      <Alert variant="warning">
        <div className="flex items-start gap-2.5">
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-800"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <AlertTitle>Aturan Validasi Parameter Operasional</AlertTitle>
            <AlertDescription>
              Jangan mengisi angka karangan untuk periode penyedotan berkala L2T2/L2T3 atau ketentuan resmi lainnya sebelum disahkan melalui hasil wawancara dan dokumen resmi Perumda Tirta Musi. Biarkan kosong (<code>MENUNGGU_VALIDASI</code>) bila belum ditetapkan.
            </AlertDescription>
          </div>
        </div>
      </Alert>

      <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06),0_1px_2px_rgba(15,23,42,0.04)]">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Kunci Pengaturan</TableHead>
              <TableHead>Nilai Saat Ini</TableHead>
              <TableHead>Keterangan</TableHead>
              <TableHead>Diperbarui</TableHead>
              <TableHead className="text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {settings.map((item) => (
              <TableRow key={item.id}>
                <TableCell>
                  <span className="font-mono text-xs font-semibold text-slate-900">
                    {item.settingKey}
                  </span>
                </TableCell>
                <TableCell>
                  {item.settingValue ? (
                    <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-900">
                      {item.settingValue}
                    </span>
                  ) : (
                    <StatusBadge status="MENUNGGU_VALIDASI" />
                  )}
                </TableCell>
                <TableCell className="max-w-md text-xs text-slate-600">
                  {item.description || '-'}
                </TableCell>
                <TableCell className="text-xs text-slate-600">
                  <p className="font-mono">{formatWibDateTime(item.updatedAt)}</p>
                  {item.updatedByRel ? (
                    <p className="text-[11px] text-slate-500">
                      oleh {item.updatedByRel.fullName}
                    </p>
                  ) : null}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => openEditDialog(item)}
                  >
                    <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Ubah</span>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {isNewKey ? 'Tambah Kunci Pengaturan' : 'Ubah Pengaturan Sistem'}
            </DialogTitle>
            <DialogDescription>
              Kosongkan kolom nilai apabila parameter masih berstatus menunggu validasi narasumber.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveSetting} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="setting-key">Kunci Pengaturan</Label>
              <Input
                id="setting-key"
                value={settingKey}
                onChange={(e) => setSettingKey(e.target.value)}
                disabled={!isNewKey || isSaving}
                placeholder="cth: l2t_periodic_months"
                className="font-mono"
              />
              {fieldErrors.settingKey ? (
                <p className="text-xs font-medium text-rose-700">
                  {fieldErrors.settingKey}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="setting-val">
                Nilai Pengaturan (Kosongkan untuk MENUNGGU_VALIDASI)
              </Label>
              <Input
                id="setting-val"
                value={settingValue}
                onChange={(e) => setSettingValue(e.target.value)}
                disabled={isSaving}
                placeholder="MENUNGGU_VALIDASI"
                className="font-mono"
              />
              {fieldErrors.settingValue ? (
                <p className="text-xs font-medium text-rose-700">
                  {fieldErrors.settingValue}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="setting-desc">Deskripsi</Label>
              <Textarea
                id="setting-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={isSaving}
                placeholder="Penjelasan kegunaan pengaturan..."
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={isSaving}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isSaving}>
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Simpan Pengaturan</span>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
