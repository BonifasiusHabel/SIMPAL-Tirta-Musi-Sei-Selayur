'use client';

import * as React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  MoreHorizontal,
  Pencil,
  ShieldCheck,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { ROLE_CODES, ROLE_LABELS, type RoleCode } from '@/lib/rbac';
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Alert, AlertDescription } from '@/components/ui/alert';

interface UserRow {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  roleCode: RoleCode;
  isActive: boolean;
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

interface UsersStats {
  totalUsers: number;
  activeUsers: number;
  inactiveUsers: number;
  activeSessions: number;
}

interface ApiErrorPayload {
  code?: string;
  message?: string;
  details?: Array<{ field: string; message: string }>;
}

function formatWibDateTime(iso: string | null): string {
  if (!iso) return 'Belum pernah masuk';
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

export interface UsersManagementClientProps {
  currentUserId: string;
  initialStats: UsersStats;
}

export function UsersManagementClient({
  currentUserId,
  initialStats,
}: UsersManagementClientProps) {
  const [stats, setStats] = React.useState<UsersStats>(initialStats);
  const [rows, setRows] = React.useState<UserRow[]>([]);
  const [totalItems, setTotalItems] = React.useState(0);
  const [totalPages, setTotalPages] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [query, setQuery] = React.useState<DataTableQueryState>({
    page: 1,
    pageSize: 20,
    search: '',
    sort: 'createdAt:desc',
    status: '',
    dateFrom: '',
    dateTo: '',
  });

  // Create Dialog State
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newUsername, setNewUsername] = React.useState('');
  const [newFullName, setNewFullName] = React.useState('');
  const [newEmail, setNewEmail] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [newRoleCode, setNewRoleCode] = React.useState<RoleCode>('OPERATOR');
  const [isCreating, setIsCreating] = React.useState(false);
  const [createErrors, setCreateErrors] = React.useState<Record<string, string>>({});

  // Edit Dialog State
  const [editUser, setEditUser] = React.useState<UserRow | null>(null);
  const [editFullName, setEditFullName] = React.useState('');
  const [editEmail, setEditEmail] = React.useState('');
  const [editRoleCode, setEditRoleCode] = React.useState<RoleCode>('OPERATOR');
  const [isUpdating, setIsUpdating] = React.useState(false);
  const [editErrors, setEditErrors] = React.useState<Record<string, string>>({});

  // Reset Password Dialog State
  const [resetTarget, setResetTarget] = React.useState<UserRow | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = React.useState('');
  const [isResetting, setIsResetting] = React.useState(false);
  const [resetError, setResetError] = React.useState<string | null>(null);

  // Deactivate Dialog State
  const [deactivateTarget, setDeactivateTarget] = React.useState<UserRow | null>(null);
  const [isDeactivating, setIsDeactivating] = React.useState(false);

  const fetchUsers = React.useCallback(async () => {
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

      const response = await fetch(`/api/users?${params.toString()}`);
      const json = await response.json();
      if (!response.ok) {
        throw new Error(json.message ?? 'Gagal memuat daftar pengguna.');
      }

      const loaded = (json.data ?? []) as UserRow[];
      setRows(loaded);
      setTotalItems(json.totalItems ?? 0);
      setTotalPages(json.totalPages ?? 0);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal memuat daftar pengguna.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [query]);

  React.useEffect(() => {
    void fetchUsers();
  }, [fetchUsers]);

  function handleQueryChange(next: Partial<DataTableQueryState>) {
    setQuery((prev) => ({ ...prev, ...next }));
  }

  async function handleCreateUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreateErrors({});
    setIsCreating(true);
    try {
      const response = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newUsername.trim(),
          fullName: newFullName.trim(),
          email: newEmail.trim() || null,
          password: newPassword,
          roleCode: newRoleCode,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload;
      if (!response.ok) {
        if (Array.isArray(payload.details)) {
          const mapped: Record<string, string> = {};
          for (const d of payload.details) mapped[d.field] = d.message;
          setCreateErrors(mapped);
        }
        toast.error(payload.message ?? 'Gagal menambahkan akun pengguna.');
        return;
      }

      toast.success(`Akun @${newUsername.trim()} berhasil dibuat.`);
      setCreateOpen(false);
      setNewUsername('');
      setNewFullName('');
      setNewEmail('');
      setNewPassword('');
      setNewRoleCode('OPERATOR');
      setStats((s) => ({
        ...s,
        totalUsers: s.totalUsers + 1,
        activeUsers: s.activeUsers + 1,
      }));
      await fetchUsers();
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsCreating(false);
    }
  }

  const openEditDialog = React.useCallback((user: UserRow) => {
    setEditUser(user);
    setEditFullName(user.fullName);
    setEditEmail(user.email ?? '');
    setEditRoleCode(user.roleCode);
    setEditErrors({});
  }, []);

  async function handleUpdateUser(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editUser) return;
    setEditErrors({});
    setIsUpdating(true);
    try {
      const response = await fetch(`/api/users/${editUser.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: editFullName.trim(),
          email: editEmail.trim() || null,
          roleCode: editRoleCode,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload;
      if (!response.ok) {
        if (Array.isArray(payload.details)) {
          const mapped: Record<string, string> = {};
          for (const d of payload.details) mapped[d.field] = d.message;
          setEditErrors(mapped);
        }
        toast.error(payload.message ?? 'Gagal memperbarui pengguna.');
        return;
      }

      toast.success(`Data pengguna @${editUser.username} berhasil diperbarui.`);
      setEditUser(null);
      await fetchUsers();
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsUpdating(false);
    }
  }

  async function handleResetPassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!resetTarget) return;
    if (resetPasswordValue.length < 8) {
      setResetError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    setResetError(null);
    setIsResetting(true);
    try {
      const response = await fetch(`/api/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          newPassword: resetPasswordValue,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload;
      if (!response.ok) {
        setResetError(payload.message ?? 'Gagal mengatur ulang kata sandi.');
        return;
      }

      toast.success(
        `Kata sandi @${resetTarget.username} berhasil diatur ulang dan seluruh sesi aktif telah dicabut.`
      );
      setResetTarget(null);
      setResetPasswordValue('');
    } catch {
      setResetError('Tidak dapat terhubung ke server.');
    } finally {
      setIsResetting(false);
    }
  }

  async function handleDeactivateUser(reason: string) {
    if (!deactivateTarget) return;
    setIsDeactivating(true);
    try {
      const response = await fetch(`/api/users/${deactivateTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          isActive: false,
          reason,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload;
      if (!response.ok) {
        toast.error(payload.message ?? 'Gagal menonaktifkan pengguna.');
        return;
      }
      toast.success(
        `Akun @${deactivateTarget.username} dinonaktifkan dan sesi aktifnya telah dicabut.`
      );
      setDeactivateTarget(null);
      setStats((s) => ({
        ...s,
        activeUsers: Math.max(0, s.activeUsers - 1),
        inactiveUsers: s.inactiveUsers + 1,
      }));
      await fetchUsers();
    } catch {
      toast.error('Tidak dapat terhubung ke server.');
    } finally {
      setIsDeactivating(false);
    }
  }

  const handleReactivateUser = React.useCallback(
    async (user: UserRow) => {
      try {
        const response = await fetch(`/api/users/${user.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: true }),
        });
        const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload;
        if (!response.ok) {
          toast.error(payload.message ?? 'Gagal mengaktifkan kembali pengguna.');
          return;
        }
        toast.success(`Akun @${user.username} kembali diaktifkan.`);
        setStats((s) => ({
          ...s,
          activeUsers: s.activeUsers + 1,
          inactiveUsers: Math.max(0, s.inactiveUsers - 1),
        }));
        await fetchUsers();
      } catch {
        toast.error('Tidak dapat terhubung ke server.');
      }
    },
    [fetchUsers]
  );

  const columns = React.useMemo<Array<ColumnDef<UserRow, unknown>>>(
    () => [
      {
        accessorKey: 'username',
        header: 'Nama Pengguna',
        meta: { sortField: 'username' },
        cell: ({ row }) => {
          const item = row.original;
          return (
            <div className="space-y-0.5">
              <p className="font-mono text-xs font-semibold text-slate-900">
                @{item.username}
              </p>
              <p className="text-xs text-slate-500">
                {item.email ?? 'Tanpa email'}
              </p>
            </div>
          );
        },
      },
      {
        accessorKey: 'fullName',
        header: 'Nama Lengkap',
        meta: { sortField: 'fullName' },
        cell: ({ row }) => (
          <span className="font-medium text-slate-900">
            {row.original.fullName}
          </span>
        ),
      },
      {
        accessorKey: 'roleCode',
        header: 'Peran Hak Akses',
        meta: { sortField: 'roleCode' },
        cell: ({ row }) => {
          const rc = row.original.roleCode;
          return (
            <div className="space-y-0.5">
              <StatusBadge
                status="INFO"
                label={ROLE_LABELS[rc] ?? rc}
                variantOverride="info"
                showDot={false}
              />
              <p className="font-mono text-[11px] text-slate-500">{rc}</p>
            </div>
          );
        },
      },
      {
        accessorKey: 'isActive',
        header: 'Status Akun',
        cell: ({ row }) => (
          <StatusBadge
            status={row.original.isActive ? 'AKTIF' : 'NONAKTIF'}
          />
        ),
      },
      {
        accessorKey: 'lastLoginAt',
        header: 'Masuk Terakhir',
        meta: { sortField: 'lastLoginAt' },
        cell: ({ row }) => (
          <span className="font-mono text-xs text-slate-600">
            {formatWibDateTime(row.original.lastLoginAt)}
          </span>
        ),
      },
      {
        id: 'actions',
        header: 'Aksi',
        meta: { align: 'right' },
        cell: ({ row }) => {
          const item = row.original;
          const isSelf = item.id === currentUserId;
          return (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Aksi untuk ${item.username}`}
                >
                  <MoreHorizontal className="h-4 w-4" strokeWidth={1.75} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuLabel>@{item.username}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => openEditDialog(item)}>
                  <Pencil className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
                  <span>Ubah Profil & Peran</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    setResetTarget(item);
                    setResetPasswordValue('');
                    setResetError(null);
                  }}
                >
                  <KeyRound className="h-4 w-4 text-slate-500" strokeWidth={1.75} />
                  <span>Atur Ulang Kata Sandi</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                {item.isActive ? (
                  <DropdownMenuItem
                    disabled={isSelf}
                    onSelect={() => setDeactivateTarget(item)}
                    className="text-rose-700 focus:bg-rose-50 focus:text-rose-800"
                  >
                    <UserMinus className="h-4 w-4" strokeWidth={1.75} />
                    <span>
                      {isSelf ? 'Akun Sendiri (Aktif)' : 'Nonaktifkan Akun'}
                    </span>
                  </DropdownMenuItem>
                ) : (
                  <DropdownMenuItem
                    onSelect={() => void handleReactivateUser(item)}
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
      },
    ],
    [currentUserId, handleReactivateUser, openEditDialog]
  );

  const statusOptions = React.useMemo(
    () => [
      { value: 'AKTIF', label: 'Status: AKTIF' },
      { value: 'NONAKTIF', label: 'Status: NONAKTIF' },
      ...ROLE_CODES.map((rc) => ({
        value: rc,
        label: `Peran: ${ROLE_LABELS[rc]} (${rc})`,
      })),
    ],
    []
  );

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Manajemen Pengguna' },
        ]}
        title="Manajemen Pengguna & Peran"
        description="Kelola akun perorangan petugas IPAL, tetapkan 7 peran RBAC, atur ulang kata sandi, dan cabut sesi secara instan."
        actions={
          <Button onClick={() => setCreateOpen(true)}>
            <UserPlus className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>Tambah Pengguna</span>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Akun Terdaftar"
          value={stats.totalUsers}
          subtitle="Seluruh peran pengguna"
          icon={Users}
          tone="primary"
        />
        <StatCard
          label="Akun Aktif"
          value={stats.activeUsers}
          subtitle="Dapat masuk ke sistem"
          icon={UserCheck}
          tone="teal"
        />
        <StatCard
          label="Akun Nonaktif"
          value={stats.inactiveUsers}
          subtitle="Akses masuk ditutup"
          icon={UserMinus}
          tone="slate"
        />
        <StatCard
          label="Sesi Server Aktif"
          value={stats.activeSessions}
          subtitle="Tercatat pada user_sessions"
          icon={ShieldCheck}
          tone="amber"
        />
      </div>

      <DataTable
        columns={columns}
        data={rows}
        totalItems={totalItems}
        totalPages={totalPages}
        query={query}
        onQueryChange={handleQueryChange}
        isLoading={isLoading}
        errorMessage={errorMessage}
        onRetry={() => void fetchUsers()}
        searchPlaceholder="Cari username, nama lengkap, email, atau peran..."
        statusOptions={statusOptions}
        statusPlaceholder="Semua Status & Peran"
        emptyTitle="Tidak ada akun pengguna yang cocok"
        emptyDescription="Sesuaikan saringan status/peran atau tambahkan akun petugas baru."
      />

      {/* Create User Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Tambah Akun Pengguna Baru</DialogTitle>
            <DialogDescription>
              Setiap petugas wajib memiliki akun perorangan dengan kata sandi minimal 8 karakter.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateUser} noValidate className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="new-username">Nama Pengguna (Username)</Label>
                <Input
                  id="new-username"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="cth: operator.ipal"
                  disabled={isCreating}
                  aria-invalid={Boolean(createErrors.username)}
                />
                {createErrors.username ? (
                  <p className="text-xs font-medium text-rose-700">
                    {createErrors.username}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="new-role">Peran Pengguna</Label>
                <Select
                  value={newRoleCode}
                  onValueChange={(v) => setNewRoleCode(v as RoleCode)}
                  disabled={isCreating}
                >
                  <SelectTrigger id="new-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROLE_CODES.map((rc) => (
                      <SelectItem key={rc} value={rc}>
                        {ROLE_LABELS[rc]} ({rc})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {createErrors.roleCode ? (
                  <p className="text-xs font-medium text-rose-700">
                    {createErrors.roleCode}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-fullname">Nama Lengkap Petugas</Label>
              <Input
                id="new-fullname"
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="Masukkan nama lengkap"
                disabled={isCreating}
                aria-invalid={Boolean(createErrors.fullName)}
              />
              {createErrors.fullName ? (
                <p className="text-xs font-medium text-rose-700">
                  {createErrors.fullName}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-email">Alamat Email (Opsional)</Label>
              <Input
                id="new-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Kosongkan bila petugas belum memiliki email"
                disabled={isCreating}
                aria-invalid={Boolean(createErrors.email)}
              />
              {createErrors.email ? (
                <p className="text-xs font-medium text-rose-700">
                  {createErrors.email}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="new-password">Kata Sandi Awal</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 8 karakter"
                disabled={isCreating}
                aria-invalid={Boolean(createErrors.password)}
              />
              {createErrors.password ? (
                <p className="text-xs font-medium text-rose-700">
                  {createErrors.password}
                </p>
              ) : null}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={isCreating}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isCreating}>
                {isCreating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Simpan Pengguna</span>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog
        open={Boolean(editUser)}
        onOpenChange={(open) => {
          if (!open) setEditUser(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Ubah Profil & Peran Pengguna</DialogTitle>
            <DialogDescription>
              Akun <strong className="font-mono">@{editUser?.username}</strong>. Perubahan peran akan langsung mencabut seluruh sesi aktif pengguna tersebut.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleUpdateUser} noValidate className="space-y-4">
            {editUser && editRoleCode !== editUser.roleCode ? (
              <Alert variant="warning">
                <AlertDescription>
                  Peran berubah dari <strong>{editUser.roleCode}</strong> menjadi{' '}
                  <strong>{editRoleCode}</strong>. Seluruh sesi aktif pengguna ini akan dicabut otomatis dan dicatat sebagai <code>ROLE_CHANGE</code> di audit log.
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="edit-fullname">Nama Lengkap</Label>
              <Input
                id="edit-fullname"
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                disabled={isUpdating}
                aria-invalid={Boolean(editErrors.fullName)}
              />
              {editErrors.fullName ? (
                <p className="text-xs font-medium text-rose-700">
                  {editErrors.fullName}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-email">Alamat Email (Opsional)</Label>
              <Input
                id="edit-email"
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                placeholder="Kosongkan untuk menghapus email"
                disabled={isUpdating}
                aria-invalid={Boolean(editErrors.email)}
              />
              {editErrors.email ? (
                <p className="text-xs font-medium text-rose-700">
                  {editErrors.email}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-role">Peran Pengguna</Label>
              <Select
                value={editRoleCode}
                onValueChange={(v) => setEditRoleCode(v as RoleCode)}
                disabled={isUpdating || editUser?.id === currentUserId}
              >
                <SelectTrigger id="edit-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLE_CODES.map((rc) => (
                    <SelectItem key={rc} value={rc}>
                      {ROLE_LABELS[rc]} ({rc})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditUser(null)}
                disabled={isUpdating}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isUpdating}>
                {isUpdating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Simpan Perubahan</span>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Admin Reset Password Dialog */}
      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Atur Ulang Kata Sandi Pengguna</DialogTitle>
            <DialogDescription>
              Tetapkan kata sandi baru untuk{' '}
              <strong className="font-mono">@{resetTarget?.username}</strong>. Kata sandi lama tidak berlaku lagi dan seluruh sesi aktifnya dicabut.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleResetPassword} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-reset-pass">Kata Sandi Baru</Label>
              <Input
                id="admin-reset-pass"
                type="password"
                value={resetPasswordValue}
                onChange={(e) => setResetPasswordValue(e.target.value)}
                placeholder="Minimal 8 karakter"
                disabled={isResetting}
                aria-invalid={Boolean(resetError)}
              />
              {resetError ? (
                <p className="text-xs font-medium text-rose-700">{resetError}</p>
              ) : null}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setResetTarget(null)}
                disabled={isResetting}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isResetting}>
                {isResetting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Mengatur Ulang...</span>
                  </>
                ) : (
                  <span>Atur Ulang Sandi</span>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reasoned Deactivate Dialog (BR-12 / FR-UMUM-05) */}
      <ReasonConfirmDialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null);
        }}
        title="Nonaktifkan Akun Pengguna"
        description="Akun ini tidak akan dapat masuk dan seluruh sesi aktifnya akan segera dicabut:"
        entityCode={deactivateTarget ? `@${deactivateTarget.username}` : undefined}
        confirmLabel="Nonaktifkan Akun"
        reasonLabel="Alasan Penonaktifan Akun"
        isSubmitting={isDeactivating}
        onConfirm={handleDeactivateUser}
      />
    </div>
  );
}
