'use client';

import * as React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Ban,
  CheckCircle2,
  Droplet,
  Loader2,
  MapPin,
  MessageSquareWarning,
  MoreHorizontal,
  Pencil,
  Plus,
  Truck,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  DataTable,
  type DataTableQueryState,
} from '@/components/shared/data-table';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { ReasonConfirmDialog } from '@/components/shared/reason-confirm-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type ReferenceTabType =
  | 'service-areas'
  | 'vehicle-fleets'
  | 'waste-types'
  | 'complaint-categories';

interface ReferenceRow {
  id: string;
  code: string;
  name?: string;
  description?: string | null;
  plateNumber?: string;
  vehicleType?: string | null;
  capacityLiter?: number | null;
  status?: string;
  defaultPriority?: string;
  slaHours?: number | null;
  isActive: boolean;
  createdAt: string;
}

interface SummaryCounts {
  serviceAreas: number;
  vehicleFleets: number;
  wasteTypes: number;
  complaintCategories: number;
}

interface ApiErrorPayload {
  code?: string;
  message?: string;
  details?: Array<{ field: string; message: string }>;
}

const TAB_LABELS: Record<ReferenceTabType, string> = {
  'service-areas': 'Wilayah Layanan',
  'vehicle-fleets': 'Armada Penyedotan',
  'waste-types': 'Jenis Limbah',
  'complaint-categories': 'Kategori Keluhan',
};

export interface ReferenceDataClientProps {
  initialCounts: SummaryCounts;
}

