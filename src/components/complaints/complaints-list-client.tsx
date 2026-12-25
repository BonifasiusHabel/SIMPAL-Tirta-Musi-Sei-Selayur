'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ColumnDef } from '@tanstack/react-table';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  EyeOff,
  Loader2,
  MessageSquarePlus,
  MessageSquareWarning,
  Search,
  Siren,
} from 'lucide-react';
import { toast } from 'sonner';
import { hasRole, type AuthenticatedUser } from '@/lib/rbac';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import {
  DataTable,
  type DataTableQueryState,
  type StatusFilterOption,
} from '@/components/shared/data-table';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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

export interface ComplaintCategoryOption {
  id: string;
  code: string;
  name: string;
  defaultPriority: string;
  slaHours: number | null;
  isActive: boolean;
}

export interface ComplaintCustomerOption {
  id: string;
  customerCode: string;
  fullName: string;
  customerStatus: string;
  serviceType: string | null;
}

export interface ComplaintListItem {
  id: string;
  ticketCode: string;
  customerId: string;
  complaintCategoryId: string | null;
  channel: string;
  priority: string;
  title: string;
  description: string;
  status: string;
  assignedTo: string | null;
  assignedUnit: string | null;
  dueAt: string | null;
  resolvedAt: string | null;
  closedAt: string | null;
  createdAt: string;
  slaStatus: 'MENUNGGU_VALIDASI' | 'DALAM_BATAS' | 'MELEWATI_BATAS';
  isOverdue: boolean;
  breachedSla: boolean;
  resolutionDurationMinutes: number | null;
  resolutionDurationHours: number | null;
  customerRel: {
    id: string;
    customerCode: string;
    fullName: string;
    phoneNumber: string | null;
    address: string;
    customerStatus: string;
    piiMasked?: boolean;
  } | null;
  complaintCategoryRel: {
    id: string;
    code: string;
    name: string;
    defaultPriority: string;
    slaHours: number | null;
  } | null;
  assignedToRel: {
    id: string;
    username: string;
    fullName: string;
    roleCode: string;
  } | null;
}

export interface ComplaintsInitialStats {
  openCount: number;
  highUrgentOpenCount: number;
  overdueCount: number;
  closedCount: number;
}

export interface ComplaintsInitialQuery {
  status?: string;
  priority?: string;
  complaintCategoryId?: string;
  dateFrom?: string;
  dateTo?: string;
  overdue?: string;
}

const STATUS_OPTIONS: StatusFilterOption[] = [
  { value: 'BELUM_SELESAI', label: 'Semua Belum Selesai (Terbuka)' },
  { value: 'TERBUKA', label: 'TERBUKA (Baru Masuk)' },
  { value: 'DITUGASKAN', label: 'DITUGASKAN' },
  { value: 'DIPROSES', label: 'DIPROSES' },
  { value: 'MENUNGGU_KONFIRMASI', label: 'MENUNGGU KONFIRMASI' },
  { value: 'DIBUKA_KEMBALI', label: 'DIBUKA KEMBALI' },
  { value: 'MELEWATI_BATAS', label: 'MELEWATI TENGGAT SLA' },
  { value: 'SELESAI', label: 'SELESAI (Ditutup)' },
];

const CHANNEL_OPTIONS = [
  { value: 'LOKET', label: 'LOKET — Pelayanan Langsung' },
  { value: 'TELEPON', label: 'TELEPON — Call Center Tirta Musi' },
  { value: 'WHATSAPP', label: 'WHATSAPP — Pesan Pelanggan' },
  { value: 'EMAIL', label: 'EMAIL — Surat Elektronik' },
  { value: 'SURAT', label: 'SURAT — Surat Resmi Tertulis' },
  { value: 'LAPANGAN', label: 'LAPANGAN — Laporan Petugas' },
] as const;

const PRIORITY_OPTIONS = [
  { value: 'RENDAH', label: 'RENDAH' },
  { value: 'SEDANG', label: 'SEDANG' },
  { value: 'TINGGI', label: 'TINGGI' },
  { value: 'DARURAT', label: 'DARURAT' },
] as const;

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

