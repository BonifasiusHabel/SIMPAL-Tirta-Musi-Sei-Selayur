'use client';

import * as React from 'react';
import Link from 'next/link';
import type { ColumnDef } from '@tanstack/react-table';
import {
  Ban,
  Eye,
  EyeOff,
  MapPin,
  MoreHorizontal,
  Pencil,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { hasRole, type RoleCode } from '@/lib/rbac';
import {
  DataTable,
  type DataTableQueryState,
} from '@/components/shared/data-table';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { ReasonConfirmDialog } from '@/components/shared/reason-confirm-dialog';
import {
  CustomerFormDialog,
  type EditableCustomerData,
  type ServiceAreaOption,
} from '@/components/customers/customer-form-dialog';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

interface CustomerRow extends EditableCustomerData {
  isActive: boolean;
  piiMasked: boolean;
  createdAt: string;
  serviceAreaRel?: {
    id: string;
    code: string;
    name: string;
  } | null;
}

interface CustomerStats {
  totalActive: number;
  pelangganCount: number;
  calonCount: number;
  nonaktifCount: number;
}

export function CustomersListClient({
  userRole,
  roleHasFullPii,
  serviceAreas,
  initialStats,
}: {
  userRole: RoleCode;
  roleHasFullPii: boolean;
  serviceAreas: ServiceAreaOption[];
  initialStats: CustomerStats;
}) {
  const canWriteCustomer = hasRole(userRole, ['CS', 'ADMIN']);

  const [stats, setStats] = React.useState<CustomerStats>(initialStats);
  const [rows, setRows] = React.useState<CustomerRow[]>([]);
  const [totalItems, setTotalItems] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [selectedAreaId, setSelectedAreaId] = React.useState('__ALL__');
  const [selectedServiceType, setSelectedServiceType] = React.useState('__ALL__');

  const [query, setQuery] = React.useState<DataTableQueryState>({
    page: 1,
    pageSize: 20,
    search: '',
    sort: 'createdAt:desc',
    status: '',
    dateFrom: '',
    dateTo: '',
  });

  const [formOpen, setFormOpen] = React.useState(false);
  const [formMode, setFormMode] = React.useState<'create' | 'edit'>('create');
  const [editingCustomer, setEditingCustomer] =
    React.useState<CustomerRow | null>(null);

  const [deactivateTarget, setDeactivateTarget] =
    React.useState<CustomerRow | null>(null);
  const [isDeactivating, setIsDeactivating] = React.useState(false);

  const fetchCustomers = React.useCallback(async () => {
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
      if (selectedAreaId !== '__ALL__') {
        params.set('serviceAreaId', selectedAreaId);
      }
      if (selectedServiceType !== '__ALL__') {
        params.set('serviceType', selectedServiceType);
      }

      const response = await fetch(`/api/customers?${params.toString()}`);
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.message ?? 'Gagal memuat daftar pelanggan.');
      }

      setRows((json.data ?? []) as CustomerRow[]);
      setTotalItems(json.totalItems ?? 0);
      setTotalPages(json.totalPages ?? 0);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memuat daftar pelanggan.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [query, selectedAreaId, selectedServiceType]);

  const refreshStatsAndList = React.useCallback(async () => {
    await Promise.all([
      fetchCustomers(),
      fetch('/api/dashboard/summary')
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (j?.data?.customers) {
            setStats(j.data.customers as CustomerStats);
          }
        })
        .catch(() => undefined),
    ]);
  }, [fetchCustomers]);

  React.useEffect(() => {
    void fetchCustomers();
  }, [fetchCustomers]);

  const openEditDialog = React.useCallback((row: CustomerRow) => {
    setFormMode('edit');
    setEditingCustomer(row);
    setFormOpen(true);
  }, []);

  async function handleDeactivateCustomer(reason: string) {
    if (!deactivateTarget) return;
    setIsDeactivating(true);
    try {
      const response = await fetch(
        `/api/customers/${deactivateTarget.id}/deactivate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason }),
        }
      );
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast.error(payload.message ?? 'Gagal menonaktifkan pelanggan.');
        return;
      }

      toast.success(
        `Data pelanggan ${deactivateTarget.customerCode} berhasil dinonaktifkan.`
      );
      setDeactivateTarget(null);
      await refreshStatsAndList();
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsDeactivating(false);
    }
  }

  const columns = React.useMemo<Array<ColumnDef<CustomerRow, unknown>>>(
    () => [
      {
        accessorKey: 'customerCode',
        header: 'Kode & Nama',
        meta: { sortField: 'customerCode' },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-0.5">
              <Link
                href={`/pelanggan/${item.id}`}
                className="font-mono text-xs font-semibold text-sky-700 hover:underline"
              >
                {item.customerCode}
              </Link>
              <p className="font-medium text-slate-900">{item.fullName}</p>
              {item.serviceType ? (
                <span className="inline-block rounded bg-sky-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-800">
                  {item.serviceType}
                </span>
              ) : null}
            </div>
          );
        },
      },
      {
        accessorKey: 'identityNumber',
        header: 'Identitas & Telepon',
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-xs text-slate-800">
                  {item.identityNumber ?? '-'}
                </span>
                {item.piiMasked ? (
                  <span
                    title="Data pribadi disamarkan sesuai peran (NFR-03)"
                    className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600"
                  >
                    <EyeOff className="h-2.5 w-2.5" strokeWidth={1.75} />
                    TERSAMAR
                  </span>
                ) : null}
              </div>
              <p className="font-mono text-xs text-slate-500">
                {item.phoneNumber ?? '-'}
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: 'address',
        header: 'Alamat & Wilayah',
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="max-w-xs space-y-1">
              <p className="line-clamp-2 text-xs text-slate-700">
                {item.address}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                {item.serviceAreaRel ? (
                  <span className="font-medium text-slate-600">
                    {item.serviceAreaRel.name}
                  </span>
                ) : null}
                {item.latitude !== null && item.longitude !== null ? (
                  <span className="inline-flex items-center gap-0.5 font-mono text-teal-700">
                    <MapPin className="h-3 w-3" strokeWidth={1.75} />
                    {Number(item.latitude).toFixed(5)},{' '}
                    {Number(item.longitude).toFixed(5)}
                  </span>
                ) : null}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'customerStatus',
        header: 'Status',
        meta: { sortField: 'customerStatus' },
        cell: ({ row }) => <StatusBadge status={row.original.customerStatus} />,
      },
      {
        id: 'actions',
        header: 'Aksi',
        meta: { align: 'right' },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="flex items-center justify-end gap-1.5">
              <Button asChild variant="outline" size="sm">
                <Link href={`/pelanggan/${item.id}`}>
                  <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Rincian</span>
                </Link>
              </Button>

              {canWriteCustomer ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Aksi untuk ${item.customerCode}`}
                    >
                      <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onSelect={() => openEditDialog(item)}>
                      <Pencil
                        className="h-4 w-4 text-slate-500"
                        strokeWidth={1.75}
                      />
                      <span>Ubah Data</span>
                    </DropdownMenuItem>
                    {item.isActive && item.customerStatus !== 'NONAKTIF' ? (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onSelect={() => setDeactivateTarget(item)}
                          className="text-rose-700 focus:bg-rose-50 focus:text-rose-800"
                        >
                          <Ban className="h-4 w-4" strokeWidth={1.75} />
                          <span>Nonaktifkan Beralasan</span>
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          );
        },
      },
    ],
    [canWriteCustomer, openEditDialog]
  );

  const statusOptions = React.useMemo(
    () => [
      { value: 'PELANGGAN', label: 'Status: PELANGGAN' },
      { value: 'CALON', label: 'Status: CALON PELANGGAN' },
      { value: 'NONAKTIF', label: 'Status: NONAKTIF' },
    ],
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Data Induk Pelanggan' },
        ]}
        title="Data Induk Pelanggan & Calon Pelanggan"
        description="Satu sumber data pelanggan terpusat yang menghubungkan survei, layanan lumpur tinja L2T2/L2T3, dan penanganan keluhan."
        badge={
          !roleHasFullPii ? (
            <StatusBadge
              status="MENUNGGU_VALIDASI"
              label="PII TERSAMAR SESUAI PERAN"
              mono
            />
          ) : undefined
        }
        actions={
          canWriteCustomer ? (
            <Button
              onClick={() => {
                setFormMode('create');
                setEditingCustomer(null);
                setFormOpen(true);
              }}
            >
              <UserPlus
                className="h-4 w-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Tambah Pelanggan</span>
            </Button>
          ) : undefined
        }
      />

      {!roleHasFullPii ? (
        <Alert variant="info">
          <AlertDescription className="flex items-center gap-2 text-xs">
            <EyeOff className="h-4 w-4 shrink-0 text-sky-700" strokeWidth={1.75} />
            <span>
              <strong>Perlindungan Data Pribadi (NFR-03):</strong> Nomor identitas (NIK), nomor telepon, dan rincian nomor rumah ditampilkan tersamar bagi peran <strong>{userRole}</strong>.
            </span>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Data Induk Aktif"
          value={stats.totalActive}
          subtitle="Pelanggan & calon pelanggan"
          icon={Users}
          tone="primary"
        />
        <StatCard
          label="Pelanggan Berlangganan"
          value={stats.pelangganCount}
          subtitle="Berstatus PELANGGAN"
          icon={UserCheck}
          tone="teal"
        />
        <StatCard
          label="Calon Pelanggan"
          value={stats.calonCount}
          subtitle="Menunggu survei / konversi"
          icon={UserPlus}
          tone="amber"
        />
        <StatCard
          label="Data Nonaktif"
          value={stats.nonaktifCount}
          subtitle="Dinonaktifkan beralasan"
          icon={UserMinus}
          tone="slate"
        />
      </div>

      <DataTable
        columns={columns}
        data={rows}
        totalItems={totalItems}
        totalPages={totalPages}
        query={query}
        onQueryChange={(next) => setQuery((prev) => ({ ...prev, ...next }))}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onRetry={() => void fetchCustomers()}
        searchPlaceholder="Cari kode pelanggan, nama, alamat, atau telepon..."
        statusOptions={statusOptions}
        statusPlaceholder="Semua Status Pelanggan"
        toolbarExtra={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-48">
              <Select
                value={selectedAreaId}
                onValueChange={(v) => {
                  setSelectedAreaId(v);
                  setQuery((prev) => ({ ...prev, page: 1 }));
                }}
              >
                <SelectTrigger aria-label="Saring wilayah layanan">
                  <SelectValue placeholder="Semua Wilayah" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__ALL__">Semua Wilayah</SelectItem>
                  {serviceAreas.map((sa) => (
                    <SelectItem key={sa.id} value={sa.id}>
                      {sa.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-40">
              <Select
                value={selectedServiceType}
                onValueChange={(v) => {
                  setSelectedServiceType(v);
                  setQuery((prev) => ({ ...prev, page: 1 }));
                }}
              >
                <SelectTrigger aria-label="Saring jenis layanan">
                  <SelectValue placeholder="Semua Layanan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__ALL__">Semua Layanan</SelectItem>
                  <SelectItem value="L2T2">L2T2</SelectItem>
                  <SelectItem value="L2T3">L2T3</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        }
        emptyTitle="Belum ada data pelanggan yang cocok"
        emptyDescription="Ubah saringan status/wilayah atau tambahkan data pelanggan baru."
      />

      {canWriteCustomer ? (
        <>
          <CustomerFormDialog
            open={formOpen}
            onOpenChange={setFormOpen}
            mode={formMode}
            initialCustomer={editingCustomer}
            serviceAreas={serviceAreas}
            onSuccess={refreshStatsAndList}
          />

          <ReasonConfirmDialog
            open={Boolean(deactivateTarget)}
            onOpenChange={(open) => {
              if (!open) setDeactivateTarget(null);
            }}
            title="Nonaktifkan Data Pelanggan"
            description="Data induk pelanggan tidak dihapus permanen agar riwayat layanan tetap utuh:"
            entityCode={deactivateTarget?.customerCode}
            confirmLabel="Nonaktifkan Pelanggan"
            reasonLabel="Alasan Penonaktifan Pelanggan"
            isSubmitting={isDeactivating}
            onConfirm={handleDeactivateCustomer}
          />
        </>
      ) : null}
    </div>
  );
}