export function ReferenceDataClient({
  initialCounts,
}: ReferenceDataClientProps) {
  const [counts, setCounts] = React.useState<SummaryCounts>(initialCounts);
  const [activeTab, setActiveTab] =
    React.useState<ReferenceTabType>('service-areas');

  const [rows, setRows] = React.useState<ReferenceRow[]>([]);
  const [totalItems, setTotalItems] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState<DataTableQueryState>({
    page: 1,
    pageSize: 20,
    search: '',
    sort: 'code:asc',
    status: '',
    dateFrom: '',
    dateTo: '',
  });

  // Upsert Dialog State
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingRow, setEditingRow] = React.useState<ReferenceRow | null>(null);
  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [plateNumber, setPlateNumber] = React.useState('');
  const [vehicleType, setVehicleType] = React.useState('');
  const [capacityLiter, setCapacityLiter] = React.useState('');
  const [fleetStatus, setFleetStatus] = React.useState('AKTIF');
  const [defaultPriority, setDefaultPriority] = React.useState('SEDANG');
  const [slaHours, setSlaHours] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  // Deactivate Dialog State
  const [deactivateRow, setDeactivateRow] = React.useState<ReferenceRow | null>(null);
  const [isDeactivating, setIsDeactivating] = React.useState(false);

  const fetchList = React.useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const params = new URLSearchParams({
        page: String(query.page),
        pageSize: String(query.pageSize),
      });
      if (query.search) params.set('search', query.search);
      if (query.sort) params.set('sort', query.sort);
      if (query.status) params.set('status', query.status);
      if (query.dateFrom) params.set('dateFrom', query.dateFrom);
      if (query.dateTo) params.set('dateTo', query.dateTo);

      const response = await fetch(
        `/api/reference-data/${activeTab}?${params.toString()}`
      );
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.message ?? 'Gagal memuat data referensi.');
      }

      setRows((json.data ?? []) as ReferenceRow[]);
      setTotalItems(json.totalItems ?? 0);
      setTotalPages(json.totalPages ?? 0);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memuat data referensi.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, query]);

  React.useEffect(() => {
    void fetchList();
  }, [fetchList]);

  function handleTabChange(nextTab: string) {
    setActiveTab(nextTab as ReferenceTabType);
    setQuery({
      page: 1,
      pageSize: 20,
      search: '',
      sort: 'code:asc',
      status: '',
      dateFrom: '',
      dateTo: '',
    });
  }

  function openCreateDialog() {
    setEditingRow(null);
    setCode('');
    setName('');
    setDescription('');
    setPlateNumber('');
    setVehicleType('');
    setCapacityLiter('');
    setFleetStatus('AKTIF');
    setDefaultPriority('SEDANG');
    setSlaHours('');
    setFieldErrors({});
    setDialogOpen(true);
  }

  const openEditDialog = React.useCallback((row: ReferenceRow) => {
    setEditingRow(row);
    setCode(row.code);
    setName(row.name ?? row.plateNumber ?? '');
    setDescription(row.description ?? '');
    setPlateNumber(row.plateNumber ?? '');
    setVehicleType(row.vehicleType ?? '');
    setCapacityLiter(
      row.capacityLiter !== null && row.capacityLiter !== undefined
        ? String(row.capacityLiter)
        : ''
    );
    setFleetStatus(row.status ?? 'AKTIF');
    setDefaultPriority(row.defaultPriority ?? 'SEDANG');
    setSlaHours(
      row.slaHours !== null && row.slaHours !== undefined
        ? String(row.slaHours)
        : ''
    );
    setFieldErrors({});
    setDialogOpen(true);
  }, []);

  const updateSummaryCountDelta = React.useCallback(
    (delta: number) => {
      setCounts((prev) => {
        if (activeTab === 'service-areas') {
          return { ...prev, serviceAreas: Math.max(0, prev.serviceAreas + delta) };
        }
        if (activeTab === 'vehicle-fleets') {
          return { ...prev, vehicleFleets: Math.max(0, prev.vehicleFleets + delta) };
        }
        if (activeTab === 'waste-types') {
          return { ...prev, wasteTypes: Math.max(0, prev.wasteTypes + delta) };
        }
        return {
          ...prev,
          complaintCategories: Math.max(0, prev.complaintCategories + delta),
        };
      });
    },
    [activeTab]
  );

  async function handleSaveReference(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setIsSaving(true);

    try {
      const payloadBody: Record<string, unknown> = {
        code: code.trim().toUpperCase(),
      };

      if (activeTab === 'vehicle-fleets') {
        payloadBody.name = plateNumber.trim() || name.trim();
        payloadBody.plateNumber = plateNumber.trim();
        payloadBody.vehicleType = vehicleType.trim() || null;
        payloadBody.capacityLiter = capacityLiter.trim()
          ? Number(capacityLiter)
          : null;
        payloadBody.status = fleetStatus;
      } else if (activeTab === 'complaint-categories') {
        payloadBody.name = name.trim();
        payloadBody.defaultPriority = defaultPriority;
        payloadBody.slaHours = slaHours.trim() ? Number(slaHours) : null;
      } else {
        payloadBody.name = name.trim();
        payloadBody.description = description.trim() || null;
      }

      const url = editingRow
        ? `/api/reference-data/${activeTab}/${editingRow.id}`
        : `/api/reference-data/${activeTab}`;
      const method = editingRow ? 'PATCH' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadBody),
      });

      const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload;
      if (!response.ok) {
        if (Array.isArray(payload.details)) {
          const mapped: Record<string, string> = {};
          for (const d of payload.details) mapped[d.field] = d.message;
          setFieldErrors(mapped);
        }
        toast.error(payload.message ?? 'Gagal menyimpan data referensi.');
        return;
      }

      toast.success(
        editingRow
          ? `${TAB_LABELS[activeTab]} berhasil diperbarui.`
          : `${TAB_LABELS[activeTab]} baru berhasil ditambahkan.`
      );
      if (!editingRow) {
        updateSummaryCountDelta(1);
      }
      setDialogOpen(false);
      await fetchList();
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeactivateReference(reason: string) {
    if (!deactivateRow) return;
    setIsDeactivating(true);
    try {
      const response = await fetch(
        `/api/reference-data/${activeTab}/${deactivateRow.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            isActive: false,
            ...(activeTab === 'vehicle-fleets' ? { status: 'NONAKTIF' } : {}),
            reason,
          }),
        }
      );
      const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload;
      if (!response.ok) {
        toast.error(payload.message ?? 'Gagal menonaktifkan data referensi.');
        return;
      }
      toast.success(`Referensi ${deactivateRow.code} berhasil dinonaktifkan.`);
      setDeactivateRow(null);
      updateSummaryCountDelta(-1);
      await fetchList();
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsDeactivating(false);
    }
  }

  const handleReactivateReference = React.useCallback(
    async (row: ReferenceRow) => {
      try {
        const response = await fetch(
          `/api/reference-data/${activeTab}/${row.id}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              isActive: true,
              ...(activeTab === 'vehicle-fleets' ? { status: 'AKTIF' } : {}),
            }),
          }
        );
        const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload;
        if (!response.ok) {
          toast.error(payload.message ?? 'Gagal mengaktifkan kembali referensi.');
          return;
        }
        toast.success(`Referensi ${row.code} kembali diaktifkan.`);
        updateSummaryCountDelta(1);
        await fetchList();
      } catch {
        toast.error('Tidak dapat terhubung ke server.');
      }
    },
    [activeTab, fetchList, updateSummaryCountDelta]
  );

  const columns = React.useMemo<Array<ColumnDef<ReferenceRow, unknown>>>(() => {
    const baseCols: Array<ColumnDef<ReferenceRow, unknown>> = [
      {
        accessorKey: 'code',
        header: 'Kode',
        meta: { sortField: 'code' },
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold text-slate-900">
            {row.original.code}
          </span>
        ),
      },
    ];

    if (activeTab === 'vehicle-fleets') {
      baseCols.push(
        {
          accessorKey: 'plateNumber',
          header: 'Nomor Polisi',
          meta: { sortField: 'plateNumber' },
          cell: ({ row }) => (
            <span className="font-mono text-sm font-semibold text-slate-900">
              {row.original.plateNumber}
            </span>
          ),
        },
        {
          accessorKey: 'vehicleType',
          header: 'Jenis & Kapasitas Armada',
          cell: ({ row }) => (
            <div>
              <p className="font-medium text-slate-800">
                {row.original.vehicleType ?? '-'}
              </p>
              <p className="font-mono text-xs text-slate-500">
                {row.original.capacityLiter
                  ? `${Number(row.original.capacityLiter).toLocaleString('id-ID')} Liter`
                  : 'Kapasitas belum diisi'}
              </p>
            </div>
          ),
        },
        {
          accessorKey: 'status',
          header: 'Status Armada',
          meta: { sortField: 'status' },
          cell: ({ row }) => (
            <StatusBadge status={row.original.status ?? 'AKTIF'} />
          ),
        }
      );
    } else if (activeTab === 'complaint-categories') {
      baseCols.push(
        {
          accessorKey: 'name',
          header: 'Nama Kategori Keluhan',
          meta: { sortField: 'name' },
          cell: ({ row }) => (
            <span className="font-medium text-slate-900">
              {row.original.name}
            </span>
          ),
        },
        {
          accessorKey: 'defaultPriority',
          header: 'Prioritas Bawaan',
          meta: { sortField: 'defaultPriority' },
          cell: ({ row }) => (
            <StatusBadge status={row.original.defaultPriority ?? 'SEDANG'} />
          ),
        },
        {
          accessorKey: 'slaHours',
          header: 'Batas SLA Penyelesaian',
          cell: ({ row }) =>
            row.original.slaHours !== null &&
            row.original.slaHours !== undefined ? (
              <span className="font-mono text-xs font-semibold text-slate-800">
                {row.original.slaHours} Jam
              </span>
            ) : (
              <StatusBadge status="MENUNGGU_VALIDASI" />
            ),
        },
        {
          accessorKey: 'isActive',
          header: 'Status',
          cell: ({ row }) => (
            <StatusBadge
              status={row.original.isActive ? 'AKTIF' : 'NONAKTIF'}
            />
          ),
        }
      );
    } else {
      baseCols.push(
        {
          accessorKey: 'name',
          header: 'Nama Referensi',
          meta: { sortField: 'name' },
          cell: ({ row }) => (
            <span className="font-medium text-slate-900">
              {row.original.name}
            </span>
          ),
        },
        {
          accessorKey: 'description',
          header: 'Keterangan',
          cell: ({ row }) => (
            <span className="text-xs text-slate-600">
              {row.original.description || '-'}
            </span>
          ),
        },
        {
          accessorKey: 'isActive',
          header: 'Status',
          cell: ({ row }) => (
            <StatusBadge
              status={row.original.isActive ? 'AKTIF' : 'NONAKTIF'}
            />
          ),
        }
      );
    }

    baseCols.push({
      id: 'actions',
      header: 'Aksi',
      meta: { align: 'right' },
      cell: ({ row }) => {
        const item = row.original;
        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Aksi untuk ${item.code}`}
              >
                <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onSelect={() => openEditDialog(item)}>
                <Pencil className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
                <span>Ubah Data</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {item.isActive ? (
                <DropdownMenuItem
                  onSelect={() => setDeactivateRow(item)}
                  className="text-rose-700 focus:bg-rose-50 focus:text-rose-800"
                >
                  <Ban className="h-4 w-4" strokeWidth={1.75} />
                  <span>Nonaktifkan Beralasan</span>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem
                  onSelect={() => void handleReactivateReference(item)}
                  className="text-emerald-700 focus:bg-emerald-50 focus:text-emerald-800"
                >
                  <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                  <span>Aktifkan Kembali</span>
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    });

    return baseCols;
  }, [activeTab, handleReactivateReference, openEditDialog]);

  const statusOptions = React.useMemo(() => {
    if (activeTab === 'vehicle-fleets') {
      return [
        { value: 'AKTIF', label: 'Armada AKTIF' },
        { value: 'PERAWATAN', label: 'Armada PERAWATAN' },
        { value: 'NONAKTIF', label: 'Armada NONAKTIF' },
      ];
    }
    return [
      { value: 'AKTIF', label: 'Status AKTIF' },
      { value: 'NONAKTIF', label: 'Status NONAKTIF' },
    ];
  }, [activeTab]);

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Data Referensi' },
        ]}
        title="Data Referensi Operasional"
        description="Kelola wilayah layanan, armada penyedotan, jenis limbah, dan kategori keluhan yang dipakai bersama seluruh modul IPAL."
        actions={
          <Button onClick={openCreateDialog}>
            <Plus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Tambah {TAB_LABELS[activeTab]}</span>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Wilayah Layanan Aktif"
          value={counts.serviceAreas}
          subtitle="Cakupan pelayanan IPAL"
          icon={MapPin}
          tone="primary"
        />
        <StatCard
          label="Armada Penyedotan Aktif"
          value={counts.vehicleFleets}
          subtitle="Truk tangki terdaftar"
          icon={Truck}
          tone="teal"
        />
        <StatCard
          label="Jenis Limbah Aktif"
          value={counts.wasteTypes}
          subtitle="Klasifikasi pembuangan"
          icon={Droplet}
          tone="primary"
        />
        <StatCard
          label="Kategori Keluhan Aktif"
          value={counts.complaintCategories}
          subtitle="Klasifikasi tiket CS"
          icon={MessageSquareWarning}
          tone="amber"
        />
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <div className="overflow-x-auto pb-1">
          <TabsList>
            <TabsTrigger value="service-areas">Wilayah Layanan</TabsTrigger>
            <TabsTrigger value="vehicle-fleets">Armada Penyedotan</TabsTrigger>
            <TabsTrigger value="waste-types">Jenis Limbah</TabsTrigger>
            <TabsTrigger value="complaint-categories">
              Kategori Keluhan
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      <DataTable
        columns={columns}
        data={rows}
        totalItems={totalItems}
        totalPages={totalPages}
        query={query}
        onQueryChange={(next) => setQuery((prev) => ({ ...prev, ...next }))}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onRetry={() => void fetchList()}
        searchPlaceholder={`Cari kode atau nama ${TAB_LABELS[activeTab].toLowerCase()}...`}
        statusOptions={statusOptions}
        showDateFilter={false}
        emptyTitle={`Belum ada data ${TAB_LABELS[activeTab]}`}
        emptyDescription="Tambahkan data referensi baru agar dapat dipilih pada formulir operasional."
      />

      {/* Create / Edit Reference Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingRow ? 'Ubah' : 'Tambah'} {TAB_LABELS[activeTab]}
            </DialogTitle>
            <DialogDescription>
              Perubahan data referensi langsung tercatat pada audit log dan berlaku bagi formulir terkait.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveReference} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ref-code">Kode Unik</Label>
              <Input
                id="ref-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="cth: WIL-UTARA-01"
                disabled={isSaving}
                className="font-mono"
                aria-invalid={Boolean(fieldErrors.code)}
              />
              {fieldErrors.code ? (
                <p className="text-xs font-medium text-rose-700">
                  {fieldErrors.code}
                </p>
              ) : null}
            </div>

            {activeTab === 'vehicle-fleets' ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ref-plate">Nomor Polisi</Label>
                    <Input
                      id="ref-plate"
                      value={plateNumber}
                      onChange={(e) => setPlateNumber(e.target.value)}
                      placeholder="cth: BG 8001 TM"
                      disabled={isSaving}
                      className="font-mono"
                      aria-invalid={Boolean(fieldErrors.plateNumber)}
                    />
                    {fieldErrors.plateNumber ? (
                      <p className="text-xs font-medium text-rose-700">
                        {fieldErrors.plateNumber}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="ref-fleet-status">Status Operasional</Label>
                    <Select
                      value={fleetStatus}
                      onValueChange={setFleetStatus}
                      disabled={isSaving}
                    >
                      <SelectTrigger id="ref-fleet-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="AKTIF">AKTIF</SelectItem>
                        <SelectItem value="PERAWATAN">PERAWATAN</SelectItem>
                        <SelectItem value="NONAKTIF">NONAKTIF</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ref-vtype">Jenis Kendaraan</Label>
                    <Input
                      id="ref-vtype"
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value)}
                      placeholder="cth: Truk Vakum Lumpur Tinja"
                      disabled={isSaving}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="ref-cap">Kapasitas Tangki (Liter)</Label>
                    <Input
                      id="ref-cap"
                      type="number"
                      min="1"
                      value={capacityLiter}
                      onChange={(e) => setCapacityLiter(e.target.value)}
                      placeholder="cth: 4000"
                      disabled={isSaving}
                      className="font-mono"
                    />
                  </div>
                </div>
              </>
            ) : activeTab === 'complaint-categories' ? (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="ref-cat-name">Nama Kategori Keluhan</Label>
                  <Input
                    id="ref-cat-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="cth: Pipa Tersumbat / Meluap"
                    disabled={isSaving}
                    aria-invalid={Boolean(fieldErrors.name)}
                  />
                  {fieldErrors.name ? (
                    <p className="text-xs font-medium text-rose-700">
                      {fieldErrors.name}
                    </p>
                  ) : null}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="ref-priority">Prioritas Bawaan</Label>
                    <Select
                      value={defaultPriority}
                      onValueChange={setDefaultPriority}
                      disabled={isSaving}
                    >
                      <SelectTrigger id="ref-priority">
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
                    <Label htmlFor="ref-sla">
                      Batas SLA (Jam) — Kosongkan bila menunggu validasi
                    </Label>
                    <Input
                      id="ref-sla"
                      type="number"
                      min="1"
                      value={slaHours}
                      onChange={(e) => setSlaHours(e.target.value)}
                      placeholder="MENUNGGU_VALIDASI"
                      disabled={isSaving}
                      className="font-mono"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="ref-name">Nama {TAB_LABELS[activeTab]}</Label>
                  <Input
                    id="ref-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={`Masukkan nama ${TAB_LABELS[activeTab].toLowerCase()}`}
                    disabled={isSaving}
                    aria-invalid={Boolean(fieldErrors.name)}
                  />
                  {fieldErrors.name ? (
                    <p className="text-xs font-medium text-rose-700">
                      {fieldErrors.name}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="ref-desc">Deskripsi / Cakupan (Opsional)</Label>
                  <Textarea
                    id="ref-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Keterangan tambahan..."
                    disabled={isSaving}
                  />
                </div>
              </>
            )}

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
                  <span>Simpan Data</span>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reasoned Deactivate Dialog */}
      <ReasonConfirmDialog
        open={Boolean(deactivateRow)}
        onOpenChange={(open) => {
          if (!open) setDeactivateRow(null);
        }}
        title={`Nonaktifkan ${TAB_LABELS[activeTab]}`}
        description="Data referensi tidak dihapus permanen agar riwayat transaksi tetap utuh:"
        entityCode={deactivateRow?.code}
        confirmLabel="Nonaktifkan Referensi"
        isSubmitting={isDeactivating}
        onConfirm={handleDeactivateReference}
      />
    </div>
  );
}