export function ComplaintsListClient({
  user,
  initialStats,
  categories,
  initialCustomers,
  initialQuery,
}: {
  user: AuthenticatedUser;
  initialStats: ComplaintsInitialStats;
  categories: ComplaintCategoryOption[];
  initialCustomers: ComplaintCustomerOption[];
  initialQuery: ComplaintsInitialQuery;
}) {
  const router = useRouter();
  const canCreateComplaint = hasRole(user.roleCode, ['CS']);
  const isOfficer = user.roleCode === 'PETUGAS_L2T';

  const [query, setQuery] = React.useState<DataTableQueryState>({
    page: 1,
    pageSize: 20,
    search: '',
    sort: 'createdAt:desc',
    status:
      initialQuery.overdue === 'true'
        ? 'MELEWATI_BATAS'
        : initialQuery.status ?? '',
    dateFrom: initialQuery.dateFrom ?? '',
    dateTo: initialQuery.dateTo ?? '',
  });
  const [priorityFilter, setPriorityFilter] = React.useState<string>(
    initialQuery.priority ?? ''
  );
  const [categoryFilter, setCategoryFilter] = React.useState<string>(
    initialQuery.complaintCategoryId ?? ''
  );

  const [items, setItems] = React.useState<ComplaintListItem[]>([]);
  const [totalItems, setTotalItems] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Modal Catat Tiket Keluhan Baru (FR-KLH-01 & FR-KLH-06)
  const [createOpen, setCreateOpen] = React.useState(false);
  const [customerSearch, setCustomerSearch] = React.useState('');
  const [customerOptions, setCustomerOptions] =
    React.useState<ComplaintCustomerOption[]>(initialCustomers);
  const [isSearchingCustomer, setIsSearchingCustomer] = React.useState(false);

  const [customerId, setCustomerId] = React.useState('');
  const [complaintCategoryId, setComplaintCategoryId] = React.useState('');
  const [channel, setChannel] = React.useState('TELEPON');
  const [priority, setPriority] = React.useState('SEDANG');
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [isSubmittingCreate, setIsSubmittingCreate] = React.useState(false);
  const [createFormError, setCreateFormError] = React.useState<string | null>(
    null
  );

  const hasUnvalidatedSlaCategories = React.useMemo(
    () => categories.some((cat) => cat.isActive && cat.slaHours === null),
    [categories]
  );

  const selectedCategoryObj = React.useMemo(
    () => categories.find((c) => c.id === complaintCategoryId) ?? null,
    [categories, complaintCategoryId]
  );

  const fetchComplaints = React.useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const params = new URLSearchParams();
      params.set('page', String(query.page));
      params.set('pageSize', String(query.pageSize));
      if (query.search) params.set('search', query.search);
      if (query.sort) params.set('sort', query.sort);
      if (query.status) params.set('status', query.status);
      if (query.dateFrom) params.set('dateFrom', query.dateFrom);
      if (query.dateTo) params.set('dateTo', query.dateTo);
      if (priorityFilter) params.set('priority', priorityFilter);
      if (categoryFilter) params.set('complaintCategoryId', categoryFilter);

      const res = await fetch(`/api/complaints?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        throw new Error(
          json?.message ??
            json?.error?.message ??
            'Gagal memuat daftar tiket keluhan pelanggan.'
        );
      }
      setItems((json.data ?? []) as ComplaintListItem[]);
      setTotalItems(json.totalItems ?? json.meta?.totalItems ?? 0);
      setTotalPages(json.totalPages ?? json.meta?.totalPages ?? 0);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat mengambil daftar tiket keluhan.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [query, priorityFilter, categoryFilter]);

  React.useEffect(() => {
    void fetchComplaints();
  }, [fetchComplaints]);

  React.useEffect(() => {
    if (!createOpen || !canCreateComplaint) return;
    const trimmed = customerSearch.trim();
    if (!trimmed) {
      setCustomerOptions(initialCustomers);
      return;
    }

    const timer = window.setTimeout(async () => {
      setIsSearchingCustomer(true);
      try {
        const res = await fetch(
          `/api/customers?page=1&pageSize=30&status=AKTIF&search=${encodeURIComponent(
            trimmed
          )}`
        );
        if (res.ok) {
          const json = await res.json();
          setCustomerOptions((json.data ?? []) as ComplaintCustomerOption[]);
        }
      } finally {
        setIsSearchingCustomer(false);
      }
    }, 300);

    return () => window.clearTimeout(timer);
  }, [customerSearch, createOpen, canCreateComplaint, initialCustomers]);

  function handleQueryChange(next: Partial<DataTableQueryState>) {
    setQuery((prev) => ({ ...prev, ...next }));
  }

  function handleSelectCategoryInModal(catId: string) {
    const actualId = catId === '__NONE__' ? '' : catId;
    setComplaintCategoryId(actualId);
    const matched = categories.find((c) => c.id === actualId);
    if (matched?.defaultPriority) {
      setPriority(matched.defaultPriority);
    }
  }

  async function handleCreateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreateFormError(null);

    if (!customerId) {
      setCreateFormError(
        'Pilih data induk pelanggan terlebih dahulu (wajib sesuai BR-01 & FR-KLH-01).'
      );
      return;
    }

    setIsSubmittingCreate(true);
    try {
      const res = await fetch('/api/complaints', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          customerId,
          complaintCategoryId: complaintCategoryId || null,
          channel,
          priority,
          title,
          description,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        const rawDetails = json?.details ?? json?.error?.details;
        const detailMsg = Array.isArray(rawDetails)
          ? rawDetails
              .map((d: { message?: string }) => d.message)
              .filter(Boolean)
              .join(' ')
          : '';
        throw new Error(
          detailMsg ||
            json?.message ||
            json?.error?.message ||
            'Gagal menyimpan tiket keluhan baru.'
        );
      }

      const createdTicket = json.data as { id: string; ticketCode: string };
      toast.success(
        `Tiket keluhan ${createdTicket.ticketCode} berhasil dicatat.`
      );
      setCreateOpen(false);
      setCustomerId('');
      setComplaintCategoryId('');
      setTitle('');
      setDescription('');
      router.push(`/keluhan/${createdTicket.id}`);
      router.refresh();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Gagal mencatat tiket keluhan.';
      setCreateFormError(msg);
      toast.error(msg);
    } finally {
      setIsSubmittingCreate(false);
    }
  }

  const columns = React.useMemo<Array<ColumnDef<ComplaintListItem, unknown>>>(
    () => [
      {
        id: 'ticketCode',
        header: 'Kode Tiket',
        meta: { sortField: 'ticketCode' },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-1">
              <Link
                href={`/keluhan/${item.id}`}
                className="font-mono text-xs font-bold text-sky-800 underline-offset-4 hover:underline"
              >
                {item.ticketCode}
              </Link>
              <div>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700">
                  {item.channel}
                </span>
              </div>
            </div>
          );
        },
      },
      {
        id: 'customer',
        header: 'Pelanggan',
        cell: ({ row }) => {
          const cust = row.original.customerRel;
          if (!cust) {
            return <span className="text-xs text-slate-400">-</span>;
          }
          return (
            <div className="max-w-[210px] space-y-0.5">
              <div className="flex items-center gap-1.5">
                <Link
                  href={`/pelanggan/${cust.id}`}
                  className="font-mono text-xs font-semibold text-slate-800 hover:text-sky-800 hover:underline"
                >
                  {cust.customerCode}
                </Link>
                {cust.piiMasked ? (
                  <span
                    title="Data kontak & rincian alamat disamarkan sesuai hak akses peran"
                    className="inline-flex items-center text-slate-400"
                  >
                    <EyeOff className="h-3 w-3" strokeWidth={1.75} />
                  </span>
                ) : null}
              </div>
              <p className="truncate text-xs font-semibold text-slate-900">
                {cust.fullName}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {cust.address}
              </p>
            </div>
          );
        },
      },
      {
        id: 'title',
        header: 'Kategori & Keluhan',
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="max-w-[260px] space-y-1">
              <span className="inline-block rounded bg-sky-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-sky-900">
                {item.complaintCategoryRel?.name ?? 'Tanpa Kategori'}
              </span>
              <p className="line-clamp-1 text-xs font-semibold text-slate-900">
                {item.title}
              </p>
              <p className="line-clamp-1 text-[11px] text-slate-500">
                {item.description}
              </p>
            </div>
          );
        },
      },
      {
        id: 'priority',
        header: 'Prioritas',
        meta: { sortField: 'priority' },
        cell: ({ row }) => (
          <StatusBadge status={row.original.priority} mono />
        ),
      },
      {
        id: 'status',
        header: 'Status & Pelaksana',
        meta: { sortField: 'status' },
        cell: ({ row }) => {
          const item = row.original;
          const assigneeLabel =
            item.assignedToRel?.fullName ??
            item.assignedUnit ??
            'Belum ditugaskan';
          return (
            <div className="space-y-1">
              <StatusBadge status={item.status} />
              <p className="max-w-[170px] truncate text-[11px] text-slate-600">
                {assigneeLabel}
              </p>
            </div>
          );
        },
      },
      {
        id: 'dueAt',
        header: 'Tenggat SLA',
        meta: { sortField: 'dueAt' },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-1">
              <StatusBadge
                status={item.slaStatus}
                label={
                  item.slaStatus === 'MENUNGGU_VALIDASI'
                    ? 'SLA MENUNGGU VALIDASI'
                    : item.slaStatus === 'MELEWATI_BATAS'
                      ? 'MELEWATI TENGGAT'
                      : 'DALAM BATAS SLA'
                }
                mono
              />
              {item.dueAt ? (
                <p className="font-mono text-[11px] text-slate-600">
                  Batas: {formatWibDateTime(item.dueAt)}
                </p>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Batas jam belum ditetapkan
                </p>
              )}
              {item.resolutionDurationHours !== null ? (
                <p className="font-mono text-[11px] font-medium text-emerald-700">
                  Durasi: {item.resolutionDurationHours} jam
                </p>
              ) : null}
            </div>
          );
        },
      },
      {
        id: 'createdAt',
        header: 'Waktu Masuk',
        meta: { sortField: 'createdAt' },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600">
            {formatWibDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Tindak Lanjut',
        meta: { align: 'right' },
        cell: ({ row }) => (
          <Button asChild variant="outline" size="sm">
            <Link href={`/keluhan/${row.original.id}`}>
              <span>Detail</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </Link>
          </Button>
        ),
      },
    ],
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'SIMPAL', href: '/dashboard' },
          { label: 'Keluhan Pelanggan' },
        ]}
        title="Keluhan Pelanggan & Tindak Lanjut"
        description={
          isOfficer
            ? 'Daftar tiket keluhan lapangan yang ditugaskan kepada Anda untuk pencatatan tindakan penanganan dan unggah foto penyelesaian.'
            : 'Pencatatan tiket keluhan terhubung ke data induk pelanggan, penugasan petugas/unit, linimasa tindakan, pemantauan tenggat SLA, serta konfirmasi penutupan tiket.'
        }
        actions={
          canCreateComplaint ? (
            <Button
              type="button"
              onClick={() => {
                setCreateFormError(null);
                setCreateOpen(true);
              }}
            >
              <MessageSquarePlus className="h-4 w-4" strokeWidth={1.75} />
              <span>Catat Tiket Keluhan</span>
            </Button>
          ) : undefined
        }
      />

      {hasUnvalidatedSlaCategories ? (
        <Alert variant="warning">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <AlertTitle className="flex items-center gap-2 font-heading text-sm font-semibold">
                <Clock className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                <span>
                  Sebagian Kategori Keluhan Berstatus SLA MENUNGGU_VALIDASI
                </span>
              </AlertTitle>
              <AlertDescription className="mt-1 text-xs leading-relaxed">
                Sesuai kebijakan sistem, tenggat penyelesaian (<code>dueAt</code>)
                dihitung otomatis hanya untuk kategori yang telah memiliki angka{' '}
                <code>sla_hours</code> resmi di Data Referensi. Kategori tanpa
                angka SLA tetap dapat digunakan tanpa mengarang batas jam SLA.
              </AlertDescription>
            </div>
            {user.roleCode === 'ADMIN' ? (
              <Button asChild variant="outline" size="sm">
                <Link href="/referensi">Kelola Kategori &amp; SLA</Link>
              </Button>
            ) : null}
          </div>
        </Alert>
      ) : null}

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Tiket Keluhan Terbuka"
          value={initialStats.openCount}
          subtitle="Belum dikonfirmasi selesai"
          icon={MessageSquareWarning}
          tone={initialStats.openCount > 0 ? 'amber' : 'slate'}
        />
        <StatCard
          label="Prioritas Tinggi & Darurat"
          value={initialStats.highUrgentOpenCount}
          subtitle="Tiket terbuka prioritas TINGGI / DARURAT"
          icon={Siren}
          tone={initialStats.highUrgentOpenCount > 0 ? 'rose' : 'slate'}
        />
        <StatCard
          label="Melewati Tenggat SLA"
          value={initialStats.overdueCount}
          subtitle="Tiket terbuka melewati dueAt resmi"
          icon={AlertTriangle}
          tone={initialStats.overdueCount > 0 ? 'rose' : 'teal'}
        />
        <StatCard
          label="Tiket Selesai Ditutup"
          value={initialStats.closedCount}
          subtitle="Telah dikonfirmasi lewat /close"
          icon={CheckCircle2}
          tone="teal"
        />
      </div>

      {/* Filterable Server DataTable */}
      <DataTable
        columns={columns}
        data={items}
        totalItems={totalItems}
        totalPages={totalPages}
        query={query}
        onQueryChange={handleQueryChange}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onRetry={() => void fetchComplaints()}
        searchPlaceholder="Cari kode tiket (KLH-), pelanggan, judul..."
        statusOptions={STATUS_OPTIONS}
        statusPlaceholder="Semua Status Tiket"
        emptyTitle="Belum ada tiket keluhan yang sesuai saringan"
        emptyDescription={
          isOfficer
            ? 'Tiket keluhan yang ditugaskan kepada Anda oleh CS atau Pengawas akan langsung tampil di halaman ini.'
            : 'Ubah filter status, prioritas, kategori, atau rentang tanggal untuk menelusuri tiket lainnya.'
        }
        toolbarExtra={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full sm:w-44">
              <Select
                value={priorityFilter || '__ALL__'}
                onValueChange={(val) => {
                  setPriorityFilter(val === '__ALL__' ? '' : val);
                  handleQueryChange({ page: 1 });
                }}
              >
                <SelectTrigger aria-label="Saring menurut prioritas">
                  <SelectValue placeholder="Semua Prioritas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__ALL__">Semua Prioritas</SelectItem>
                  {PRIORITY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      Prioritas {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="w-full sm:w-56">
              <Select
                value={categoryFilter || '__ALL__'}
                onValueChange={(val) => {
                  setCategoryFilter(val === '__ALL__' ? '' : val);
                  handleQueryChange({ page: 1 });
                }}
              >
                <SelectTrigger aria-label="Saring menurut kategori keluhan">
                  <SelectValue placeholder="Semua Kategori" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__ALL__">Semua Kategori</SelectItem>
                  {categories.map((cat) => (
                    <SelectItem key={cat.id} value={cat.id}>
                      {cat.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        }
      />

      {/* Dialog Catat Tiket Keluhan Baru (Hanya CS) */}
      {canCreateComplaint ? (
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
            <DialogHeader>
              <DialogTitle className="font-heading text-lg font-bold text-slate-900">
                Catat Tiket Keluhan Pelanggan Baru
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-600">
                Tiket keluhan wajib terhubung ke data induk pelanggan aktif
                (BR-01). Nomor tiket berurutan (<code>KLH-YYYY-NNNN</code>) dan
                tenggat SLA dibuat otomatis saat disimpan.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleCreateSubmit} className="space-y-4 pt-1">
              {createFormError ? (
                <Alert variant="destructive">
                  <AlertDescription className="text-xs">
                    {createFormError}
                  </AlertDescription>
                </Alert>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="customer-search-input">
                  Cari &amp; Pilih Data Induk Pelanggan{' '}
                  <span className="text-rose-600">*</span>
                </Label>
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    strokeWidth={1.75}
                  />
                  <Input
                    id="customer-search-input"
                    type="search"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Ketik kode PLG- atau nama pelanggan untuk menyaring..."
                    className="pl-8 text-xs"
                  />
                </div>
                <Select value={customerId} onValueChange={setCustomerId}>
                  <SelectTrigger aria-label="Pilih pelanggan">
                    <SelectValue
                      placeholder={
                        isSearchingCustomer
                          ? 'Mencari pelanggan...'
                          : 'Pilih pelanggan terdaftar...'
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {customerOptions.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.customerCode} — {c.fullName} ({c.customerStatus})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Kategori Keluhan (Referensi Admin)</Label>
                  <Select
                    value={complaintCategoryId || '__NONE__'}
                    onValueChange={handleSelectCategoryInModal}
                  >
                    <SelectTrigger aria-label="Pilih kategori keluhan">
                      <SelectValue placeholder="Pilih kategori keluhan..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__NONE__">
                        -- Belum Dikategorikan --
                      </SelectItem>
                      {categories
                        .filter((cat) => cat.isActive)
                        .map((cat) => (
                          <SelectItem key={cat.id} value={cat.id}>
                            {cat.code} — {cat.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  {selectedCategoryObj ? (
                    <p className="font-mono text-[11px] text-slate-500">
                      SLA:{' '}
                      {selectedCategoryObj.slaHours !== null
                        ? `${selectedCategoryObj.slaHours} Jam`
                        : 'MENUNGGU_VALIDASI (dueAt = null)'}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <Label>
                    Kanal Masuk Keluhan <span className="text-rose-600">*</span>
                  </Label>
                  <Select value={channel} onValueChange={setChannel}>
                    <SelectTrigger aria-label="Pilih kanal masuk">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CHANNEL_OPTIONS.map((ch) => (
                        <SelectItem key={ch.value} value={ch.value}>
                          {ch.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>
                  Tingkat Prioritas <span className="text-rose-600">*</span>
                </Label>
                <Select value={priority} onValueChange={setPriority}>
                  <SelectTrigger aria-label="Pilih prioritas keluhan">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PRIORITY_OPTIONS.map((pr) => (
                      <SelectItem key={pr.value} value={pr.value}>
                        {pr.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="complaint-title">
                  Judul Ringkas Keluhan <span className="text-rose-600">*</span>
                </Label>
                <Input
                  id="complaint-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Pipa sambungan rumah meluap di halaman depan"
                  required
                  minLength={3}
                  maxLength={255}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="complaint-description">
                  Isi / Rincian Keluhan Pelanggan{' '}
                  <span className="text-rose-600">*</span>
                </Label>
                <Textarea
                  id="complaint-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Uraikan kronologi keluhan, gejala di lokasi, dan informasi tambahan dari pelanggan..."
                  rows={4}
                  required
                  minLength={5}
                  maxLength={4000}
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCreateOpen(false)}
                  disabled={isSubmittingCreate}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isSubmittingCreate}>
                  {isSubmittingCreate ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      strokeWidth={1.75}
                    />
                  ) : (
                    <MessageSquarePlus className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  <span>Simpan Tiket Keluhan</span>
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
