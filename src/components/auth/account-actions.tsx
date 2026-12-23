'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

interface ApiErrorPayload {
  code?: string;
  message?: string;
  details?: Array<{ field: string; message: string }>;
}

export function AccountActions() {
  const router = useRouter();
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);

  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [isChanging, setIsChanging] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [formSuccess, setFormSuccess] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});

  function resetPasswordForm() {
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setFormError(null);
    setFormSuccess(null);
    setFieldErrors({});
  }

  async function handleLogout() {
    setIsLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      router.replace('/login');
      router.refresh();
      setIsLoggingOut(false);
    }
  }

  async function handleChangePassword(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const errors: Record<string, string> = {};
    if (!currentPassword) {
      errors.currentPassword = 'Kata sandi saat ini wajib diisi.';
    }
    if (newPassword.length < 8) {
      errors.newPassword = 'Kata sandi baru minimal 8 karakter.';
    } else if (newPassword === currentPassword) {
      errors.newPassword = 'Kata sandi baru harus berbeda dari kata sandi saat ini.';
    }
    if (confirmPassword !== newPassword) {
      errors.confirmPassword = 'Konfirmasi kata sandi baru tidak cocok.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setIsChanging(true);

    try {
      const response = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      });

      const payload = (await response.json().catch(() => ({}))) as ApiErrorPayload & {
        data?: { message?: string };
      };

      if (!response.ok) {
        if (response.status === 401) {
          router.replace('/login');
          router.refresh();
          return;
        }
        setFormError(payload.message ?? 'Gagal memperbarui kata sandi.');
        if (Array.isArray(payload.details)) {
          const mapped: Record<string, string> = {};
          for (const d of payload.details) {
            mapped[d.field] = d.message;
          }
          setFieldErrors(mapped);
        }
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      const msg = payload.data?.message ?? 'Kata sandi berhasil diperbarui.';
      setFormSuccess(msg);
      toast.success(msg);
    } catch {
      setFormError('Tidak dapat terhubung ke server. Periksa koneksi jaringan Anda.');
    } finally {
      setIsChanging(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            resetPasswordForm();
          }
        }}
      >
        <DialogTrigger asChild>
          <Button variant="outline" size="sm">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>Ganti Sandi</span>
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ganti Kata Sandi</DialogTitle>
            <DialogDescription>
              Masukkan kata sandi saat ini dan kata sandi baru minimal 8 karakter. Sesi pada perangkat lain akan dicabut otomatis.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleChangePassword} noValidate className="space-y-4">
            {formError ? (
              <Alert variant="destructive">
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}
            {formSuccess ? (
              <Alert variant="success">
                <AlertDescription>{formSuccess}</AlertDescription>
              </Alert>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="currentPassword">Kata Sandi Saat Ini</Label>
              <Input
                id="currentPassword"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={isChanging}
                aria-invalid={Boolean(fieldErrors.currentPassword)}
              />
              {fieldErrors.currentPassword ? (
                <p className="text-xs font-medium text-rose-700">
                  {fieldErrors.currentPassword}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="newPassword">Kata Sandi Baru</Label>
              <Input
                id="newPassword"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={isChanging}
                aria-invalid={Boolean(fieldErrors.newPassword)}
              />
              {fieldErrors.newPassword ? (
                <p className="text-xs font-medium text-rose-700">
                  {fieldErrors.newPassword}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Konfirmasi Kata Sandi Baru</Label>
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={isChanging}
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
              />
              {fieldErrors.confirmPassword ? (
                <p className="text-xs font-medium text-rose-700">
                  {fieldErrors.confirmPassword}
                </p>
              ) : null}
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                disabled={isChanging}
              >
                Tutup
              </Button>
              <Button type="submit" disabled={isChanging}>
                {isChanging ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Menyimpan...</span>
                  </>
                ) : (
                  <span>Simpan Kata Sandi</span>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Button
        variant="outline"
        size="sm"
        onClick={handleLogout}
        disabled={isLoggingOut}
      >
        {isLoggingOut ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <LogOut className="h-4 w-4" aria-hidden="true" />
        )}
        <span>Keluar</span>
      </Button>
    </div>
  );
}
